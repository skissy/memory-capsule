const express = require('express');
const crypto = require('crypto');
const { queryAll, queryOne, saveDB, getDB } = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Create capsule
router.post('/', authMiddleware, (req, res) => {
  try {
    const { title, content, emotion, open_date, images, tags, voice_url, unlock_type, unlock_password, unlock_question, unlock_answer } = req.body;

    if (!title || !content || !open_date) {
      return res.status(400).json({ error: '请填写标题、内容和开启日期' });
    }

    const imagesJson = JSON.stringify(images || []);
    const tagsJson = JSON.stringify(tags || []);
    const db = getDB();

    db.run(
      `INSERT INTO capsules (user_id, title, content, emotion, open_date, images, tags, voice_url, unlock_type, unlock_password, unlock_question, unlock_answer)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, title, content, emotion || '✨', open_date, imagesJson, tagsJson, voice_url || '', unlock_type || 'date', unlock_password || '', unlock_question || '', unlock_answer || '']
    );
    saveDB();

    const capsule = queryOne('SELECT * FROM capsules WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
    res.json({ capsule: formatCapsule(capsule) });
  } catch (err) {
    res.status(500).json({ error: '创建胶囊失败' });
  }
});

// Get user's capsules (with search, filter, pagination)
router.get('/', authMiddleware, (req, res) => {
  const { q, emotion, status, page = 1, limit = 12 } = req.query;
  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
  const offset = (pageNum - 1) * limitNum;
  const now = new Date().toISOString().split('T')[0];

  // Build WHERE clauses
  const conditions = ['user_id = ?'];
  const params = [req.user.id];

  if (q) {
    conditions.push('(title LIKE ? OR content LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (emotion) {
    conditions.push('emotion = ?');
    params.push(emotion);
  }
  if (status) {
    if (status === 'sealed') {
      conditions.push('open_date > ?');
      params.push(now);
    } else if (status === 'ready') {
      conditions.push("open_date <= ? AND status != 'opened'");
      params.push(now);
    } else if (status === 'opened') {
      conditions.push("status = 'opened'");
    }
  }

  const whereClause = conditions.join(' AND ');

  // Get total count
  const countResult = queryOne(`SELECT COUNT(*) as count FROM capsules WHERE ${whereClause}`, params);
  const total = countResult ? countResult.count : 0;
  const totalPages = Math.ceil(total / limitNum);

  // Get capsules
  const capsules = queryAll(
    `SELECT * FROM capsules WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limitNum, offset]
  );

  const result = capsules.map(c => formatCapsule(c));
  res.json({ capsules: result, total, page: pageNum, totalPages });
});

// Get single capsule
router.get('/:id', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const now = new Date().toISOString().split('T')[0];
  const canOpen = capsule.open_date <= now;

  const formatted = {
    ...capsule,
    status: getDisplayStatus(capsule, now),
    canOpen,
    images: JSON.parse(capsule.images || '[]'),
    tags: JSON.parse(capsule.tags || '[]')
  };

  // Don't expose unlock answer in response unless the capsule is being opened
  if (!canOpen || (capsule.unlock_type !== 'date' && capsule.status !== 'opened')) {
    // Keep unlock info but mask the answer
    formatted.unlock_answer = formatted.unlock_answer ? '***' : '';
  }

  res.json({ capsule: formatted });
});

// Update capsule (only if sealed)
router.put('/:id', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const now = new Date().toISOString().split('T')[0];
  if (capsule.open_date <= now) {
    return res.status(403).json({ error: '已到开启日期或已开启的胶囊不能编辑' });
  }

  const { title, content, emotion, open_date, images, tags, voice_url, unlock_type, unlock_password, unlock_question, unlock_answer } = req.body;

  if (!title || !content || !open_date) {
    return res.status(400).json({ error: '请填写标题、内容和开启日期' });
  }

  const db = getDB();
  db.run(
    `UPDATE capsules SET title = ?, content = ?, emotion = ?, open_date = ?, images = ?, tags = ?, voice_url = ?, unlock_type = ?, unlock_password = ?, unlock_question = ?, unlock_answer = ? WHERE id = ?`,
    [title, content, emotion || '✨', open_date, JSON.stringify(images || []), JSON.stringify(tags || []), voice_url || '', unlock_type || 'date', unlock_password || '', unlock_question || '', unlock_answer || '', capsule.id]
  );
  saveDB();

  const updated = queryOne('SELECT * FROM capsules WHERE id = ?', [capsule.id]);
  res.json({ capsule: formatCapsule(updated) });
});

// Toggle public status
router.put('/:id/public', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const { is_public } = req.body;
  const db = getDB();
  db.run('UPDATE capsules SET is_public = ? WHERE id = ?', [is_public ? 1 : 0, capsule.id]);
  saveDB();

  res.json({ message: is_public ? '已公开' : '已取消公开' });
});

// Verify unlock condition and open capsule
router.post('/:id/unlock', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const now = new Date().toISOString().split('T')[0];
  if (capsule.open_date > now) {
    return res.status(403).json({ error: '胶囊尚未到开启日期' });
  }

  if (capsule.unlock_type === 'password') {
    const { password } = req.body;
    if (!password || password !== capsule.unlock_password) {
      return res.status(403).json({ error: '密码错误' });
    }
  } else if (capsule.unlock_type === 'question') {
    const { answer } = req.body;
    if (!answer || answer.trim().toLowerCase() !== (capsule.unlock_answer || '').trim().toLowerCase()) {
      return res.status(403).json({ error: '答案不正确' });
    }
  }

  // Unlock succeeded - mark as opened
  const db = getDB();
  db.run("UPDATE capsules SET status = 'opened' WHERE id = ?", [capsule.id]);
  saveDB();

  res.json({
    capsule: {
      ...formatCapsule({ ...capsule, status: 'opened' }),
      canOpen: true
    }
  });
});

// Open capsule (simple - for date-only unlock)
router.post('/:id/open', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const now = new Date().toISOString().split('T')[0];
  if (capsule.open_date > now) {
    return res.status(403).json({ error: '胶囊尚未到开启日期', openDate: capsule.open_date });
  }

  // Check unlock conditions
  if (capsule.unlock_type !== 'date' && capsule.status !== 'opened') {
    return res.status(403).json({ error: '需要先满足解锁条件', unlockType: capsule.unlock_type });
  }

  const db = getDB();
  db.run("UPDATE capsules SET status = 'opened' WHERE id = ?", [capsule.id]);
  saveDB();

  res.json({
    capsule: {
      ...formatCapsule({ ...capsule, status: 'opened' }),
      canOpen: true
    }
  });
});

// Share capsule - create share link
router.post('/:id/share', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const { username, message } = req.body;
  const token = crypto.randomBytes(16).toString('hex');

  if (username) {
    // Share with specific user
    const targetUser = queryOne('SELECT id FROM users WHERE username = ?', [username]);
    if (!targetUser) {
      return res.status(404).json({ error: '用户不存在' });
    }
    if (targetUser.id === req.user.id) {
      return res.status(400).json({ error: '不能分享给自己' });
    }

    const db = getDB();
    db.run(
      'INSERT INTO shared_capsules (capsule_id, shared_by, shared_with, token, message) VALUES (?, ?, ?, ?, ?)',
      [capsule.id, req.user.id, username, token, message || '']
    );
    saveDB();

    res.json({ share: { token, shared_with: username, message: message || '' } });
  } else {
    // Generate magic link (no specific user)
    const db = getDB();
    db.run(
      'INSERT INTO shared_capsules (capsule_id, shared_by, shared_with, token, message) VALUES (?, ?, ?, ?, ?)',
      [capsule.id, req.user.id, '', token, message || '']
    );
    saveDB();

    res.json({ share: { token, message: message || '' } });
  }
});

// Delete capsule
router.delete('/:id', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT id FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const db = getDB();
  db.run('DELETE FROM capsules WHERE id = ?', [req.params.id]);
  db.run('DELETE FROM shared_capsules WHERE capsule_id = ?', [req.params.id]);
  saveDB();

  res.json({ message: '胶囊已删除' });
});

// ===== Helper functions =====
function formatCapsule(c) {
  if (!c) return c;
  const now = new Date().toISOString().split('T')[0];
  return {
    ...c,
    status: getDisplayStatus(c, now),
    images: JSON.parse(c.images || '[]'),
    tags: JSON.parse(c.tags || '[]')
  };
}

function getDisplayStatus(capsule, now) {
  if (capsule.status === 'opened') return 'opened';
  return capsule.open_date <= now ? 'ready' : 'sealed';
}

module.exports = router;
