/**
 * 批量更新现有图片的 EXIF 数据
 * 读取所有图片的原图，解析 EXIF，更新数据库
 */

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs/promises';
import { getDatabase } from '../src/database/connection.js';
import { ImageService } from '../src/services/image.service.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '..');

async function batchUpdateExif() {
  const db = getDatabase();

  // 获取所有图片
  const images = db.prepare('SELECT id, file_path, capture_date, city FROM images').all();

  console.log(`Found ${images.length} images to process...`);

  let updated = 0;
  let errors = 0;

  for (const img of images) {
    try {
      const fullPath = join(PROJECT_ROOT, img.file_path);

      // 检查文件是否存在
      try {
        await fs.access(fullPath);
      } catch {
        console.log(`Image ${img.id}: File not found, skipping`);
        errors++;
        continue;
      }

      // 解析 EXIF 数据
      const exifData = await ImageService.extractExifData(fullPath);

      if (exifData) {
        let needsUpdate = false;
        const updates = [];

        // 更新拍摄日期
        if (exifData.captureDate && !img.capture_date) {
          updates.push(`capture_date = '${exifData.captureDate}'`);
          needsUpdate = true;
        }

        // 如果有 GPS 坐标，可以调用反向地理编码 API 获取城市名
        if (exifData.gpsLat && exifData.gpsLon && !img.city) {
          // 这里可以调用地理编码服务
          // const cityName = await reverseGeocode(exifData.gpsLat, exifData.gpsLon);
          // if (cityName) {
          //   updates.push(`city = '${cityName}'`);
          //   needsUpdate = true;
          // }
          console.log(`Image ${img.id}: GPS found (${exifData.gpsLat}, ${exifData.gpsLon}) - reverse geocoding not implemented`);
        }

        if (needsUpdate) {
          const sql = `UPDATE images SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ${img.id}`;
          db.prepare(sql).run();
          console.log(`Image ${img.id}: Updated - ${updates.join(', ')}`);
          updated++;
        } else {
          console.log(`Image ${img.id}: No updates needed`);
        }
      } else {
        console.log(`Image ${img.id}: No EXIF data found`);
      }
    } catch (error) {
      console.error(`Image ${img.id}: Error - ${error.message}`);
      errors++;
    }
  }

  console.log(`\n=== Batch Update Complete ===`);
  console.log(`Total: ${images.length} images`);
  console.log(`Updated: ${updated} images`);
  console.log(`Errors: ${errors} images`);

  db.close();
}

// 运行批量更新
batchUpdateExif().catch(console.error);
