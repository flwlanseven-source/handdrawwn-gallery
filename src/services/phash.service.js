import sharp from 'sharp';

export class PhashService {
  /**
   * 计算图片的平均感知哈希 (Average Hash)
   * sharp resize 到 8x8 灰度图 → 计算像素均值 → 64-bit 哈希
   * @param {string|Buffer} source - 图片文件路径或 Buffer
   * @returns {Promise<string>} 16 位十六进制哈希字符串 (64 bits)
   */
  static async compute(source) {
    const { data, info } = await sharp(source)
      .resize(8, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // data is Uint8Array of 64 pixel values (0-255)
    let sum = 0;
    for (let i = 0; i < 64; i++) {
      sum += data[i];
    }
    const avg = sum / 64;

    // Build 64-bit hash from bits
    let hash = 0n;
    for (let i = 0; i < 64; i++) {
      hash = (hash << 1n) | (data[i] >= avg ? 1n : 0n);
    }

    return hash.toString(16).padStart(16, '0');
  }

  /**
   * 计算两个 phash 的汉明距离
   * @param {string} hashA - 16位十六进制字符串
   * @param {string} hashB - 16位十六进制字符串
   * @returns {number} 汉明距离 (0-64)
   */
  static hammingDistance(hashA, hashB) {
    const a = BigInt('0x' + hashA);
    const b = BigInt('0x' + hashB);
    const xor = a ^ b;
    // Popcount: count set bits
    let count = 0;
    let v = xor;
    while (v > 0n) {
      if (v & 1n) count++;
      v = v >> 1n;
    }
    return count;
  }
}
