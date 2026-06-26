const express = require('express');
const multer = require('multer');
const path = require('path');
const config = require('../config');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// File upload config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|mp3|wav|mp4|mov/;
    const ext = path.extname(file.originalname).toLowerCase().slice(1);
    const mimePart = file.mimetype.split('/')[1] || '';
    const extOk = allowed.test(ext);
    const mimeOk = allowed.test(mimePart);
    cb(null, extOk && mimeOk);
  }
});

// Upload image
router.post('/', authMiddleware, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请选择文件' });
  }
  const url = `/uploads/${req.file.filename}`;
  res.json({ url, filename: req.file.filename });
});

module.exports = router;
