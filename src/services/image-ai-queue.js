import { AIService } from './ai.service.js';
import { getDatabase } from '../database/connection.js';
import { join } from 'path';

// 简单的内存队列（生产环境可使用 Redis 或 Bull）
const aiQueue = [];
let isProcessing = false;

// 并发控制：同时处理 2 个 AI 请求（避免 API 限流）
const AI_CONCURRENCY = 2;

export function addToAIQueue(imageId, imagePath) {
  aiQueue.push({ imageId, imagePath, addedAt: Date.now() });
}

export function clearAIQueue() {
  aiQueue.length = 0;
  isProcessing = false;
}

export async function processAIQueue() {
  if (isProcessing || aiQueue.length === 0) {
    return;
  }

  isProcessing = true;

  // 分批处理，每批并发数为 AI_CONCURRENCY
  while (aiQueue.length > 0) {
    const batch = aiQueue.splice(0, AI_CONCURRENCY);

    // 并发处理当前批次
    await Promise.allSettled(
      batch.map(async (job) => {
        try {
          await AIService.processImageAI(job.imageId, job.imagePath);
          console.log(`[AI Queue] Processed image ${job.imageId}`);
        } catch (error) {
          console.error(`AI processing failed for image ${job.imageId}:`, error.message);
        }
      })
    );

    // 批次之间延迟 500ms，避免 API 限流
    if (aiQueue.length > 0) {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  isProcessing = false;
}

// 启动时加载所有 pending 状态的图片
async function loadPendingImages() {
  try {
    const db = getDatabase();
    const pendingImages = db.prepare("SELECT id, thumb_path FROM images WHERE ai_status = 'pending'").all();

    for (const img of pendingImages) {
      // 使用 process.cwd() 获取完整路径
      const fullPath = join(process.cwd(), img.thumb_path);
      aiQueue.push({ imageId: img.id, imagePath: fullPath, addedAt: Date.now() });
    }

    if (pendingImages.length > 0) {
      console.log(`Loaded ${pendingImages.length} pending images for AI processing`);
    }
  } catch (error) {
    console.error('Failed to load pending images:', error);
  }
}

// 启动时加载 pending 图片
loadPendingImages();

// 启动后台处理循环
setInterval(() => {
  processAIQueue().catch(console.error);
}, 2000);
