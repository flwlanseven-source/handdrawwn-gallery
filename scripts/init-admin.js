#!/usr/bin/env node
/**
 * 初始化 admin 账号
 * 通过 ADMIN_PASSWORD 环境变量设置密码（默认: admin）
 */

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { getDatabase } from '../src/database/connection.js';

const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';

const db = getDatabase();

// 检查是否已存在
const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(ADMIN_USERNAME);
if (existing) {
  console.log('✓ Admin user already exists, updating password...');
  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(ADMIN_PASSWORD, salt);
  db.prepare('UPDATE users SET password_hash = ?, is_admin = 1 WHERE username = ?').run(passwordHash, ADMIN_USERNAME);
  console.log('✓ Admin password updated');
} else {
  const salt = bcrypt.genSaltSync(10);
  const passwordHash = bcrypt.hashSync(ADMIN_PASSWORD, salt);
  db.prepare('INSERT INTO users (username, password_hash, is_admin) VALUES (?, ?, 1)').run(ADMIN_USERNAME, passwordHash);
  console.log('✓ Admin user created');
}

console.log(`Admin: ${ADMIN_USERNAME}`);
console.log('Default password: admin (change via ADMIN_PASSWORD env var)');
db.close();
