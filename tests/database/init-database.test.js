import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { initDatabase } from '../../src/database/init-database.js';

describe('Database Initialization', () => {
  let db;

  before(() => {
    process.env.NODE_ENV = 'test';
    initDatabase();
    db = getDatabase();
  });

  after(() => {
    closeDatabase();
  });

  it('should create users table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
    assert.ok(table, 'users table should exist');
  });

  it('should create images table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='images'").get();
    assert.ok(table, 'images table should exist');
  });

  it('should create tags table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tags'").get();
    assert.ok(table, 'tags table should exist');
  });

  it('should create image_tags table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='image_tags'").get();
    assert.ok(table, 'image_tags table should exist');
  });

  it('should have correct columns in images table', () => {
    const columns = db.prepare('PRAGMA table_info(images)').all();
    const columnNames = columns.map(c => c.name);
    const requiredColumns = ['id', 'user_id', 'title', 'file_path', 'thumb_path', 'is_pinned', 'ai_status', 'created_at'];
    requiredColumns.forEach(col => {
      assert.ok(columnNames.includes(col), `images table should have column: ${col}`);
    });
  });
});
