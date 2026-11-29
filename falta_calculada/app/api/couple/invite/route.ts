import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";

/** 24h de validade para o convite de casal. */
const INVITE_TTL_MS = 1000 * 60 * 60 * 24;
/** sem caracteres ambíguos (0/O, 1/I/L) */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  const bytes = randomBytes(6);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

/** GET /api/couple/invite — código de convite ativo (ou null). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (user.coupleId) {
    return NextResponse.json({ code: null });
  }

  const existing = await prisma.pairInvite.findFirst({
    where: { createdById: user.id, used: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ code: existing?.code ?? null });
}

/** POST /api/couple/invite — gera (ou reaproveita) um código de vínculo. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (user.coupleId) {
    return NextResponse.json({ error: "Você já está vinculado." }, { status: 400 });
  }

  try {
    const existing = await prisma.pairInvite.findFirst({
      where: { createdById: user.id, used: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (existing) {
      return NextResponse.json({ code: existing.code });
    }

    // tenta algumas vezes em caso de colisão do código
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomCode();
      const clash = await prisma.pairInvite.findUnique({ where: { code } });
      if (clash) continue;
      const invite = await prisma.pairInvite.create({
        data: {
          code,
          createdById: user.id,
          expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        },
      });
      return NextResponse.json({ code: invite.code });
    }
    return NextResponse.json(
      { error: "Não foi possível gerar o código. Tente novamente." },
      { status: 500 },
    );
  } catch {
    return NextResponse.json(
      { error: "Não foi possível gerar o código agora." },
      { status: 500 },
    );
  }
}
