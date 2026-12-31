FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/timemark
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit && mkdir -p /data && chown node:node /data
COPY --chown=node:node . .
ENV NODE_ENV=production DATA_DIR=/data CHROMIUM_PATH=/usr/bin/chromium
USER node
EXPOSE 3100
CMD ["node","index.js"]
