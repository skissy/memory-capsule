const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./server/config');
const { initDB } = require('./server/db');

const authRoutes = require('./server/routes/auth');
const capsuleRoutes = require('./server/routes/capsules');
const uploadRoutes = require('./server/routes/upload');
const galleryRoutes = require('./server/routes/gallery');
const statsRoutes = require('./server/routes/stats');
const sharedRoutes = require('./server/routes/shared');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(config.UPLOADS_DIR));
app.use(express.static(config.PUBLIC_DIR));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/capsules', capsuleRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/shared', sharedRoutes);

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(config.PUBLIC_DIR, 'index.html'));
});

// Start server
async function start() {
  await initDB();
  app.listen(config.PORT, () => {
    console.log(`记忆胶囊服务器运行在 http://localhost:${config.PORT}`);
  });
}

start().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
