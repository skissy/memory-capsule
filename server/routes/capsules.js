const express = require('express');
const { queryAll, queryOne, saveDB, getDB } = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Create capsule
router.post('/', authMiddleware, (req, res) => {
  try {
    const { title, content, emotion, open_date, images } = req.body;

    if (!title || !content || !open_date) {
      return res.status(400).json({ error: '请填写标题、内容和开启日期' });
    }

    const imagesJson = JSON.stringify(images || []);
    const db = getDB();
    db.run(
      'INSERT INTO capsules (user_id, title, content, emotion, open_date, images) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, title, content, emotion || '✨', open_date, imagesJson]
    );
    saveDB();

    const capsule = queryOne('SELECT * FROM capsules WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
    res.json({ capsule });
  } catch (err) {
    res.status(500).json({ error: '创建胶囊失败' });
  }
});

// Get user's capsules
router.get('/', authMiddleware, (req, res) => {
  const capsules = queryAll(
    'SELECT * FROM capsules WHERE user_id = ? ORDER BY created_at DESC',
    [req.user.id]
  );
  const now = new Date().toISOString().split('T')[0];
  const result = capsules.map(c => ({
    ...c,
    status: c.open_date <= now ? 'ready' : 'sealed',
    images: JSON.parse(c.images || '[]')
  }));
  res.json({ capsules: result });
});

// Get single capsule
router.get('/:id', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const now = new Date().toISOString().split('T')[0];
  const canOpen = capsule.open_date <= now;

  res.json({
    capsule: {
      ...capsule,
      status: canOpen ? 'ready' : 'sealed',
      canOpen,
      images: JSON.parse(capsule.images || '[]')
    }
  });
});

// Open capsule
router.post('/:id/open', authMiddleware, (req, res) => {
  const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!capsule) {
    return res.status(404).json({ error: '胶囊不存在' });
  }

  const now = new Date().toISOString().split('T')[0];
  if (capsule.open_date > now) {
    return res.status(403).json({ error: '胶囊尚未到开启日期', openDate: capsule.open_date });
  }

  const db = getDB();
  db.run("UPDATE capsules SET status = 'opened' WHERE id = ?", [capsule.id]);
  saveDB();

  res.json({
    capsule: {
      ...capsule,
      status: 'opened',
      images: JSON.parse(capsule.images || '[]')
    }
  });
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

module.exports = router;
