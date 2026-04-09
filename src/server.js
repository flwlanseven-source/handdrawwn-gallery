// 加载环境变量
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { initDatabase } from './database/init-database.js';
import authRoutes from './routes/auth.routes.js';
import imagesRoutes from './routes/images.routes.js';
import healthRoutes from './routes/health.routes.js';

// AI 队列会自动启动后台处理循环
import './services/image-ai-queue.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// 初始化数据库
initDatabase();

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// API 路由 - 必须在静态文件服务之前
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/images', imagesRoutes);

// 静态文件服务 - 优先使用构建的 dist 文件，如果没有则使用源码
const distPath = join(__dirname, '../public/dist');
const useDist = fs.existsSync(join(distPath, 'index.html'));

if (useDist) {
  console.log('Serving built files from dist/');
  app.use('/uploads', express.static(join(__dirname, '../uploads')));
  app.use(express.static(distPath));
  // SPA fallback for dist
  app.get('*', (req, res) => {
    res.sendFile(join(distPath, 'index.html'));
  });
} else {
  console.log('Serving source files from public/');
  app.use('/uploads', express.static(join(__dirname, '../uploads')));
  app.use(express.static(join(__dirname, '../public')));
  // SPA fallback for source
  app.get('*', (req, res) => {
    res.sendFile(join(__dirname, '../public/index.html'));
  });
}

// 错误处理
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
