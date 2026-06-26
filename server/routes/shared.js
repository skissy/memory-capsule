const express = require('express');
const { queryAll, queryOne } = require('../db');

const router = express.Router();

// View shared capsule by token (no auth required, but checks access)
router.get('/:token', (req, res) => {
  try {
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

    // If shared_with is set, verify the requester is the intended recipient
    if (share.shared_with) {
      const requesterUsername = req.query.user || '';
      if (requesterUsername && requesterUsername !== share.shared_with) {
        return res.status(403).json({ error: '此分享链接仅对指定用户可见' });
      }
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
  } catch (err) {
    console.error('Shared capsule error:', err);
    res.status(500).json({ error: '获取分享胶囊失败' });
  }
});

module.exports = router;
