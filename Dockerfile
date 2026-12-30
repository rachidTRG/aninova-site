# ANINOVA — production image (Node 24 LTS >= 22.13 for built-in node:sqlite)
FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

# Install production dependencies first for better layer caching.
# better-sqlite3 has no prebuilt binary for Node 24 on Alpine, so compile it with
# python3/make/g++ and drop the build toolchain afterwards (runtime only needs libstdc++).
COPY package.json package-lock.json ./
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
 && npm ci --omit=dev \
 && apk del .build-deps \
 && npm cache clean --force

# App code + seeded catalog (data.js)
COPY . .

# The auto-updated catalog lives on a persistent volume (see docker-compose.yml).
ENV PORT=3000 \
    CATALOG_FILE=/app/storage/data.js \
    DB_PATH=/app/data/app.db

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1 || exit 1

# Copy the bundled catalog into the persistent volume on first boot, then start the server.
CMD ["sh", "-c", "mkdir -p /app/storage /app/data && ([ -f /app/storage/data.js ] || cp /app/data.js /app/storage/data.js) && exec node server/index.js"]
