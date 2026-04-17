/**
 * GPS 反向地理编码服务
 * 使用高德地图 API 将坐标转换为地址
 * API 文档：https://lbs.amap.com/api/webservice/guide/api/georegeo
 */

// 内存缓存：坐标 -> 城市结果
const cache = new Map();

export class GeocodeService {
  /**
   * 将 GPS 坐标转换为城市名称
   * @param {number} lat - 纬度
   * @param {number} lon - 经度
   * @returns {Promise<{city: string, province: string, district: string}>}
   */
  static async reverseGeocode(lat, lon) {
    // 生成缓存 key（保留 4 位小数，约 10 米精度）
    const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;

    // 检查缓存
    if (cache.has(cacheKey)) {
      const cached = cache.get(cacheKey);
      console.log(`[Geocode/Cache] Hit: ${cacheKey} -> ${cached.city}`);
      return cached;
    }

    // 使用高德地图 API（需要 API Key）
    // 也可以使用百度地图：https://lbsyun.baidu.com/index.php?title=webapi/guide/webservice-geocoding
    const apiKey = process.env.GEocode_API_KEY || '';

    // 如果配置了高德 API Key，使用高德
    if (apiKey) {
      const result = await this.geocodeWithAmap(lat, lon, apiKey);
      cache.set(cacheKey, result);
      return result;
    }

    // 否则使用免费的 OpenStreetMap Nominatim（需要国际网络）
    const result = await this.geocodeWithNominatim(lat, lon);
    cache.set(cacheKey, result);
    return result;
  }

  /**
   * 清除缓存（用于测试）
   */
  static clearCache() {
    cache.clear();
  }

  /**
   * 获取缓存统计
   */
  static getCacheStats() {
    return { size: cache.size };
  }

  /**
   * 使用高德地图 API
   */
  static async geocodeWithAmap(lat, lon, apiKey) {
    const url = `https://restapi.amap.com/v3/geocode/regeo?location=${lon},${lat}&key=${apiKey}&radius=1000&extensions=all`;

    try {
      await this.delay(200);

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.status === '1' && data.regeocode) {
        const address = data.regeocode.addressComponent || {};
        const result = {
          city: address.city || address.province || null,
          province: address.province || null,
          district: address.district || null
        };

        console.log(`[Geocode/Amap] ${lat}, ${lon} -> ${result.city}`);
        return result;
      }

      console.log('[Geocode/Amap] No valid response');
      return { city: null, province: null, district: null };
    } catch (error) {
      console.error('[Geocode/Amap] Error:', error.message);
      return { city: null, province: null, district: null };
    }
  }

  /**
   * 使用 OpenStreetMap Nominatim API
   */
  static async geocodeWithNominatim(lat, lon) {
    const userAgent = 'HandDrawnGallery/1.0';
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=zh-CN,zh`;

    try {
      await this.delay(2000);

      const response = await fetch(url, {
        headers: {
          'User-Agent': userAgent,
          'Accept-Language': 'zh-CN,zh'
        },
        signal: AbortSignal.timeout(10000)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      const address = data.address || {};
      const result = {
        city: address.city || address.town || address.village || address.county || address.state || null,
        province: address.state || null,
        district: address.county || null
      };

      console.log(`[Geocode/OSM] ${lat}, ${lon} -> ${result.city || 'Unknown'}`);

      return result;
    } catch (error) {
      console.error('[Geocode/OSM] Error:', error.message);

      // 备用方案：根据坐标范围估算城市
      return this.estimateLocation(lat, lon);
    }
  }

  /**
   * 根据 GPS 坐标估算位置（备用方案）
   */
  static estimateLocation(lat, lon) {
    // 简单的坐标范围映射，用于演示
    const locations = [
      // 中国重庆范围
      { name: '重庆', latMin: 28, latMax: 32, lonMin: 105, lonMax: 110 },
      // 泰国清迈范围
      { name: '清迈', latMin: 18, latMax: 20, lonMin: 98, lonMax: 100 },
      // 日本东京
      { name: '东京', latMin: 35, latMax: 36, lonMin: 139, lonMax: 140 },
    ];

    for (const loc of locations) {
      if (lat >= loc.latMin && lat <= loc.latMax && lon >= loc.lonMin && lon <= loc.lonMax) {
        console.log(`[Geocode/Estimate] ${lat}, ${lon} -> ${loc.name} (estimated)`);
        return { city: loc.name, province: null, district: null };
      }
    }

    console.log(`[Geocode/Estimate] ${lat}, ${lon} -> Unknown`);
    return { city: null, province: null, district: null };
  }

  /**
   * 延迟函数
   * @param {number} ms - 延迟毫秒数
   */
  static delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 批量处理图片的 GPS 反向地理编码
   * @returns {Promise<{updated: number, errors: number}>}
   */
  static async batchGeocodeImages() {
    const { getDatabase } = await import('../database/connection.js');
    const { ImageService } = await import('./image.service.js');
    const { join } = await import('path');

    const db = getDatabase();

    // 获取所有图片，重新读取 GPS 数据
    const images = db.prepare('SELECT id, file_path, city FROM images').all();

    let updated = 0;
    let errors = 0;

    for (const img of images) {
      // 如果已经有 city，跳过
      if (img.city) {
        console.log(`Image ${img.id}: Already has city "${img.city}", skipping`);
        continue;
      }

      try {
        const fullPath = join(process.cwd(), img.file_path);
        const exifData = await ImageService.extractExifData(fullPath);

        if (exifData && exifData.gpsLat && exifData.gpsLon) {
          console.log(`Image ${img.id}: Found GPS (${exifData.gpsLat}, ${exifData.gpsLon})`);

          const location = await this.reverseGeocode(exifData.gpsLat, exifData.gpsLon);

          if (location.city) {
            db.prepare(`UPDATE images SET city = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
              .run(location.city, img.id);
            console.log(`Image ${img.id}: Updated city to "${location.city}"`);
            updated++;
          } else {
            console.log(`Image ${img.id}: No city name found for GPS`);
          }
        } else {
          console.log(`Image ${img.id}: No GPS data in EXIF`);
        }
      } catch (error) {
        console.error(`Image ${img.id}: Error - ${error.message}`);
        errors++;
      }
    }

    db.close();

    return { updated, errors };
  }
}
