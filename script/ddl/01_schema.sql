-- =============================================================================
-- faltaCalculada — DDL do banco (PostgreSQL)
-- Gerado a partir de falta_calculada/prisma/schema.prisma
--   npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script
--
-- Tabelas: Usuario, Casal, Sessao, TokenEmail, ConvitePar, DocumentoUsuario
-- Aplicar em banco novo/vazio. Em banco já existente, prefira "prisma migrate".
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f script/ddl/01_schema.sql
-- =============================================================================

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TipoTokenEmail" AS ENUM ('VERIFICAR_EMAIL', 'REDEFINIR_SENHA');

-- CreateTable
CREATE TABLE "Usuario" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "hashSenha" TEXT NOT NULL,
    "nomeExibicao" TEXT,
    "emailVerificado" TIMESTAMP(3),
    "casalId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Casal" (
    "id" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Casal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sessao" (
    "id" TEXT NOT NULL,
    "hashToken" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vistoPorUltimoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sessao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenEmail" (
    "id" TEXT NOT NULL,
    "hashToken" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipo" "TipoTokenEmail" NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConvitePar" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "usado" BOOLEAN NOT NULL DEFAULT false,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConvitePar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoUsuario" (
    "usuarioId" TEXT NOT NULL,
    "dados" JSONB NOT NULL,
    "rev" INTEGER NOT NULL DEFAULT 1,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentoUsuario_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE INDEX "Usuario_casalId_idx" ON "Usuario"("casalId");

-- CreateIndex
CREATE UNIQUE INDEX "Sessao_hashToken_key" ON "Sessao"("hashToken");

-- CreateIndex
CREATE INDEX "Sessao_usuarioId_idx" ON "Sessao"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "TokenEmail_hashToken_key" ON "TokenEmail"("hashToken");

-- CreateIndex
CREATE INDEX "TokenEmail_usuarioId_idx" ON "TokenEmail"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "ConvitePar_codigo_key" ON "ConvitePar"("codigo");

-- CreateIndex
CREATE INDEX "ConvitePar_criadoPorId_idx" ON "ConvitePar"("criadoPorId");

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_casalId_fkey" FOREIGN KEY ("casalId") REFERENCES "Casal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sessao" ADD CONSTRAINT "Sessao_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenEmail" ADD CONSTRAINT "TokenEmail_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConvitePar" ADD CONSTRAINT "ConvitePar_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoUsuario" ADD CONSTRAINT "DocumentoUsuario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
