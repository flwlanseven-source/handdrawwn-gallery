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
