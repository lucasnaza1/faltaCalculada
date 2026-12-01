import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { obterUsuarioAtual } from "@/lib/auth/dal";

/** GET /api/data — documento (JSONB) do usuário logado. */
export async function GET() {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const doc = await prisma.documentoUsuario.findUnique({
    where: { usuarioId: usuario.id },
  });
  return NextResponse.json({ dados: doc?.dados ?? null, rev: doc?.rev ?? 0 });
}

/** PUT /api/data — grava o documento. `rev` desatualizado → 409 (last-write-wins
 * resolvido no cliente, que adota a versão do servidor). */
export async function PUT(request: Request) {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const corpo = (await request.json().catch(() => null)) as {
    dados?: unknown;
    rev?: unknown;
  } | null;
  if (!corpo || typeof corpo !== "object" || corpo.dados == null) {
    return NextResponse.json({ error: "Documento ausente." }, { status: 400 });
  }
  const revRecebida = typeof corpo.rev === "number" ? corpo.rev : 0;

  const atual = await prisma.documentoUsuario.findUnique({
    where: { usuarioId: usuario.id },
  });
  const revAtual = atual?.rev ?? 0;

  if (revRecebida !== revAtual) {
    return NextResponse.json(
      { error: "conflito", dados: atual?.dados ?? null, rev: revAtual },
      { status: 409 },
    );
  }

  const salvo = await prisma.documentoUsuario.upsert({
    where: { usuarioId: usuario.id },
    create: {
      usuarioId: usuario.id,
      dados: corpo.dados as Prisma.InputJsonValue,
      rev: 1,
    },
    update: {
      dados: corpo.dados as Prisma.InputJsonValue,
      rev: revAtual + 1,
    },
  });

  return NextResponse.json({ ok: true, rev: salvo.rev });
}
