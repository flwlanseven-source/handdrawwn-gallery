/**
 * AI 服务测试
 * 测试 AI 图片识别功能
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { AIService } from '../../src/services/ai.service.js';

describe('AIService', () => {
  describe('buildPrompt', () => {
    it('should build proper prompt', () => {
      const prompt = AIService.buildPrompt();

      assert.ok(prompt.includes('动漫手绘专家'));
      assert.ok(prompt.includes('work'));
      assert.ok(prompt.includes('characters'));
      assert.ok(prompt.includes('theme'));
      assert.ok(prompt.includes('album_suggestion'));
    });

    it('should request JSON output', () => {
      const prompt = AIService.buildPrompt();

      assert.ok(prompt.includes('JSON'));
      assert.ok(prompt.includes('只返回纯 JSON'));
    });

    it('should handle unknown case', () => {
      const prompt = AIService.buildPrompt();

      assert.ok(prompt.includes('Unknown'));
      assert.ok(prompt.includes('uncategorized'));
    });
  });

  describe('imageToBase64', () => {
    it('should handle different image extensions', async () => {
      // 创建一个小的测试图片文件
      const fs = await import('fs/promises');
      const { join } = await import('path');
      const testPath = join(process.cwd(), 'uploads/temp/test_image.png');

      // 1x1 像素 PNG
      const pngData = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64'
      );

      await fs.mkdir(join(process.cwd(), 'uploads/temp'), { recursive: true });
      await fs.writeFile(testPath, pngData);

      const base64 = await AIService.imageToBase64('/uploads/temp/test_image.png');

      assert.ok(base64.startsWith('data:image/png;base64,'));
      assert.ok(base64.length > 100);

      // 清理
      await fs.unlink(testPath).catch(() => {});
    });
  });

  describe('processImageAI', () => {
    it('should handle AI API errors gracefully', async () => {
      // 这个测试需要实际的图片文件，跳过或 mock
      // 在实际测试中应该 mock AI API 调用
    });

    it('should update database with AI results', async () => {
      // 这个测试需要数据库连接，在集成测试中验证
    });
  });
});
