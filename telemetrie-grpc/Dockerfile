FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY proto ./proto
COPY src ./src
COPY scripts ./scripts

USER node
# 8084 : passerelle HTTP/SSE (Express) - 50051 : gRPC
EXPOSE 8084 50051
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:8084/health || exit 1
CMD ["node", "src/index.js"]
