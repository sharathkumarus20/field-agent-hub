# Multi-stage build for the Web Admin SPA.
#
# IMPORTANT: the build context must be the monorepo ROOT, because this app is a
# pnpm workspace package (@workspace/webapp) that resolves shared dependency
# versions from the root pnpm-workspace.yaml catalog and pnpm-lock.yaml.
#
#   docker build -f webapp/Dockerfile -t web-admin .
#
# Build-time configuration (Vite inlines VITE_* values at build time). Values
# also come from webapp/.env.production; build args below override them:
#   --build-arg VITE_API_BASE_URL=/api
#   --build-arg VITE_APP_NAME="Web Admin"
#   --build-arg VITE_GOOGLE_MAPS_API_KEY=...   (optional)

# ---- Stage 1: build the static assets ----
FROM node:22-slim AS build

ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN corepack enable

WORKDIR /repo

# Copy workspace manifests first for better layer caching.
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY tsconfig.base.json tsconfig.json ./
COPY webapp/package.json webapp/package.json

RUN pnpm install --frozen-lockfile --filter @workspace/webapp...

# Copy the app source.
COPY webapp/ webapp/

# Vite requires PORT and BASE_PATH to be present even for `build`. PORT is
# unused by the static output; BASE_PATH controls the public base path (the SPA
# is served at the root behind the reverse proxy, so "/").
ARG VITE_API_BASE_URL=/api
ARG VITE_APP_NAME="Web Admin"
ARG VITE_GOOGLE_MAPS_API_KEY=
ENV PORT=8080 \
    BASE_PATH=/ \
    VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_APP_NAME=$VITE_APP_NAME \
    VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY

RUN pnpm --filter @workspace/webapp run build

# ---- Stage 2: serve the static build with nginx ----
FROM nginx:1.27-alpine AS runtime

COPY webapp/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/webapp/dist/public /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
