# syntax=docker/dockerfile:1
# Splitly web image (React/Vite). Build from the repo root:  docker build -t splitly-web .

# ---- build: production bundle in dist/ ----
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY index.html vite.config.ts postcss.config.mjs ./
COPY src ./src
# Public build-time settings: they are embedded in the JS bundle, never put
# secrets here. VITE_API_URL stays empty so the browser calls /api on the same
# origin and the image works behind any gateway (see docs/adr/0001).
ARG VITE_API_URL=""
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_RECEIPTS_PUBLIC_BASE_URL=""
RUN npm run build

# ---- runtime: static files served by nginx as uid 101 on port 8080 ----
FROM nginxinc/nginx-unprivileged:1.30-alpine
# "worker_processes auto" starts one worker per host CPU (20 on a dev laptop),
# far more than a Pod with a 50m CPU request can use. Two workers are plenty
# for static files; add Pods instead of workers to scale.
RUN sed -i 's/^worker_processes .*/worker_processes 2;/' /etc/nginx/nginx.conf
COPY docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
