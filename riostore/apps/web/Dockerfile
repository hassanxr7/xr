FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 API_INTERNAL_URL=http://api:8000
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
RUN addgroup -S rio && adduser -S rio -G rio
COPY --from=build --chown=rio:rio /app/.next/standalone ./
COPY --from=build --chown=rio:rio /app/.next/static ./.next/static
COPY --from=build --chown=rio:rio /app/public ./public
USER rio
EXPOSE 3000
CMD ["node", "server.js"]
