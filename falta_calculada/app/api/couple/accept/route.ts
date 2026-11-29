import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/dal";

/** POST /api/couple/accept — vincula o casal a partir de um código. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (user.coupleId) {
    return NextResponse.json({ error: "Você já está vinculado." }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const code = String(body?.code ?? "").trim().toUpperCase();
  if (code.length < 4) {
    return NextResponse.json({ error: "Código inválido." }, { status: 400 });
  }

  try {
    const invite = await prisma.pairInvite.findUnique({ where: { code } });
    if (!invite || invite.used || invite.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "Código inválido, expirado ou já usado. Peça um novo." },
        { status: 400 },
      );
    }
    if (invite.createdById === user.id) {
      return NextResponse.json(
        { error: "Você não pode usar o seu próprio convite." },
        { status: 400 },
      );
    }

    const creator = await prisma.user.findUnique({
      where: { id: invite.createdById },
      select: { id: true, coupleId: true },
    });
    if (!creator || creator.coupleId) {
      return NextResponse.json(
        { error: "Quem enviou o convite já está vinculado." },
        { status: 400 },
      );
    }

    const couple = await prisma.couple.create({ data: {} });
    await prisma.$transaction([
      prisma.user.updateMany({
        where: { id: { in: [creator.id, user.id] } },
        data: { coupleId: couple.id },
      }),
      prisma.pairInvite.update({
        where: { id: invite.id },
        data: { used: true },
      }),
    ]);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível aceitar o convite. Tente novamente." },
      { status: 500 },
    );
  }
}
