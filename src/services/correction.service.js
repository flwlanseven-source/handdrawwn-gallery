import { getDatabase } from '../database/connection.js';
import sharp from 'sharp';

export class CorrectionService {
  /**
   * 从图片提取 64-bin (4x4x4 RGB) 归一化颜色直方图
   */
  static async extractColorHistogram(imagePath) {
    const { data } = await sharp(imagePath)
      .resize(32, 32, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const bins = 4;
    const histogram = new Array(bins * bins * bins).fill(0);

    for (let i = 0; i < data.length; i += 3) {
      const rBin = Math.min(Math.floor(data[i] / 64), bins - 1);
      const gBin = Math.min(Math.floor(data[i + 1] / 64), bins - 1);
      const bBin = Math.min(Math.floor(data[i + 2] / 64), bins - 1);
      const index = rBin * bins * bins + gBin * bins + bBin;
      histogram[index]++;
    }

    // 归一化为单位向量
    const magnitude = Math.sqrt(histogram.reduce((sum, v) => sum + v * v, 0));
    if (magnitude > 0) {
      return histogram.map(v => v / magnitude);
    }
    return histogram;
  }

  /**
   * 两个归一化向量的余弦相似度（单位向量点积）
   */
  static cosineSimilarity(a, b) {
    let dot = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
    }
    return dot;
  }

  /**
   * 记录 work/character 字段的人工校正
   */
  static async recordCorrections(imageId, updates, previousValues) {
    const db = getDatabase();
    const fieldsToTrack = ['work', 'character'];
    const corrections = [];

    for (const field of fieldsToTrack) {
      const newVal = updates[field];
      const oldVal = previousValues[field];
      if (newVal !== undefined && newVal !== oldVal) {
        corrections.push({ field, aiValue: oldVal, correctedValue: newVal });
      }
    }

    if (corrections.length === 0) return;

    const image = db.prepare('SELECT thumb_path FROM images WHERE id = ?').get(imageId);
    if (!image || !image.thumb_path) return;

    // 提取当前图片的颜色直方图
    let histogram;
    try {
      histogram = await this.extractColorHistogram(process.cwd() + image.thumb_path);
    } catch (e) {
      console.error('[Correction] Failed to extract histogram:', e.message);
      return;
    }

    const stmt = db.prepare(`
      INSERT INTO corrections (image_id, field_name, ai_value, corrected_value, color_histogram)
      VALUES (?, ?, ?, ?, ?)
    `);

    const histogramJson = JSON.stringify(histogram);
    for (const c of corrections) {
      try {
        stmt.run(imageId, c.field, c.aiValue, c.correctedValue, histogramJson);
        console.log(`[Correction] Recorded: ${c.field} "${c.aiValue}" -> "${c.correctedValue}" for image ${imageId}`);
      } catch (e) {
        // Table may not exist yet
        console.error('[Correction] Failed to insert correction:', e.message);
      }
    }
  }

  /**
   * 根据视觉相似度查找相关的历史校正
   */
  static async findRelevantCorrections(imagePath, options = {}) {
    const { topK = 5, minSimilarity = 0.3 } = options;
    const db = getDatabase();

    // 提取新图片的颜色直方图
    let histogram;
    try {
      histogram = await this.extractColorHistogram(imagePath);
    } catch (e) {
      console.error('[Correction] Failed to extract histogram for matching:', e.message);
      return [];
    }

    let allCorrections;
    try {
      allCorrections = db.prepare(`
        SELECT id, image_id, field_name, ai_value, corrected_value, color_histogram
        FROM corrections
        WHERE color_histogram IS NOT NULL
        ORDER BY created_at DESC
      `).all();
    } catch (e) {
      // Table may not exist yet (e.g., in tests)
      return [];
    }

    if (allCorrections.length === 0) return [];

    // 计算每张校正的相似度
    const scored = allCorrections.map(c => {
      try {
        const stored = JSON.parse(c.color_histogram);
        return {
          field_name: c.field_name,
          ai_value: c.ai_value,
          corrected_value: c.corrected_value,
          similarity: this.cosineSimilarity(histogram, stored)
        };
      } catch (e) {
        return null;
      }
    }).filter(Boolean);

    return scored
      .filter(c => c.similarity >= minSimilarity)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK);
  }
}
