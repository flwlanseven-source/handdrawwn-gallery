import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { UserService } from '../../src/services/user.service.js';
import authRoutes from '../../src/routes/auth.routes.js';
import imagesRoutes from '../../src/routes/images.routes.js';

describe('Images Routes', () => {
  let app;
  let token;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();

    app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    app.use('/api/images', imagesRoutes);

    // 创建测试用户并登录
    await UserService.createUser('testuser', 'password123');
    const user = await UserService.validateUser('testuser', 'password123');
    token = jwt.sign({ userId: user.id, username: 'testuser' }, process.env.JWT_SECRET);
  });

  after(() => {
    closeDatabase();
  });

  it('should get empty images list', async () => {
    const res = await request(app).get('/api/images');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.images);
    assert.strictEqual(res.body.images.length, 0);
  });

  it('should reject upload without auth', async () => {
    const res = await request(app)
      .post('/api/images')
      .attach('image', Buffer.from('test'));
    assert.strictEqual(res.status, 401);
  });

  it('should accept upload with valid auth', async () => {
    // 创建一个测试图片
    const testImage = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );

    const res = await request(app)
      .post('/api/images')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', testImage, 'test.png');

    assert.strictEqual(res.status, 202);
    assert.ok(res.body.image.id);
  });
});
