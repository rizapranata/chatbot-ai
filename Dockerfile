# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@11.5.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=flubot-pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store --fetch-timeout=300000
ENV NODE_PATH=/opt/next-swc/node_modules
COPY scripts/docker/ensure-swc.mjs ./scripts/docker/ensure-swc.mjs
RUN --mount=type=cache,id=flubot-npm,target=/root/.npm \
    node scripts/docker/ensure-swc.mjs
COPY . .
RUN pnpm build && mkdir -p /app/private-materials && chown -R node:node /app/.next /app/private-materials
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["pnpm", "start", "--hostname", "0.0.0.0"]
