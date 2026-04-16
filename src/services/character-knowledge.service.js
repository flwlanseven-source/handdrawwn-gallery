import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const KNOWLEDGE_PATH = join(__dirname, '../../samples/character_features.json');

class CharacterKnowledgeService {
  static #knowledge = null;
  static #loaded = false;
  static #promptText = '';

  static load() {
    try {
      if (!existsSync(KNOWLEDGE_PATH)) {
        console.log('[Knowledge] Character features file not found, using fallback prompt');
        this.#loaded = false;
        return;
      }

      const raw = readFileSync(KNOWLEDGE_PATH, 'utf-8');
      const data = JSON.parse(raw);

      if (!data.characters || !Array.isArray(data.characters)) {
        console.log('[Knowledge] Invalid character features format, using fallback prompt');
        this.#loaded = false;
        return;
      }

      this.#knowledge = data;
      this.#promptText = this.#buildKnowledgeText(data.characters);

      const ips = [...new Set(data.characters.map(c => c.ip))];
      console.log(`[Knowledge] Loaded ${data.characters.length} characters from ${ips.length} IPs`);
      this.#loaded = true;
    } catch (e) {
      console.log('[Knowledge] Failed to load character features:', e.message);
      this.#loaded = false;
    }
  }

  static #buildKnowledgeText(characters) {
    // Group by IP
    const byIP = {};
    for (const char of characters) {
      if (!byIP[char.ip]) byIP[char.ip] = [];
      const f = char.visual_features || {};
      const features = [
        f.hair_color ? `发色${f.hair_color}` : '',
        f.hair_style ? `发型${f.hair_style}` : '',
        f.facial_hair ? f.facial_hair : '',
        f.eye_color ? `眼睛${f.eye_color}` : '',
        f.face_shape ? f.face_shape : '',
        f.clothing && f.clothing.length > 0 ? f.clothing.join('+') : '',
        f.accessories && f.accessories.length > 0 ? f.accessories.join('+') : '',
        f.signature_items && f.signature_items.length > 0 ? '持' + f.signature_items.join('/') : ''
      ].filter(Boolean).join(', ');

      byIP[char.ip].push({ name: char.name, features });
    }

    // Build text
    let text = '\n=== 已知动漫角色参考库（用于对比识别）===\n';
    text += '以下角色有对应的视觉特征，请在识别时参考对比：\n\n';

    for (const [ip, chars] of Object.entries(byIP)) {
      text += `【${ip}】\n`;
      for (const c of chars) {
        text += `- ${c.name}: ${c.features}\n`;
      }
      text += '\n';
    }

    return text;
  }

  static getPromptSuffix() {
    return this.#promptText;
  }

  static isLoaded() {
    return this.#loaded;
  }

  static getKnowledge() {
    return this.#knowledge;
  }
}

// Auto-load on import
CharacterKnowledgeService.load();

export { CharacterKnowledgeService };
