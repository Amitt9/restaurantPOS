FROM node:20-alpine AS builder
WORKDIR /app

# Copy workspace manifests
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/api/package.json ./packages/api/
COPY tsconfig.json ./

RUN npm install

# Build shared first, then api
COPY packages/shared ./packages/shared
RUN npm run build -w @rms/shared

COPY packages/api ./packages/api
RUN npm run build -w @rms/api

# ── Production image ──────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/api/package.json ./packages/api/
COPY --from=builder /app/packages/api/dist ./packages/api/dist

RUN npm install --omit=dev

EXPOSE 3001
CMD ["node", "packages/api/dist/index.js"]
