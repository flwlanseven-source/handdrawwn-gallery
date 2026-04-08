import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { authMiddleware, adminMiddleware } from '../../src/middleware/auth.middleware.js';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { UserService } from '../../src/services/user.service.js';

describe('Auth Middleware', () => {
  let app;
  let token;
  let adminToken;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();

    // 清理数据库，确保当前测试的用户是第一个
    const db = getDatabase();
    db.exec('DELETE FROM users');

    // 创建管理员用户（第一个注册的用户自动成为管理员）
    const adminUser = await UserService.createUser('testadmin', 'adminpass123');
    adminToken = jwt.sign({ userId: adminUser.id, username: 'testadmin' }, process.env.JWT_SECRET);

    // 创建普通用户
    await UserService.createUser('regularuser', 'password123');
    const regularUser = await UserService.validateUser('regularuser', 'password123');
    token = jwt.sign({ userId: regularUser.id, username: 'regularuser' }, process.env.JWT_SECRET);

    app = express();
    app.use(express.json());
    app.get('/protected', authMiddleware, (req, res) => res.json({ user: req.user }));
    app.get('/admin-only', authMiddleware, adminMiddleware, (req, res) => res.json({ admin: true }));
  });

  after(() => {
    closeDatabase();
  });

  it('should reject request without token', async () => {
    const res = await request(app).get('/protected');
    assert.strictEqual(res.status, 401);
  });

  it('should accept request with valid token', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.user);
  });

  it('should reject non-admin user from admin route', async () => {
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${token}`);
    assert.strictEqual(res.status, 403);
  });

  it('should allow admin user to admin route', async () => {
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.admin, true);
  });
});
