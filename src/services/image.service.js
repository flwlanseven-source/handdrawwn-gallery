import { getDatabase } from '../database/connection.js';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import exif from 'exif-reader';
import { KeywordsService } from './keywords.service.js';
import { PhashService } from './phash.service.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = join(__dirname, '../../uploads');

export class ImageService {
  /**
   * 从 EXIF 数据中提取拍摄日期和地点
   */
  static async extractExifData(imagePath) {
    try {
      const metadata = await sharp(imagePath).metadata();
      if (!metadata || !metadata.exif) {
        return null;
      }

      const exifData = exif(metadata.exif);
      const result = {};

      // 提取拍摄日期 - 优先使用 DateTimeOriginal，其次 CreateDate，最后 DateTime
      const photoTags = exifData.Photo || {};
      const imageTags = exifData.Image || {};

      let dateTimeStr = null;

      if (photoTags.DateTimeOriginal) {
        dateTimeStr = photoTags.DateTimeOriginal;
      } else if (photoTags.CreateDate) {
        dateTimeStr = photoTags.CreateDate;
      } else if (imageTags.DateTime) {
        dateTimeStr = imageTags.DateTime;
      }

      if (dateTimeStr) {
        // 处理日期字符串，提取 YYYY-MM-DD
        const date = new Date(dateTimeStr);
        if (!isNaN(date.getTime())) {
          result.captureDate = date.toISOString().split('T')[0];
        } else {
          // 尝试解析 "YYYY:MM:DD HH:MM:SS" 格式
          const match = String(dateTimeStr).match(/(\d{4}):(\d{2}):(\d{2})/);
          if (match) {
            result.captureDate = `${match[1]}-${match[2]}-${match[3]}`;
          }
        }
      }

      // 提取 GPS 坐标（如果有）
      const gpsTags = exifData.GPSInfo || {};

      if (gpsTags.GPSLatitude && gpsTags.GPSLongitude) {
        const lat = gpsTags.GPSLatitude;
        const lon = gpsTags.GPSLongitude;
        const latRef = gpsTags.GPSLatitudeRef || 'N';
        const lonRef = gpsTags.GPSLongitudeRef || 'E';

        // 转换 GPS 坐标为十进制度数
        const latDecimal = this.convertGpsToDecimal(lat);
        const lonDecimal = this.convertGpsToDecimal(lon);

        result.gpsLat = latRef === 'S' ? -latDecimal : latDecimal;
        result.gpsLon = lonRef === 'W' ? -lonDecimal : lonDecimal;
      }

      return result;
    } catch (e) {
      console.error('EXIF parsing error:', e.message);
      return null;
    }
  }

  /**
   * 将 GPS 坐标从度分秒转换为十进制
   */
  static convertGpsToDecimal(gpsCoord) {
    if (!gpsCoord) return 0;

    if (Array.isArray(gpsCoord) && gpsCoord.length >= 3) {
      const degrees = typeof gpsCoord[0] === 'object' ? gpsCoord[0].numerator / gpsCoord[0].denominator : gpsCoord[0];
      const minutes = typeof gpsCoord[1] === 'object' ? gpsCoord[1].numerator / gpsCoord[1].denominator : gpsCoord[1];
      const seconds = typeof gpsCoord[2] === 'object' ? gpsCoord[2].numerator / gpsCoord[2].denominator : gpsCoord[2];
      return degrees + minutes / 60 + seconds / 3600;
    }

    return typeof gpsCoord === 'number' ? gpsCoord : 0;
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
    let gpsLat = null;
    let gpsLon = null;

    try {
      const exifData = await this.extractExifData(originalDest);
      if (exifData) {
        if (exifData.captureDate && !captureDate) {
          captureDate = exifData.captureDate;
        }
        // 如果有 GPS 坐标，进行反向地理编码获取城市名称
        if (exifData.gpsLat && exifData.gpsLon && !location) {
          gpsLat = exifData.gpsLat;
          gpsLon = exifData.gpsLon;
          const { GeocodeService } = await import('./geocode.service.js');
          const geocodeResult = await GeocodeService.reverseGeocode(gpsLat, gpsLon);
          if (geocodeResult.city) {
            location = geocodeResult.city;
          }
        }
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
      INSERT INTO images (user_id, title, file_path, thumb_path, preview_path, capture_date, gps_lat, gps_lon, city, ai_status, phash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `);

    const result = stmt.run(
      userId,
      metadata.title || null,
      `/uploads/originals/${imageId}.${ext}`,
      `/uploads/thumbs/${imageId}.jpg`,
      `/uploads/previews/${imageId}.jpg`,
      captureDate,
      gpsLat,
      gpsLon,
      location,
      metadata.phash || null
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

  static async updateImage(imageId, updates, options = {}) {
    const { previousValues } = options;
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

    // 记录 work/character 字段的人工校正
    if (previousValues) {
      const { CorrectionService } = await import('./correction.service.js');
      await CorrectionService.recordCorrections(imageId, updates, previousValues);
    }

    // 将新标签自动补充到标签库
    if (updates.work && updates.work.trim()) {
      KeywordsService.addKeyword('work', updates.work);
    }
    if (updates.character && updates.character.trim()) {
      for (const ch of updates.character.split(',').filter(Boolean)) {
        KeywordsService.addKeyword('character', ch.trim());
      }
    }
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

  /**
   * 管理员删除图片（不检查所有权）
   */
  static async deleteImageById(imageId) {
    const db = getDatabase();
    const image = db.prepare('SELECT * FROM images WHERE id = ?').get(imageId);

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

  static findByPhash(phash) {
    const db = getDatabase();
    return db.prepare('SELECT id, file_path, work, character, phash FROM images WHERE phash IS NOT NULL').all();
  }
}
