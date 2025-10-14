import 'colors';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { router as authRouter } from './routes/auth.js';
import { router as chatRouter } from './routes/chat.js';
import { router as agencyRouter } from './routes/agency.js';
import { setupWebSocket } from './websocket/index.js';
import { initializeAIModels } from './services/ai/index.js';

// ES modules configuration
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRouter);
app.use('/api/chat', chatRouter);
app.use('/api/agency', agencyRouter);

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB connected'.green.bold))
  .catch(err => console.error('MongoDB connection error:'.red, err));

// Initialize AI Models
initializeAIModels();

// Create HTTP Server
const port = process.env.PORT || 5000;
const server = app.listen(port, () => {
  console.log(`Server running on port ${port}`.cyan.bold);
});

// Log listen errors (e.g., EADDRINUSE)
server.on('error', (err) => {
  console.error('Server error:'.red, err);
});

// Initialize WebSocket Server
const wss = new WebSocketServer({ server });
setupWebSocket(wss);

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack.red);
  res.status(500).json({ error: 'Something went wrong!' });
});

export default app;