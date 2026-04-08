import bcrypt from 'bcryptjs';
import { getDatabase } from '../database/connection.js';

export class UserService {
  static async createUser(username, password) {
    const db = getDatabase();

    // 检查用户名是否已存在
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
      throw new Error('Username already exists');
    }

    // 判断是否是第一个注册用户（自动成为管理员）
    const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
    const isAdmin = userCount === 0;

    // 密码加密
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);

    const stmt = db.prepare('INSERT INTO users (username, password_hash, is_admin) VALUES (?, ?, ?)');
    const result = stmt.run(username, passwordHash, isAdmin ? 1 : 0);

    return { id: result.lastInsertRowid, username, isAdmin };
  }

  static async validateUser(username, password) {
    const db = getDatabase();
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

    if (!user) {
      return null;
    }

    const isValid = bcrypt.compareSync(password, user.password_hash);
    if (!isValid) {
      return null;
    }

    return { id: user.id, username: user.username, isAdmin: !!user.is_admin };
  }

  static getUserById(userId) {
    const db = getDatabase();
    const user = db.prepare('SELECT id, username, is_admin AS isAdmin FROM users WHERE id = ?').get(userId);
    return user ? { ...user, isAdmin: !!user.isAdmin } : null;
  }
}
