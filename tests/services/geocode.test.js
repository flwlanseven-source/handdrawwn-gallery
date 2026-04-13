/**
 * GPS 反向地理编码服务测试
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { GeocodeService } from '../../src/services/geocode.service.js';

describe('GeocodeService', () => {
  describe('reverseGeocode', () => {
    it('should use Nominatim API when no API key configured', async () => {
      // 测试重庆坐标
      const result = await GeocodeService.reverseGeocode(29.5643, 106.5777);
      assert.ok(result);
      assert.ok(typeof result.city === 'string' || result.city === null);
    });

    it('should estimate location when API fails', () => {
      // 测试估算功能（重庆坐标）
      const result = GeocodeService.estimateLocation(29.5, 106.5);
      assert.strictEqual(result.city, '重庆');

      // 测试估算功能（清迈坐标）
      const result2 = GeocodeService.estimateLocation(18.79, 98.99);
      assert.strictEqual(result2.city, '清迈');
    });

    it('should return null for unknown location', () => {
      // 测试未知位置
      const result = GeocodeService.estimateLocation(0, 0);
      assert.strictEqual(result.city, null);
    });
  });

  describe('delay', () => {
    it('should delay execution', async () => {
      const start = Date.now();
      await GeocodeService.delay(100);
      const end = Date.now();
      assert.ok(end - start >= 95); // 允许少量误差
    });
  });
});
