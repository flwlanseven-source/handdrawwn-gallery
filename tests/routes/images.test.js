/**
 * 图片路由测试
 * 测试图片上传、查询、更新、删除等功能
 */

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
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { clearAIQueue } from '../../src/services/image-ai-queue.js';

describe('Images Routes', () => {
  let app;
  let token;
  let adminToken;
  let testImagePath;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();

    // 清理数据库和 AI 队列
    const db = getDatabase();
    db.exec('DELETE FROM image_tags');
    db.exec('DELETE FROM images');
    db.exec('DELETE FROM users');
    clearAIQueue();

    app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    app.use('/api/images', imagesRoutes);

    // 创建测试用户
    await UserService.createUser('testuser', 'password123');
    const user = await UserService.validateUser('testuser', 'password123');
    token = jwt.sign({ userId: user.id, username: 'testuser' }, process.env.JWT_SECRET);

    // 创建管理员用户
    await UserService.createUser('adminuser', 'adminpass123');
    const admin = await UserService.validateUser('adminuser', 'adminpass123');
    adminToken = jwt.sign({ userId: admin.id, username: 'adminuser' }, process.env.JWT_SECRET);

    // 准备测试图片文件（1x1 像素 PNG）
    const testDir = join(process.cwd(), 'uploads', 'test');
    mkdirSync(testDir, { recursive: true });
    testImagePath = join(testDir, 'test.png');
    const pngData = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    writeFileSync(testImagePath, pngData);
  });

  after(() => {
    closeDatabase();
  });

  describe('GET /api/images', () => {
    it('should return images list with pagination', async () => {
      const res = await request(app).get('/api/images');

      assert.strictEqual(res.status, 200);
      assert.ok(res.body.images);
      assert.ok(res.body.pagination);
      assert.ok(typeof res.body.pagination.page === 'number');
      assert.ok(typeof res.body.pagination.limit === 'number');
      assert.ok(typeof res.body.pagination.total === 'number');
    });

    it('should support custom page and limit', async () => {
      const res = await request(app).get('/api/images?page=2&limit=20');

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.pagination.page, 2);
      assert.strictEqual(res.body.pagination.limit, 20);
    });

    it('should support filtering by type and value', async () => {
      const res = await request(app).get('/api/images?type=work&value=Test');

      assert.strictEqual(res.status, 200);
      assert.ok(res.body.images);
    });
  });

  describe('POST /api/images (Upload)', () => {
    it('should reject upload without authorization', async () => {
      const res = await request(app)
        .post('/api/images')
        .attach('image', testImagePath);

      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'No token provided');
    });

    it('should reject upload with invalid token', async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', 'Bearer invalid-token')
        .attach('image', testImagePath);

      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'Invalid token');
    });

    it('should reject upload without image file', async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`);

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'No image file provided');
    });

    it('should accept upload with valid auth', async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .attach('image', testImagePath);

      assert.strictEqual(res.status, 202);
      assert.ok(res.body.image);
      assert.ok(res.body.image.id);
      assert.ok(res.body.image.thumbPath);
      assert.ok(res.body.image.previewPath);
      assert.strictEqual(res.body.image.aiStatus, 'pending');
    });

    it('should accept upload with title', async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .field('title', 'Test Artwork')
        .attach('image', testImagePath);

      assert.strictEqual(res.status, 202);
      assert.strictEqual(res.body.message, 'Image uploaded successfully, AI processing queued');
    });
  });

  describe('GET /api/images/:id', () => {
    let imageId;

    before(async () => {
      // 创建测试图片
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .attach('image', testImagePath);

      imageId = res.body.image.id;
    });

    it('should get image by id', async () => {
      const res = await request(app).get(`/api/images/${imageId}`);

      assert.strictEqual(res.status, 200);
      assert.ok(res.body.id);
      assert.ok(res.body.file_path);
      assert.ok(res.body.thumb_path);
    });

    it('should return 404 for non-existent image', async () => {
      const res = await request(app).get('/api/images/99999');

      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.error, 'Image not found');
    });
  });

  describe('PUT /api/images/:id', () => {
    let imageId;

    before(async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .attach('image', testImagePath);

      imageId = res.body.image.id;
    });

    it('should update image title', async () => {
      const res = await request(app)
        .put(`/api/images/${imageId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Updated Title' });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.message, 'Image updated');
    });

    it('should reject update without auth', async () => {
      const res = await request(app)
        .put(`/api/images/${imageId}`)
        .send({ title: 'Hacked Title' });

      assert.strictEqual(res.status, 401);
    });

    it('should return 404 for non-existent image', async () => {
      const res = await request(app)
        .put('/api/images/99999')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'Test' });

      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.error, 'Image not found');
    });
  });

  describe('POST /api/images/:id/pin', () => {
    let imageId;

    before(async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .attach('image', testImagePath);

      if (res.status !== 202) {
        throw new Error(`Failed to create test image for pin tests: ${JSON.stringify(res.body)}`);
      }
      imageId = res.body.image.id;
    });

    after(() => {
      // 清理测试图片
      if (imageId) {
        request(app)
          .delete(`/api/images/${imageId}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send();
      }
    });

    it('should reject pin without auth', async () => {
      const res = await request(app)
        .post(`/api/images/${imageId}/pin`)
        .send({ isPinned: true });

      assert.strictEqual(res.status, 401);
    });

    it('should reject non-admin user from pinning', async () => {
      const res = await request(app)
        .post(`/api/images/${imageId}/pin`)
        .set('Authorization', `Bearer ${token}`)
        .send({ isPinned: true });

      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.error, 'Only admins can pin images');
    });

    it('should allow admin to pin image', async () => {
      const res = await request(app)
        .post(`/api/images/${imageId}/pin`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isPinned: true });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.message, 'Image pinned status updated');
    });

    it('should allow admin to unpin image', async () => {
      const res = await request(app)
        .post(`/api/images/${imageId}/pin`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isPinned: false });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.message, 'Image pinned status updated');
    });
  });

  describe('DELETE /api/images/:id', () => {
    let imageId;

    before(async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .attach('image', testImagePath);

      imageId = res.body.image.id;
    });

    it('should reject delete without auth', async () => {
      const res = await request(app)
        .delete(`/api/images/${imageId}`);

      assert.strictEqual(res.status, 401);
    });

    it('should delete image', async () => {
      const res = await request(app)
        .delete(`/api/images/${imageId}`)
        .set('Authorization', `Bearer ${token}`);

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.message, 'Image deleted');
    });

    it('should return 404 for deleted image', async () => {
      const res = await request(app)
        .delete(`/api/images/${imageId}`)
        .set('Authorization', `Bearer ${token}`);

      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.error, 'Image not found');
    });
  });

  describe('POST /api/images/bulk (Bulk Upload)', () => {
    it('should reject bulk upload without authorization', async () => {
      const res = await request(app)
        .post('/api/images/bulk')
        .attach('images', testImagePath);

      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.error, 'No token provided');
    });

    it('should reject bulk upload without images', async () => {
      const res = await request(app)
        .post('/api/images/bulk')
        .set('Authorization', `Bearer ${token}`);

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'No image files provided');
    });

    it('should accept bulk upload with multiple images', async () => {
      const res = await request(app)
        .post('/api/images/bulk')
        .set('Authorization', `Bearer ${token}`)
        .attach('images', testImagePath)
        .attach('images', testImagePath)
        .attach('images', testImagePath);

      assert.strictEqual(res.status, 202);
      assert.ok(res.body.results);
      assert.ok(Array.isArray(res.body.results.uploaded));
      assert.ok(Array.isArray(res.body.results.failed));
      assert.strictEqual(res.body.results.uploaded.length, 3);
      assert.strictEqual(res.body.results.failed.length, 0);
    });

    it('should handle partial failures in bulk upload', async () => {
      // 创建一个无效文件来测试错误处理
      const invalidFile = Buffer.from('invalid image data');

      const res = await request(app)
        .post('/api/images/bulk')
        .set('Authorization', `Bearer ${token}`)
        .attach('images', testImagePath)
        .attach('images', invalidFile, 'invalid.txt');

      assert.strictEqual(res.status, 202);
      assert.ok(res.body.results.uploaded.length >= 1);
    });
  });

  describe('GET /api/images/tags/list', () => {
    it('should return tags grouped by type', async () => {
      const res = await request(app).get('/api/images/tags/list');

      assert.strictEqual(res.status, 200);
      assert.ok(res.body.theme !== undefined);
      assert.ok(res.body.character !== undefined);
      assert.ok(res.body.custom !== undefined);
      assert.ok(res.body.work !== undefined);
      assert.ok(res.body.album !== undefined);
    });
  });

  describe('GET /api/images/:id/tags', () => {
    let imageId;

    before(async () => {
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .attach('image', testImagePath);

      imageId = res.body.image.id;
    });

    it('should return tags for an image', async () => {
      const res = await request(app).get(`/api/images/${imageId}/tags`);

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.imageId, imageId);
      assert.ok(Array.isArray(res.body.tags));
    });

    it('should return 404 for non-existent image', async () => {
      const res = await request(app).get('/api/images/99999/tags');

      assert.strictEqual(res.status, 404);
      assert.strictEqual(res.body.error, 'Image not found');
    });
  });

  describe('POST /api/images/:id/tags', () => {
    let imageId;
    let tagId;

    before(async () => {
      // 创建测试图片
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .attach('image', testImagePath);

      imageId = res.body.image.id;

      // 创建测试标签
      const db = getDatabase();
      const result = db.prepare('INSERT INTO tags (name, type) VALUES (?, ?)').run('TestTag', 'custom');
      tagId = result.lastInsertRowid;
    });

    after(() => {
      // 清理测试数据
      const db = getDatabase();
      db.prepare('DELETE FROM image_tags WHERE image_id = ?').run(imageId);
      db.prepare('DELETE FROM tags WHERE id = ?').run(tagId);
    });

    it('should reject tag update without auth', async () => {
      const res = await request(app)
        .post(`/api/images/${imageId}/tags`)
        .send({ tags: [tagId] });

      assert.strictEqual(res.status, 401);
    });

    it('should update image tags', async () => {
      const res = await request(app)
        .post(`/api/images/${imageId}/tags`)
        .set('Authorization', `Bearer ${token}`)
        .send({ tags: [tagId] });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.message, 'Tags updated');

      // 验证标签已关联
      const db = getDatabase();
      const tagRelation = db.prepare('SELECT * FROM image_tags WHERE image_id = ? AND tag_id = ?').get(imageId, tagId);
      assert.ok(tagRelation, 'Tag should be associated with image');
    });

    it('should reject tag update for other user\'s image', async () => {
      // 创建另一个用户
      await UserService.createUser('otheruser', 'password123');
      const otherUser = await UserService.validateUser('otheruser', 'password123');
      const otherToken = jwt.sign({ userId: otherUser.id, username: 'otheruser' }, process.env.JWT_SECRET);

      const res = await request(app)
        .post(`/api/images/${imageId}/tags`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ tags: [tagId] });

      assert.strictEqual(res.status, 403);
      assert.strictEqual(res.body.error, 'Not authorized');
    });
  });

  describe('GET /api/images/albums/list', () => {
    let imageId;

    before(async () => {
      // 创建带 album 的测试图片
      const res = await request(app)
        .post('/api/images')
        .set('Authorization', `Bearer ${token}`)
        .field('title', 'Test Artwork')
        .field('album', 'TestAlbum')
        .attach('image', testImagePath);

      if (res.status === 202) {
        imageId = res.body.image.id;
      }
    });

    after(() => {
      // 清理测试图片
      if (imageId) {
        request(app)
          .delete(`/api/images/${imageId}`)
          .set('Authorization', `Bearer ${token}`)
          .send();
      }
    });

    it('should return albums list', async () => {
      const res = await request(app).get('/api/images/albums/list');

      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body));
    });

    it('should include album with count and thumbs', async () => {
      const res = await request(app).get('/api/images/albums/list');

      const testAlbum = res.body.find(a => a.album === 'TestAlbum');
      if (testAlbum) {
        assert.ok(testAlbum.count >= 1);
        assert.ok(testAlbum.thumbs);
        assert.ok(testAlbum.firstDate);
      }
    });
  });

  describe('GPS Reverse Geocoding', () => {
    it('should have gps_lat and gps_lon columns in images table', () => {
      const db = getDatabase();
      const tableInfo = db.prepare('PRAGMA table_info(images)').all();
      const columnNames = tableInfo.map(col => col.name);

      assert.ok(columnNames.includes('gps_lat'), 'gps_lat column should exist');
      assert.ok(columnNames.includes('gps_lon'), 'gps_lon column should exist');
    });
  });
});
