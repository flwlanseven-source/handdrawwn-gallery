import { getDatabase } from './connection.js';

export function initDatabase() {
  const db = getDatabase();

  // 用户表
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      is_admin BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 图片主表
  db.exec(`
    CREATE TABLE IF NOT EXISTS images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT,
      description TEXT,
      file_path TEXT NOT NULL,
      thumb_path TEXT NOT NULL,
      preview_path TEXT,
      album TEXT,
      work TEXT,
      character TEXT,
      city TEXT,
      gps_lat REAL,
      gps_lon REAL,
      capture_date DATE,
      is_pinned BOOLEAN DEFAULT 0,
      pinned_at DATETIME,
      ai_status TEXT DEFAULT 'pending',
      ai_error TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 标签表
  db.exec(`
    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK(type IN ('theme', 'character', 'custom', 'work', 'album')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 图片 - 标签关联表
  db.exec(`
    CREATE TABLE IF NOT EXISTS image_tags (
      image_id INTEGER REFERENCES images(id) ON DELETE CASCADE,
      tag_id INTEGER REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (image_id, tag_id)
    )
  `);

  // AI 人工校正表（强化学习反馈）
  db.exec(`
    CREATE TABLE IF NOT EXISTS corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      image_id INTEGER NOT NULL REFERENCES images(id) ON DELETE CASCADE,
      field_name TEXT NOT NULL CHECK(field_name IN ('work', 'character')),
      ai_value TEXT,
      corrected_value TEXT,
      color_histogram TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_corrections_image_id ON corrections(image_id);
  `);

  // Migration: add rotation column (0/90/180/270)
  try {
    db.exec(`ALTER TABLE images ADD COLUMN rotation INTEGER DEFAULT 0 CHECK(rotation IN (0, 90, 180, 270))`);
  } catch (e) { /* column may already exist */ }

  // Migration: add phash column for duplicate detection
  try {
    db.exec(`ALTER TABLE images ADD COLUMN phash TEXT`);
  } catch (e) { /* column may already exist */ }

  // 创建索引
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_images_user_id ON images(user_id);
    CREATE INDEX IF NOT EXISTS idx_images_is_pinned ON images(is_pinned);
    CREATE INDEX IF NOT EXISTS idx_images_created_at ON images(created_at);
    CREATE INDEX IF NOT EXISTS idx_images_ai_status ON images(ai_status);
    CREATE INDEX IF NOT EXISTS idx_image_tags_image_id ON image_tags(image_id);
    CREATE INDEX IF NOT EXISTS idx_image_tags_tag_id ON image_tags(tag_id);
  `);
}
