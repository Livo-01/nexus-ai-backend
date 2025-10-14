import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';

const openai = axios.create({
  baseURL: 'https://api.openai.com/v1',
  headers: {
    'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
    'Content-Type': 'application/json'
  }
});

const deepseek = axios.create({
  baseURL: 'https://api.deepseek.com/v1',
  headers: {
    'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    'Content-Type': 'application/json'
  }
});

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY);

export const initializeAIModels = () => {
  // Verify API keys and connections
  console.log('Initializing AI models...'.yellow);
};

// Accepts: engine, prompt, tone, and full conversation history
export const generateAIResponse = async (engine, prompt, tone, conversationHistory = []) => {
  try {
    // Prepare messages for OpenAI/DeepSeek: system + conversation + new prompt
    const systemMessage = { role: 'system', content: `Respond with a ${tone} tone.` };
    // Only include role/content for each message
    const chatMessages = conversationHistory.map(msg => ({ role: msg.role, content: msg.content }));
    // Add the latest user prompt
    chatMessages.push({ role: 'user', content: prompt });

    switch (engine.toLowerCase()) {
      case 'openai': {
        const openaiResponse = await openai.post('/chat/completions', {
          model: 'gpt-3.5-turbo',
          messages: [systemMessage, ...chatMessages]
        });
        return openaiResponse.data.choices[0].message.content;
      }
      case 'gemini': {
        // Gemini expects a single string or array of {text: ...}
        // We'll concatenate the context for Gemini
        const contextText = conversationHistory.map(msg => `${msg.role}: ${msg.content}`).join('\n');
        const geminiPrompt = `[Respond with a ${tone} tone]\n${contextText}\nuser: ${prompt}`;
        const geminiModel = genAI.getGenerativeModel({ model: 'gemini-pro' });
        const geminiResponse = await geminiModel.generateContent([
          { text: geminiPrompt }
        ]);
        return geminiResponse.response.text();
      }
      case 'deepseek': {
        const deepseekResponse = await deepseek.post('/chat/completions', {
          model: 'deepseek-chat',
          messages: [systemMessage, ...chatMessages]
        });
        return deepseekResponse.data.choices[0].message.content;
      }
      default:
        throw new Error('Invalid AI engine specified');
    }
  } catch (error) {
    console.error(`AI Generation Error (${engine}):`.red, error);
    throw error;
  }
};