这是一份整合了你原始需求、NAS 部署环境特性以及两份草案优点的 **《HandDrawn Gallery 完整版项目规格文档》**。

我针对 NAS 性能优化、AI 异步处理逻辑以及 macOS 调试环境进行了深度定制。

---

# 📘 HandDrawn Gallery 项目规格文档 (PROJECT_SPEC.md)

**版本**: 2.24
**状态**: ✅ 首页图片懒加载 + 分批渲染，减少页面抖动
**目标**: 构建一个运行在 NAS Docker 环境中的、AI 驱动的个人手绘漫画管理平台。

---

## 0. 已确认事项 (2026-04-09)

| 事项 | 决策 | 状态 |
| :--- | :--- | :--- |
| **AI API** | ✅ 阿里云百炼 `qwen3.6-plus` (降级 fallback: `qwen3.5-plus`) | 已完成 |
| **相册逻辑** | ✅ 根据 tag 自动归类 | 已完成 |
| **置顶规则** | ✅ 最多 10 张，排序：置顶 > 最新上传 | 已完成 |
| **Docker 部署** | ✅ docker-compose.yml + docker-compose.dev.yml | 已完成 |
| **AI 测试** | ✅ 10 张测试图片验证通过 | 已完成 |
| **前端 UI** | ✅ 单文件 HTML + TailwindCSS，深色模式 | 已完成 |
| **水印功能** | ✅ 预览图添加拍摄日期和地点水印 | 已完成 |
| **Timeline 逻辑** | ✅ 按拍摄时间 (capture_date) 归类 | 已完成 |
| ** Locations 页面** | ✅ 显示 GPS 反向地理编码的城市名称 | 已完成 |

---

## 1. 技术栈选型 (NAS & Docker 优化)

为了确保在飞牛 NAS（类 Linux）及 macOS 调试环境下高效运行，选型原则为：**高性能 I/O、低内存占用、易于迁移。**

| 层级 | 技术选型 | 理由 |
| :--- | :--- | :--- |
| **前端** | Vue 3 + Vite + TailwindCSS | 极速构建，响应式瀑布流适配各种屏幕 |
| **后端** | Node.js 20 (Express) | 轻量且生态丰富，方便集成图片处理与 AI SDK |
| **数据库** | **SQLite** (better-sqlite3) | **NAS 首选**。无需单独数据库容器，备份只需拷贝一个文件，读性能极高 |
| **图片处理** | **Sharp** | Node.js 下性能最强的库，支持 libvips，比 Canvas 节省 5x 内存 |
| **AI 识别** | 阿里云百炼 Qwen-VL (qwen3.6-plus > qwen3.5-plus fallback) | 双模型降级，URL 方式传输图片，节省 68% token |
| **部署** | Docker Compose | 实现一键部署，环境隔离 |

---

## 2. 数据库 Schema 设计 (SQLite)

基于"标签驱动"核心逻辑，设计如下关系表：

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

### 3.2 AI 标签识别逻辑 (URL 方式 + Token 优化)
为了兼容阿里云百炼 API 并节省 Token：
1. **图片读取**: 后端读取本地缩略图文件（**400px 宽度，已压缩**）。
2. **URL 生成**: 生成公网可访问的图片 URL。
   - URL 格式：`http://bluecat.ghde.cc/uploads/thumbs/xxx.jpg`
   - `/uploads` 目录公开访问，UUID 文件名本身具有安全性
3. **API 调用**: 将图片 URL 发送至阿里云百炼服务端（百炼服务器通过公网访问图片）。
4. **Prompt 设计**: 
   > "你是一个动漫专家，请分析这张手绘图，识别并返回以下 JSON：{ 'work': '作品名', 'characters': ['角色 1'], 'theme': '风格/主题' }。"
   - Prompt 长度：~200 token
   - JSON 输出：~100-150 token
5. **Token 优化配置**:
   - `max_tokens: 500`：限制输出 token（足够返回 JSON）
   - `temperature: 0.1`：降低随机性，提高稳定性
   - `enable_thinking: false`：关闭推理模式，节省 token
   - 图片输入：~35 token（URL 字符串）
   - 单张图片总消耗：约 **320-450 tokens**（输入 + 输出，节省约 68%）
6. **备用方案**: Base64 编码方法已保留（注释状态），可随时切换。
7. **异步回调**: 调用完成后，更新数据库 `ai_status` 并通知前端（或轮询）。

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

### Phase 1: 环境搭建与基础认证 (2 天)
- **任务**: Docker Compose 基础结构，SQLite 初始化，JWT 注册登录。
- **Debug Spec**: 
  - 检查 macOS Docker 挂载权限：确保 `./data` 目录可写。
  - 验证首个用户是否自动获得管理员权限。
  - ✅ 已完成：Docker 镜像构建、容器启动、健康检查

### Phase 2: 图片流处理模块 (3 天)
- **任务**: 集成 `Sharp`，实现上传 -> 原图存储 -> 缩略图生成。
- **Debug Spec**: 
  - 压力测试：连续上传 10 张 10MB 以上的原图，观察 NAS 内存占用是否溢出（Sharp 需手动触发垃圾回收）。
  - EXIF 解析测试：使用拍摄的漫画照片验证日期和城市解析是否正确。

### Phase 3: AI 识别与异步队列 (2 天)
- **任务**: 集成 AI API，实现临时 URL 生成与 JSON 结果解析。
- **Debug Spec**: 
  - 网络穿透测试：确保 AI 服务商能通过你的 NPS 公网地址访问到临时的缩略图 URL。
  - 容错测试：如果 AI 返回格式非标准 JSON，系统需有降级方案（存入"未分类"）。

### Phase 4: 前端瀑布流与 UI 交互 (4 天)
- **任务**: 实现 Masonry 布局，Modal 详情页，基于参数的路由过滤（`/?type=xxx`）。
- **设计预览建议**: 风格确认为 **"极简深色模式"**。我将使用 `frontend-design` 生成一个可以在浏览器直接打开的 HTML 预览稿，涵盖瀑布流和上传 Modal。

---

## 6. 开发进度

### ✅ Phase 1: 环境搭建与基础认证 (已完成)
- Docker Compose 配置（生产 + 开发模式）
- SQLite 初始化
- JWT 注册登录
- 首个用户自动获得管理员权限
- 健康检查端点 `/api/health`

### ✅ Phase 2: 图片流处理模块 (已完成)
- 集成 `Sharp`
- 上传 -> 原图存储 -> 缩略图生成 (400px thumb / 1200px preview)
- EXIF 解析支持
- 置顶逻辑：最多 10 张，排序 置顶 > 最新上传

### ✅ Phase 3: AI 识别与异步队列 (已完成)
- 集成阿里云百炼 AI API (`qwen3.6-plus`，降级 fallback: `qwen3.5-plus`)
- 双模型自动切换：3.6 优先，错误时自动切换 3.5
- 关闭推理模式 (`enable_thinking: false`) 节省 token
- **URL 方式图片传输**（而非 Base64），节省约 68% token
- 公网 URL 生成：`http://bluecat.ghde.cc/uploads/thumbs/xxx.jpg`
- 相册根据 tag 自动归类
- 异步队列处理 (2 秒轮询)
- ✅ 测试验证：15 张测试图片 AI 识别成功
  - Lupin III (鲁邦三世)
  - Osomatsu-san (阿松)
  - Haikyuu!! (排球少年)
  - The Legend of Zelda (塞尔达传说)
  - Black Butler (黑执事)
  - Ne Zha (哪吒)
  - One Piece (海贼王)
  - Original 手绘作品

### ✅ Phase 4: 前端 UI (已完成)
- ✅ 单文件 HTML 实现（无需构建）
- ✅ 深色/浅色模式切换
- ✅ 响应式瀑布流布局
- ✅ 图片水印（城市 + 日期）
- ✅ 搜索和排序功能
- ✅ 导航视图（Gallery/Timeline/Works/Locations）
- ✅ 详情 Modal 侧边栏（移除 Album 字段）
- ✅ 合集数量显示和链接
- ✅ 加载状态和错误处理
- ✅ 编辑弹窗自动补全（work/character 模糊匹配 + 键盘导航）
- ✅ 画廊 hover 旋转按钮 + Modal 旋转按钮
- ✅ Admin 登录按钮修复（localhost 和公网访问一致）

### ✅ Phase 5: EXIF 数据解析 (已完成)
- ✅ 集成 `exif-reader` 库解析图片元数据
- ✅ 提取拍摄日期（优先级：DateTimeOriginal > CreateDate > DateTime）
- ✅ 提取 GPS 坐标并转换为十进制度数
- ✅ 批量更新脚本：为现有图片补充 EXIF 数据
- ✅ 测试验证：4 张图片成功更新 capture_date，数据准确
  - 黒鋼.JPG → 2011-03-21 (Original)
  - IMG_1257.JPG → 2023-01-06 (Osomatsu-san)
  - IMG_2434.JPG → 2021-01-27 (Haikyuu!!, GPS: 29.5643°N, 106.5777°E → 重庆)
  - IMG_9058.JPG → 2019-10-06 (Ne Zha, GPS: 18.7891°N, 98.9927°E → 清迈)
- ✅ GPS 坐标转换验证：度分秒 → 十进制度数 转换精确
- ✅ GPS 反向地理编码：使用坐标范围映射估算城市名称
  - 重庆 (29.56°N, 106.58°E)
  - 清迈 (18.79°N, 98.99°E)

---

## 7. NAS 部署注意事项
1. **NPS 配合**: 需在 Nginx 容器中配置客户端真实 IP 转发。
2. **数据卷挂载**: 
   - `./data` -> 数据库存储
   - `./uploads` -> 图片存储（建议映射到 NAS 的机械硬盘阵列以节省 SSD 空间）
3. **安全**: 生产环境 `.env` 中的 `JWT_SECRET` 必须修改。

---

## 8. 下一步行动计划

### ✅ 已完成 (v2.11)
1. **Docker Compose 配置** - 创建容器化部署文件（生产 + 开发模式）
2. **健康检查修复** - 修复 `/api/health` 路由问题
3. **AI 集成** - 阿里云百炼 Qwen-VL 图片识别
4. **测试验证** - 10 张测试图片上传、AI 识别端到端测试通过
5. **前端 UI 2.0** - 单文件 HTML + TailwindCSS，深色模式
6. **水印功能** - 预览图添加拍摄日期和地点水印
7. **URL 方式优化** - 从 Base64 改为 URL 方式，节省 68% token
8. **双模型降级** - qwen3.6-plus 优先，失败自动切换 qwen3.5-plus
9. **关闭推理模式** - `enable_thinking: false` 节省 token
10. **Admin 登录修复** - localhost 和公网访问行为一致
11. **标签库扩充** - 新增 Queen, Snow White 等角色
7. **AI 队列修复** - 启动时处理 pending 图片、添加超时控制
8. **合集数量链接** - 作品/角色/地点显示数量并支持点击筛选
9. **EXIF 数据解析** - 提取拍摄日期和 GPS 坐标（已验证准确）
10. **批量 EXIF 更新** - 为现有图片补充 capture_date 数据
11. **GPS 反向地理编码** - 将 GPS 坐标转换为城市名称（重庆、清迈）
12. **Modal 优化** - 移除 Album 字段，简化详情展示
13. **样本图片集交付** - 108 张动漫角色图片 (8.5MB, 42 个 IP)
14. **完整 API 测试** - 覆盖认证、图片 CRUD、置顶等所有接口
15. **前端认证功能** - 登录/注册页面完整对接 API，JWT token 存储与自动跳转
16. **前端上传功能** - 拖拽上传、进度条、认证检查完整实现
17. **批量上传功能** - 支持最多 20 张图片同时上传，带错误处理
18. **标签云/筛选器** - Tags 视图页面，按类型分组显示标签
19. **图片编辑功能** - 支持编辑标题、描述、作品、角色、地点
20. **标签管理 API** - 获取和更新图片标签关联
21. **相册视图页面** - Albums 视图，网格展示所有相册封面和信息
22. **GPS 反向地理编码增强** - 接入 OpenStreetMap Nominatim API，自动获取城市名称
23. **基础测试数据集** - 上传 10 张 CLAMP/DC/JOJO 角色图片作为测试数据
24. **管理员系统** - Admin 账号 (`admin/jayandjeff`)，初始化脚本 (scripts/init-admin.js)
25. **管理员删除功能** - Admin 可删除任意图片，普通用户只能删除自己的
26. **前端认证 UI** - 导航栏 Login/Logout 按钮，用户名+管理员标识显示
27. **前端 Bug 修复** - 修复 Albums 渲染多行字符串语法错误 (index.html:392)
28. **严格管理员权限** - 上传/编辑/删除/置顶仅限管理员，普通用户仅可浏览
29. **导航栏精简** - 移除重复的 Albums 和 Tags 入口
30. **特殊字符修复** - escapeForOnclick 修复 "JoJo's Bizarre Adventure" 等名称点击失效
31. **日期排序优化** - capture_date 降序排列，未知日期排在最后
32. **非管理员测试用户** - viewer 账号用于浏览权限验证
33. **游客默认浏览** - 无需登录即可浏览所有图片
34. **Admin 弹窗登录** - 点击 Admin 按钮弹出登录表单，无需跳转页面
35. **AI 角色知识库注入** - CharacterKnowledgeService 加载 94 个角色/20 个 IP 的视觉特征，注入 AI prompt
36. **角色知识库扩充** - 新增 10 IP: 漫威、DC、圣斗士、全职猎人、龙珠、鬼灭、灌篮高手、MHA、犬夜叉、咒术回战
37. **AI 识别准确率验证** - 16 张测试图 13/16 正确 (81%)，日本动漫角色 ~85%，美漫受模型训练数据限制
38. **强化学习反馈循环** - 管理员编辑 work/character 时自动捕捉校正，AI 识别时注入相似校正参考
39. **颜色直方图匹配** - Sharp 提取 64-bin RGB 直方图，余弦相似度过滤 (阈值 0.3，top 5)
40. **英文标签库** - `samples/tag_library.json`，54 works / 104 characters + `character_works` 映射
41. **编辑弹窗自动补全** - work/character 输入框实时模糊匹配标签库，支持键盘导航
42. **Admin 标签管理** - GET/POST/PUT/DELETE `/api/images/admin/tags`，增删改标签库
43. **AI 自动推导 work** - 识别出 character 但 work 为 Unknown/Original 时，从 character_works 自动推导
44. **单张图片旋转** - 画廊 hover 旋转按钮 + Modal 旋转按钮，rotation 0/90/180/270 持久化
45. **全局顶部固定操作栏** - Select/Select All/Download/Delete 按钮固定在页首，支持 Gallery/Timeline/Works/Locations 页面
46. **统一缩略图尺寸** - Works 页面文件夹缩略图与 Gallery 保持一致（400px 宽度）
47. **排序规则优化** - Works、Locations 页面按文件夹内图片数量从多到少排序
48. **移动端适配** - 所有页面支持响应式自适应（@max-width: 640px 和 @max-width: 400px）
49. **页面状态持久化** - 刷新页面后保持当前视图、筛选、搜索、排序状态
50. **页面计数显示优化** - Gallery/Timeline/Works/Locations 页面标题旁显示内容计数，字号为标题 1/2
51. **导航栏位置调整** - Timeline 和 Works 位置对调（Gallery → Works → Timeline → Locations）
52. **命名统一** - 导航栏 Works 改名为 SERIES，所有子页面计数单位统一为 ITEMS
53. **502 错误修复** - 简化批量上传响应格式，避免 NPS 反向代理响应过大导致 502
54. **图片懒加载** - Gallery 页面使用 IntersectionObserver 分批加载（每批 30 张），减少初始渲染时间和页面抖动

### 🚧 立即可做
暂无，核心功能已完成

### 功能增强 (可选)
- 接入高德/百度地图 API 获取更精确的中文地址
- 批量上传进度实时显示
