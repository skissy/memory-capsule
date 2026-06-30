const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { queryAll, queryOne, saveDB, getDB, runTransaction } = require('../db');
const config = require('../config');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// Create capsule
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, content, emotion, open_date, images, tags, voice_url, unlock_type, unlock_password, unlock_question, unlock_answer, ai_visual } = req.body;

    if (!title || !content || !open_date) {
      return res.status(400).json({ error: '请填写标题、内容和开启日期' });
    }
    if (title.length > 200) {
      return res.status(400).json({ error: '标题不能超过200个字符' });
    }
    if (content.length > 10000) {
      return res.status(400).json({ error: '内容不能超过10000个字符' });
    }

    // Hash unlock password and answer
    const hashedPassword = unlock_password ? await bcrypt.hash(unlock_password, 10) : '';
    const hashedAnswer = unlock_answer ? await bcrypt.hash(unlock_answer.trim().toLowerCase(), 10) : '';

    const imagesJson = JSON.stringify(images || []);
    const tagsJson = JSON.stringify(tags || []);
    const aiVisualJson = ai_visual || '';
    const db = getDB();

    db.run(
      `INSERT INTO capsules (user_id, title, content, emotion, open_date, images, tags, voice_url, unlock_type, unlock_password, unlock_question, unlock_answer, ai_visual)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, title, content, emotion || '✨', open_date, imagesJson, tagsJson, voice_url || '', unlock_type || 'date', hashedPassword, unlock_question || '', hashedAnswer, aiVisualJson]
    );
    saveDB();

    const capsule = queryOne('SELECT * FROM capsules WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
    res.json({ capsule: formatCapsule(capsule) });
  } catch (err) {
    console.error('Create capsule error:', err);
    res.status(500).json({ error: '创建胶囊失败' });
  }
});

// Get capsule status counts (for dashboard stats)
router.get('/stats', authMiddleware, (req, res) => {
  try {
    const now = new Date().toISOString().split('T')[0];
    const total = queryOne('SELECT COUNT(*) as count FROM capsules WHERE user_id = ?', [req.user.id]);
    const sealed = queryOne('SELECT COUNT(*) as count FROM capsules WHERE user_id = ? AND open_date > ?', [req.user.id, now]);
    const ready = queryOne("SELECT COUNT(*) as count FROM capsules WHERE user_id = ? AND open_date <= ? AND status != 'opened'", [req.user.id, now]);
    const opened = queryOne("SELECT COUNT(*) as count FROM capsules WHERE user_id = ? AND status = 'opened'", [req.user.id]);
    res.json({
      total: total?.count || 0,
      sealed: sealed?.count || 0,
      ready: ready?.count || 0,
      opened: opened?.count || 0
    });
  } catch (err) {
    console.error('Capsule stats error:', err);
    res.status(500).json({ error: '获取统计失败' });
  }
});

// Get user's capsules (with search, filter, pagination)
router.get('/', authMiddleware, (req, res) => {
  try {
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
  } catch (err) {
    console.error('Get capsules error:', err);
    res.status(500).json({ error: '获取胶囊列表失败' });
  }
});

// Get single capsule
router.get('/:id', authMiddleware, (req, res) => {
  try {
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
      tags: JSON.parse(capsule.tags || '[]'),
      // Never expose hashed passwords/answers
      unlock_password: capsule.unlock_password ? '••••••' : '',
      unlock_answer: capsule.unlock_answer ? '••••••' : ''
    };

    res.json({ capsule: formatted });
  } catch (err) {
    console.error('Get capsule error:', err);
    res.status(500).json({ error: '获取胶囊失败' });
  }
});

// Update capsule (only if sealed)
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!capsule) {
      return res.status(404).json({ error: '胶囊不存在' });
    }

    const now = new Date().toISOString().split('T')[0];
    if (capsule.open_date <= now) {
      return res.status(403).json({ error: '已到开启日期或已开启的胶囊不能编辑' });
    }

    const { title, content, emotion, open_date, images, tags, voice_url, unlock_type, unlock_password, unlock_question, unlock_answer, ai_visual } = req.body;

    if (!title || !content || !open_date) {
      return res.status(400).json({ error: '请填写标题、内容和开启日期' });
    }
    if (title.length > 200) {
      return res.status(400).json({ error: '标题不能超过200个字符' });
    }
    if (content.length > 10000) {
      return res.status(400).json({ error: '内容不能超过10000个字符' });
    }

    // Hash unlock fields - preserve existing hash if empty
    let hashedPassword = capsule.unlock_password;
    if (unlock_password) {
      hashedPassword = await bcrypt.hash(unlock_password, 10);
    }
    let hashedAnswer = capsule.unlock_answer;
    if (unlock_answer) {
      hashedAnswer = await bcrypt.hash(unlock_answer.trim().toLowerCase(), 10);
    }

    const db = getDB();
    db.run(
      `UPDATE capsules SET title = ?, content = ?, emotion = ?, open_date = ?, images = ?, tags = ?, voice_url = ?, unlock_type = ?, unlock_password = ?, unlock_question = ?, unlock_answer = ?, ai_visual = ? WHERE id = ?`,
      [title, content, emotion || '✨', open_date, JSON.stringify(images || []), JSON.stringify(tags || []), voice_url || '', unlock_type || 'date', hashedPassword, unlock_question || '', hashedAnswer, ai_visual || '', capsule.id]
    );
    saveDB();

    const updated = queryOne('SELECT * FROM capsules WHERE id = ?', [capsule.id]);
    res.json({ capsule: formatCapsule(updated) });
  } catch (err) {
    console.error('Update capsule error:', err);
    res.status(500).json({ error: '更新胶囊失败' });
  }
});

// Toggle public status
router.put('/:id/public', authMiddleware, (req, res) => {
  try {
    const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!capsule) {
      return res.status(404).json({ error: '胶囊不存在' });
    }

    const { is_public } = req.body;
    const db = getDB();
    db.run('UPDATE capsules SET is_public = ? WHERE id = ?', [is_public ? 1 : 0, capsule.id]);
    saveDB();

    res.json({ message: is_public ? '已公开' : '已取消公开' });
  } catch (err) {
    console.error('Toggle public error:', err);
    res.status(500).json({ error: '操作失败' });
  }
});

// Verify unlock condition and open capsule
router.post('/:id/unlock', authMiddleware, async (req, res) => {
  try {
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
      if (!password || !capsule.unlock_password) {
        return res.status(403).json({ error: '密码错误' });
      }
      const valid = await bcrypt.compare(password, capsule.unlock_password);
      if (!valid) {
        return res.status(403).json({ error: '密码错误' });
      }
    } else if (capsule.unlock_type === 'question') {
      const { answer } = req.body;
      if (!answer || !capsule.unlock_answer) {
        return res.status(403).json({ error: '答案不正确' });
      }
      const valid = await bcrypt.compare(answer.trim().toLowerCase(), capsule.unlock_answer);
      if (!valid) {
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
  } catch (err) {
    console.error('Unlock capsule error:', err);
    res.status(500).json({ error: '解锁失败' });
  }
});

// Open capsule (simple - for date-only unlock)
router.post('/:id/open', authMiddleware, (req, res) => {
  try {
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
  } catch (err) {
    console.error('Open capsule error:', err);
    res.status(500).json({ error: '开启失败' });
  }
});

// Share capsule - create share link
router.post('/:id/share', authMiddleware, (req, res) => {
  try {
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
  } catch (err) {
    console.error('Share capsule error:', err);
    res.status(500).json({ error: '分享失败' });
  }
});

// Delete capsule
router.delete('/:id', authMiddleware, (req, res) => {
  try {
    const capsule = queryOne('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!capsule) {
      return res.status(404).json({ error: '胶囊不存在' });
    }

    // Delete associated files from disk
    const filesToDelete = [];
    try {
      const images = JSON.parse(capsule.images || '[]');
      images.forEach(img => {
        if (img && img.startsWith('/uploads/')) {
          filesToDelete.push(path.join(config.UPLOADS_DIR, path.basename(img)));
        }
      });
    } catch (e) { /* ignore parse errors */ }

    if (capsule.voice_url && capsule.voice_url.startsWith('/uploads/')) {
      filesToDelete.push(path.join(config.UPLOADS_DIR, path.basename(capsule.voice_url)));
    }

    // Use transaction for DB operations
    runTransaction(() => {
      const db = getDB();
      db.run('DELETE FROM capsules WHERE id = ?', [req.params.id]);
      db.run('DELETE FROM shared_capsules WHERE capsule_id = ?', [req.params.id]);
    });
    saveDB();

    // Delete files from disk (after DB transaction succeeds)
    for (const filePath of filesToDelete) {
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (e) {
        console.error('删除文件失败:', filePath, e.message);
      }
    }

    res.json({ message: '胶囊已删除' });
  } catch (err) {
    console.error('Delete capsule error:', err);
    res.status(500).json({ error: '删除失败' });
  }
});

// ===== Helper functions =====
function formatCapsule(c) {
  if (!c) return c;
  const now = new Date().toISOString().split('T')[0];
  return {
    ...c,
    status: getDisplayStatus(c, now),
    images: JSON.parse(c.images || '[]'),
    tags: JSON.parse(c.tags || '[]'),
    // Never expose hashed passwords/answers
    unlock_password: c.unlock_password ? '••••••' : '',
    unlock_answer: c.unlock_answer ? '••••••' : ''
  };
}

function getDisplayStatus(capsule, now) {
  if (capsule.status === 'opened') return 'opened';
  return capsule.open_date <= now ? 'ready' : 'sealed';
}

module.exports = router;
