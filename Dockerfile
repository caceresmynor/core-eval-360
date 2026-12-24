# syntax=docker/dockerfile:1.7

# Stage 1: Build SPA assets and Node.js 22 server bundle
FROM node:22-slim AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm build && pnpm build:node && pnpm prune --prod

# Stage 2: Minimal non-root runtime image
FROM node:22-slim AS runtime

ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0
ENV APP_ENV=production
ENV LOG_LEVEL=info
ENV DEMO_MODE=false
ENV EMAIL_MODE=resend

WORKDIR /app

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist/client ./dist/client
COPY --from=builder --chown=node:node /app/dist/node ./dist/node
COPY --from=builder --chown=node:node /app/migrations ./migrations

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/node/node-server.js"]
