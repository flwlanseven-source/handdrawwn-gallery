/**
 * 认证中间件测试
 * 测试 JWT 认证和管理员权限
 */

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
  let expiredToken;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();

    // 清理数据库
    const db = getDatabase();
    db.exec('DELETE FROM users');

    // 创建管理员用户（第一个注册的用户自动成为管理员）
    const adminUser = await UserService.createUser('testadmin', 'adminpass123');
    adminToken = jwt.sign({ userId: adminUser.id, username: 'testadmin' }, process.env.JWT_SECRET);

    // 创建普通用户
    await UserService.createUser('regularuser', 'password123');
    const regularUser = await UserService.validateUser('regularuser', 'password123');
    token = jwt.sign({ userId: regularUser.id, username: 'regularuser' }, process.env.JWT_SECRET);

    // 创建过期 token
    expiredToken = jwt.sign({ userId: regularUser.id, username: 'regularuser' }, 'wrong-secret');

    app = express();
    app.use(express.json());
    app.get('/protected', authMiddleware, (req, res) => res.json({ user: req.user }));
    app.get('/admin-only', authMiddleware, adminMiddleware, (req, res) => res.json({ admin: true }));
  });

  after(() => {
    closeDatabase();
  });

  describe('authMiddleware', () => {
    it('should reject request without authorization header', async () => {
      const res = await request(app).get('/protected');
      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'No token provided');
    });

    it('should reject request with invalid authorization format', async () => {
      const res = await request(app)
        .get('/protected')
        .set('Authorization', 'InvalidFormat');
      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'No token provided');
    });

    it('should reject request with invalid token', async () => {
      const res = await request(app)
        .get('/protected')
        .set('Authorization', 'Bearer invalid-token');
      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'Invalid token');
    });

    it('should reject request with token signed by wrong secret', async () => {
      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${expiredToken}`);
      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'Invalid token');
    });

    it('should accept request with valid token', async () => {
      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${token}`);
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.user);
      assert.strictEqual(res.body.user.username, 'regularuser');
    });

    it('should include user info in request', async () => {
      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${token}`);

      assert.ok(res.body.user.id);
      assert.ok(res.body.user.username);
      assert.strictEqual(res.body.user.username, 'regularuser');
    });
  });

  describe('adminMiddleware', () => {
    it('should reject non-admin user without auth', async () => {
      const res = await request(app).get('/admin-only');
      assert.strictEqual(res.status, 401);
    });

    it('should reject non-admin user with valid token', async () => {
      const res = await request(app)
        .get('/admin-only')
        .set('Authorization', `Bearer ${token}`);
      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.error, 'Admin access required');
    });

    it('should allow admin user with valid token', async () => {
      const res = await request(app)
        .get('/admin-only')
        .set('Authorization', `Bearer ${adminToken}`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.admin, true);
    });
  });
});
