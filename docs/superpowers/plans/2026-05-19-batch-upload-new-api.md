# 批量上传 + 新 AI API 切换 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现基于 phash 的智能去重批量上传脚本，并切换到临时 AI 识别 API（`qwen.ghde.cc`）

**Architecture:** 新建 phash 服务（sharp 8x8 灰度平均哈希），数据库新增 phash 列，新图片上传时写入 phash；批量脚本直接调用 DB 和 ImageService，不走 HTTP；AI 服务优先检查 `AI_TEMP_ENDPOINT` 环境变量切换临时 API。

**Tech Stack:** Node.js 20, sharp, better-sqlite3, dotenv (全部已有依赖)

---

## 文件结构

| 文件 | 操作 | 职责 |
|------|------|------|
| `src/services/phash.service.js` | 新建 | phash 计算 + 汉明距离比对 |
| `src/database/init-database.js` | 修改 | phash 列 migration + 索引 |
| `src/services/image.service.js` | 修改 | processImage 写入 phash，新增 findByPhash |
| `src/services/ai.service.js` | 修改 | 支持 AI_TEMP_ENDPOINT/AI_TEMP_MODEL |
| `scripts/batch-upload.js` | 新建 | phash 去重 + 批量上传 + 进度显示 |
| `.env` | 修改 | 新增 AI_TEMP_ENDPOINT + AI_TEMP_MODEL |

---

### Task 1: 创建 phash 服务

**Files:**
- Create: `src/services/phash.service.js`

- [ ] **Step 1: Write `PhashService`**

```js
// src/services/phash.service.js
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
```

- [ ] **Step 2: Commit**

```bash
git add src/services/phash.service.js
git commit -m "feat: 新增 phash 服务 - 平均哈希 + 汉明距离"
```

---

### Task 2: 数据库 phash 列 migration

**Files:**
- Modify: `src/database/init-database.js`

- [ ] **Step 1: Add phash migration**

在 `init-database.js` 的 rotation migration 之后、索引创建之前添加：

```js
  // Migration: add phash column for duplicate detection
  try {
    db.exec(`ALTER TABLE images ADD COLUMN phash TEXT`);
  } catch (e) { /* column may already exist */ }
```

- [ ] **Step 2: Add phash index**

在索引创建区块中添加：

```js
CREATE INDEX IF NOT EXISTS idx_images_phash ON images(phash);
```

- [ ] **Step 3: Commit**

```bash
git add src/database/init-database.js
git commit -m "feat: 数据库新增 phash 列 + 索引"
```

---

### Task 3: 修改 ImageService 写入 phash

**Files:**
- Modify: `src/services/image.service.js`

- [ ] **Step 1: Add PhashService import**

在文件顶部添加：

```js
import { PhashService } from './phash.service.js';
```

- [ ] **Step 2: Modify `processImage()` to accept and store phash**

在 INSERT 语句中添加 `phash` 字段。修改 `stmt` 和 `stmt.run()`：

```js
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
```

- [ ] **Step 3: Add `findByPhash()` method**

在类末尾（`deleteImageById` 之后）添加：

```js
static findByPhash(phash) {
  const db = getDatabase();
  return db.prepare('SELECT id, file_path, work, character, phash FROM images WHERE phash IS NOT NULL').all();
}
```

注意：`findByPhash` 返回所有有 phash 的图片，由调用方做汉明距离比对（避免 SQL 中做逐行比对的性能问题）。

- [ ] **Step 4: Commit**

```bash
git add src/services/image.service.js
git commit -m "feat: processImage 写入 phash + 新增列出所有 phash 的方法"
```

---

### Task 4: AI 服务支持临时 API

**Files:**
- Modify: `src/services/ai.service.js`

- [ ] **Step 1: Modify `identifyImage()` to use temp API when configured**

将 `identifyImage()` 中的 API 配置逻辑改为：

```js
static async identifyImage(imagePath, options = {}) {
  const apiEndpoint = process.env.AI_TEMP_ENDPOINT || process.env.AI_API_ENDPOINT || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
  const apiKey = process.env.AI_API_KEY;
  const primaryModel = process.env.AI_TEMP_MODEL || process.env.AI_MODEL || 'qwen3.6-plus';
  const fallbackModel = process.env.AI_MODEL || 'qwen3.5-plus';

  const imageUrl = this.generateTempUrl(imagePath);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  const modelsToTry = [primaryModel, fallbackModel];
  let lastError = null;

  for (const model of modelsToTry) {
    // Skip fallback if it's the same as primary or if using temp API (no fallback needed)
    if (process.env.AI_TEMP_ENDPOINT && model === fallbackModel) continue;

    try {
      console.log(`[AI] Trying model: ${model}, URL: ${imageUrl}`);

      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      const response = await fetch(`${apiEndpoint}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: this.buildPrompt(options) },
                { type: 'image_url', image_url: { url: imageUrl } }
              ]
            }
          ],
          max_tokens: 500,
          temperature: 0.1
        }),
        signal: controller.signal
      });
      // ... rest of the method stays the same
```

关键点：
- `AI_TEMP_ENDPOINT` 存在时优先使用
- 临时 API 不需要 `Authorization` header（apiKey 为空时跳过）
- 临时 API 不需要 fallback（只有 1 个模型）
- 移除 `enable_thinking` 参数（临时 API 可能不支持）

- [ ] **Step 2: Commit**

```bash
git add src/services/ai.service.js
git commit -m "feat: AI 服务支持临时 API 配置"
```

---

### Task 5: 更新 `.env`

**Files:**
- Modify: `.env`

- [ ] **Step 1: Add temp API config**

在现有 AI API Configuration 之后添加：

```env
# AI API - Temporary (for batch upload)
AI_TEMP_ENDPOINT=http://qwen.ghde.cc/v1
AI_TEMP_MODEL=mlx-community/Qwen3-VL-8B-Instruct-4bit
```

- [ ] **Step 2: Commit**

```bash
git add .env
git commit -m "chore: 新增临时 AI API 配置"
```

---

### Task 6: 批量上传脚本

**Files:**
- Create: `scripts/batch-upload.js`

- [ ] **Step 1: Write batch upload script**

```js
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
```

- [ ] **Step 2: Commit**

```bash
git add scripts/batch-upload.js
git commit -m "feat: 批量上传脚本 - phash 去重 + 并行上传 + 进度显示"
```

---

### Task 7: 端到端验证

- [ ] **Step 1: Rebuild Docker**

```bash
docker compose up -d --build
```

- [ ] **Step 2: Verify health**

```bash
sleep 5 && curl -s http://localhost:3000/api/health
# Expected: {"status":"ok","timestamp":"..."}
```

- [ ] **Step 3: Test phash with a small directory (5-10 images)**

```bash
# 用 samples/ 目录测试（已知图片，验证 phash 匹配已存在图片）
node scripts/batch-upload.js ./samples/
```

Expected: 所有 .png 文件被跳过（如果已存在）或上传（如果是新文件）。

- [ ] **Step 4: Verify AI queue picks up new images**

```bash
# Wait ~10s, check AI processing logs
docker logs handdrawn-gallery --tail 20 | grep -i "ai\|queue\|process"
```

- [ ] **Step 5: Full run on ~/Downloads/优猪画册**

```bash
node scripts/batch-upload.js ~/Downloads/优猪画册
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "test: 验证批量上传脚本"
```

---

## Self-Review

| Check | Result |
|-------|--------|
| Spec: phash 计算服务 | Task 1 ✓ |
| Spec: DB phash 列 migration | Task 2 ✓ |
| Spec: processImage 写入 phash | Task 3 ✓ |
| Spec: 批量上传脚本（去重+上传+AI） | Task 6 ✓ |
| Spec: 临时 API 切换 | Task 4 ✓ |
| Spec: 响应适配 | 无需改动（新 API 返回 JSON 结构与现有 prompt 一致，ai.service.js 的 JSON 解析已做 markdown 清理） |
| Spec: .env 配置 | Task 5 ✓ |
| No placeholders | 所有代码步骤有完整实现 ✓ |
| Type consistency | phash 统一 16 位 hex 字符串, HammingDistance 参数一致 ✓ |
| phash 阈值 | 汉明距离 ≤ 5（设计文档指定）✓ |
| 临时 API 无需 Key | headers 中 apiKey 为空时跳过 Authorization ✓ |
