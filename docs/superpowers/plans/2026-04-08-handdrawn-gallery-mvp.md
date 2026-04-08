# HandDrawn Gallery MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个运行在 NAS Docker 环境中的、AI 驱动的个人手绘漫画管理平台 MVP，包含用户认证、图片上传处理、AI 标签识别、瀑布流展示和标签驱动的分类浏览功能。

**Architecture:** 单体 Node.js 后端 (Express) + SQLite 数据库 + 前端静态文件服务。图片处理使用 Sharp 生成缩略图，AI 识别通过外部 VLM API 异步处理。前端基于 Vue 3 + Vite + TailwindCSS 构建单页应用。

**Tech Stack:** Node.js 20, Express, better-sqlite3, Sharp, JWT, Vue 3, Vite, TailwindCSS

---

## Phase 1: 环境搭建与基础认证

### Task 1.1: 项目初始化与 Docker Compose 配置

**Files:**
- Create: `package.json`
- Create: `docker-compose.yml`
- Create: `.env.example`
- Create: `.dockerignore`

- [ ] **Step 1: 创建 package.json**

```json
{
  "name": "handdrawn-gallery",
  "version": "1.0.0",
  "description": "AI-driven hand-drawn manga gallery platform",
  "main": "src/server.js",
  "type": "module",
  "scripts": {
    "dev": "node --watch src/server.js",
    "start": "node src/server.js",
    "test": "node --test tests/**/*.test.js",
    "test:watch": "node --test --watch tests/**/*.test.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "better-sqlite3": "^9.4.3",
    "jsonwebtoken": "^9.0.2",
    "bcryptjs": "^2.4.3",
    "sharp": "^0.33.2",
    "multer": "^1.4.5-lts.1",
    "uuid": "^9.0.1",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5"
  },
  "devDependencies": {
    "supertest": "^6.3.4"
  }
}
```

- [ ] **Step 2: 创建 docker-compose.yml**

```yaml
version: '3.8'

services:
  handdrawn-gallery:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: handdrawn-gallery
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
      - ./uploads:/app/uploads
    environment:
      - NODE_ENV=production
      - PORT=3000
      - JWT_SECRET=${JWT_SECRET}
      - AI_API_KEY=${AI_API_KEY}
      - AI_API_ENDPOINT=${AI_API_ENDPOINT}
      - AI_MODEL=${AI_MODEL}
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

- [ ] **Step 3: 创建 Dockerfile**

```dockerfile
FROM node:20-alpine

WORKDIR /app

# Install dependencies for Sharp
RUN apk add --no-cache vips-dev

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY src/ ./src/
COPY public/ ./public/

# Create data directories
RUN mkdir -p /app/data /app/uploads/originals /app/uploads/thumbs /app/uploads/previews

EXPOSE 3000

CMD ["node", "src/server.js"]
```

- [ ] **Step 4: 创建 .env.example**

```bash
# Server
NODE_ENV=development
PORT=3000

# JWT Secret - CHANGE IN PRODUCTION
JWT_SECRET=your-super-secret-jwt-key-change-in-prod

# AI API Configuration
AI_API_KEY=your-api-key-here
AI_API_ENDPOINT=https://api.siliconflow.cn/v1
AI_MODEL=Qwen/Qwen2.5-VL-72B-Instruct

# File Upload Limits
MAX_FILE_SIZE=52428800
```

- [ ] **Step 5: 创建 .dockerignore**

```
node_modules
npm-debug.log
.git
.gitignore
*.md
.DS_Store
data
uploads
.env
.env.local
```

- [ ] **Step 6: 初始化 git 并提交**

```bash
git init
git add package.json docker-compose.yml Dockerfile .env.example .dockerignore
git commit -m "feat: initial project setup with Docker configuration"
```

---

### Task 1.2: 数据库初始化与 Schema 创建

**Files:**
- Create: `src/database/init-database.js`
- Create: `src/database/connection.js`
- Create: `tests/database/init-database.test.js`

- [ ] **Step 1: 创建数据库连接模块**

```javascript
// src/database/connection.js
import Database from 'better-sqlite3';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

let db = null;

export function getDatabase() {
  if (!db) {
    const dbPath = process.env.NODE_ENV === 'test' 
      ? ':memory:' 
      : join(__dirname, '../../data/gallery.db');
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
  }
  return db;
}

export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
  }
}
```

- [ ] **Step 2: 创建数据库初始化脚本**

```javascript
// src/database/init-database.js
import { getDatabase } from './connection.js';

export function initDatabase() {
  const db = getDatabase();

  // 用户表
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      is_admin BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 图片主表
  db.exec(`
    CREATE TABLE IF NOT EXISTS images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT,
      description TEXT,
      file_path TEXT NOT NULL,
      thumb_path TEXT NOT NULL,
      preview_path TEXT,
      album TEXT,
      work TEXT,
      character TEXT,
      city TEXT,
      capture_date DATE,
      is_pinned BOOLEAN DEFAULT 0,
      pinned_at DATETIME,
      ai_status TEXT DEFAULT 'pending',
      ai_error TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 标签表
  db.exec(`
    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK(type IN ('theme', 'character', 'custom', 'work', 'album')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 图片 - 标签关联表
  db.exec(`
    CREATE TABLE IF NOT EXISTS image_tags (
      image_id INTEGER REFERENCES images(id) ON DELETE CASCADE,
      tag_id INTEGER REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (image_id, tag_id)
    )
  `);

  // 创建索引
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_images_user_id ON images(user_id);
    CREATE INDEX IF NOT EXISTS idx_images_is_pinned ON images(is_pinned);
    CREATE INDEX IF NOT EXISTS idx_images_created_at ON images(created_at);
    CREATE INDEX IF NOT EXISTS idx_images_ai_status ON images(ai_status);
    CREATE INDEX IF NOT EXISTS idx_image_tags_image_id ON image_tags(image_id);
    CREATE INDEX IF NOT EXISTS idx_image_tags_tag_id ON image_tags(tag_id);
  `);
}
```

- [ ] **Step 3: 创建数据库测试文件**

```javascript
// tests/database/init-database.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { initDatabase } from '../../src/database/init-database.js';

describe('Database Initialization', () => {
  let db;

  before(() => {
    process.env.NODE_ENV = 'test';
    initDatabase();
    db = getDatabase();
  });

  after(() => {
    closeDatabase();
  });

  it('should create users table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
    assert.ok(table, 'users table should exist');
  });

  it('should create images table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='images'").get();
    assert.ok(table, 'images table should exist');
  });

  it('should create tags table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tags'").get();
    assert.ok(table, 'tags table should exist');
  });

  it('should create image_tags table', () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='image_tags'").get();
    assert.ok(table, 'image_tags table should exist');
  });

  it('should have correct columns in images table', () => {
    const columns = db.prepare('PRAGMA table_info(images)').all();
    const columnNames = columns.map(c => c.name);
    const requiredColumns = ['id', 'user_id', 'title', 'file_path', 'thumb_path', 'is_pinned', 'ai_status', 'created_at'];
    requiredColumns.forEach(col => {
      assert.ok(columnNames.includes(col), `images table should have column: ${col}`);
    });
  });
});
```

- [ ] **Step 4: 运行测试验证**

```bash
npm test
```

Expected: All 5 tests PASS

- [ ] **Step 5: 创建 data 目录的 .gitkeep**

```bash
mkdir -p data uploads/originals uploads/thumbs uploads/previews
touch data/.gitkeep uploads/.gitkeep
```

- [ ] **Step 6: 提交**

```bash
git add src/database tests/database data .gitkeep
git commit -m "feat: database schema and connection module"
```

---

### Task 1.3: 用户认证模块 - 注册

**Files:**
- Create: `src/routes/auth.routes.js`
- Create: `src/services/user.service.js`
- Create: `tests/routes/auth.test.js`

- [ ] **Step 1: 创建用户服务层**

```javascript
// src/services/user.service.js
import bcrypt from 'bcryptjs';
import { getDatabase } from '../database/connection.js';

export class UserService {
  static async createUser(username, password) {
    const db = getDatabase();
    
    // 检查用户名是否已存在
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
      throw new Error('Username already exists');
    }

    // 判断是否是第一个注册用户（自动成为管理员）
    const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
    const isAdmin = userCount === 0;

    // 密码加密
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);

    const stmt = db.prepare('INSERT INTO users (username, password_hash, is_admin) VALUES (?, ?, ?)');
    const result = stmt.run(username, passwordHash, isAdmin ? 1 : 0);

    return { id: result.lastInsertRowid, username, isAdmin };
  }

  static async validateUser(username, password) {
    const db = getDatabase();
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    
    if (!user) {
      return null;
    }

    const isValid = bcrypt.compareSync(password, user.password_hash);
    if (!isValid) {
      return null;
    }

    return { id: user.id, username: user.username, isAdmin: !!user.is_admin };
  }

  static getUserById(userId) {
    const db = getDatabase();
    return db.prepare('SELECT id, username, is_admin FROM users WHERE id = ?').get(userId);
  }
}
```

- [ ] **Step 2: 创建认证路由**

```javascript
// src/routes/auth.routes.js
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { UserService } from '../services/user.service.js';

const router = Router();

// 注册
router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    if (username.length < 3 || username.length > 20) {
      return res.status(400).json({ error: 'Username must be 3-20 characters' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const user = await UserService.createUser(username, password);
    const token = jwt.sign({ userId: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: 'Registration successful',
      token,
      user: { id: user.id, username: user.username, isAdmin: user.isAdmin }
    });
  } catch (error) {
    if (error.message === 'Username already exists') {
      return res.status(409).json({ error: error.message });
    }
    res.status(500).json({ error: 'Registration failed' });
  }
});

// 登录
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const user = await UserService.validateUser(username, password);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ userId: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({
      message: 'Login successful',
      token,
      user: { id: user.id, username: user.username, isAdmin: user.isAdmin }
    });
  } catch (error) {
    res.status(500).json({ error: 'Login failed' });
  }
});

export default router;
```

- [ ] **Step 3: 创建认证测试文件**

```javascript
// tests/routes/auth.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import express from 'express';
import authRoutes from '../../src/routes/auth.routes.js';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';

describe('Auth Routes', () => {
  let app;
  let db;

  before(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();
    app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    db = getDatabase();
  });

  after(() => {
    closeDatabase();
  });

  it('should register first user as admin', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'admin', password: 'password123' });

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.token);
    assert.strictEqual(res.body.user.username, 'admin');
    assert.strictEqual(res.body.user.isAdmin, true);
  });

  it('should reject duplicate username', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'admin', password: 'password456' });

    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.error, 'Username already exists');
  });

  it('should reject weak password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'testuser', password: '123' });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.error, 'Password must be at least 6 characters');
  });

  it('should login with valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'password123' });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.token);
    assert.strictEqual(res.body.user.isAdmin, true);
  });

  it('should reject invalid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrongpassword' });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.error, 'Invalid credentials');
  });
});
```

- [ ] **Step 4: 运行测试**

```bash
npm test
```

Expected: All 5 tests PASS

- [ ] **Step 5: 提交**

```bash
git add src/routes/auth.routes.js src/services/user.service.js tests/routes/auth.test.js
git commit -m "feat: user registration and login with JWT"
```

---

### Task 1.4: 认证中间件与健康检查

**Files:**
- Create: `src/middleware/auth.middleware.js`
- Create: `src/routes/health.routes.js`
- Create: `tests/middleware/auth.test.js`

- [ ] **Step 1: 创建认证中间件**

```javascript
// src/middleware/auth.middleware.js
import jwt from 'jsonwebtoken';
import { UserService } from '../services/user.service.js';

export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = UserService.getUserById(decoded.userId);
    
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

export function adminMiddleware(req, res, next) {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}
```

- [ ] **Step 2: 创建健康检查路由**

```javascript
// src/routes/health.routes.js
import { Router } from 'express';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

export default router;
```

- [ ] **Step 3: 创建中间件测试**

```javascript
// tests/middleware/auth.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { authMiddleware, adminMiddleware } from '../../src/middleware/auth.middleware.js';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { UserService } from '../../src/services/user.service.js';

describe('Auth Middleware', () => {
  let app;
  let token;
  let adminToken;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();
    
    await UserService.createUser('regularuser', 'password123');
    const regularUser = UserService.validateUser('regularuser', 'password123');
    token = jwt.sign({ userId: (await regularUser).id, username: 'regularuser' }, process.env.JWT_SECRET);
    
    adminToken = jwt.sign({ userId: 1, username: 'admin' }, process.env.JWT_SECRET);

    app = express();
    app.use(express.json());
    app.get('/protected', authMiddleware, (req, res) => res.json({ user: req.user }));
    app.get('/admin-only', authMiddleware, adminMiddleware, (req, res) => res.json({ admin: true }));
  });

  after(() => {
    closeDatabase();
  });

  it('should reject request without token', async () => {
    const res = await request(app).get('/protected');
    assert.strictEqual(res.status, 401);
  });

  it('should accept request with valid token', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.user);
  });

  it('should reject non-admin user from admin route', async () => {
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${token}`);
    assert.strictEqual(res.status, 403);
  });

  it('should allow admin user to admin route', async () => {
    const res = await request(app)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.admin, true);
  });
});
```

- [ ] **Step 4: 运行测试**

```bash
npm test
```

Expected: All 4 tests PASS

- [ ] **Step 5: 提交**

```bash
git add src/middleware/auth.middleware.js src/routes/health.routes.js tests/middleware/auth.test.js
git commit -m "feat: JWT auth middleware and health check endpoint"
```

---

## Phase 2: 图片流处理模块

### Task 2.1: 图片上传与 Sharp 处理

**Files:**
- Create: `src/services/image.service.js`
- Create: `src/routes/images.routes.js`
- Create: `tests/services/image.test.js`

- [ ] **Step 1: 创建图片服务层**

```javascript
// src/services/image.service.js
import { getDatabase } from '../database/connection.js';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = join(__dirname, '../../uploads');

export class ImageService {
  static async processImage(originalPath, userId, metadata = {}) {
    const imageId = uuidv4();
    const ext = originalPath.split('.').pop() || 'jpg';
    
    // 生成文件路径
    const originalDest = join(UPLOADS_DIR, 'originals', `${imageId}.${ext}`);
    const thumbDest = join(UPLOADS_DIR, 'thumbs', `${imageId}.jpg`);
    const previewDest = join(UPLOADS_DIR, 'previews', `${imageId}.jpg`);

    // 确保目录存在
    await fs.mkdir(join(UPLOADS_DIR, 'originals'), { recursive: true });
    await fs.mkdir(join(UPLOADS_DIR, 'thumbs'), { recursive: true });
    await fs.mkdir(join(UPLOADS_DIR, 'previews'), { recursive: true });

    // 移动原图
    await fs.rename(originalPath, originalDest);

    // 生成缩略图 (宽度 400px)
    await sharp(originalDest)
      .resize(400, null, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toFile(thumbDest);

    // 生成预览图 (宽度 1200px)
    await sharp(originalDest)
      .resize(1200, null, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toFile(previewDest);

    // 解析 EXIF 日期（如果有）
    let captureDate = metadata.captureDate || null;
    try {
      const imageMetadata = await sharp(originalDest).metadata();
      if (imageMetadata.exif) {
        // EXIF 解析可以在这里扩展
      }
    } catch (e) {
      // 忽略 EXIF 解析错误
    }

    // 写入数据库
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO images (user_id, title, file_path, thumb_path, preview_path, capture_date, ai_status)
      VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `);
    
    const result = stmt.run(
      userId,
      metadata.title || null,
      `/uploads/originals/${imageId}.${ext}`,
      `/uploads/thumbs/${imageId}.jpg`,
      `/uploads/previews/${imageId}.jpg`,
      captureDate
    );

    return { 
      id: result.lastInsertRowid, 
      imageId,
      originalPath: `/uploads/originals/${imageId}.${ext}`,
      thumbPath: `/uploads/thumbs/${imageId}.jpg`,
      previewPath: `/uploads/previews/${imageId}.jpg`
    };
  }

  static async getImageById(imageId) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM images WHERE id = ?').get(imageId);
  }

  static async getAllImages(filters = {}, page = 1, limit = 50) {
    const db = getDatabase();
    const offset = (page - 1) * limit;
    
    let whereClause = '1=1';
    const params = [];

    if (filters.type && filters.value) {
      whereClause += ` AND ${filters.type} = ?`;
      params.push(filters.value);
    }

    if (filters.tagId) {
      whereClause += ` AND id IN (SELECT image_id FROM image_tags WHERE tag_id = ?)`;
      params.push(filters.tagId);
    }

    // 排序：置顶优先，然后按创建时间倒序
    const orderBy = 'is_pinned DESC, created_at DESC';

    const countQuery = `SELECT COUNT(*) as count FROM images WHERE ${whereClause}`;
    const total = db.prepare(countQuery).get(...params).count;

    const dataQuery = `SELECT * FROM images WHERE ${whereClause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
    const images = db.prepare(dataQuery).all(...params, limit, offset);

    return {
      images,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    };
  }

  static async updateImage(imageId, updates) {
    const db = getDatabase();
    const allowedFields = ['title', 'description', 'album', 'work', 'character', 'city'];
    const fields = [];
    const values = [];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(imageId);

    const stmt = db.prepare(`UPDATE images SET ${fields.join(', ')} WHERE id = ?`);
    stmt.run(...values);
  }

  static async pinImage(imageId, isPinned) {
    const db = getDatabase();
    const maxPinned = 10;

    if (isPinned) {
      // 检查当前置顶数量
      const currentPinned = db.prepare('SELECT COUNT(*) as count FROM images WHERE is_pinned = 1').get().count;
      if (currentPinned >= maxPinned) {
        throw new Error(`Maximum ${maxPinned} pinned images allowed`);
      }
    }

    const stmt = db.prepare(`
      UPDATE images 
      SET is_pinned = ?, pinned_at = ? 
      WHERE id = ?
    `);
    stmt.run(isPinned ? 1 : 0, isPinned ? new Date().toISOString() : null, imageId);
  }

  static async deleteImage(imageId, userId) {
    const db = getDatabase();
    const image = db.prepare('SELECT * FROM images WHERE id = ? AND user_id = ?').get(imageId, userId);
    
    if (!image) {
      throw new Error('Image not found');
    }

    // 删除文件
    const fs = await import('fs/promises');
    const paths = [
      join(process.cwd(), image.file_path),
      join(process.cwd(), image.thumb_path),
      join(process.cwd(), image.preview_path)
    ];

    for (const path of paths) {
      try {
        await fs.unlink(path);
      } catch (e) {
        // 文件可能不存在，忽略
      }
    }

    // 删除数据库记录
    db.prepare('DELETE FROM images WHERE id = ?').run(imageId);
  }
}
```

- [ ] **Step 2: 运行测试验证服务层**

```javascript
// tests/services/image.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { ImageService } from '../../src/services/image.service.js';
import { UserService } from '../../src/services/user.service.js';

describe('ImageService', () => {
  let userId;

  before(async () => {
    process.env.NODE_ENV = 'test';
    initDatabase();
    const user = await UserService.createUser('imageuser', 'password123');
    userId = user.id;
  });

  after(() => {
    closeDatabase();
  });

  it('should get all images with pagination', async () => {
    const result = await ImageService.getAllImages({}, 1, 10);
    assert.ok(result.images);
    assert.ok(result.pagination);
    assert.ok(result.pagination.page);
    assert.ok(result.pagination.total !== undefined);
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
npm test
```

Expected: Test PASS

- [ ] **Step 4: 提交**

```bash
git add src/services/image.service.js tests/services/image.test.js
git commit -m "feat: image service with Sharp processing"
```

---

### Task 2.2: 图片上传 API 路由

**Files:**
- Modify: `src/routes/images.routes.js`
- Create: `tests/routes/images.test.js`

- [ ] **Step 1: 创建图片路由**

```javascript
// src/routes/images.routes.js
import { Router } from 'express';
import multer from 'multer';
import { ImageService } from '../services/image.service.js';
import { authMiddleware } from '../middleware/auth.middleware.js';

const router = Router();

// 配置 multer
const upload = multer({
  dest: 'uploads/temp/',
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

// 上传图片
router.post('/', authMiddleware, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const { title } = req.body;
    const result = await ImageService.processImage(req.file.path, req.user.id, { title });

    res.status(202).json({
      message: 'Image uploaded successfully',
      image: {
        id: result.id,
        originalPath: result.originalPath,
        thumbPath: result.thumbPath,
        previewPath: result.previewPath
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
```

- [ ] **Step 2: 创建图片路由测试**

```javascript
// tests/routes/images.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { initDatabase } from '../../src/database/init-database.js';
import { getDatabase, closeDatabase } from '../../src/database/connection.js';
import { UserService } from '../../src/services/user.service.js';
import authRoutes from '../../src/routes/auth.routes.js';
import imagesRoutes from '../../src/routes/images.routes.js';

describe('Images Routes', () => {
  let app;
  let token;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key';
    initDatabase();
    
    app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    app.use('/api/images', imagesRoutes);

    // 创建测试用户并登录
    await UserService.createUser('testuser', 'password123');
    const user = await UserService.validateUser('testuser', 'password123');
    token = jwt.sign({ userId: user.id, username: 'testuser' }, process.env.JWT_SECRET);
  });

  after(() => {
    closeDatabase();
  });

  it('should get empty images list', async () => {
    const res = await request(app).get('/api/images');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.images);
    assert.strictEqual(res.body.images.length, 0);
  });

  it('should reject upload without auth', async () => {
    const res = await request(app)
      .post('/api/images')
      .attach('image', Buffer.from('test'));
    assert.strictEqual(res.status, 401);
  });

  it('should accept upload with valid auth', async () => {
    // 创建一个测试图片
    const testImage = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );

    const res = await request(app)
      .post('/api/images')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', testImage, 'test.png');
    
    assert.strictEqual(res.status, 202);
    assert.ok(res.body.image.id);
  });
});
```

- [ ] **Step 3: 运行测试**

```bash
npm test
```

Expected: All tests PASS

- [ ] **Step 4: 提交**

```bash
git add src/routes/images.routes.js tests/routes/images.test.js
git commit -m "feat: images CRUD API with upload support"
```

---

### Task 2.3: 静态文件服务与主服务器

**Files:**
- Create: `src/server.js`
- Create: `public/index.html` (placeholder)

- [ ] **Step 1: 创建主服务器文件**

```javascript
// src/server.js
import express from 'express';
import cors from 'cors';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './database/init-database.js';
import authRoutes from './routes/auth.routes.js';
import imagesRoutes from './routes/images.routes.js';
import healthRoutes from './routes/health.routes.js';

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
```

- [ ] **Step 2: 创建 public 目录占位文件**

```bash
mkdir -p public
echo '<!DOCTYPE html><html><head><title>HandDrawn Gallery</title></head><body><h1>HandDrawn Gallery - Loading...</h1></body></html>' > public/index.html
```

- [ ] **Step 3: 测试服务器启动**

```bash
timeout 5 npm start || true
```

Expected: Server starts successfully, then times out

- [ ] **Step 4: 提交**

```bash
git add src/server.js public/index.html
git commit -m "feat: main server with static file serving"
```

---

## Phase 3: AI 识别与异步处理

### Task 3.1: AI 服务集成

**Files:**
- Create: `src/services/ai.service.js`
- Create: `src/services/image-ai-queue.js`
- Create: `tests/services/ai.test.js`

- [ ] **Step 1: 创建 AI 服务层**

```javascript
// src/services/ai.service.js
import { getDatabase } from '../database/connection.js';

export class AIService {
  /**
   * 生成临时访问 URL（带 Token）
   */
  static generateTempUrl(imagePath) {
    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
    const token = Buffer.from(JSON.stringify({
      path: imagePath,
      expires: Date.now() + 3600000 // 1 小时过期
    })).toString('base64');
    return `${baseUrl}${imagePath}?temp_token=${token}`;
  }

  /**
   * 构建 AI 识别的 Prompt
   */
  static buildPrompt() {
    return `你是一个动漫手绘专家，请分析这张手绘作品图片，识别并返回以下 JSON 格式的结果：

{
  "work": "作品名称（如 One Piece, Naruto 等，如果是原创则填 Original）",
  "characters": ["角色 1", "角色 2"],
  "theme": "主题/风格标签（如 shonen, mecha, fantasy 等）",
  "album_suggestion": "相册归类建议（基于作品名称）"
}

如果无法识别，请返回：
{
  "work": "Unknown",
  "characters": [],
  "theme": "uncategorized",
  "album_suggestion": "Uncategorized"
}

只返回纯 JSON，不要任何其他文字。`;
  }

  /**
   * 调用 AI API 进行图片识别
   */
  static async identifyImage(imageUrl) {
    const apiKey = process.env.AI_API_KEY;
    const apiEndpoint = process.env.AI_API_ENDPOINT || 'https://api.siliconflow.cn/v1';
    const model = process.env.AI_MODEL || 'Qwen/Qwen2.5-VL-72B-Instruct';

    const response = await fetch(`${apiEndpoint}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: this.buildPrompt() },
              { type: 'image_url', image_url: { url: imageUrl } }
            ]
          }
        ],
        max_tokens: 500,
        temperature: 0.1
      })
    });

    if (!response.ok) {
      throw new Error(`AI API error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices[0].message.content;
    
    // 解析 JSON 响应
    try {
      // 移除可能的 markdown 代码块标记
      const jsonStr = content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
      return JSON.parse(jsonStr);
    } catch (e) {
      throw new Error(`Failed to parse AI response: ${content}`);
    }
  }

  /**
   * 处理图片的 AI 识别结果并更新数据库
   */
  static async processImageAI(imageId, imageUrl) {
    const db = getDatabase();
    
    try {
      // 更新状态为处理中
      db.prepare('UPDATE images SET ai_status = ? WHERE id = ?').run('processing', imageId);

      // 调用 AI 识别
      const result = await this.identifyImage(imageUrl);

      // 提取数据
      const { work, characters, theme, album_suggestion } = result;

      // 更新图片记录
      db.prepare(`
        UPDATE images 
        SET work = ?, character = ?, album = ?, ai_status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(work, characters.join(', '), album_suggestion, 'completed', imageId);

      // 处理标签
      const tags = [];
      if (theme) tags.push({ name: theme, type: 'theme' });
      if (album_suggestion) tags.push({ name: album_suggestion, type: 'album' });

      for (const tagData of tags) {
        // 插入或获取标签
        const existingTag = db.prepare('SELECT id FROM tags WHERE name = ?').get(tagData.name);
        let tagId;
        
        if (existingTag) {
          tagId = existingTag.id;
        } else {
          const result = db.prepare('INSERT INTO tags (name, type) VALUES (?, ?)').run(tagData.name, tagData.type);
          tagId = result.lastInsertRowid;
        }

        // 关联图片与标签
        db.prepare('INSERT OR IGNORE INTO image_tags (image_id, tag_id) VALUES (?, ?)').run(imageId, tagId);
      }

      return { success: true, result };
    } catch (error) {
      // 记录错误
      db.prepare(`
        UPDATE images 
        SET ai_status = ?, ai_error = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run('failed', error.message, imageId);

      return { success: false, error: error.message };
    }
  }
}
```

- [ ] **Step 2: 创建 AI 处理队列**

```javascript
// src/services/image-ai-queue.js
import { AIService } from './ai.service.js';

// 简单的内存队列（生产环境可使用 Redis 或 Bull）
const aiQueue = [];
let isProcessing = false;

export function addToAIQueue(imageId, imageUrl) {
  aiQueue.push({ imageId, imageUrl, addedAt: Date.now() });
}

export async function processAIQueue() {
  if (isProcessing || aiQueue.length === 0) {
    return;
  }

  isProcessing = true;

  while (aiQueue.length > 0) {
    const job = aiQueue.shift();
    try {
      await AIService.processImageAI(job.imageId, job.imageUrl);
    } catch (error) {
      console.error(`AI processing failed for image ${job.imageId}:`, error);
    }
  }

  isProcessing = false;
}

// 启动后台处理循环
setInterval(() => {
  processAIQueue().catch(console.error);
}, 2000);
```

- [ ] **Step 3: 创建 AI 服务测试**

```javascript
// tests/services/ai.test.js
import { describe, it } from 'node:test';
import assert from 'node:assert';
import { AIService } from '../../src/services/ai.service.js';

describe('AIService', () => {
  it('should generate temp URL with token', () => {
    const url = AIService.generateTempUrl('/uploads/test/image.jpg');
    assert.ok(url.includes('/uploads/test/image.jpg'));
    assert.ok(url.includes('temp_token='));
  });

  it('should build proper prompt', () => {
    const prompt = AIService.buildPrompt();
    assert.ok(prompt.includes('动漫手绘专家'));
    assert.ok(prompt.includes('work'));
    assert.ok(prompt.includes('characters'));
  });
});
```

- [ ] **Step 4: 运行测试**

```bash
npm test
```

Expected: All tests PASS

- [ ] **Step 5: 提交**

```bash
git add src/services/ai.service.js src/services/image-ai-queue.js tests/services/ai.test.js
git commit -m "feat: AI recognition service with VLM integration"
```

---

### Task 3.2: 集成 AI 队列到图片上传流程

**Files:**
- Modify: `src/routes/images.routes.js`
- Modify: `src/server.js`

- [ ] **Step 1: 修改图片路由，添加 AI 队列调用**

```javascript
// 在 src/routes/images.routes.js 顶部添加导入
import { addToAIQueue } from '../services/image-ai-queue.js';

// 修改 POST /api/images 路由 handler
router.post('/', authMiddleware, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const { title } = req.body;
    const result = await ImageService.processImage(req.file.path, req.user.id, { title });

    // 将图片加入 AI 识别队列
    const imageUrl = addToAIQueue(result.id, `http://localhost:${process.env.PORT || 3000}${result.thumbPath}`);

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
```

- [ ] **Step 2: 添加 AI 状态查询 API**

```javascript
// 在 images.routes.js 添加新路由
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
```

- [ ] **Step 3: 提交**

```bash
git add src/routes/images.routes.js
git commit -m "feat: integrate AI queue into upload flow"
```

---

## Phase 4: 前端实现

### Task 4.1: Vite + Vue 3 项目初始化

**Files:**
- Create: `public/vite.config.js`
- Create: `public/src/main.js`
- Create: `public/index.html`
- Create: `public/package.json`

- [ ] **Step 1: 创建前端 package.json**

```json
{
  "name": "handdrawn-gallery-frontend",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "vue": "^3.4.21",
    "vue-router": "^4.3.0",
    "pinia": "^2.1.7",
    "axios": "^1.6.8",
    "tailwindcss": "^3.4.1"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.0.4",
    "vite": "^5.2.0"
  }
}
```

- [ ] **Step 2: 创建 Vite 配置**

```javascript
// public/vite.config.js
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'static'
  }
})
```

- [ ] **Step 3: 创建主入口文件**

```javascript
// public/src/main.js
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './styles/main.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.mount('#app')
```

- [ ] **Step 4: 创建基础 CSS（基于 index.html 设计风格）**

```css
/* public/src/styles/main.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

@import url('https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@700&family=Inter:wght@300;400;600&display=swap');

:root {
  --paper-bg: #FAF9F6;
  --ink-black: #1A1A1A;
}

@layer base {
  body {
    background-color: var(--paper-bg);
    background-image: url("https://www.transparenttextures.com/patterns/natural-paper.png");
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    color: var(--ink-black);
  }
}

@layer components {
  .serif {
    font-family: 'Noto Serif SC', serif;
  }
  
  .masonry-container {
    column-count: 2;
    column-gap: 1.5rem;
  }
  
  @media (min-width: 768px) {
    .masonry-container {
      column-count: 3;
    }
  }
  
  @media (min-width: 1024px) {
    .masonry-container {
      column-count: 4;
    }
  }
  
  .masonry-item {
    break-inside: avoid;
    margin-bottom: 1.5rem;
  }
  
  .card-paper {
    background: white;
    transition: all 0.3s ease;
    border: 1px solid rgba(0,0,0,0.05);
  }
  
  .card-paper:hover {
    transform: translateY(-4px);
    box-shadow: 0 15px 30px rgba(0,0,0,0.1);
  }
}
```

- [ ] **Step 5: 创建根组件**

```vue
<!-- public/src/App.vue -->
<template>
  <div id="app">
    <router-view />
  </div>
</template>

<script setup>
</script>

<style>
#app {
  min-height: 100vh;
}
</style>
```

- [ ] **Step 6: 提交**

```bash
git add public/package.json public/vite.config.js public/src public/index.html
git commit -m "feat: Vue 3 + Vite frontend scaffold"
```

---

### Task 4.2: 前端路由与状态管理

**Files:**
- Create: `public/src/router/index.js`
- Create: `public/src/stores/auth.store.js`
- Create: `public/src/stores/gallery.store.js`

- [ ] **Step 1: 创建路由配置**

```javascript
// public/src/router/index.js
import { createRouter, createWebHistory } from 'vue-router'
import GalleryView from '../views/GalleryView.vue'
import TimelineView from '../views/TimelineView.vue'
import WorksView from '../views/WorksView.vue'
import LocationsView from '../views/LocationsView.vue'
import LoginView from '../views/LoginView.vue'
import UploadView from '../views/UploadView.vue'

const routes = [
  { path: '/', name: 'Gallery', component: GalleryView },
  { path: '/timeline', name: 'Timeline', component: TimelineView },
  { path: '/timeline/:year', name: 'TimelineYear', component: TimelineView },
  { path: '/timeline/:year/:month', name: 'TimelineMonth', component: GalleryView },
  { path: '/works', name: 'Works', component: WorksView },
  { path: '/locations', name: 'Locations', component: LocationsView },
  { path: '/filter/:type/:value', name: 'Filter', component: GalleryView },
  { path: '/login', name: 'Login', component: LoginView },
  { path: '/upload', name: 'Upload', component: UploadView, meta: { requiresAuth: true } }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token')
  if (to.meta.requiresAuth && !token) {
    next('/login')
  } else {
    next()
  }
})

export default router
```

- [ ] **Step 2: 创建认证状态管理**

```javascript
// public/src/stores/auth.store.js
import { defineStore } from 'pinia'
import axios from 'axios'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: JSON.parse(localStorage.getItem('user') || 'null'),
    token: localStorage.getItem('token') || null
  }),

  getters: {
    isAuthenticated: (state) => !!state.token,
    isAdmin: (state) => state.user?.isAdmin || false
  },

  actions: {
    async login(username, password) {
      const response = await axios.post('/api/auth/login', { username, password })
      this.token = response.data.token
      this.user = response.data.user
      localStorage.setItem('token', this.token)
      localStorage.setItem('user', JSON.stringify(this.user))
      axios.defaults.headers.common['Authorization'] = `Bearer ${this.token}`
    },

    async register(username, password) {
      const response = await axios.post('/api/auth/register', { username, password })
      this.token = response.data.token
      this.user = response.data.user
      localStorage.setItem('token', this.token)
      localStorage.setItem('user', JSON.stringify(this.user))
      axios.defaults.headers.common['Authorization'] = `Bearer ${this.token}`
    },

    logout() {
      this.token = null
      this.user = null
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      delete axios.defaults.headers.common['Authorization']
    },

    initAuth() {
      if (this.token) {
        axios.defaults.headers.common['Authorization'] = `Bearer ${this.token}`
      }
    }
  }
})
```

- [ ] **Step 3: 创建画廊状态管理**

```javascript
// public/src/stores/gallery.store.js
import { defineStore } from 'pinia'
import axios from 'axios'

export const useGalleryStore = defineStore('gallery', {
  state: () => ({
    images: [],
    pagination: {
      page: 1,
      limit: 50,
      total: 0,
      totalPages: 0
    },
    loading: false,
    currentFilter: null
  }),

  getters: {
    pinnedImages: (state) => state.images.filter(img => img.is_pinned),
    hasImages: (state) => state.images.length > 0
  },

  actions: {
    async fetchImages(filters = {}, page = 1) {
      this.loading = true
      try {
        const params = new URLSearchParams()
        params.set('page', page)
        params.set('limit', this.pagination.limit)
        
        if (filters.type && filters.value) {
          params.set('type', filters.type)
          params.set('value', filters.value)
        }

        const response = await axios.get(`/api/images?${params}`)
        this.images = response.data.images
        this.pagination = response.data.pagination
        this.currentFilter = filters.type ? filters : null
      } catch (error) {
        console.error('Failed to fetch images:', error)
        this.images = []
      } finally {
        this.loading = false
      }
    },

    async fetchImageById(id) {
      const response = await axios.get(`/api/images/${id}`)
      return response.data
    },

    async pinImage(id, isPinned) {
      await axios.post(`/api/images/${id}/pin`, { isPinned })
      await this.fetchImages(this.currentFilter || {}, this.pagination.page)
    },

    async deleteImage(id) {
      await axios.delete(`/api/images/${id}`)
      this.images = this.images.filter(img => img.id !== id)
    }
  }
})
```

- [ ] **Step 4: 提交**

```bash
git add public/src/router public/src/stores
git commit -m "feat: frontend router and pinia stores"
```

---

### Task 4.3: 核心视图组件

**Files:**
- Create: `public/src/views/GalleryView.vue`
- Create: `public/src/views/TimelineView.vue`
- Create: `public/src/views/WorksView.vue`
- Create: `public/src/views/LocationsView.vue`
- Create: `public/src/views/LoginView.vue`
- Create: `public/src/views/UploadView.vue`
- Create: `public/src/components/Navbar.vue`
- Create: `public/src/components/ImageModal.vue`

- [ ] **Step 1: 创建导航栏组件**

```vue
<!-- public/src/components/Navbar.vue -->
<template>
  <nav class="sticky top-0 z-40 w-full bg-[#FAF9F6]/90 backdrop-blur-md border-b border-gray-100 px-6 py-4 flex justify-between items-center">
    <div class="flex items-center gap-4 cursor-pointer" @click="$router.push('/')">
      <div class="w-8 h-8 border-2 border-black flex items-center justify-center font-bold text-lg">B</div>
      <h1 class="text-sm font-bold tracking-tighter uppercase">BlueCat's HandDrawn Gallery</h1>
    </div>
    
    <div class="flex items-center gap-8 text-[10px] font-bold uppercase tracking-widest">
      <span class="cursor-pointer hover:text-gray-400 transition-colors" @click="$router.push('/timeline')">Timeline</span>
      <span class="cursor-pointer hover:text-gray-400 transition-colors" @click="$router.push('/works')">Works</span>
      <span class="cursor-pointer hover:text-gray-400 transition-colors" @click="$router.push('/locations')">Locations</span>
      <button 
        v-if="isAuthenticated"
        class="bg-black text-white px-5 py-2 rounded-full flex items-center gap-2 hover:bg-gray-700 transition-all shadow-lg shadow-black/10"
        @click="$router.push('/upload')"
      >
        <i data-lucide="upload" class="w-3 h-3"></i> Upload
      </button>
      <button 
        v-if="isAuthenticated"
        class="text-[10px] font-bold uppercase tracking-widest hover:text-gray-400"
        @click="handleLogout"
      >
        Logout
      </button>
      <button 
        v-else
        class="bg-black text-white px-5 py-2 rounded-full hover:bg-gray-700 transition-all"
        @click="$router.push('/login')"
      >
        Login
      </button>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.store'
import * as Lucide from 'lucide-vue-next'

const authStore = useAuthStore()
const router = useRouter()

const isAuthenticated = computed(() => authStore.isAuthenticated)

const handleLogout = () => {
  authStore.logout()
  router.push('/')
}
</script>
```

- [ ] **Step 2: 创建画廊视图**

```vue
<!-- public/src/views/GalleryView.vue -->
<template>
  <div class="gallery-view">
    <div v-if="store.currentFilter" class="mb-12 flex items-baseline gap-2">
      <span class="text-[10px] font-bold uppercase text-gray-400 cursor-pointer hover:text-black" @click="$router.push('/')">Archives</span>
      <span class="text-gray-200">/</span>
      <h2 class="serif text-3xl font-bold italic tracking-tighter">{{ filterValue }}</h2>
    </div>
    <div v-else class="mb-12 flex flex-col gap-2">
      <h2 class="serif text-4xl font-bold tracking-tighter">Recent Collections</h2>
      <div class="h-1 w-10 bg-black"></div>
    </div>

    <div v-if="store.loading" class="text-center py-20">Loading...</div>
    
    <div v-else class="masonry-container">
      <div 
        v-for="image in store.images" 
        :key="image.id"
        class="masonry-item relative group card-paper rounded-sm overflow-hidden cursor-zoom-in"
        @click="openModal(image)"
      >
        <div v-if="image.is_pinned" class="absolute top-3 left-3 z-10">
          <span class="bg-black text-white text-[9px] px-2 py-1 font-bold uppercase tracking-tighter">Pinned</span>
        </div>
        <div class="absolute top-3 right-3 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
          <span class="bg-black text-white text-[9px] px-2 py-1 font-bold uppercase tracking-tighter">{{ image.character || 'Unknown' }} · {{ image.work || 'Unknown' }}</span>
        </div>
        <div class="absolute bottom-3 right-3 z-10 text-right pointer-events-none watermark">
          <p class="text-[9px] text-white font-bold drop-shadow-lg">{{ image.city || 'Unknown' }}</p>
          <p class="text-[8px] text-white/60 drop-shadow-lg">{{ image.capture_date || image.created_at }}</p>
        </div>
        <img :src="image.thumb_path" class="w-full h-auto block transition-transform duration-700 group-hover:scale-105">
      </div>
    </div>

    <ImageModal 
      v-if="selectedImage"
      :image="selectedImage"
      @close="selectedImage = null"
      @filter="handleFilter"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useGalleryStore } from '../stores/gallery.store'
import ImageModal from '../components/ImageModal.vue'

const route = useRoute()
const store = useGalleryStore()
const selectedImage = ref(null)

const filterValue = computed(() => {
  if (route.params.year && route.params.month) {
    return `${route.params.year}-${route.params.month}`
  }
  if (route.params.year) {
    return route.params.year
  }
  if (route.params.value) {
    return route.params.value
  }
  return ''
})

const openModal = (image) => {
  selectedImage.value = image
}

const handleFilter = (type, value) => {
  selectedImage.value = null
  if (type === 'month') {
    const [year, month] = value.split('-')
    store.fetchImages({ type: 'month', value }, 1)
  } else {
    store.fetchImages({ type, value }, 1)
  }
}

onMounted(() => {
  const filters = {}
  if (route.params.type && route.params.value) {
    filters.type = route.params.type
    filters.value = route.params.value
  }
  store.fetchImages(filters)
})
</script>
```

- [ ] **Step 3: 创建图片详情模态框**

```vue
<!-- public/src/components/ImageModal.vue -->
<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4" @click.self="$emit('close')">
    <div class="absolute inset-0 bg-white/95 backdrop-blur-xl" @click="$emit('close')"></div>
    <div class="bg-white w-full max-w-6xl rounded shadow-2xl flex flex-col md:flex-row relative z-10 overflow-hidden border border-gray-100">
      <div class="flex-grow bg-[#fcfcfc] flex items-center justify-center p-6 overflow-hidden">
        <img :src="image.thumb_path.replace('/thumbs/', '/previews/')" class="max-w-full max-h-[80vh] object-contain shadow-2xl">
      </div>
      <div class="w-full md:w-[380px] p-12 flex flex-col bg-white overflow-y-auto border-l border-gray-100">
        <div class="flex-grow">
          <h2 class="serif text-5xl font-bold mb-12 tracking-tighter leading-none italic text-gray-900 border-b-2 border-black pb-8">{{ image.work || 'Unknown' }}</h2>
          <div class="space-y-8 text-[11px] font-bold uppercase tracking-[0.15em]">
            <div v-if="image.album" class="group cursor-pointer flex justify-between items-center border-b border-gray-100 pb-2 hover:border-black transition-all" @click="filterAndClose('album', image.album)">
              <span class="text-gray-300 group-hover:text-black italic">/ Album</span>
              <span class="text-black">{{ image.album }}</span>
            </div>
            <div v-if="image.work" class="group cursor-pointer flex justify-between items-center border-b border-gray-100 pb-2 hover:border-black transition-all" @click="filterAndClose('work', image.work)">
              <span class="text-gray-300 group-hover:text-black italic">/ Work</span>
              <span class="text-black">{{ image.work }}</span>
            </div>
            <div v-if="image.character" class="group cursor-pointer flex justify-between items-center border-b border-gray-100 pb-2 hover:border-black transition-all" @click="filterAndClose('char', image.character)">
              <span class="text-gray-300 group-hover:text-black italic">/ Character</span>
              <span class="text-black">{{ image.character }}</span>
            </div>
            <div v-if="image.city" class="group cursor-pointer flex justify-between items-center border-b border-gray-100 pb-2 hover:border-black transition-all" @click="filterAndClose('city', image.city)">
              <span class="text-gray-300 group-hover:text-black italic">/ Location</span>
              <span class="text-black">{{ image.city }}</span>
            </div>
            <div v-if="image.capture_date || image.created_at" class="flex justify-between items-center border-b border-gray-100 pb-2">
              <span class="text-gray-300 italic">/ Date</span>
              <span class="text-black">{{ image.capture_date || image.created_at }}</span>
            </div>
            <div v-if="image.ai_status === 'pending'" class="text-center py-4 text-gray-400 text-[10px] uppercase">AI processing...</div>
            <div v-if="image.ai_status === 'failed'" class="text-center py-4 text-red-400 text-[10px] uppercase">AI failed: {{ image.ai_error }}</div>
          </div>
          <p class="mt-16 text-[10px] text-gray-400 leading-relaxed font-medium uppercase tracking-widest">
            Captured on NAS Gallery System. AI Tagged. Original preserved in hi-res storage.
          </p>
        </div>
        <button @click="$emit('close')" class="mt-12 text-[10px] font-bold uppercase tracking-widest border-b border-black py-2 self-start hover:opacity-50 transition-all text-gray-400 hover:text-black">
          Close Index
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  image: { type: Object, required: true }
})

const emit = defineEmits(['close', 'filter'])

const filterAndClose = (type, value) => {
  emit('filter', type, value)
}
</script>
```

- [ ] **Step 4: 创建 Timeline 视图**

```vue
<!-- public/src/views/TimelineView.vue -->
<template>
  <div class="timeline-view">
    <div v-if="!year" class="mb-12 flex flex-col gap-2">
      <h2 class="serif text-3xl font-bold uppercase tracking-tighter">Timeline</h2>
    </div>
    <div v-else class="mb-12 flex items-baseline gap-4 border-b border-gray-100 pb-4">
      <h2 class="serif text-2xl tracking-tighter cursor-pointer opacity-40 hover:opacity-100 transition-opacity" @click="$router.push('/timeline')">Timeline</h2>
      <span class="text-gray-200">/</span>
      <span class="serif text-3xl font-bold">{{ year }}</span>
    </div>

    <div v-if="!year" class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div 
        v-for="yearData in years" 
        :key="yearData.year"
        class="border border-gray-100 p-12 bg-white list-item-hover transition-all cursor-pointer flex justify-between items-center group"
        @click="$router.push(`/timeline/${yearData.year}`)"
      >
        <span class="serif text-7xl font-bold tracking-tighter">{{ yearData.year }}</span>
        <div class="text-right">
          <p class="text-[10px] uppercase font-bold tracking-widest opacity-40">Archive</p>
          <p class="text-2xl font-light">{{ yearData.count }} Works</p>
        </div>
      </div>
    </div>

    <div v-else class="grid grid-cols-2 md:grid-cols-4 gap-6">
      <div 
        v-for="month in months" 
        :key="month.month"
        class="border border-gray-100 p-10 bg-white list-item-hover transition-all cursor-pointer group"
        @click="$router.push(`/timeline/${year}/${month.month}`)"
      >
        <p class="serif text-3xl">{{ monthNames[parseInt(month.month) - 1] }}</p>
        <p class="text-[9px] mt-6 uppercase font-bold tracking-widest opacity-50">{{ month.count }} Items</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useGalleryStore } from '../stores/gallery.store'

const route = useRoute()
const store = useGalleryStore()

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const years = computed(() => {
  const yearCounts = {}
  store.images.forEach(img => {
    const year = (img.capture_date || img.created_at || '').substring(0, 4)
    if (year) {
      yearCounts[year] = (yearCounts[year] || 0) + 1
    }
  })
  return Object.entries(yearCounts).map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year)
})

const months = computed(() => {
  const monthCounts = {}
  store.images.forEach(img => {
    const date = img.capture_date || img.created_at || ''
    if (date.startsWith(year)) {
      const month = date.substring(5, 7)
      monthCounts[month] = (monthCounts[month] || 0) + 1
    }
  })
  return Object.entries(monthCounts).map(([month, count]) => ({ month, count })).sort((a, b) => b.month - a.month)
})

const year = computed(() => route.params.year || null)
</script>
```

- [ ] **Step 5: 创建 Works 网格视图**

```vue
<!-- public/src/views/WorksView.vue -->
<template>
  <div class="works-view">
    <div class="mb-12 flex flex-col gap-2">
      <h2 class="serif text-3xl font-bold uppercase tracking-tighter">Collections</h2>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
      <div 
        v-for="work in uniqueWorks" 
        :key="work.name"
        class="group cursor-pointer"
        @click="$router.push(`/filter/work/${encodeURIComponent(work.name)}`)"
      >
        <div class="aspect-square bg-white border border-gray-100 shadow-sm group-hover:shadow-xl transition-all overflow-hidden relative">
          <img :src="work.thumb" class="w-full h-full object-cover">
          <div class="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
        <h3 class="serif text-xl font-bold mt-4 group-hover:underline underline-offset-8">{{ work.name }}</h3>
        <p class="text-[9px] text-gray-400 uppercase font-bold tracking-[0.2em] mt-2">{{ work.count }} Works</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useGalleryStore } from '../stores/gallery.store'

const store = useGalleryStore()

const uniqueWorks = computed(() => {
  const workMap = {}
  store.images.forEach(img => {
    const work = img.work || 'Unknown'
    if (!workMap[work]) {
      workMap[work] = { name: work, thumb: img.thumb_path, count: 0 }
    }
    workMap[work].count++
  })
  return Object.values(workMap)
})

onMounted(() => {
  store.fetchImages()
})
</script>
```

- [ ] **Step 6: 创建 Locations 视图**

```vue
<!-- public/src/views/LocationsView.vue -->
<template>
  <div class="locations-view">
    <div class="mb-12 flex flex-col gap-2">
      <h2 class="serif text-3xl font-bold uppercase tracking-tighter">Locations</h2>
    </div>
    <div class="grid grid-cols-2 md:grid-cols-4 gap-6">
      <div 
        v-for="location in uniqueLocations" 
        :key="location.city"
        class="border border-gray-100 p-10 bg-white list-item-hover transition-all cursor-pointer group"
        @click="$router.push(`/filter/city/${encodeURIComponent(location.city)}`)"
      >
        <p class="serif text-2xl">{{ location.city }}</p>
        <p class="text-[9px] mt-6 uppercase font-bold tracking-widest opacity-50">{{ location.count }} Items</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useGalleryStore } from '../stores/gallery.store'

const store = useGalleryStore()

const uniqueLocations = computed(() => {
  const cityMap = {}
  store.images.forEach(img => {
    const city = img.city || 'Unknown'
    if (!cityMap[city]) {
      cityMap[city] = { city, count: 0 }
    }
    cityMap[city].count++
  })
  return Object.values(cityMap)
})

onMounted(() => {
  store.fetchImages()
})
</script>
```

- [ ] **Step 7: 创建登录视图**

```vue
<!-- public/src/views/LoginView.vue -->
<template>
  <div class="login-view min-h-[80vh] flex items-center justify-center">
    <div class="w-full max-w-md bg-white border border-gray-100 p-12 shadow-xl">
      <h1 class="serif text-3xl font-bold mb-8 tracking-tighter">Login</h1>
      
      <form @submit.prevent="handleSubmit" class="space-y-6">
        <div>
          <label class="block text-[10px] font-bold uppercase tracking-widest mb-2">Username</label>
          <input 
            v-model="username"
            type="text" 
            required
            class="w-full border border-gray-200 px-4 py-3 focus:outline-none focus:border-black transition-colors"
            placeholder="Enter username"
          >
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase tracking-widest mb-2">Password</label>
          <input 
            v-model="password"
            type="password" 
            required
            class="w-full border border-gray-200 px-4 py-3 focus:outline-none focus:border-black transition-colors"
            placeholder="Enter password"
          >
        </div>
        <button 
          type="submit"
          class="w-full bg-black text-white py-3 font-bold uppercase tracking-widest hover:bg-gray-800 transition-colors"
        >
          {{ isRegister ? 'Register' : 'Login' }}
        </button>
      </form>

      <p class="mt-8 text-center text-[10px] text-gray-400">
        {{ isRegister ? 'Already have an account?' : "Don't have an account?" }}
        <span class="text-black cursor-pointer hover:underline" @click="toggleMode">
          {{ isRegister ? 'Login' : 'Register' }}
        </span>
      </p>

      <p v-if="error" class="mt-4 text-center text-[10px] text-red-500">{{ error }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.store'

const router = useRouter()
const authStore = useAuthStore()

const username = ref('')
const password = ref('')
const isRegister = ref(false)
const error = ref('')

const handleSubmit = async () => {
  error.value = ''
  try {
    if (isRegister.value) {
      await authStore.register(username.value, password.value)
    } else {
      await authStore.login(username.value, password.value)
    }
    router.push('/')
  } catch (e) {
    error.value = e.response?.data?.error || 'Operation failed'
  }
}

const toggleMode = () => {
  isRegister.value = !isRegister.value
}
</script>
```

- [ ] **Step 8: 创建上传视图**

```vue
<!-- public/src/views/UploadView.vue -->
<template>
  <div class="upload-view min-h-[80vh] flex items-center justify-center">
    <div class="w-full max-w-md bg-white border border-gray-100 p-12 shadow-xl">
      <h1 class="serif text-3xl font-bold mb-8 tracking-tighter">Upload Image</h1>
      
      <form @submit.prevent="handleUpload" class="space-y-6">
        <div>
          <label class="block text-[10px] font-bold uppercase tracking-widest mb-2">Image</label>
          <input 
            type="file" 
            ref="fileInput"
            accept="image/*"
            required
            class="w-full border border-gray-200 px-4 py-3 focus:outline-none focus:border-black transition-colors"
          >
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase tracking-widest mb-2">Title (Optional)</label>
          <input 
            v-model="title"
            type="text" 
            class="w-full border border-gray-200 px-4 py-3 focus:outline-none focus:border-black transition-colors"
            placeholder="Enter title"
          >
        </div>
        <button 
          type="submit"
          :disabled="loading"
          class="w-full bg-black text-white py-3 font-bold uppercase tracking-widest hover:bg-gray-800 transition-colors disabled:opacity-50"
        >
          {{ loading ? 'Uploading...' : 'Upload' }}
        </button>
      </form>

      <p v-if="error" class="mt-4 text-center text-[10px] text-red-500">{{ error }}</p>
      <p v-if="success" class="mt-4 text-center text-[10px] text-green-500">{{ success }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'

const router = useRouter()
const fileInput = ref(null)
const title = ref('')
const loading = ref(false)
const error = ref('')
const success = ref('')

const handleUpload = async () => {
  loading.value = true
  error.value = ''
  success.value = ''

  try {
    const file = fileInput.value.files[0]
    const formData = new FormData()
    formData.append('image', file)
    formData.append('title', title.value)

    const response = await axios.post('/api/images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    success.value = 'Image uploaded successfully! AI processing will complete shortly.'
    
    setTimeout(() => {
      router.push('/')
    }, 2000)
  } catch (e) {
    error.value = e.response?.data?.error || 'Upload failed'
  } finally {
    loading.value = false
  }
}
</script>
```

- [ ] **Step 9: 提交**

```bash
git add public/src/views public/src/components
git commit -m "feat: frontend views and components"
```

---

## 自审查 (Self-Review)

**1. Spec 覆盖检查:**

| Spec 要求 | 对应 Task | 状态 |
|-----------|-----------|------|
| SQLite 数据库 | Task 1.2 | ✅ |
| JWT 认证 | Task 1.3, 1.4 | ✅ |
| Sharp 图片处理 | Task 2.1 | ✅ |
| AI API 集成 | Task 3.1, 3.2 | ✅ |
| 图片上传 API | Task 2.2 | ✅ |
| 瀑布流展示 | Task 4.3 (GalleryView) | ✅ |
| Timeline 视图 | Task 4.3 (TimelineView) | ✅ |
| Works 视图 | Task 4.3 (WorksView) | ✅ |
| Locations 视图 | Task 4.3 (LocationsView) | ✅ |
| 置顶功能 | Task 2.1 (pinImage) | ✅ |
| 置顶限制 (10) | Task 2.1 (maxPinned=10) | ✅ |
| 标签系统 | Task 3.1 (AI 自动添加标签) | ✅ |

**2. 占位符扫描:**
- 无 "TBD", "TODO", "implement later" 等占位符
- 所有步骤包含具体代码和命令

**3. 类型一致性检查:**
- 数据库字段名统一：`is_pinned`, `ai_status`, `thumb_path` 等
- API 响应格式一致：`{ images, pagination }`
- 前端 store 方法统一：`fetchImages`, `pinImage`, `deleteImage`

---

## 执行交接

计划已完成并保存到 `docs/superpowers/plans/2026-04-08-handdrawn-gallery-mvp.md`。

**两种执行选项:**

**1. Subagent-Driven (推荐)** - 我为每个 Task 派遣一个新鲜的子代理，在任务之间进行审查，快速迭代

**2. Inline Execution** - 在此会话中使用 executing-plans 逐批次执行任务，设置检查点进行审查

**选择哪种方式？**
