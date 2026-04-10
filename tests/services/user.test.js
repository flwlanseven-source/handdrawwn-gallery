/**
 * 用户服务测试
 * 测试 UserService 的各项功能
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { UserService } from '../../src/services/user.service.js';

describe('UserService', () => {
  let db;

  before(() => {
    process.env.NODE_ENV = 'test';
    initDatabase();
    db = getDatabase();
    // 清理用户数据
    db.exec('DELETE FROM users');
  });

  after(() => {
    closeDatabase();
  });

  describe('createUser', () => {
    it('should create a new user', async () => {
      const user = await UserService.createUser('testuser1', 'password123');

      assert.ok(user.id);
      assert.strictEqual(user.username, 'testuser1');
    });

    it('should make first user an admin', async () => {
      // 清理后第一个用户应该是管理员
      db.exec('DELETE FROM users');

      const user = await UserService.createUser('firstuser', 'password123');

      assert.strictEqual(user.isAdmin, true);
    });

    it('should not make second user an admin', async () => {
      const user = await UserService.createUser('seconduser', 'password123');

      assert.strictEqual(user.isAdmin, false);
    });

    it('should reject duplicate username', async () => {
      await UserService.createUser('duplicateuser', 'password123');

      await assert.rejects(
        async () => await UserService.createUser('duplicateuser', 'anotherpass'),
        /Username already exists/
      );
    });

    it('should hash password', async () => {
      db.exec('DELETE FROM users');
      await UserService.createUser('passwordtest', 'secretpassword');

      const row = db.prepare('SELECT password_hash FROM users WHERE username = ?').get('passwordtest');
      assert.ok(row.password_hash);
      assert.notStrictEqual(row.password_hash, 'secretpassword');
      assert.ok(row.password_hash.startsWith('$2')); // bcrypt 格式
    });
  });

  describe('validateUser', () => {
    before(() => {
      db.exec('DELETE FROM users');
    });

    it('should validate correct credentials', async () => {
      await UserService.createUser('validatetest', 'testpass123');

      const user = await UserService.validateUser('validatetest', 'testpass123');

      assert.ok(user);
      assert.strictEqual(user.username, 'validatetest');
    });

    it('should reject wrong password', async () => {
      await UserService.createUser('wrongpasstest', 'correctpass');

      const user = await UserService.validateUser('wrongpasstest', 'wrongpass');

      assert.strictEqual(user, null);
    });

    it('should reject non-existent user', async () => {
      const user = await UserService.validateUser('nonexistent', 'anypassword');

      assert.strictEqual(user, null);
    });

    it('should be case sensitive for username', async () => {
      await UserService.createUser('CaseSensitive', 'password123');

      const user1 = await UserService.validateUser('CaseSensitive', 'password123');
      const user2 = await UserService.validateUser('casesensitive', 'password123');

      assert.ok(user1);
      assert.strictEqual(user2, null);
    });
  });

  describe('getUserById', () => {
    it('should get user by id', async () => {
      db.exec('DELETE FROM users');
      const created = await UserService.createUser('getbyidtest', 'password123');

      const user = UserService.getUserById(created.id);

      assert.ok(user);
      assert.strictEqual(user.id, created.id);
      assert.strictEqual(user.username, 'getbyidtest');
    });

    it('should return undefined for non-existent id', async () => {
      const user = UserService.getUserById(99999);

      assert.strictEqual(user, null);
    });

    it('should not return password hash', async () => {
      db.exec('DELETE FROM users');
      const created = await UserService.createUser('passwordhidden', 'password123');

      const user = UserService.getUserById(created.id);

      assert.ok(user);
      assert.strictEqual(user.password_hash, undefined);
    });
  });
});
