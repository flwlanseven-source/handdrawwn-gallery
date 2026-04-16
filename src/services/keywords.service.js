import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { getDatabase } from '../database/connection.js';

export class KeywordsService {
  static #cache = null;

  static getKeywords() {
    if (this.#cache) return this.#cache;

    const __dirname = dirname(fileURLToPath(import.meta.url));
    const tagLibraryPath = join(__dirname, '../../samples/tag_library.json');

    const works = new Set();
    const characters = new Set();
    const characterWorks = {};

    // 从英文标签库加载（优先级最高）
    if (existsSync(tagLibraryPath)) {
      const data = JSON.parse(readFileSync(tagLibraryPath, 'utf-8'));
      for (const w of (data.works || [])) works.add(w);
      for (const c of (data.characters || [])) characters.add(c);

      // character -> work 映射
      if (data.character_works) {
        Object.assign(characterWorks, data.character_works);
      }
    }

    // 从数据库补充（标签库中没有的新值）
    try {
      const db = getDatabase();
      for (const row of db.prepare("SELECT DISTINCT work FROM images WHERE work IS NOT NULL AND work != ''").all()) {
        works.add(row.work);
      }
      for (const row of db.prepare("SELECT DISTINCT character FROM images WHERE character IS NOT NULL AND character != ''").all()) {
        if (row.character) {
          for (const ch of row.character.split(', ').filter(Boolean)) {
            characters.add(ch.trim());
          }
        }
      }
    } catch (e) { /* ignore */ }

    this.#cache = {
      works: [...works].sort(),
      characters: [...characters].sort(),
      characterWorks
    };
    return this.#cache;
  }

  static invalidateCache() {
    this.#cache = null;
  }

  /**
   * 从标签库删除标签
   */
  static removeKeyword(type, value) {
    if (!value || !value.trim()) return;
    value = value.trim();

    const __dirname = dirname(fileURLToPath(import.meta.url));
    const tagLibraryPath = join(__dirname, '../../samples/tag_library.json');

    if (!existsSync(tagLibraryPath)) return;

    const data = JSON.parse(readFileSync(tagLibraryPath, 'utf-8'));
    const key = type === 'work' ? 'works' : 'characters';

    if (!data[key]) return;

    const idx = data[key].findIndex(k => k.toLowerCase() === value.toLowerCase());
    if (idx === -1) return;

    data[key].splice(idx, 1);
    writeFileSync(tagLibraryPath, JSON.stringify(data, null, 2), 'utf-8');
    this.invalidateCache();

    console.log(`[Keywords] Removed ${type}: "${value}"`);
  }

  /**
   * 重命名标签（同时更新数据库中所有相关记录）
   */
  static renameKeyword(type, oldValue, newValue) {
    if (!oldValue || !newValue || !oldValue.trim() || !newValue.trim()) return;
    oldValue = oldValue.trim();
    newValue = newValue.trim();

    const __dirname = dirname(fileURLToPath(import.meta.url));
    const tagLibraryPath = join(__dirname, '../../samples/tag_library.json');

    if (!existsSync(tagLibraryPath)) return;

    const data = JSON.parse(readFileSync(tagLibraryPath, 'utf-8'));
    const key = type === 'work' ? 'works' : 'characters';

    if (!data[key]) return;

    // 在标签库中替换
    const idx = data[key].findIndex(k => k.toLowerCase() === oldValue.toLowerCase());
    if (idx !== -1) {
      data[key][idx] = newValue;
      data[key].sort();
    } else {
      // 不存在则新增
      if (!data[key].some(k => k.toLowerCase() === newValue.toLowerCase())) {
        data[key].push(newValue);
        data[key].sort();
      }
    }

    writeFileSync(tagLibraryPath, JSON.stringify(data, null, 2), 'utf-8');

    // 同步更新数据库
    try {
      const db = getDatabase();
      if (type === 'work') {
        db.prepare("UPDATE images SET work = ? WHERE work = ?").run(newValue, oldValue);
      } else {
        // character 字段可能包含多个角色（逗号分隔）
        const images = db.prepare("SELECT id, character FROM images WHERE character LIKE ?").all(`%${oldValue}%`);
        const stmt = db.prepare("UPDATE images SET character = ? WHERE id = ?");
        for (const img of images) {
          const chars = img.character.split(', ').map(c => c.trim());
          const updated = chars.map(c => c === oldValue ? newValue : c);
          // 去重
          const unique = [...new Set(updated)];
          stmt.run(unique.join(', '), img.id);
        }
      }
    } catch (e) {
      console.error(`[Keywords] Failed to update database on rename:`, e.message);
    }

    this.invalidateCache();
    console.log(`[Keywords] Renamed ${type}: "${oldValue}" -> "${newValue}"`);
  }

  /**
   * 将新标签补充到标签库（写入文件）
   */
  static addKeyword(type, value) {
    if (!value || !value.trim()) return;
    value = value.trim();

    const __dirname = dirname(fileURLToPath(import.meta.url));
    const tagLibraryPath = join(__dirname, '../../samples/tag_library.json');

    if (!existsSync(tagLibraryPath)) return;

    const data = JSON.parse(readFileSync(tagLibraryPath, 'utf-8'));
    const key = type === 'work' ? 'works' : 'characters';

    if (!data[key]) data[key] = [];

    // 检查是否已存在（不区分大小写）
    const exists = data[key].some(k => k.toLowerCase() === value.toLowerCase());
    if (exists) return;

    data[key].push(value);
    data[key].sort();

    writeFileSync(tagLibraryPath, JSON.stringify(data, null, 2), 'utf-8');

    // 清除缓存，下次调用 getKeywords() 时重新加载
    this.invalidateCache();

    console.log(`[Keywords] Added new ${type}: "${value}"`);
  }

  /**
   * 将 AI 识别结果与标签库匹配，优先使用标签库的标准名
   * 支持模糊匹配（相似度 > 0.7）
   * 如果 AI 未识别出 work 但识别出了 character，自动从 character_works 推导 work
   */
  static matchToLibrary(aiWork, aiCharacters, options = {}) {
    const { minSimilarity = 0.7 } = options;
    const library = this.getKeywords();

    // 判断 AI 的 work 是否为"未识别"值
    const isWorkUnknown = !aiWork ||
      aiWork.toLowerCase() === 'unknown' ||
      aiWork.toLowerCase() === 'original';

    let matchedWork = this.#bestMatch(aiWork, library.works, minSimilarity);
    const matchedChars = [];
    const derivedWorks = new Set();

    // 匹配每个 character
    if (Array.isArray(aiCharacters)) {
      for (const ch of aiCharacters) {
        const best = this.#bestMatch(ch, library.characters, minSimilarity);
        const matchedChar = best || ch;
        matchedChars.push(matchedChar);

        // 从 character_works 推导 work
        if (best && library.characterWorks[best]) {
          derivedWorks.add(library.characterWorks[best]);
        }
      }
    } else if (aiCharacters) {
      const best = this.#bestMatch(aiCharacters, library.characters, minSimilarity);
      matchedChars.push(best || aiCharacters);

      if (best && library.characterWorks[best]) {
        derivedWorks.add(library.characterWorks[best]);
      }
    }

    // 如果 work 未识别或 AI 返回 Unknown/Original，但从 character 推导出了 work：
    // - 只推导出了一个 work：使用该 work（即使 AI 返回了 Unknown/Original）
    // - 推导出了多个 work：保留 AI 的 work（不覆盖，因为无法确定是哪个）
    if (isWorkUnknown && derivedWorks.size === 1) {
      matchedWork = [...derivedWorks][0];
    }

    return {
      work: matchedWork || aiWork,
      characters: matchedChars
    };
  }

  static #bestMatch(input, candidates, minSim) {
    if (!input) return null;
    const lower = input.toLowerCase().trim();

    // 跳过 Unknown/unknown 类输入
    if (lower === 'unknown' || lower.startsWith('unknown ')) return null;

    // 1. 精确匹配
    const exact = candidates.find(c => c.toLowerCase() === lower);
    if (exact) return exact;

    // 2. 子串匹配（任一方包含另一方）
    for (const c of candidates) {
      const cLower = c.toLowerCase();
      if (cLower.includes(lower) || lower.includes(cLower)) {
        return c;
      }
    }

    // 3. 编辑距离相似度：只对长度相近的候选词计算
    let best = null;
    let bestScore = 0;
    for (const c of candidates) {
      const cLower = c.toLowerCase();
      // 长度差异超过 3 个字符跳过
      if (Math.abs(cLower.length - lower.length) > 3) {
        continue;
      }
      const score = this.#levenshteinSimilarity(lower, cLower);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    return bestScore >= minSim ? best : null;
  }

  static #levenshteinSimilarity(a, b) {
    if (a.length === 0 || b.length === 0) return 0;
    const m = Math.max(a.length, b.length);
    let dist = 0;
    // 简化：逐字符比较
    const maxLen = Math.max(a.length, b.length);
    const minLen = Math.min(a.length, b.length);
    for (let i = 0; i < minLen; i++) {
      if (a[i] !== b[i]) dist++;
    }
    dist += maxLen - minLen;
    return 1 - dist / maxLen;
  }
}
