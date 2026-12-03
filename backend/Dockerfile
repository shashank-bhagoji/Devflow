# 1. Base stage with Node.js
FROM node:22-alpine AS builder

RUN apk add --no-cache openssl

WORKDIR /app

# Install all dependencies (including Prisma CLI for generate & build)
COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci

# Copy source code, generate Prisma Client, and compile TypeScript
COPY . .
RUN npx prisma generate
RUN npm run build

# 2. Production runtime stage
FROM node:22-alpine AS runner

RUN apk add --no-cache openssl

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci --omit=dev

# Copy pre-generated Prisma Client and Prisma CLI from builder (no runtime downloads)
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder /app/node_modules/.bin/prisma ./node_modules/.bin/prisma
COPY --from=builder /app/dist ./dist

EXPOSE 5000

CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && node dist/index.js"]
