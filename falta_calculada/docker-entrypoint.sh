#!/bin/sh
# Entrypoint de produção: aplica as migrações do banco e sobe o Next.
set -e

echo "[entrypoint] Aplicando migrações do banco (prisma migrate deploy)..."
node ./prisma-cli/node_modules/prisma/build/index.js migrate deploy --schema ./prisma/schema.prisma

echo "[entrypoint] Iniciando o servidor Next.js na porta ${PORT:-3000}..."
exec node server.js
