import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  sessionId: { 
    type: String, 
    required: true, 
    unique: true 
  },
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  agencyId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Agency', 
    default: null 
  },
  systemMessages: { 
    type: [String], 
    default: [] 
  },
  conversationHistory: { 
    type: [Object], 
    default: [] 
  },
  lastActive: { 
    type: Date, 
    default: Date.now 
  }
}, { timestamps: true });

export const Session = mongoose.model('Session', sessionSchema);