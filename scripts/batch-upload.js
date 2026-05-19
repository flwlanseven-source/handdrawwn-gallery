#!/usr/bin/env node
// 批量上传脚本：phash 去重 + 上传 + 加入 AI 队列
import 'dotenv/config';
import { readdir, stat, copyFile, mkdir } from 'fs/promises';
import { join, extname } from 'path';
import { getDatabase, closeDatabase } from '../src/database/connection.js';
import { PhashService } from '../src/services/phash.service.js';
import { ImageService } from '../src/services/image.service.js';
import { addToAIQueue } from '../src/services/image-ai-queue.js';
import { initDatabase } from '../src/database/init-database.js';

const CONCURRENT_UPLOADS = 3;
const PHASH_THRESHOLD = 5;
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp']);

async function getImageFiles(dir) {
  const entries = await readdir(dir);
  const files = [];
  for (const name of entries) {
    const fullPath = join(dir, name);
    const s = await stat(fullPath);
    if (s.isFile() && IMAGE_EXTS.has(extname(name).toLowerCase())) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

function isDuplicate(filePhash, dbPhashes) {
  for (const { phash } of dbPhashes) {
    if (!phash) continue;
    if (PhashService.hammingDistance(filePhash, phash) <= PHASH_THRESHOLD) {
      return true;
    }
  }
  return false;
}

async function uploadImage(filePath, userId) {
  const tempDir = join(process.cwd(), 'uploads', 'temp');
  await mkdir(tempDir, { recursive: true });
  const tempPath = join(tempDir, `batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${extname(filePath)}`);
  await copyFile(filePath, tempPath);

  const phash = await PhashService.compute(filePath);

  const result = await ImageService.processImage(tempPath, userId, {
    originalName: filePath.split('/').pop(),
    phash
  });

  return result;
}

async function main() {
  const uploadDir = process.argv[2];
  if (!uploadDir) {
    console.error('Usage: node scripts/batch-upload.js <directory>');
    process.exit(1);
  }

  console.log(`[Batch Upload] Starting...\n`);
  console.log(`[Batch Upload] Directory: ${uploadDir}`);

  // Init database
  initDatabase();
  const db = getDatabase();

  // Load existing phashes
  const dbPhashes = db.prepare('SELECT id, phash FROM images WHERE phash IS NOT NULL').all();
  console.log(`[Batch Upload] Loaded ${dbPhashes.length} existing phashes from DB\n`);

  // Get image files
  const imageFiles = await getImageFiles(uploadDir);
  console.log(`[Batch Upload] Found ${imageFiles.length} image files\n`);

  // Phase 1: Deduplicate
  const toUpload = [];
  let skipped = 0;
  for (const filePath of imageFiles) {
    const fileName = filePath.split('/').pop();
    try {
      const phash = await PhashService.compute(filePath);
      if (isDuplicate(phash, dbPhashes)) {
        console.log(`  [SKIP] ${fileName} (phash match)`);
        skipped++;
      } else {
        toUpload.push({ filePath, phash });
      }
    } catch (e) {
      console.warn(`  [ERROR] ${fileName}: ${e.message}`);
    }
  }
  console.log(`\n[Dedup] Skipped: ${skipped}, To upload: ${toUpload.length}\n`);

  // Phase 2: Upload
  const adminUser = db.prepare("SELECT id FROM users WHERE is_admin = 1 LIMIT 1").get();
  if (!adminUser) {
    console.error('[Batch Upload] No admin user found. Please create one first.');
    closeDatabase();
    process.exit(1);
  }
  const userId = adminUser.id;

  let uploaded = 0;
  let failed = 0;

  for (let i = 0; i < toUpload.length; i += CONCURRENT_UPLOADS) {
    const batch = toUpload.slice(i, i + CONCURRENT_UPLOADS);
    const promises = batch.map(async ({ filePath }) => {
      const fileName = filePath.split('/').pop();
      try {
        const result = await uploadImage(filePath, userId);
        addToAIQueue(result.id, result.thumbPath);
        return { success: true, fileName };
      } catch (e) {
        return { success: false, fileName, error: e.message };
      }
    });

    const results = await Promise.allSettled(promises);
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value.success) {
        uploaded++;
        console.log(`  [UPLOADED] ${r.value.fileName} (${uploaded}/${toUpload.length})`);
      } else {
        failed++;
        const err = r.status === 'rejected' ? r.reason?.message : (r.value.error || 'unknown');
        console.error(`  [FAILED] ${r.status === 'rejected' ? 'unknown' : r.value.fileName}: ${err}`);
      }
    }
  }

  // Summary
  console.log(`\n=== Batch Upload Complete ===`);
  console.log(`Total files:  ${imageFiles.length}`);
  console.log(`Skipped:      ${skipped}`);
  console.log(`Uploaded:     ${uploaded}`);
  console.log(`Failed:       ${failed}`);
  console.log(`\n[AI Queue] AI processing will start automatically in background.`);

  closeDatabase();
}

main().catch(e => {
  console.error('Fatal error:', e);
  closeDatabase();
  process.exit(1);
});
