import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { generateAIResponse } from '../services/ai/index.js';

const activeSessions = new Map();

export class ChatSession {
  constructor(sessionId, user) {
    this.sessionId = sessionId;
    this.user = user;
    this.systemMessages = [];
    this.conversationHistory = [];
    this.agencyId = user.agencyId;
    this.ws = null;
  }

  setWebSocket(ws) {
    this.ws = ws;
  }

  async loadHistory() {
    try {
      const sessionData = await Session.findOne({ sessionId: this.sessionId });
      if (sessionData) {
        if (!sessionData.userId.equals(this.user._id) &&
            (!sessionData.agencyId || !this.user.agencyId || !sessionData.agencyId.equals(this.user.agencyId))) {
          throw new Error('Access denied');
        }
        this.systemMessages = sessionData.systemMessages;
        this.conversationHistory = sessionData.conversationHistory;
        this.agencyId = sessionData.agencyId;
        return true;
      }
      this.systemMessages = ['You are a helpful assistant. Respond conversationally.'];
      return false;
    } catch (error) {
      console.error('Session load error:'.red, error);
      throw error;
    }
  }

  async saveHistory() {
    try {
      await Session.findOneAndUpdate(
        { sessionId: this.sessionId },
        {
          $set: {
            systemMessages: this.systemMessages,
            conversationHistory: this.conversationHistory,
            lastActive: new Date(),
            agencyId: this.agencyId
          },
          $setOnInsert: { userId: this.user._id }
        },
        { upsert: true, new: true }
      );
    } catch (error) {
      console.error('Session save error:'.red, error);
    }
  }

  async handleMessage(message) {
    try {
      const { type, content, engine = 'gemini', tone = 'neutral' } = JSON.parse(message);
      switch (type) {
        case 'message': {
          this.addMessage('user', content);
          // Pass full conversation history (excluding the just-added user message)
          const aiResponse = await generateAIResponse(engine, content, tone, this.conversationHistory);
          this.addMessage('assistant', aiResponse);
          await this.saveHistory();
          this.sendToClient({
            type: 'response',
            content: aiResponse,
            history: this.conversationHistory
          });
          break;
        }
        case 'clear': {
          await this.clearHistory();
          this.sendToClient({
            type: 'history',
            history: this.conversationHistory
          });
          break;
        }
        default:
          throw new Error('Invalid message type');
      }
    } catch (error) {
      console.error('Message handling error:'.red, error);
      this.sendToClient({
        type: 'error',
        content: error.message
      });
    }
  }

  addMessage(role, content) {
    this.conversationHistory.push({ role, content, timestamp: new Date() });
  }

  async clearHistory() {
    this.conversationHistory = [];
    await this.saveHistory();
  }

  sendToClient(data) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(data));
    }
  }
}

export const setupWebSocket = (wss) => {
  wss.on('connection', async (ws, req) => {
    console.log('New WebSocket connection'.green);

    try {
      // Extract token from URL query parameters
      const urlParams = new URLSearchParams(req.url.split('?')[1]);
      const token = urlParams.get('token');
      
      if (!token) {
        throw new Error('No authentication token provided');
      }

      // Verify token and get user
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.userId);
      
      if (!user) {
        throw new Error('User not found');
      }

      // Generate or get session ID
      const sessionId = urlParams.get('sessionId') || Date.now().toString(36) + Math.random().toString(36).substr(2);
      
      // Create or retrieve chat session
      let chatSession = activeSessions.get(sessionId);
      if (!chatSession) {
        chatSession = new ChatSession(sessionId, user);
        await chatSession.loadHistory();
        activeSessions.set(sessionId, chatSession);
      }
      
      chatSession.setWebSocket(ws);

      // Send initial session data
      ws.send(JSON.stringify({
        type: 'init',
        sessionId,
        history: chatSession.conversationHistory
      }));

      // Handle incoming messages
      ws.on('message', async (message) => {
        await chatSession.handleMessage(message.toString());
      });

      // Handle connection close
      ws.on('close', () => {
        console.log('Client disconnected'.yellow);
        chatSession.ws = null;
        // Keep session in memory for potential reconnection
        setTimeout(() => {
          if (!chatSession.ws) {
            activeSessions.delete(sessionId);
          }
        }, 1800000); // Clean up after 30 minutes of inactivity
      });

    } catch (error) {
      console.error('WebSocket connection error:'.red, error);
      ws.send(JSON.stringify({
        type: 'error',
        content: 'Authentication failed'
      }));
      ws.close();
    }
  });

  console.log('WebSocket server initialized'.green.bold);
};