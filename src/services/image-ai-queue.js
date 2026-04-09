import { AIService } from './ai.service.js';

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

  while (aiQueue.length > 0) {
    const job = aiQueue.shift();
    try {
      await AIService.processImageAI(job.imageId, job.imagePath);
    } catch (error) {
      console.error(`AI processing failed for image ${job.imageId}:`, error);
    }
  }

  isProcessing = false;
}

// 启动后台处理循环
setInterval(() => {
  console.log(`AI Queue: length=${aiQueue.length}, isProcessing=${isProcessing}`);
  processAIQueue().catch((err) => {
    console.error('AI Queue error:', err);
  });
}, 2000);
