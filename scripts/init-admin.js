#!/usr/bin/env node
/**
 * 初始化 admin 账号 (admin / jayandjeff)
 * 如果 admin 已存在则跳过
 */

import bcrypt from 'bcryptjs';
import { getDatabase } from '../src/database/connection.js';

const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'jayandjeff';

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
console.log('Password: jayandjeff');
db.close();
