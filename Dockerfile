FROM m.daocloud.io/docker.io/library/node:20-alpine

WORKDIR /app

# 安装必要的系统依赖（包括 Sharp 需要的 vips）
RUN apk add --no-cache libc6-compat vips-dev

# 复制 package files
COPY package*.json ./

# 安装依赖
RUN npm ci --only=production

# 复制源代码
COPY src/ ./src/
COPY public/ ./public/
COPY samples/ ./samples/

# 创建数据目录
RUN mkdir -p /app/data /app/uploads/originals /app/uploads/thumbs /app/uploads/previews

# 暴露端口
EXPOSE 3000

# 设置环境变量
ENV NODE_ENV=production
ENV PORT=3000

# 启动命令
CMD ["node", "src/server.js"]
