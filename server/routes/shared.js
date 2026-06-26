const express = require('express');
const { queryAll, queryOne } = require('../db');

const router = express.Router();

// View shared capsule by token (no auth required)
router.get('/:token', (req, res) => {
  const share = queryOne(
    `SELECT sc.*, u.username as shared_by_username
     FROM shared_capsules sc
     LEFT JOIN users u ON sc.shared_by = u.id
     WHERE sc.token = ?`,
    [req.params.token]
  );

  if (!share) {
    return res.status(404).json({ error: '分享链接无效或已过期' });
  }

  const capsule = queryOne('SELECT * FROM capsules WHERE id = ?', [share.capsule_id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const now = new Date().toISOString().split('T')[0];
  const canOpen = capsule.open_date <= now;

  const result = {
    ...capsule,
    status: capsule.status === 'opened' ? 'opened' : (canOpen ? 'ready' : 'sealed'),
    canOpen,
    images: JSON.parse(capsule.images || '[]'),
    tags: JSON.parse(capsule.tags || '[]'),
    shared_by_username: share.shared_by_username || '匿名',
    // Hide sensitive fields
    user_id: undefined,
    unlock_password: undefined,
    unlock_answer: undefined
  };

  const shareInfo = {
    message: share.message || '',
    shared_by_username: share.shared_by_username || '匿名'
  };

  res.json({ capsule: result, share: shareInfo });
});

module.exports = router;
