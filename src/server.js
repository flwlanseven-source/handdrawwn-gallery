// 加载环境变量
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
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

// 静态文件服务
app.use('/uploads', express.static(join(__dirname, '../uploads')));
app.use(express.static(join(__dirname, '../public')));

// API 路由
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/images', imagesRoutes);

// SPA fallback - 所有未知路由返回 index.html
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, '../public/index.html'));
});

// 错误处理
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
