import { AIService } from './ai.service.js';
import { getDatabase } from '../database/connection.js';
import { join } from 'path';

// 简单的内存队列（生产环境可使用 Redis 或 Bull）
const aiQueue = [];
let isProcessing = false;

export function addToAIQueue(imageId, imagePath) {
  aiQueue.push({ imageId, imagePath, addedAt: Date.now() });
}

export async function processAIQueue() {
  if (isProcessing || aiQueue.length === 0) {
    return;
  }

  isProcessing = true;
  console.log(`Processing AI queue, ${aiQueue.length} items`);

  while (aiQueue.length > 0) {
    const job = aiQueue.shift();
    console.log(`Processing image ${job.imageId}: ${job.imagePath}`);
    try {
      const result = await AIService.processImageAI(job.imageId, job.imagePath);
      console.log(`Image ${job.imageId} AI processing result:`, result);
    } catch (error) {
      console.error(`AI processing failed for image ${job.imageId}:`, error);
    }
  }

  isProcessing = false;
  console.log('AI queue processing complete');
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
