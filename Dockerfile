# Wisely API. Node runs the TypeScript sources directly, which needs Node 22.18 or later
# (type stripping is on by default from 22.18). Pass --build-arg NODE_VERSION=24 for a newer line.
ARG NODE_VERSION=22
FROM node:${NODE_VERSION}-alpine

RUN node -e "const [major, minor] = process.versions.node.split('.').map(Number); \
  if (major < 22 || (major === 22 && minor < 18)) { console.error('Node 22.18 or later is required, found ' + process.version); process.exit(1) }"

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

# Settings come from the environment (compose.yaml reads .env); .env is never copied into the image.
USER node
CMD ["node", "src/index.ts"]
