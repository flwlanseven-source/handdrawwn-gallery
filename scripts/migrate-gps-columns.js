#!/usr/bin/env node
/**
 * 数据库迁移脚本：添加 GPS 坐标字段
 * 用法：node scripts/migrate-gps-columns.js
 */

import { getDatabase } from '../src/database/connection.js';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function migrate() {
  const db = getDatabase();
  const dbPath = join(__dirname, '../data/gallery.db');
  console.log(`Migrating database: ${dbPath}`);

  try {
    // 检查字段是否已存在
    const tableInfo = db.prepare('PRAGMA table_info(images)').all();
    const columnNames = tableInfo.map(col => col.name);

    if (!columnNames.includes('gps_lat')) {
      console.log('Adding gps_lat column...');
      db.exec('ALTER TABLE images ADD COLUMN gps_lat REAL');
      console.log('✓ gps_lat column added');
    } else {
      console.log('✓ gps_lat column already exists');
    }

    if (!columnNames.includes('gps_lon')) {
      console.log('Adding gps_lon column...');
      db.exec('ALTER TABLE images ADD COLUMN gps_lon REAL');
      console.log('✓ gps_lon column added');
    } else {
      console.log('✓ gps_lon column already exists');
    }

    // 创建索引
    console.log('Creating indexes...');
    db.exec('CREATE INDEX IF NOT EXISTS idx_images_gps ON images(gps_lat, gps_lon)');
    console.log('✓ Indexes created');

    console.log('\nMigration completed successfully!');
    return true;
  } catch (error) {
    console.error('Migration failed:', error.message);
    return false;
  } finally {
    db.close();
  }
}

// 执行迁移
const success = migrate();
process.exit(success ? 0 : 1);
