// Load environment variables from .env (must run before any config is read)
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const config = require('./server/config');
const { initDB } = require('./server/db');
const { rateLimit } = require('./server/middleware/rate-limit');

const authRoutes = require('./server/routes/auth');
const capsuleRoutes = require('./server/routes/capsules');
const uploadRoutes = require('./server/routes/upload');
const galleryRoutes = require('./server/routes/gallery');
const statsRoutes = require('./server/routes/stats');
const sharedRoutes = require('./server/routes/shared');
const aiRoutes = require('./server/routes/ai');

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use('/api/', rateLimit());
app.use('/uploads', express.static(config.UPLOADS_DIR));
app.use(express.static(config.PUBLIC_DIR));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/capsules', capsuleRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/shared', sharedRoutes);
app.use('/api/ai', aiRoutes);

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(config.PUBLIC_DIR, 'index.html'));
});

// Start server
async function start() {
  await initDB();

  // Support HTTPS if cert and key are provided
  if (process.env.SSL_KEY && process.env.SSL_CERT) {
    const https = require('https');
    const options = {
      key: fs.readFileSync(process.env.SSL_KEY),
      cert: fs.readFileSync(process.env.SSL_CERT)
    };
    https.createServer(options, app).listen(config.PORT, () => {
      console.log(`记忆胶囊服务器运行在 https://localhost:${config.PORT}`);
    });
  } else {
    app.listen(config.PORT, () => {
      console.log(`记忆胶囊服务器运行在 http://localhost:${config.PORT}`);
      if (!process.env.JWT_SECRET) {
        console.warn('安全提示: 请设置 JWT_SECRET 环境变量，并考虑使用 HTTPS。');
      }
    });
  }
}

start().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
