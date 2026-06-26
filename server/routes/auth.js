const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { queryOne, saveDB, getDB } = require('../db');
const authMiddleware = require('../middleware/auth');
const { authRateLimit } = require('../middleware/rate-limit');

const router = express.Router();

// Register
router.post('/register', authRateLimit, async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: '请填写所有必填字段' });
    }
    if (username.length > 50) {
      return res.status(400).json({ error: '用户名不能超过50个字符' });
    }
    if (email.length > 100) {
      return res.status(400).json({ error: '邮箱不能超过100个字符' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: '密码至少6位' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: '密码不能超过128个字符' });
    }

    const existing = queryOne('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
    if (existing) {
      return res.status(400).json({ error: '用户名或邮箱已存在' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const db = getDB();
    db.run('INSERT INTO users (username, email, password) VALUES (?, ?, ?)', [username, email, hashedPassword]);
    saveDB();

    const user = queryOne('SELECT id, username, email, avatar FROM users WHERE username = ?', [username]);
    const token = jwt.sign({ id: user.id, username: user.username }, config.JWT_SECRET, { expiresIn: '7d' });

    res.json({ token, user: { id: user.id, username: user.username, email: user.email, avatar: user.avatar || '' } });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: '注册失败，请稍后重试' });
  }
});

// Login
router.post('/login', authRateLimit, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: '请填写邮箱和密码' });
    }

    const user = queryOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(400).json({ error: '邮箱或密码错误' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(400).json({ error: '邮箱或密码错误' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, config.JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username, email: user.email, avatar: user.avatar || '' } });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: '登录失败，请稍后重试' });
  }
});

// Get current user
router.get('/me', authMiddleware, (req, res) => {
  try {
    const user = queryOne('SELECT id, username, email, avatar, created_at FROM users WHERE id = ?', [req.user.id]);
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }
    res.json({ user: { ...user, avatar: user.avatar || '' } });
  } catch (err) {
    console.error('Get user error:', err);
    res.status(500).json({ error: '获取用户信息失败' });
  }
});

// Update avatar
router.put('/avatar', authMiddleware, (req, res) => {
  try {
    const { avatar } = req.body;
    if (!avatar) {
      return res.status(400).json({ error: '请提供头像URL' });
    }
    if (avatar.length > 500) {
      return res.status(400).json({ error: '头像URL过长' });
    }

    const db = getDB();
    db.run('UPDATE users SET avatar = ? WHERE id = ?', [avatar, req.user.id]);
    saveDB();

    res.json({ message: '头像已更新', avatar });
  } catch (err) {
    console.error('Update avatar error:', err);
    res.status(500).json({ error: '更新头像失败' });
  }
});

// Forgot password - generate reset code (MVP: display code directly)
router.post('/forgot-password', authRateLimit, (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: '请提供邮箱' });
    }

    const user = queryOne('SELECT id FROM users WHERE email = ?', [email]);
    if (!user) {
      // Don't reveal if email exists - just return success
      return res.json({ message: '如果邮箱存在，重置验证码已生成' });
    }

    // Generate 6-digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes

    const db = getDB();
    db.run('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?', [code, expires, user.id]);
    saveDB();

    // In MVP, log the code to server console instead of returning to client
    console.log(`[密码重置] 邮箱: ${email}, 验证码: ${code}`);
    res.json({ message: '重置验证码已生成，请查看服务器日志' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: '生成重置验证码失败' });
  }
});

// Reset password with code
router.post('/reset-password', authRateLimit, async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    if (!email || !code || !newPassword) {
      return res.status(400).json({ error: '请填写所有字段' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: '密码至少6位' });
    }
    if (newPassword.length > 128) {
      return res.status(400).json({ error: '密码不能超过128个字符' });
    }

    const user = queryOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(400).json({ error: '邮箱不存在' });
    }

    if (!user.reset_token || user.reset_token !== code) {
      return res.status(400).json({ error: '验证码错误' });
    }

    if (user.reset_expires && new Date(user.reset_expires) < new Date()) {
      return res.status(400).json({ error: '验证码已过期' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    const db = getDB();
    db.run('UPDATE users SET password = ?, reset_token = ?, reset_expires = NULL WHERE id = ?', [hashedPassword, '', user.id]);
    saveDB();

    res.json({ message: '密码已重置成功' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: '重置失败，请稍后重试' });
  }
});

module.exports = router;
