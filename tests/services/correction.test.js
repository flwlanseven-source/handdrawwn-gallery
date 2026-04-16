/**
 * 校正服务测试
 * Note: Tests that require database/file access are only run with NODE_ENV=test
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { CorrectionService } from '../../src/services/correction.service.js';

describe('CorrectionService', () => {
  describe('cosineSimilarity', () => {
    it('should return 1 for identical vectors', () => {
      const v = [0.5, 0.5, 0.5, 0.5];
      assert.strictEqual(CorrectionService.cosineSimilarity(v, v), 1);
    });

    it('should return 0 for orthogonal vectors', () => {
      const a = [1, 0, 0, 0];
      const b = [0, 1, 0, 0];
      assert.strictEqual(CorrectionService.cosineSimilarity(a, b), 0);
    });

    it('should return value between 0 and 1 for similar vectors', () => {
      const a = [0.5, 0.5, 0, 0];
      const b = [0.5, 0.5, 0.1, 0];
      const sim = CorrectionService.cosineSimilarity(a, b);
      assert.ok(sim > 0 && sim <= 1);
    });
  });

  // Integration tests (require real files/DB, only run in test mode)
  if (process.env.NODE_ENV === 'test') {
    describe('extractColorHistogram', () => {
      it('should return a 64-element normalized array', async () => {
        const histogram = await CorrectionService.extractColorHistogram(
          process.cwd() + '/uploads/thumbs/0223d6c9-b8e7-4d95-9f21-bff014d310d7.jpg'
        );
        assert.strictEqual(histogram.length, 64);
        const magnitude = Math.sqrt(histogram.reduce((s, v) => s + v * v, 0));
        assert.ok(Math.abs(magnitude - 1) < 0.01);
      });
    });

    describe('findRelevantCorrections', () => {
      it('should return empty array when no corrections exist in test DB', async () => {
        const results = await CorrectionService.findRelevantCorrections(
          process.cwd() + '/uploads/thumbs/0223d6c9-b8e7-4d95-9f21-bff014d310d7.jpg'
        );
        assert.strictEqual(results.length, 0);
      });
    });
  }
});
