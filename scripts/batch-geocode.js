#!/usr/bin/env node
/**
 * 批量 GPS 反向地理编码脚本
 * 为所有包含 GPS 坐标但没有城市名称的图片更新城市信息
 * 用法：node scripts/batch-geocode.js
 */

import { getDatabase } from '../src/database/connection.js';
import { GeocodeService } from '../src/services/geocode.service.js';
import { join } from 'path';

async function batchGeocode() {
  const db = getDatabase();

  console.log('Starting batch GPS reverse geocoding...\n');

  // 获取所有有 GPS 坐标但没有城市名称的图片
  const images = db.prepare(`
    SELECT id, gps_lat, gps_lon, city
    FROM images
    WHERE (gps_lat IS NOT NULL AND gps_lon IS NOT NULL) AND city IS NULL
  `).all();

  if (images.length === 0) {
    console.log('No images need geocoding.');
    db.close();
    return;
  }

  console.log(`Found ${images.length} images to geocode.\n`);

  let updated = 0;
  let skipped = 0;
  let errors = 0;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const progress = `[${i + 1}/${images.length}]`;

    try {
      console.log(`${progress} Processing image ${img.id}...`);
      console.log(`  GPS: (${img.gps_lat}, ${img.gps_lon})`);

      // 使用 OpenStreetMap Nominatim API 进行反向地理编码
      const location = await GeocodeService.reverseGeocode(img.gps_lat, img.gps_lon);

      if (location.city) {
        db.prepare(`
          UPDATE images
          SET city = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(location.city, img.id);
        console.log(`  ✓ Updated city to "${location.city}"`);
        updated++;
      } else {
        console.log(`  - No city name found`);
        skipped++;
      }

      // 添加延迟避免 API 限流
      await new Promise(resolve => setTimeout(resolve, 1500));
    } catch (error) {
      console.error(`  ✗ Error: ${error.message}`);
      errors++;
    }
  }

  console.log('\n=== Batch Geocoding Complete ===');
  console.log(`Updated: ${updated}`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Errors: ${errors}`);

  db.close();
}

// 执行批量处理
batchGeocode().catch(console.error);
