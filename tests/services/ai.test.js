import { describe, it } from 'node:test';
import assert from 'node:assert';
import { AIService } from '../../src/services/ai.service.js';

describe('AIService', () => {
  it('should generate temp URL with token', () => {
    const url = AIService.generateTempUrl('/uploads/test/image.jpg');
    assert.ok(url.includes('/uploads/test/image.jpg'));
    assert.ok(url.includes('temp_token='));
  });

  it('should build proper prompt', () => {
    const prompt = AIService.buildPrompt();
    assert.ok(prompt.includes('动漫手绘专家'));
    assert.ok(prompt.includes('work'));
    assert.ok(prompt.includes('characters'));
  });
});
