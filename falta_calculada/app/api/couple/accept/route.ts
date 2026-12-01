import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { obterUsuarioAtual } from "@/lib/auth/dal";

/** POST /api/couple/accept — vincula o casal a partir de um código. */
export async function POST(request: Request) {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (usuario.casalId) {
    return NextResponse.json({ error: "Você já está vinculado." }, { status: 400 });
  }

  const corpo = (await request.json().catch(() => null)) as { codigo?: unknown } | null;
  const codigo = String(corpo?.codigo ?? "").trim().toUpperCase();
  if (codigo.length < 4) {
    return NextResponse.json({ error: "Código inválido." }, { status: 400 });
  }

  try {
    const convite = await prisma.convitePar.findUnique({ where: { codigo } });
    if (!convite || convite.usado || convite.expiraEm.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "Código inválido, expirado ou já usado. Peça um novo." },
        { status: 400 },
      );
    }
    if (convite.criadoPorId === usuario.id) {
      return NextResponse.json(
        { error: "Você não pode usar o seu próprio convite." },
        { status: 400 },
      );
    }

    const criador = await prisma.usuario.findUnique({
      where: { id: convite.criadoPorId },
      select: { id: true, casalId: true },
    });
    if (!criador || criador.casalId) {
      return NextResponse.json(
        { error: "Quem enviou o convite já está vinculado." },
        { status: 400 },
      );
    }

    const casal = await prisma.casal.create({ data: {} });
    await prisma.$transaction([
      prisma.usuario.updateMany({
        where: { id: { in: [criador.id, usuario.id] } },
        data: { casalId: casal.id },
      }),
      prisma.convitePar.update({
        where: { id: convite.id },
        data: { usado: true },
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
