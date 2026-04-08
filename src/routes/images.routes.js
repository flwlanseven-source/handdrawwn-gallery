import { Router } from 'express';
import multer from 'multer';
import { ImageService } from '../services/image.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { addToAIQueue } from '../services/image-ai-queue.js';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const router = Router();
const __dirname = dirname(fileURLToPath(import.meta.url));

// 配置 multer
const upload = multer({
  dest: join(__dirname, '../../uploads/temp/'),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 50 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  }
});

// 获取图片列表
router.get('/', async (req, res) => {
  try {
    const { type, value, page, limit } = req.query;
    const filters = {};
    if (type && value) {
      filters.type = type;
      filters.value = value;
    }
    const result = await ImageService.getAllImages(
      filters,
      parseInt(page) || 1,
      parseInt(limit) || 50
    );
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch images' });
  }
});

// 获取单张图片详情
router.get('/:id', async (req, res) => {
  try {
    const image = await ImageService.getImageById(parseInt(req.params.id));
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }
    res.json(image);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch image' });
  }
});

// AI 状态查询
router.get('/:id/ai-status', authMiddleware, async (req, res) => {
  try {
    const image = await ImageService.getImageById(parseInt(req.params.id));
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }
    res.json({
      aiStatus: image.ai_status,
      aiError: image.ai_error,
      work: image.work,
      character: image.character,
      album: image.album
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch AI status' });
  }
});

// 上传图片
router.post('/', authMiddleware, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const { title } = req.body;
    const result = await ImageService.processImage(req.file.path, req.user.id, { title });

    // 将图片加入 AI 识别队列
    const imageUrl = `http://localhost:${process.env.PORT || 3000}${result.thumbPath}`;
    addToAIQueue(result.id, imageUrl);

    res.status(202).json({
      message: 'Image uploaded successfully, AI processing queued',
      image: {
        id: result.id,
        originalPath: result.originalPath,
        thumbPath: result.thumbPath,
        previewPath: result.previewPath,
        aiStatus: 'pending'
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to upload image' });
  }
});

// 更新图片信息
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const image = await ImageService.getImageById(parseInt(req.params.id));
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }
    if (image.user_id !== req.user.id && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await ImageService.updateImage(parseInt(req.params.id), req.body);
    res.json({ message: 'Image updated' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update image' });
  }
});

// 置顶/取消置顶
router.post('/:id/pin', authMiddleware, async (req, res) => {
  try {
    const { isPinned } = req.body;
    const image = await ImageService.getImageById(parseInt(req.params.id));
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Only admins can pin images' });
    }

    await ImageService.pinImage(parseInt(req.params.id), isPinned);
    res.json({ message: 'Image pinned status updated' });
  } catch (error) {
    if (error.message.includes('Maximum')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to update pin status' });
  }
});

// 删除图片
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    await ImageService.deleteImage(parseInt(req.params.id), req.user.id);
    res.json({ message: 'Image deleted' });
  } catch (error) {
    if (error.message === 'Image not found') {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to delete image' });
  }
});

export default router;
