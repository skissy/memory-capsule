const express = require('express');
const { queryOne } = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Stats (requires authentication)
router.get('/', authMiddleware, (req, res) => {
  try {
    const userCount = queryOne('SELECT COUNT(*) as count FROM users');
    const capsuleCount = queryOne('SELECT COUNT(*) as count FROM capsules');
    res.json({
      users: userCount?.count || 0,
      capsules: capsuleCount?.count || 0
    });
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ error: '获取统计信息失败' });
  }
});

module.exports = router;
