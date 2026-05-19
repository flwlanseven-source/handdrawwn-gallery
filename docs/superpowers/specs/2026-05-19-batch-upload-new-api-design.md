# Design: 批量上传 + 新 AI API 切换

**日期**: 2026-05-19
**状态**: Approved

## 背景

需要从 `~/Downloads/优猪画册` 批量上传 ~900 张图片（约 4GB），并切换到新的 AI 识别 API（`http://qwen.ghde.cc`，模型 `mlx-community/Qwen3-VL-8B-Instruct-4bit`，无需 API Key）。

已有约 209 张图片在数据库中，其中部分图片同时存在于 `优猪画册` 目录中，需要智能去重、避免覆盖人工已处理的标签。

## 架构

```
~/Downloads/优猪画册/ (900 images)
    │
    ├── phash 计算（每张图片 → 64-bit hash）
    │
    ├── phash 比对（汉明距离 ≤ 5 = 已存在，跳过）
    │
    ├── 新图片上传 → /uploads/ + 数据库写入 + phash 存储
    │
    └── AI 识别（新 API: qwen.ghde.cc）→ 更新 work/character/album
```

## 组件设计

### 1. 数据库扩展

`images` 表新增 `phash TEXT` 列：

```sql
ALTER TABLE images ADD COLUMN phash TEXT;
CREATE INDEX idx_images_phash ON images(phash);
```

**Migration**: 启动时自动执行 ALTER TABLE，为新列创建索引。

### 2. phash 计算服务

**文件**: `src/services/phash.service.js`（新建）

- 使用 `sharp` resize 到 8x8 灰度图 → 计算 64-bit average hash
- 纯 Node.js，无需额外依赖
- 输入: 文件路径（本地文件）或 Buffer
- 输出: 64 位十六进制字符串（如 `"a3f8c2d1e5b40976"`）

**匹配算法**: 汉明距离（逐位 XOR 后计数），阈值 ≤ 5 视为同一张图片。

### 3. 上传逻辑调整

**文件**: `src/services/image.service.js`（修改）

- `processImage()` 新增 `phash` 参数，写入数据库
- 新增静态方法 `findByPhash(phash)` 用于查重

### 4. 批量上传脚本

**文件**: `scripts/batch-upload.js`（新建）

**流程**:

```
1. 扫描目录，获取所有图片文件路径
2. 连接数据库
3. 对每张图片计算 phash
4. 数据库中查找相同 phash（汉明距离 ≤ 5）
   - 匹配 → 跳过，打印 "已存在"
   - 不匹配 → 加入上传队列
5. 批量上传新图片（每批 3 张，串行处理避免 IO 瓶颈）
   - 使用 multer 中间件或内部复用 processImage 逻辑
6. 上传完成后触发 AI 队列处理
7. 输出最终统计
```

**上传方式选择**: 复用 `ImageService.processImage()` 内部逻辑（直接调用，不走 HTTP），避免本地网络开销。

### 5. AI API 配置切换

**.env** 新增临时 API 配置：

```env
# AI API Configuration
AI_API_KEY=sk-8c5ea64199e144b39826c5bb7d7b084d
AI_API_ENDPOINT=https://dashscope.aliyuncs.com/compatible-mode/v1
AI_MODEL=qwen3.6-plus

# AI API - Temporary (for batch upload)
AI_TEMP_ENDPOINT=http://qwen.ghde.cc/v1
AI_TEMP_MODEL=mlx-community/Qwen3-VL-8B-Instruct-4bit
```

**ai.service.js** 修改:
- `identifyImage()` 优先检查 `AI_TEMP_ENDPOINT`，存在则使用临时 API
- 临时 API 无需 `Authorization` header
- 模型名改为 `AI_TEMP_MODEL`

### 6. 响应适配

新 API 返回结构与现有一致：
```json
{
  "work": "Unknown",
  "characters": [],
  "theme": "manga/anime",
  "album_suggestion": "Unknown"
}
```

但新 API 为 8B 小模型，识别质量可能不如 3.6-plus，需做容错：
- JSON 解析失败时重试一次
- 两次都失败则标记 `ai_status = 'failed'`

## 数据流

```
图片文件 → sharp 8x8 灰度 → 平均哈希 → 64-bit hex
    ↓
phash 比对 DB → 命中 → 跳过
    ↓ 未命中
上传到 /uploads/ → 写入 DB (含 phash) → AI 队列
    ↓
AI 识别（临时 API）→ 更新 work/character/album
```

## 错误处理

- **phash 计算失败**: 跳过该图片，记录警告
- **上传失败**: 重试一次，再失败跳过，记录错误
- **AI 识别失败**: 标记 `ai_status = 'failed'`，不阻塞队列
- **目录不存在**: 脚本启动时检查并报错

## 测试计划

1. 先用小目录测试 phash 比对逻辑（已知图片验证匹配率）
2. 测试批量上传（10 张以内）
3. 验证新 AI API 识别效果
4. 确认已上传图片被正确跳过

## 文件变更清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `src/database/init-database.js` | 修改 | 新增 phash 列 migration |
| `src/services/phash.service.js` | 新建 | phash 计算 + 汉明距离比对 |
| `src/services/image.service.js` | 修改 | processImage 写入 phash + findByPhash |
| `src/services/ai.service.js` | 修改 | 支持临时 API 配置 |
| `scripts/batch-upload.js` | 新建 | 批量上传主脚本 |
| `.env` | 修改 | 新增临时 AI API 配置 |
