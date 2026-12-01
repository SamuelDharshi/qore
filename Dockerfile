FROM node:22-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter evac
COPY packages packages
COPY services services
COPY contracts/src contracts/src
USER node
