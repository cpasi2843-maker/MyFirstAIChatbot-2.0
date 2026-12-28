FROM node:22-alpine

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV TRUST_PROXY=1
ENV DEFAULT_TIMEZONE=Asia/Kolkata

WORKDIR /app

# Install production dependencies only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source (data/ and .env* excluded via .dockerignore)
COPY server.js ./
COPY public ./public
COPY scripts ./scripts

# Ensure writable data directory owned by non-root user
RUN mkdir -p /app/data && chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health | grep -q '"ok":true' || exit 1

CMD ["node", "server.js"]
