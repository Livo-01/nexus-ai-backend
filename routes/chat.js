import express from 'express';
export const router = express.Router();

// Simple chat REST endpoint placeholder
router.post('/message', (req, res) => {
  const { prompt } = req.body;
  // Echo back for now
  res.json({ reply: `Received: ${prompt}` });
});

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});
