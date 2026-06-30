const path = require('path');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.warn('警告: 未设置 JWT_SECRET 环境变量，请设置一个强随机密钥。使用默认密钥仅限开发环境使用。');
}

// LLM (SiliconFlow / OpenAI-compatible) configuration
const LLM_API_KEY = process.env.LLM_API_KEY;
if (!LLM_API_KEY) {
  console.warn('警告: 未设置 LLM_API_KEY 环境变量，AI 视觉化功能将不可用。请在 .env 中配置。');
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
  AUTH_RATE_LIMIT_MAX: 20,
  // LLM settings
  LLM_BASE_URL: process.env.LLM_BASE_URL || 'https://api.siliconflow.cn/v1',
  LLM_API_KEY: LLM_API_KEY || '',
  LLM_MODEL_NAME: process.env.LLM_MODEL_NAME || 'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B'
};
