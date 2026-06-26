const express = require('express');
const { queryAll } = require('../db');

const router = express.Router();

// Public gallery - real user capsules that are marked as public
router.get('/', (req, res) => {
  try {
    const capsules = queryAll(
      `SELECT c.id, c.title, c.content, c.open_date, c.emotion, c.status, c.is_public, u.username as shared_by_username
       FROM capsules c
       LEFT JOIN users u ON c.user_id = u.id
       WHERE c.is_public = 1
       ORDER BY c.created_at DESC
       LIMIT 50`
    );

    const now = new Date().toISOString().split('T')[0];
    const result = capsules.map(c => {
      const status = c.status === 'opened' ? 'opened' : (c.open_date <= now ? 'ready' : 'sealed');
      return {
        ...c,
        status,
        // Hide content for sealed capsules
        content: status === 'sealed' ? '此胶囊尚未开启，内容暂时无法查看' : c.content
      };
    });

    res.json({ capsules: result });
  } catch (err) {
    console.error('Gallery error:', err);
    res.status(500).json({ error: '获取画廊数据失败' });
  }
});

module.exports = router;
