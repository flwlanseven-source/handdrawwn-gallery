这是一份整合了你原始需求、NAS 部署环境特性以及两份草案优点的 **《HandDrawn Gallery 完整版项目规格文档》**。

我针对 NAS 性能优化、AI 异步处理逻辑以及 macOS 调试环境进行了深度定制。

---

# 📘 HandDrawn Gallery 项目规格文档 (PROJECT_SPEC.md)

**版本**: 1.1
**状态**: 待确认
**目标**: 构建一个运行在 NAS Docker 环境中的、AI 驱动的个人手绘漫画管理平台。

---

## 1. 技术栈选型 (NAS & Docker 优化)

为了确保在飞牛 NAS（类 Linux）及 macOS 调试环境下高效运行，选型原则为：**高性能 I/O、低内存占用、易于迁移。**

| 层级 | 技术选型 | 理由 |
| :--- | :--- | :--- |
| **前端** | Vue 3 + Vite + TailwindCSS | 极速构建，响应式瀑布流适配各种屏幕 |
| **后端** | Node.js 20 (Express) | 轻量且生态丰富，方便集成图片处理与 AI SDK |
| **数据库** | **SQLite** (better-sqlite3) | **NAS 首选**。无需单独数据库容器，备份只需拷贝一个文件，读性能极高 |
| **图片处理** | **Sharp** | Node.js 下性能最强的库，支持 libvips，比 Canvas 节省 5x 内存 |
| **AI 识别** | 外部 VLM API (如 Qwen-VL) | 节省 NAS 显存，通过 pre-signed URL 传输缩略图 |
| **部署** | Docker Compose | 实现一键部署，环境隔离 |

---

## 2. 数据库 Schema 设计 (SQLite)

基于“标签驱动”核心逻辑，设计如下关系表：

### 2.1 核心表结构
```sql
-- 用户表
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_admin BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 图片主表
CREATE TABLE images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT,
    description TEXT,
    file_path TEXT NOT NULL,      -- 原图存储路径
    thumb_path TEXT NOT NULL,     -- 压缩图存储路径
    album TEXT,                   -- 所属相册/系列
    work TEXT,                    -- 作品名称 (AI 识别)
    character TEXT,               -- 角色名称 (AI 识别)
    city TEXT,                    -- 拍摄地点 (EXIF 解析)
    capture_date DATE,            -- 创作/拍摄日期 (EXIF 解析)
    is_pinned BOOLEAN DEFAULT 0,  -- 是否置顶
    pinned_at DATETIME,
    ai_status TEXT DEFAULT 'pending', -- pending, processing, completed, failed
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 标签系统 (多对多)
CREATE TABLE tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL -- 'theme', 'character', 'custom'
);

CREATE TABLE image_tags (
    image_id INTEGER REFERENCES images(id) ON DELETE CASCADE,
    tag_id INTEGER REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (image_id, tag_id)
);
```

---

## 3. 核心功能流程设计

### 3.1 节省带宽的图片处理
1. **上传**: 接收原图后立即存入 `/uploads/originals`。
2. **处理**: 使用 `Sharp` 生成两档图片：
   - **Thumb**: 宽度 400px（用于瀑布流展示，体积 ~50KB）。
   - **Preview**: 宽度 1200px（用于点击放大后的快速查看）。
3. **输出**: 页面请求时，默认只下发 `Thumb` 路径。

### 3.2 AI 标签识别逻辑 (避免 Base64)
为了降低 API 费用和 NAS 带宽压力：
1. **URL 生成**: 后端为缩略图生成一个临时的、带 Token 的访问 URL（例如 `https://your-nps-domain.com/api/temp/view/uuid.jpg?token=xxx`）。
2. **API 调用**: 将该 URL 发送至 AI 服务端。
3. **Prompt 设计**: 
   > "你是一个动漫专家，请分析这张手绘图，识别并返回以下 JSON：{ 'work': '作品名', 'characters': ['角色1'], 'theme': '风格/主题' }。"
4. **异步回调**: 调用完成后，更新数据库 `ai_status` 并通知前端（或轮询）。

---

## 4. API 接口规范

### 4.1 认证 (Auth)
- `POST /api/auth/register`: 逻辑判定——第一个注册者 `is_admin = true`。
- `POST /api/auth/login`: 返回 JWT。

### 4.2 图片 (Images)
- `GET /api/images`: 支持参数 `?type=character&value=路飞` 或 `?page=1`。返回瀑布流所需的缩略图列表。
- `POST /api/images`: 上传原图。返回 `202 Accepted` 及图片 ID。
- `GET /api/images/:id`: 获取详情，包括原图地址和 AI 识别的元数据。
- `PUT /api/images/:id`: 用户编辑标签或简述（需所有者或管理员权限）。
- `POST /api/images/:id/pin`: 置顶操作。

---

## 5. 模块化开发进度表 (含 Debug Spec)

### Phase 1: 环境搭建与基础认证 (2天)
- **任务**: Docker Compose 基础结构，SQLite 初始化，JWT 注册登录。
- **Debug Spec**: 
  - 检查 macOS Docker 挂载权限：确保 `./data` 目录可写。
  - 验证首个用户是否自动获得管理员权限。

### Phase 2: 图片流处理模块 (3天)
- **任务**: 集成 `Sharp`，实现上传 -> 原图存储 -> 缩略图生成。
- **Debug Spec**: 
  - 压力测试：连续上传 10 张 10MB 以上的原图，观察 NAS 内存占用是否溢出（Sharp 需手动触发垃圾回收）。
  - EXIF 解析测试：使用拍摄的漫画照片验证日期和城市解析是否正确。

### Phase 3: AI 识别与异步队列 (2天)
- **任务**: 集成 AI API，实现临时 URL 生成与 JSON 结果解析。
- **Debug Spec**: 
  - 网络穿透测试：确保 AI 服务商能通过你的 NPS 公网地址访问到临时的缩略图 URL。
  - 容错测试：如果 AI 返回格式非标准 JSON，系统需有降级方案（存入“未分类”）。

### Phase 4: 前端瀑布流与 UI 交互 (4天)
- **任务**: 实现 Masonry 布局，Modal 详情页，基于参数的路由过滤（`/?type=xxx`）。
- **设计预览建议**: 风格确认为 **"极简深色模式"**。我将使用 `frontend-design` 生成一个可以在浏览器直接打开的 HTML 预览稿，涵盖瀑布流和上传 Modal。

---

## 6. NAS 部署注意事项
1. **NPS 配合**: 需在 Nginx 容器中配置客户端真实 IP 转发。
2. **数据卷挂载**: 
   - `./data` -> 数据库存储
   - `./uploads` -> 图片存储（建议映射到 NAS 的机械硬盘阵列以节省 SSD 空间）
3. **安全**: 生产环境 `.env` 中的 `JWT_SECRET` 必须修改。

---

**💡 我有几个细节需要向你确认：**
1. **AI 模型偏好**: 你是否有已经开通的 AI API（如硅基流动、OpenAI 或火山引擎）？
2. **相册逻辑**: 你希望“相册（Album）”是手动创建的，还是让 AI 根据图片的风格自动归类？
3. **置顶规则**: 第二个文件提到“置顶最多 10 张”，是否需要强制执行这个数量限制？

**请确认上述 Spec，待你回复确认后，我将启动 UI 设计阶段。**