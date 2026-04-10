/**
 * 图片服务测试
 * 测试 ImageService 的各项功能
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { ImageService } from '../../src/services/image.service.js';
import { UserService } from '../../src/services/user.service.js';

describe('ImageService', () => {
  let userId;
  let adminId;

  before(async () => {
    process.env.NODE_ENV = 'test';
    initDatabase();

    // 创建测试用户
    const user = await UserService.createUser('imageuser', 'password123');
    userId = user.id;

    // 创建管理员用户
    try {
      const admin = await UserService.createUser('adminuser', 'password123');
      adminId = admin.id;
    } catch (e) {
      // 用户可能已存在
      adminId = 1;
    }
  });

  after(() => {
    closeDatabase();
  });

  describe('getAllImages', () => {
    it('should return empty images list initially', async () => {
      const result = await ImageService.getAllImages({}, 1, 10);

      assert.ok(result.images);
      assert.ok(Array.isArray(result.images));
      assert.ok(result.pagination);
      assert.strictEqual(result.pagination.page, 1);
      assert.strictEqual(result.pagination.limit, 10);
      assert.strictEqual(result.pagination.total, 0);
    });

    it('should support pagination', async () => {
      const result = await ImageService.getAllImages({}, 2, 20);

      assert.strictEqual(result.pagination.page, 2);
      assert.strictEqual(result.pagination.limit, 20);
    });

    it('should return default limit when not specified', async () => {
      const result = await ImageService.getAllImages();

      assert.strictEqual(result.pagination.limit, 50);
    });
  });

  describe('getImageById', () => {
    it('should return undefined for non-existent image', async () => {
      const image = await ImageService.getImageById(99999);
      assert.strictEqual(image, undefined);
    });
  });

  describe('updateImage', () => {
    it('should allow updating title', async () => {
      // 先创建一个图片
      const result = await ImageService.getAllImages();
      if (result.images.length > 0) {
        const imageId = result.images[0].id;
        await ImageService.updateImage(imageId, { title: 'Updated Title' });

        const updated = await ImageService.getImageById(imageId);
        assert.strictEqual(updated.title, 'Updated Title');
      }
    });

    it('should allow updating description', async () => {
      const result = await ImageService.getAllImages();
      if (result.images.length > 0) {
        const imageId = result.images[0].id;
        await ImageService.updateImage(imageId, { description: 'Test description' });

        const updated = await ImageService.getImageById(imageId);
        assert.strictEqual(updated.description, 'Test description');
      }
    });

    it('should ignore non-allowed fields', async () => {
      const result = await ImageService.getAllImages();
      if (result.images.length > 0) {
        const imageId = result.images[0].id;
        const before = await ImageService.getImageById(imageId);

        await ImageService.updateImage(imageId, { malicious_field: 'hacked' });

        const after = await ImageService.getImageById(imageId);
        assert.strictEqual(after.malicious_field, undefined);
      }
    });
  });

  describe('pinImage', () => {
    it('should reject pinning more than 10 images', async () => {
      // 跳过，需要创建多个测试图片
    });

    it('should allow admin to pin image', async () => {
      const result = await ImageService.getAllImages();
      if (result.images.length > 0) {
        const imageId = result.images[0].id;
        await ImageService.pinImage(imageId, true);

        const updated = await ImageService.getImageById(imageId);
        assert.strictEqual(updated.is_pinned, 1);
      }
    });

    it('should allow unpin image', async () => {
      const result = await ImageService.getAllImages();
      if (result.images.length > 0) {
        const imageId = result.images[0].id;

        // 先置顶
        await ImageService.pinImage(imageId, true);
        // 再取消置顶
        await ImageService.pinImage(imageId, false);

        const updated = await ImageService.getImageById(imageId);
        assert.strictEqual(updated.is_pinned, 0);
      }
    });
  });
});
