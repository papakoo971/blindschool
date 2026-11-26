FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Next.js의 빌드 시 모듈 초기화에만 쓰는 값입니다(빌드 중에는 DB에 접속하지 않습니다).
# Turnstile 키 등 실제 설정은 모두 실행할 때 compose.yaml의 environment로 넣습니다.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    BETTER_AUTH_URL=http://localhost:3000 \
    BETTER_AUTH_SECRET=build-placeholder-not-a-runtime-secret-2026 \
    npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production

# 운영 스크립트가 tsx와 TypeScript 소스를 함께 사용합니다.
COPY --from=build --chown=node:node /app /app
RUN install -d -m 0700 -o node -g node /app/storage

USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
