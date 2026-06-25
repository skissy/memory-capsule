const path = require('path');

module.exports = {
  PORT: process.env.PORT || 3000,
  JWT_SECRET: process.env.JWT_SECRET || 'memory-capsule-secret-key-2026',
  DB_PATH: path.join(__dirname, '..', 'data', 'database.sqlite'),
  UPLOADS_DIR: path.join(__dirname, '..', 'data', 'uploads'),
  DATA_DIR: path.join(__dirname, '..', 'data'),
  PUBLIC_DIR: path.join(__dirname, '..', 'public')
};
