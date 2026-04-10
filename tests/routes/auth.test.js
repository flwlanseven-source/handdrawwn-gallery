/**
 * 认证路由测试
 * 测试登录、注册功能
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import express from 'express';
import authRoutes from '../../src/routes/auth.routes.js';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';

describe('Auth Routes', () => {
  let app;
  let db;

  before(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();
    app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    db = getDatabase();
  });

  after(() => {
    closeDatabase();
  });

  describe('POST /api/auth/register', () => {
    it('should register first user as admin', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ username: 'admin', password: 'password123' });

      assert.strictEqual(res.status, 201);
      assert.ok(res.body.token);
      assert.strictEqual(res.body.user.username, 'admin');
      assert.strictEqual(res.body.user.isAdmin, true);
    });

    it('should reject duplicate username', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ username: 'admin', password: 'password456' });

      assert.strictEqual(res.status, 409);
      assert.strictEqual(res.body.error, 'Username already exists');
    });

    it('should reject short username (less than 3 chars)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ username: 'ab', password: 'password123' });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Username must be 3-20 characters');
    });

    it('should reject long username (more than 20 chars)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ username: 'abcdefghijklmnopqrstuvwxyz', password: 'password123' });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Username must be 3-20 characters');
    });

    it('should reject short password (less than 6 chars)', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ username: 'testuser', password: '12345' });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Password must be at least 6 characters');
    });

    it('should reject missing username', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ password: 'password123' });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Username and password required');
    });

    it('should reject missing password', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ username: 'testuser' });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Username and password required');
    });
  });

  describe('POST /api/auth/login', () => {
    before(async () => {
      // 确保有测试用户
      try {
        await request(app)
          .post('/api/auth/register')
          .send({ username: 'loginuser', password: 'loginpass123' });
      } catch (e) {
        // 用户可能已存在，忽略
      }
    });

    it('should login with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'loginuser', password: 'loginpass123' });

      assert.strictEqual(res.status, 200);
      assert.ok(res.body.token);
      assert.strictEqual(res.body.user.username, 'loginuser');
    });

    it('should reject invalid username', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'nonexistent', password: 'anypassword' });

      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'Invalid credentials');
    });

    it('should reject invalid password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'loginuser', password: 'wrongpassword' });

      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'Invalid credentials');
    });

    it('should reject missing username', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ password: 'anypassword' });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Username and password required');
    });

    it('should reject missing password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'loginuser' });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Username and password required');
    });

    it('should reject empty request body', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({});

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Username and password required');
    });
  });
});
