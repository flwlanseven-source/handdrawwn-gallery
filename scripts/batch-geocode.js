/**
 * 批量更新图片的城市数据（通过 GPS 反向地理编码）
 */

import { GeocodeService } from '../src/services/geocode.service.js';

async function batchGeocode() {
  console.log('=== Starting GPS Reverse Geocoding ===\n');

  try {
    const result = await GeocodeService.batchGeocodeImages();

    console.log('\n=== Geocoding Complete ===');
    console.log(`Updated: ${result.updated} images`);
    console.log(`Errors: ${result.errors} images`);
  } catch (error) {
    console.error('Fatal error:', error);
  }
}

batchGeocode();
