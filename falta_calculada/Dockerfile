# syntax=docker/dockerfile:1

# Imagem de produção do faltaCalculada (Next.js 16 standalone + Prisma).
# Multi-stage: deps -> build -> runner. As migrações do banco são aplicadas
# no boot do container pelo docker-entrypoint.sh (`prisma migrate deploy`).

# ---------- Estágio 1: dependências ----------
FROM node:22-alpine AS deps
# openssl e libc6-compat são exigidos pelos engines do Prisma no Alpine.
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- Estágio 2: build ----------
FROM node:22-alpine AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Gera o Prisma Client e compila o Next (Turbopack).
RUN npx prisma generate
RUN npm run build

# ---------- Estágio 3: runtime ----------
FROM node:22-alpine AS runner
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# Saída standalone do Next (já inclui @prisma/client e .prisma/client).
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Schema + migrations para aplicar no boot.
COPY --from=builder /app/prisma ./prisma

# Prisma CLI isolada (usada só pelo entrypoint), separada do node_modules do
# standalone para não colidir com os symlinks gerados pelo tracing do Next.
COPY --from=builder /app/node_modules/prisma ./prisma-cli/node_modules/prisma
COPY --from=builder /app/node_modules/@prisma ./prisma-cli/node_modules/@prisma

COPY docker-entrypoint.sh ./docker-entrypoint.sh
# Remove CRLF (o arquivo pode vir do Windows) e deixamos executável.
RUN sed -i 's/\r$//' ./docker-entrypoint.sh \
 && chmod +x ./docker-entrypoint.sh \
 && chown nextjs:nodejs ./docker-entrypoint.sh

USER nextjs
EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
