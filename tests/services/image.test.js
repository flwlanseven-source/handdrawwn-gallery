import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { ImageService } from '../../src/services/image.service.js';
import { UserService } from '../../src/services/user.service.js';

describe('ImageService', () => {
  let userId;

  before(async () => {
    process.env.NODE_ENV = 'test';
    initDatabase();
    const user = await UserService.createUser('imageuser', 'password123');
    userId = user.id;
  });

  after(() => {
    closeDatabase();
  });

  it('should get all images with pagination', async () => {
    const result = await ImageService.getAllImages({}, 1, 10);
    assert.ok(result.images);
    assert.ok(result.pagination);
    assert.ok(result.pagination.page);
    assert.ok(result.pagination.total !== undefined);
  });
});
