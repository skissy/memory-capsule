const initSqlJs = require('sql.js');
const fs = require('fs');
const config = require('./config');
const migrations = require('./migrations');

let db = null;
let schemaVersion = 0;

async function initDB() {
  const SQL = await initSqlJs();

  // Ensure data directory exists
  if (!fs.existsSync(config.DATA_DIR)) {
    fs.mkdirSync(config.DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(config.UPLOADS_DIR)) {
    fs.mkdirSync(config.UPLOADS_DIR, { recursive: true });
  }

  const isNewDB = !fs.existsSync(config.DB_PATH);

  if (!isNewDB) {
    const buffer = fs.readFileSync(config.DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  // Create version tracking table
  db.run(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY
    )
  `);

  // Read current version
  const versionRow = queryOne('SELECT version FROM schema_version ORDER BY version DESC LIMIT 1');
  schemaVersion = versionRow ? versionRow.version : 0;

  if (isNewDB) {
    // Fresh database: create tables with full schema (all columns included)
    createFullSchema();
    schemaVersion = migrations.length;
    db.run('DELETE FROM schema_version');
    db.run('INSERT INTO schema_version (version) VALUES (?)', [schemaVersion]);
    saveDB();
  } else {
    // Existing database: run pending migrations
    runMigrations();
  }

  return db;
}

function createFullSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      avatar TEXT DEFAULT '',
      reset_token TEXT DEFAULT '',
      reset_expires DATETIME DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      emotion TEXT DEFAULT '✨',
      open_date TEXT NOT NULL,
      status TEXT DEFAULT 'sealed',
      images TEXT DEFAULT '[]',
      tags TEXT DEFAULT '[]',
      voice_url TEXT DEFAULT '',
      is_public INTEGER DEFAULT 0,
      unlock_type TEXT DEFAULT 'date',
      unlock_password TEXT DEFAULT '',
      unlock_question TEXT DEFAULT '',
      unlock_answer TEXT DEFAULT '',
      ai_visual TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS shared_capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      capsule_id INTEGER NOT NULL,
      shared_by INTEGER NOT NULL,
      shared_with TEXT NOT NULL,
      token TEXT DEFAULT '',
      message TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (capsule_id) REFERENCES capsules(id),
      FOREIGN KEY (shared_by) REFERENCES users(id)
    )
  `);
}

function runMigrations() {
  const pending = migrations.filter(m => m.version > schemaVersion);

  if (pending.length === 0) return;

  console.log(`运行 ${pending.length} 个数据库迁移 (版本 ${schemaVersion} → ${migrations[migrations.length - 1].version})...`);

  for (const migration of pending) {
    console.log(`  迁移 v${migration.version}: ${migration.description}`);
    try {
      const statements = Array.isArray(migration.sql) ? migration.sql : [migration.sql];
      for (const sql of statements) {
        db.run(sql);
      }
      db.run('INSERT INTO schema_version (version) VALUES (?)', [migration.version]);
      schemaVersion = migration.version;
    } catch (err) {
      // If column already exists, skip silently
      if (err.message && err.message.includes('duplicate column')) {
        console.log(`  (列已存在，跳过)`);
        db.run('INSERT INTO schema_version (version) VALUES (?)', [migration.version]);
        schemaVersion = migration.version;
      } else {
        console.error(`  迁移 v${migration.version} 失败:`, err.message);
        throw err;
      }
    }
  }

  saveDB();
  console.log('数据库迁移完成');
}

function saveDB() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(config.DB_PATH, buffer);

  // Create backup
  try {
    const backupPath = config.DB_PATH + '.backup';
    fs.copyFileSync(config.DB_PATH, backupPath);
  } catch (err) {
    console.error('数据库备份失败:', err.message);
  }
}

function getDB() {
  return db;
}

// Helper: run query and return all results
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const results = [];
  while (stmt.step()) results.push(stmt.getAsObject());
  stmt.free();
  return results;
}

// Helper: run query and return first result
function queryOne(sql, params = []) {
  const results = queryAll(sql, params);
  return results[0] || null;
}

// Transaction helper
function runTransaction(fn) {
  db.run('BEGIN TRANSACTION');
  try {
    fn();
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

module.exports = {
  initDB,
  saveDB,
  getDB,
  queryAll,
  queryOne,
  runTransaction
};
