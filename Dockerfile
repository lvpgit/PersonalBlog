FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NUXT_TELEMETRY_DISABLED=1 NPM_CONFIG_REPLACE_REGISTRY_HOST=registry.npmmirror.com
COPY package.json package-lock.json ./
# 先缓存依赖，等 app 目录就位再让 Nuxt 生成路径别名。
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --prefer-offline --maxsockets=10 --no-audit --no-fund
COPY . .
RUN npm run postinstall && npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NITRO_HOST=0.0.0.0 NITRO_PORT=3000
COPY --from=build /app/.output ./.output
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
