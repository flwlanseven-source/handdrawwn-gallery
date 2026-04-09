import { getDatabase } from '../database/connection.js';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import exif from 'exif-reader';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = join(__dirname, '../../uploads');

export class ImageService {
  /**
   * 从 EXIF 数据中提取拍摄日期和地点
   */
  static async extractExifData(imagePath) {
    try {
      const { metadata } = await sharp(imagePath).metadata();
      if (!metadata || !metadata.exif) {
        return null;
      }

      const exifData = exif(metadata.exif);
      const result = {};

      // 提取拍摄日期
      if (exifData.tags?.DateTimeOriginal) {
        // 格式化日期为 YYYY-MM-DD
        const dateStr = exifData.tags.DateTimeOriginal.toString();
        // EXIF 日期格式： "2024:03:20 14:30:00"
        const match = dateStr.match(/(\d{4}):(\d{2}):(\d{2})/);
        if (match) {
          result.captureDate = `${match[1]}-${match[2]}-${match[3]}`;
        }
      }

      // 提取 GPS 坐标（如果有）
      if (exifData.tags?.GPSLatitude && exifData.tags?.GPSLongitude) {
        const lat = exifData.tags.GPSLatitude;
        const lon = exifData.tags.GPSLongitude;
        const latRef = exifData.tags.GPSLatitudeRef || 'N';
        const lonRef = exifData.tags.GPSLongitudeRef || 'E';

        // 转换 GPS 坐标为十进制度数
        const latDecimal = lat[0] + lat[1] / 60 + lat[2] / 3600;
        const lonDecimal = lon[0] + lon[1] / 60 + lon[2] / 3600;

        result.gpsLat = latRef === 'S' ? -latDecimal : latDecimal;
        result.gpsLon = lonRef === 'W' ? -lonDecimal : lonDecimal;
      }

      // 提取城市信息（从 GPS 反向地理编码，需要外部 API）
      // 这里可以扩展调用 Google Maps 或 OpenStreetMap API

      return result;
    } catch (e) {
      console.error('EXIF parsing error:', e.message);
      return null;
    }
  }

  /**
   * 在图片上生成水印（拍摄日期和地点）
   */
  static async addWatermark(inputPath, outputPath, captureDate, location) {
    if (!captureDate && !location) {
      // 无需水印，直接复制
      await sharp(inputPath).toFile(outputPath);
      return;
    }

    const watermarkText = [captureDate, location].filter(Boolean).join(' • ');

    // 创建 SVG 水印
    const svgWatermark = `
      <svg width="400" height="60" xmlns="http://www.w3.org/2000/svg">
        <style>
          .text {
            fill: rgba(255, 255, 255, 0.9);
            font-family: 'Arial', sans-serif;
            font-size: 14px;
            font-weight: 500;
          }
          .shadow {
            fill: rgba(0, 0, 0, 0.5);
            font-family: 'Arial', sans-serif;
            font-size: 14px;
            font-weight: 500;
          }
        </style>
        <text x="395" y="45" text-anchor="end" class="shadow">${watermarkText}</text>
        <text x="395" y="43" text-anchor="end" class="text">${watermarkText}</text>
      </svg>
    `;

    const watermarkBuffer = Buffer.from(svgWatermark);

    // 合成水印
    await sharp(inputPath)
      .composite([{
        input: watermarkBuffer,
        gravity: 'southeast',
        blend: 'overlay'
      }])
      .toFile(outputPath);
  }

  static async processImage(originalPath, userId, metadata = {}) {
    const imageId = uuidv4();
    // Get extension from original filename or default to jpg
    const ext = metadata.originalName
      ? metadata.originalName.split('.').pop() || 'jpg'
      : 'jpg';

    // 生成文件路径
    const originalDest = join(UPLOADS_DIR, 'originals', `${imageId}.${ext}`);
    const thumbDest = join(UPLOADS_DIR, 'thumbs', `${imageId}.jpg`);
    const previewDest = join(UPLOADS_DIR, 'previews', `${imageId}.jpg`);

    // 确保目录存在
    await fs.mkdir(join(UPLOADS_DIR, 'originals'), { recursive: true });
    await fs.mkdir(join(UPLOADS_DIR, 'thumbs'), { recursive: true });
    await fs.mkdir(join(UPLOADS_DIR, 'previews'), { recursive: true });

    // 移动原图
    await fs.rename(originalPath, originalDest);

    // 解析 EXIF 数据
    let captureDate = metadata.captureDate || null;
    let location = metadata.city || null;

    try {
      const exifData = await this.extractExifData(originalDest);
      if (exifData) {
        if (exifData.captureDate && !captureDate) {
          captureDate = exifData.captureDate;
        }
        // 如果有 GPS 坐标，可以在这里转换为地点名称（需要反向地理编码）
      }
    } catch (e) {
      // 忽略 EXIF 解析错误
    }

    // 生成缩略图 (宽度 400px) - 无水印
    await sharp(originalDest)
      .resize(400, null, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toFile(thumbDest);

    // 生成预览图 (宽度 1200px) - 带水印
    await this.addWatermark(originalDest, previewDest, captureDate, location);

    // 写入数据库
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO images (user_id, title, file_path, thumb_path, preview_path, capture_date, ai_status)
      VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `);

    const result = stmt.run(
      userId,
      metadata.title || null,
      `/uploads/originals/${imageId}.${ext}`,
      `/uploads/thumbs/${imageId}.jpg`,
      `/uploads/previews/${imageId}.jpg`,
      captureDate
    );

    return {
      id: result.lastInsertRowid,
      imageId,
      originalPath: `/uploads/originals/${imageId}.${ext}`,
      thumbPath: `/uploads/thumbs/${imageId}.jpg`,
      previewPath: `/uploads/previews/${imageId}.jpg`
    };
  }

  static async getImageById(imageId) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM images WHERE id = ?').get(imageId);
  }

  static async getAllImages(filters = {}, page = 1, limit = 50) {
    const db = getDatabase();
    const offset = (page - 1) * limit;

    let whereClause = '1=1';
    const params = [];

    if (filters.type && filters.value) {
      whereClause += ` AND ${filters.type} = ?`;
      params.push(filters.value);
    }

    if (filters.tagId) {
      whereClause += ` AND id IN (SELECT image_id FROM image_tags WHERE tag_id = ?)`;
      params.push(filters.tagId);
    }

    // 排序：置顶优先，然后按创建时间倒序
    const orderBy = 'is_pinned DESC, created_at DESC';

    const countQuery = `SELECT COUNT(*) as count FROM images WHERE ${whereClause}`;
    const total = db.prepare(countQuery).get(...params).count;

    const dataQuery = `SELECT * FROM images WHERE ${whereClause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
    const images = db.prepare(dataQuery).all(...params, limit, offset);

    return {
      images,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    };
  }

  static async updateImage(imageId, updates) {
    const db = getDatabase();
    const allowedFields = ['title', 'description', 'album', 'work', 'character', 'city'];
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(imageId);

    const stmt = db.prepare(`UPDATE images SET ${fields.join(', ')} WHERE id = ?`);
    stmt.run(...values);
  }

  static async pinImage(imageId, isPinned) {
    const db = getDatabase();
    const maxPinned = 10;

    if (isPinned) {
      // 检查当前置顶数量
      const currentPinned = db.prepare('SELECT COUNT(*) as count FROM images WHERE is_pinned = 1').get().count;
      if (currentPinned >= maxPinned) {
        throw new Error(`Maximum ${maxPinned} pinned images allowed`);
      }
    }

    const stmt = db.prepare(`
      UPDATE images
      SET is_pinned = ?, pinned_at = ?
      WHERE id = ?
    `);
    stmt.run(isPinned ? 1 : 0, isPinned ? new Date().toISOString() : null, imageId);
  }

  static async deleteImage(imageId, userId) {
    const db = getDatabase();
    const image = db.prepare('SELECT * FROM images WHERE id = ? AND user_id = ?').get(imageId, userId);

    if (!image) {
      throw new Error('Image not found');
    }

    // 删除文件
    const paths = [
      join(process.cwd(), image.file_path),
      join(process.cwd(), image.thumb_path),
      join(process.cwd(), image.preview_path)
    ];

    for (const path of paths) {
      try {
        await fs.unlink(path);
      } catch (e) {
        // 文件可能不存在，忽略
      }
    }

    // 删除数据库记录
    db.prepare('DELETE FROM images WHERE id = ?').run(imageId);
  }
}
