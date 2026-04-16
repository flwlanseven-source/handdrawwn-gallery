/**
 * 角色知识库服务测试
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import { CharacterKnowledgeService } from '../../src/services/character-knowledge.service.js';

describe('CharacterKnowledgeService', () => {
  describe('load', () => {
    it('should load character features from JSON file', () => {
      // Knowledge is auto-loaded on import
      assert.strictEqual(CharacterKnowledgeService.isLoaded(), true);

      const knowledge = CharacterKnowledgeService.getKnowledge();
      assert.ok(knowledge);
      assert.ok(Array.isArray(knowledge.characters));
      assert.ok(knowledge.characters.length > 0);
    });

    it('should generate prompt suffix with character references', () => {
      const suffix = CharacterKnowledgeService.getPromptSuffix();
      assert.ok(typeof suffix === 'string');
      assert.ok(suffix.length > 0);
      assert.ok(suffix.includes('已知动漫角色参考库'));
    });

    it('should include known IPs in prompt', () => {
      const suffix = CharacterKnowledgeService.getPromptSuffix();
      // Check for at least one known IP
      assert.ok(suffix.includes('JOJO') || suffix.includes('海贼王') || suffix.includes('鲁邦'));
    });
  });
});
