import { getDatabase } from '../database/connection.js';
import fs from 'fs/promises';
import { CharacterKnowledgeService } from './character-knowledge.service.js';
import { KeywordsService } from './keywords.service.js';

export class AIService {
  /**
   * 将图片文件转换为 Base64 编码
   */
  static async imageToBase64(imagePath) {
    // 处理路径：如果是相对路径（不以 / 开头），加上 process.cwd()
    // 如果是以 /uploads 开头，替换为 /app/uploads
    const fullPath = imagePath.startsWith('/uploads')
      ? process.cwd() + imagePath
      : imagePath;

    const imageData = await fs.readFile(fullPath);
    const base64 = imageData.toString('base64');

    // 确定 MIME 类型
    const ext = imagePath.split('.').pop().toLowerCase();
    const mimeTypes = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp'
    };
    const mimeType = mimeTypes[ext] || 'image/jpeg';

    return `data:${mimeType};base64,${base64}`;
  }

  /**
   * 构建 AI 识别的 Prompt
   */
  static buildPrompt(options = {}) {
    const { corrections } = options;

    let prompt = `你是一个动漫手绘专家，请分析这张手绘作品图片，识别并返回以下 JSON 格式的结果：

{
  "work": "作品名称（如 One Piece, Naruto 等，如果是原创则填 Original）",
  "characters": ["角色 1", "角色 2"],
  "theme": "主题/风格标签（如 shonen, mecha, fantasy 等）",
  "album_suggestion": "相册归类建议（基于作品名称）"
}

如果无法识别，请返回：
{
  "work": "Unknown",
  "characters": [],
  "theme": "uncategorized",
  "album_suggestion": "Uncategorized"
}

只返回纯 JSON，不要任何其他文字。`;

    // 注入人工校正参考（在知识库之前）
    if (corrections && corrections.length > 0) {
      prompt += '\n\n=== 历史人工校正参考 ===\n';
      prompt += '以下是对类似图片的人工校正记录，请参考这些修正来做出更准确的判断：\n\n';
      corrections.forEach((c, i) => {
        prompt += `校正 ${i + 1}（视觉相似度 ${(c.similarity * 100).toFixed(0)}%）：\n`;
        if (c.field_name === 'work') {
          prompt += `  - 作品识别: AI识别为 "${c.ai_value}" -> 人工纠正为 "${c.corrected_value}"\n`;
        } else if (c.field_name === 'character') {
          prompt += `  - 角色识别: AI识别为 "${c.ai_value}" -> 人工纠正为 "${c.corrected_value}"\n`;
        }
      });
      prompt += '\n请注意以上校正，避免犯类似的错误。\n';
    }

    // 追加角色知识库（如果已加载）
    const knowledgeSuffix = CharacterKnowledgeService.getPromptSuffix();
    if (knowledgeSuffix) {
      prompt += knowledgeSuffix;
      prompt += `识别指引：
1. 优先将图中角色与上方参考库中的已知角色进行对比
2. 如果角色外观特征（发型、服装、配饰、武器等）与参考库中的角色匹配，请使用参考库中的角色名称和作品名称
3. 注意手绘风格可能导致细节不完全匹配，请关注主要特征（发型、标志性服装、武器等）
4. 如果完全无法匹配任何已知角色，返回 Unknown
5. 作品名称请使用英文名（如 "One Piece" 而非 "海贼王"），以便统一归类`;
    }

    return prompt;
  }

  /**
   * 调用 AI API 进行图片识别
   */
  static async identifyImage(imagePath, options = {}) {
    const apiKey = process.env.AI_API_KEY;
    const apiEndpoint = process.env.AI_API_ENDPOINT || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
    const model = process.env.AI_MODEL || 'qwen-vl-max-latest';

    // 将图片转换为 Base64
    const base64Image = await this.imageToBase64(imagePath);

    // 添加超时控制（60 秒）
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch(`${apiEndpoint}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: this.buildPrompt(options) },
                { type: 'image_url', image_url: { url: base64Image } }
              ]
            }
          ],
          max_tokens: 500,
          temperature: 0.1
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`AI API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      const content = data.choices[0].message.content;

      // 解析 JSON 响应
      try {
        // 移除可能的 markdown 代码块标记
        const jsonStr = content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
        return JSON.parse(jsonStr);
      } catch (e) {
        throw new Error(`Failed to parse AI response: ${content}`);
      }
    } catch (error) {
      clearTimeout(timeoutId);
      if (error.name === 'AbortError') {
        throw new Error('AI API request timeout (60s)');
      }
      throw error;
    }
  }

  /**
   * 处理图片的 AI 识别结果并更新数据库
   */
  static async processImageAI(imageId, imagePath) {
    const db = getDatabase();

    try {
      // 更新状态为处理中
      db.prepare('UPDATE images SET ai_status = ? WHERE id = ?').run('processing', imageId);

      // 查找视觉相似的历史校正
      const { CorrectionService } = await import('./correction.service.js');
      const relevantCorrections = await CorrectionService.findRelevantCorrections(imagePath, {
        topK: 5,
        minSimilarity: 0.3
      });

      if (relevantCorrections.length > 0) {
        console.log(`[Correction] Injecting ${relevantCorrections.length} relevant corrections for image ${imageId}`);
      }

      // 调用 AI 识别（使用 Base64 图片 + 校正上下文）
      const result = await this.identifyImage(imagePath, { corrections: relevantCorrections });

      // 提取数据
      let { work, characters, theme, album_suggestion } = result;

      // 与英文标签库匹配，优先使用标签库标准名
      const matched = KeywordsService.matchToLibrary(work, characters);
      work = matched.work;
      characters = matched.characters;

      // 更新图片记录
      db.prepare(`
        UPDATE images
        SET work = ?, character = ?, album = ?, ai_status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(work, characters.join(', '), album_suggestion, 'completed', imageId);

      // 处理标签
      const tags = [];
      if (theme) tags.push({ name: theme, type: 'theme' });
      if (album_suggestion) tags.push({ name: album_suggestion, type: 'album' });

      for (const tagData of tags) {
        // 插入或获取标签
        const existingTag = db.prepare('SELECT id FROM tags WHERE name = ?').get(tagData.name);
        let tagId;

        if (existingTag) {
          tagId = existingTag.id;
        } else {
          const result = db.prepare('INSERT INTO tags (name, type) VALUES (?, ?)').run(tagData.name, tagData.type);
          tagId = result.lastInsertRowid;
        }

        // 关联图片与标签
        db.prepare('INSERT OR IGNORE INTO image_tags (image_id, tag_id) VALUES (?, ?)').run(imageId, tagId);
      }

      return { success: true, result };
    } catch (error) {
      // 记录错误
      db.prepare(`
        UPDATE images
        SET ai_status = ?, ai_error = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run('failed', error.message, imageId);

      return { success: false, error: error.message };
    }
  }
}
