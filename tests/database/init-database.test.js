/**
 * 数据库初始化测试
 * 测试数据库 schema 创建和连接
 */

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

  describe('Tables Creation', () => {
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

    it('should create image_tags junction table', () => {
      const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='image_tags'").get();
      assert.ok(table, 'image_tags table should exist');
    });
  });

  describe('Users Table Schema', () => {
    it('should have id column', () => {
      const columns = db.prepare('PRAGMA table_info(users)').all();
      const columnNames = columns.map(c => c.name);
      assert.ok(columnNames.includes('id'), 'users table should have id column');
    });

    it('should have username column', () => {
      const columns = db.prepare('PRAGMA table_info(users)').all();
      const columnNames = columns.map(c => c.name);
      assert.ok(columnNames.includes('username'), 'users table should have username column');
    });

    it('should have password_hash column', () => {
      const columns = db.prepare('PRAGMA table_info(users)').all();
      const columnNames = columns.map(c => c.name);
      assert.ok(columnNames.includes('password_hash'), 'users table should have password_hash column');
    });

    it('should have is_admin column', () => {
      const columns = db.prepare('PRAGMA table_info(users)').all();
      const columnNames = columns.map(c => c.name);
      assert.ok(columnNames.includes('is_admin'), 'users table should have is_admin column');
    });

    it('should have created_at column', () => {
      const columns = db.prepare('PRAGMA table_info(users)').all();
      const columnNames = columns.map(c => c.name);
      assert.ok(columnNames.includes('created_at'), 'users table should have created_at column');
    });
  });

  describe('Images Table Schema', () => {
    it('should have required columns', () => {
      const columns = db.prepare('PRAGMA table_info(images)').all();
      const columnNames = columns.map(c => c.name);

      const requiredColumns = [
        'id', 'user_id', 'title', 'file_path', 'thumb_path',
        'is_pinned', 'ai_status', 'created_at'
      ];

      requiredColumns.forEach(col => {
        assert.ok(columnNames.includes(col), `images table should have column: ${col}`);
      });
    });

    it('should have AI related columns', () => {
      const columns = db.prepare('PRAGMA table_info(images)').all();
      const columnNames = columns.map(c => c.name);

      assert.ok(columnNames.includes('ai_status'), 'images table should have ai_status column');
      assert.ok(columnNames.includes('ai_error'), 'images table should have ai_error column');
    });

    it('should have metadata columns', () => {
      const columns = db.prepare('PRAGMA table_info(images)').all();
      const columnNames = columns.map(c => c.name);

      assert.ok(columnNames.includes('work'), 'images table should have work column');
      assert.ok(columnNames.includes('character'), 'images table should have character column');
      assert.ok(columnNames.includes('city'), 'images table should have city column');
      assert.ok(columnNames.includes('capture_date'), 'images table should have capture_date column');
    });
  });

  describe('Tags Table Schema', () => {
    it('should have id, name, type columns', () => {
      const columns = db.prepare('PRAGMA table_info(tags)').all();
      const columnNames = columns.map(c => c.name);

      assert.ok(columnNames.includes('id'), 'tags table should have id column');
      assert.ok(columnNames.includes('name'), 'tags table should have name column');
      assert.ok(columnNames.includes('type'), 'tags table should have type column');
    });

    it('should have unique constraint on name', () => {
      const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='tags'").all();
      const indexNames = indexes.map(i => i.name);
      assert.ok(indexNames.some(name => name.includes('sqlite_autoindex')), 'tags table should have unique index on name');
    });
  });

  describe('Indexes', () => {
    it('should have index on images.user_id', () => {
      const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='images'").all();
      const indexNames = indexes.map(i => i.name);
      assert.ok(indexNames.some(name => name.includes('idx_images_user_id')), 'images table should have index on user_id');
    });

    it('should have index on images.is_pinned', () => {
      const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='images'").all();
      const indexNames = indexes.map(i => i.name);
      assert.ok(indexNames.some(name => name.includes('idx_images_is_pinned')), 'images table should have index on is_pinned');
    });

    it('should have index on images.created_at', () => {
      const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='images'").all();
      const indexNames = indexes.map(i => i.name);
      assert.ok(indexNames.some(name => name.includes('idx_images_created_at')), 'images table should have index on created_at');
    });

    it('should have index on images.ai_status', () => {
      const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='images'").all();
      const indexNames = indexes.map(i => i.name);
      assert.ok(indexNames.some(name => name.includes('idx_images_ai_status')), 'images table should have index on ai_status');
    });
  });
});
