# مرحلة الاختبار: فشل أي فحص يمنع بناء صورة التشغيل ونشر Coolify.
FROM node:22-alpine3.21 AS test
ENV NODE_ENV=test
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.mjs ./
COPY server ./server
COPY scripts ./scripts
COPY db ./db
COPY index.html knowledge-base.json ./
COPY assets ./assets
COPY vendor ./vendor
COPY letters ./letters
COPY tests ./tests
COPY HANDOFF.md ./
RUN apk add --no-cache python3 unzip libreoffice-writer font-noto-arabic poppler-utils fontconfig \
  && mkdir -p /usr/share/fonts/truetype/mohanad \
  && cp /app/letters/fonts/*.ttf /usr/share/fonts/truetype/mohanad/ \
  && fc-cache -f \
  && npm test

# الزاد/آرت — صورة تشغيل على Coolify (Node 22)
FROM node:22-alpine3.21
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=test /app/package.json /tmp/art-build-gate-ok
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.mjs ./
COPY server ./server
COPY scripts ./scripts
COPY db ./db
COPY index.html knowledge-base.json ./
COPY assets ./assets
COPY vendor ./vendor
COPY letters ./letters
RUN apk add --no-cache libreoffice-writer font-noto-arabic poppler-utils fontconfig \
    postgresql16-client postgresql17-client \
  && mkdir -p /usr/share/fonts/truetype/mohanad /app/backups \
  && cp /app/letters/fonts/*.ttf /usr/share/fonts/truetype/mohanad/ \
  && fc-cache -f \
  && chown -R node:node /app/backups
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.mjs"]
