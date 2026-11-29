import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";

/** GET /api/data — documento (JSONB) do usuário logado. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const doc = await prisma.userDocument.findUnique({
    where: { userId: user.id },
  });
  return NextResponse.json({ data: doc?.data ?? null, rev: doc?.rev ?? 0 });
}

/** PUT /api/data — grava o documento. `rev` desatualizado → 409 (last-write-wins
 * resolvido no cliente, que adota a versão do servidor). */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    data?: unknown;
    rev?: unknown;
  } | null;
  if (!body || typeof body !== "object" || body.data == null) {
    return NextResponse.json({ error: "Documento ausente." }, { status: 400 });
  }
  const incomingRev = typeof body.rev === "number" ? body.rev : 0;

  const current = await prisma.userDocument.findUnique({
    where: { userId: user.id },
  });
  const currentRev = current?.rev ?? 0;

  if (incomingRev !== currentRev) {
    return NextResponse.json(
      { error: "conflito", data: current?.data ?? null, rev: currentRev },
      { status: 409 },
    );
  }

  const saved = await prisma.userDocument.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      data: body.data as Prisma.InputJsonValue,
      rev: 1,
    },
    update: {
      data: body.data as Prisma.InputJsonValue,
      rev: currentRev + 1,
    },
  });

  return NextResponse.json({ ok: true, rev: saved.rev });
}
