/**
 * Database Migration System
 * Versioned migrations for schema evolution
 * Each migration: { version, description, sql: string | string[] }
 */

const migrations = [
  {
    version: 1,
    description: 'Add tags column to capsules',
    sql: "ALTER TABLE capsules ADD COLUMN tags TEXT DEFAULT '[]'"
  },
  {
    version: 2,
    description: 'Add voice_url column to capsules',
    sql: "ALTER TABLE capsules ADD COLUMN voice_url TEXT DEFAULT ''"
  },
  {
    version: 3,
    description: 'Add is_public column to capsules',
    sql: "ALTER TABLE capsules ADD COLUMN is_public INTEGER DEFAULT 0"
  },
  {
    version: 4,
    description: 'Add unlock fields to capsules',
    sql: [
      "ALTER TABLE capsules ADD COLUMN unlock_type TEXT DEFAULT 'date'",
      "ALTER TABLE capsules ADD COLUMN unlock_password TEXT DEFAULT ''",
      "ALTER TABLE capsules ADD COLUMN unlock_question TEXT DEFAULT ''",
      "ALTER TABLE capsules ADD COLUMN unlock_answer TEXT DEFAULT ''"
    ]
  },
  {
    version: 5,
    description: 'Add share fields to shared_capsules',
    sql: [
      "ALTER TABLE shared_capsules ADD COLUMN token TEXT DEFAULT ''",
      "ALTER TABLE shared_capsules ADD COLUMN message TEXT DEFAULT ''"
    ]
  },
  {
    version: 6,
    description: 'Add reset fields to users',
    sql: [
      "ALTER TABLE users ADD COLUMN reset_token TEXT DEFAULT ''",
      "ALTER TABLE users ADD COLUMN reset_expires DATETIME DEFAULT NULL"
    ]
  },
  {
    version: 7,
    description: 'Add ai_visual column to capsules (AI-generated gradient + theme word)',
    sql: "ALTER TABLE capsules ADD COLUMN ai_visual TEXT DEFAULT ''"
  }
];

module.exports = migrations;
