const path = require('path');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.warn('警告: 未设置 JWT_SECRET 环境变量，请设置一个强随机密钥。使用默认密钥仅限开发环境使用。');
}

module.exports = {
  PORT: process.env.PORT || 3000,
  JWT_SECRET: JWT_SECRET || 'dev-only-memory-capsule-secret-key',
  DB_PATH: path.join(__dirname, '..', 'data', 'database.sqlite'),
  UPLOADS_DIR: path.join(__dirname, '..', 'data', 'uploads'),
  DATA_DIR: path.join(__dirname, '..', 'data'),
  PUBLIC_DIR: path.join(__dirname, '..', 'public'),
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  RATE_LIMIT_MAX: 100,
  AUTH_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  AUTH_RATE_LIMIT_MAX: 20
};
