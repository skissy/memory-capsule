const express = require('express');
const authMiddleware = require('../middleware/auth');
const { rateLimit } = require('../middleware/rate-limit');
const { generateVisual } = require('../services/llm');

const router = express.Router();

// All AI routes require authentication + standard rate limit
router.use(authMiddleware, rateLimit());

/**
 * POST /api/ai/visual
 * Generate a unique visual identity (theme word + gradient colors) for a capsule.
 * Body: { title, content, emotion }
 */
router.post('/visual', async (req, res) => {
  try {
    const { title, content, emotion } = req.body;

    if (!title && !content) {
      return res.status(400).json({ error: '请先填写标题或内容' });
    }

    const visual = await generateVisual({
      title: title || '',
      content: content || '',
      emotion: emotion || ''
    });

    res.json({ visual });
  } catch (err) {
    console.error('AI visual error:', err);
    res.status(500).json({ error: 'AI 生成失败，请稍后重试' });
  }
});

module.exports = router;
