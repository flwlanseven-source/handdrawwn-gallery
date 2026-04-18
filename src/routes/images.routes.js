import { Router } from 'express';
import multer from 'multer';
import { ImageService } from '../services/image.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { addToAIQueue } from '../services/image-ai-queue.js';
import { getDatabase } from '../database/connection.js';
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

// 获取自动补全关键词
router.get('/keywords', async (req, res) => {
  try {
    const { KeywordsService } = await import('../services/keywords.service.js');
    const keywords = KeywordsService.getKeywords();

    // 也加入人工校正中的值
    try {
      const db = getDatabase();
      const corrections = db.prepare("SELECT field_name, corrected_value FROM corrections WHERE corrected_value IS NOT NULL").all();
      for (const c of corrections) {
        if (c.field_name === 'work' && !keywords.works.includes(c.corrected_value)) {
          keywords.works.push(c.corrected_value);
        } else if (c.field_name === 'character' && !keywords.characters.includes(c.corrected_value)) {
          keywords.characters.push(c.corrected_value);
        }
      }
      keywords.works.sort();
      keywords.characters.sort();
    } catch (e) { /* ignore */ }

    res.json(keywords);
  } catch (error) {
    res.json({ works: [], characters: [] });
  }
});

// === 标签管理（仅 Admin）===

// 获取标签库
router.get('/admin/tags', authMiddleware, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const { KeywordsService } = await import('../services/keywords.service.js');
    res.json(KeywordsService.getKeywords());
  } catch (error) {
    res.json({ works: [], characters: [] });
  }
});

// 新增标签
router.post('/admin/tags', authMiddleware, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const { type, value } = req.body;
    if (!type || !value || !['work', 'character'].includes(type)) {
      return res.status(400).json({ error: 'type must be "work" or "character", value is required' });
    }
    const { KeywordsService } = await import('../services/keywords.service.js');
    KeywordsService.addKeyword(type, value);
    res.json({ message: 'Tag added', keywords: KeywordsService.getKeywords() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to add tag' });
  }
});

// 删除标签
router.delete('/admin/tags', authMiddleware, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const { type, value } = req.body;
    if (!type || !value || !['work', 'character'].includes(type)) {
      return res.status(400).json({ error: 'type must be "work" or "character", value is required' });
    }
    const { KeywordsService } = await import('../services/keywords.service.js');
    KeywordsService.removeKeyword(type, value);
    res.json({ message: 'Tag removed', keywords: KeywordsService.getKeywords() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove tag' });
  }
});

// 修改标签（重命名）
router.put('/admin/tags', authMiddleware, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const { type, oldValue, newValue } = req.body;
    if (!type || !oldValue || !newValue || !['work', 'character'].includes(type)) {
      return res.status(400).json({ error: 'type, oldValue, newValue are required; type must be "work" or "character"' });
    }
    const { KeywordsService } = await import('../services/keywords.service.js');
    KeywordsService.renameKeyword(type, oldValue, newValue);
    res.json({ message: 'Tag renamed', keywords: KeywordsService.getKeywords() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to rename tag' });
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
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const { title } = req.body;
    const result = await ImageService.processImage(req.file.path, req.user.id, { title });

    // 将图片加入 AI 识别队列（测试环境跳过）
    if (process.env.NODE_ENV !== 'test') {
      addToAIQueue(result.id, result.thumbPath);
    }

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
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const image = await ImageService.getImageById(parseInt(req.params.id));
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }

    const imageId = parseInt(req.params.id);
    await ImageService.updateImage(imageId, req.body, { previousValues: image });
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

// 旋转图片
router.post('/:id/rotate', authMiddleware, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const { direction } = req.body;
    if (!['left', 'right'].includes(direction)) {
      return res.status(400).json({ error: 'direction must be "left" or "right"' });
    }
    const imageId = parseInt(req.params.id);
    const image = await ImageService.getImageById(imageId);
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }

    const current = image.rotation || 0;
    const delta = direction === 'right' ? 90 : -90;
    const newRotation = ((current + delta) % 360 + 360) % 360;

    const db = getDatabase();
    db.prepare('UPDATE images SET rotation = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(newRotation, imageId);

    res.json({ rotation: newRotation });
  } catch (error) {
    res.status(500).json({ error: 'Failed to rotate image' });
  }
});

// 批量上传图片（并行处理）
router.post('/bulk', authMiddleware, upload.array('images', 20), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No image files provided' });
    }

    // 并行处理所有图片，限制并发数为 3（避免 IO 瓶颈）
    const concurrencyLimit = 3;
    const results = {
      uploaded: [],
      failed: []
    };

    // 分批次处理
    const batches = [];
    for (let i = 0; i < req.files.length; i += concurrencyLimit) {
      batches.push(req.files.slice(i, i + concurrencyLimit));
    }

    for (const batch of batches) {
      const batchResults = await Promise.allSettled(
        batch.map(async (file) => {
          const result = await ImageService.processImage(file.path, req.user.id, {});
          if (process.env.NODE_ENV !== 'test') {
            addToAIQueue(result.id, result.thumbPath);
          }
          return {
            id: result.id,
            originalPath: result.originalPath,
            thumbPath: result.thumbPath,
            previewPath: result.previewPath
          };
        })
      );

      batchResults.forEach((promiseResult, index) => {
        if (promiseResult.status === 'fulfilled') {
          results.uploaded.push(promiseResult.value);
        } else {
          results.failed.push({
            filename: batch[index].originalname,
            error: promiseResult.reason?.message || 'Unknown error'
          });
        }
      });
    }

    // 简化响应，避免 NPS 反向代理 502 错误
    res.status(202).json({
      message: `Successfully uploaded ${results.uploaded.length} images`,
      count: results.uploaded.length,
      failed: results.failed.length
    });
  } catch (error) {
    console.error('Bulk upload error:', error);
    res.status(500).json({ error: 'Failed to upload images' });
  }
});

// 获取所有标签（用于筛选器）
router.get('/tags/list', async (req, res) => {
  try {
    const db = getDatabase();
    const tags = db.prepare('SELECT * FROM tags ORDER BY type, name').all();

    // 按类型分组
    const grouped = {
      theme: [],
      character: [],
      custom: [],
      work: [],
      album: []
    };

    tags.forEach(tag => {
      if (grouped[tag.type]) {
        grouped[tag.type].push(tag);
      }
    });

    res.json(grouped);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tags' });
  }
});

// 获取所有相册（按 album 字段分组）
router.get('/albums/list', async (req, res) => {
  try {
    const db = getDatabase();
    const albums = db.prepare(`
      SELECT album, COUNT(*) as count,
             GROUP_CONCAT(thumb_path) as thumbs,
             MIN(created_at) as firstDate
      FROM images
      WHERE album IS NOT NULL AND album != ''
      GROUP BY album
      ORDER BY firstDate DESC
    `).all();

    res.json(albums);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch albums' });
  }
});

// 获取单张图片的标签
router.get('/:id/tags', async (req, res) => {
  try {
    const db = getDatabase();
    const imageId = parseInt(req.params.id);

    const image = await ImageService.getImageById(imageId);
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }

    const tags = db.prepare(`
      SELECT t.* FROM tags t
      JOIN image_tags it ON t.id = it.tag_id
      WHERE it.image_id = ?
    `).all(imageId);

    res.json({
      imageId,
      tags
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch image tags' });
  }
});

// 更新图片的标签
router.post('/:id/tags', authMiddleware, async (req, res) => {
  try {
    const db = getDatabase();
    const imageId = parseInt(req.params.id);
    const { tags } = req.body; // 标签 ID 数组

    const image = await ImageService.getImageById(imageId);
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }

    // 检查权限
    if (image.user_id !== req.user.id && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // 删除现有标签关联
    db.prepare('DELETE FROM image_tags WHERE image_id = ?').run(imageId);

    // 添加新标签关联
    if (tags && Array.isArray(tags)) {
      const stmt = db.prepare('INSERT OR IGNORE INTO image_tags (image_id, tag_id) VALUES (?, ?)');
      for (const tagId of tags) {
        stmt.run(imageId, tagId);
      }
    }

    res.json({ message: 'Tags updated' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update tags' });
  }
});

// 删除图片
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const imageId = parseInt(req.params.id);
    const image = await ImageService.getImageById(imageId);
    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }
    await ImageService.deleteImageById(imageId);
    res.json({ message: 'Image deleted' });
  } catch (error) {
    if (error.message === 'Image not found') {
      return res.status(404).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to delete image' });
  }
});

export default router;
