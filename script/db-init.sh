#!/usr/bin/env bash
# db-init.sh - cria/atualiza o schema do faltaCalculada no PostgreSQL.
#
# Uso:
#   ./script/db-init.sh              # aplica o schema (prisma db push) - padrao
#   ./script/db-init.sh deploy       # aplica migracoes versionadas
#   ./script/db-init.sh ddl          # aplica o DDL puro (script/ddl/01_schema.sql) via psql
#
# Origem do DATABASE_URL (nesta ordem):
#   1) variavel de ambiente DATABASE_URL
#   2) arquivo falta_calculada/.env
#
# Requisitos:
#   - Node.js + npm
#   - O modo "ddl" exige o cliente `psql` no PATH; os modos "push"/"deploy" nao.
set -euo pipefail

MODE="${1:-push}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../falta_calculada" && pwd)"
DDL_FILE="$SCRIPT_DIR/ddl/01_schema.sql"

echo "== faltaCalculada :: db-init =="
echo "App  : $APP_DIR"
echo "DDL  : $DDL_FILE"
echo "Modo : $MODE"

# --- resolve DATABASE_URL ----------------------------------------------------
if [ -z "${DATABASE_URL:-}" ] && [ -f "$APP_DIR/.env" ]; then
  DATABASE_URL="$(grep -E '^[[:space:]]*DATABASE_URL[[:space:]]*=' "$APP_DIR/.env" \
    | head -n1 | sed -E 's/^[[:space:]]*DATABASE_URL[[:space:]]*=[[:space:]]*//' | tr -d '"' | tr -d "'")"
fi
if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERRO: DATABASE_URL nao encontrada (.env ou ambiente)." >&2
  exit 1
fi
export DATABASE_URL
echo "DB   : $(echo "$DATABASE_URL" | sed -E 's#://([^:]+):[^@]+@#://\1:****@#')"

cd "$APP_DIR"

if [ ! -d "node_modules" ]; then
  echo "-> npm install"; npm install
fi

case "$MODE" in
  push)
    echo "-> prisma db push"; npx prisma db push ;;
  deploy)
    echo "-> prisma migrate deploy"; npx prisma migrate deploy ;;
  ddl)
    if ! command -v psql >/dev/null 2>&1; then
      echo "ERRO: psql nao encontrado. Use 'push' (Prisma) ou instale o cliente do Postgres." >&2
      exit 1
    fi
    echo "-> psql -f $DDL_FILE"; psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$DDL_FILE" ;;
  *)
    echo "Modo invalido: $MODE (use push|deploy|ddl)" >&2; exit 1 ;;
esac

echo "-> prisma generate"; npx prisma generate
echo "OK: schema aplicado."
