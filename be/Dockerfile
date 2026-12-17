# syntax=docker/dockerfile:1
# Splitly API image. Build from the repo root:  docker build -t splitly-api ./be

# ---- build: compile TypeScript to dist/ ----
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- prod-deps: runtime dependencies only (no tsx/typescript) ----
FROM node:26-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

# ---- runtime ----
FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# Unprivileged user (uid 1000) that ships with the official Node image.
USER node
EXPOSE 5000
# Exec form: node is PID 1 and receives SIGTERM directly (see src/server.ts).
CMD ["node", "dist/server.js"]
