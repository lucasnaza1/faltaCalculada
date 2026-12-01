import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { obterUsuarioAtual } from "@/lib/auth/dal";

/** 24h de validade para o convite de casal. */
const DURACAO_CONVITE_MS = 1000 * 60 * 60 * 24;
/** sem caracteres ambíguos (0/O, 1/I/L) */
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function gerarCodigo(): string {
  const bytes = randomBytes(6);
  let out = "";
  for (const b of bytes) out += ALFABETO[b % ALFABETO.length];
  return out;
}

/** GET /api/couple/invite — código de convite ativo (ou null). */
export async function GET() {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (usuario.casalId) {
    return NextResponse.json({ codigo: null });
  }

  const existente = await prisma.convitePar.findFirst({
    where: { criadoPorId: usuario.id, usado: false, expiraEm: { gt: new Date() } },
    orderBy: { criadoEm: "desc" },
  });
  return NextResponse.json({ codigo: existente?.codigo ?? null });
}

/** POST /api/couple/invite — gera (ou reaproveita) um código de vínculo. */
export async function POST() {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (usuario.casalId) {
    return NextResponse.json({ error: "Você já está vinculado." }, { status: 400 });
  }

  try {
    const existente = await prisma.convitePar.findFirst({
      where: { criadoPorId: usuario.id, usado: false, expiraEm: { gt: new Date() } },
      orderBy: { criadoEm: "desc" },
    });
    if (existente) {
      return NextResponse.json({ codigo: existente.codigo });
    }

    // tenta algumas vezes em caso de colisão do código
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const codigo = gerarCodigo();
      const colisao = await prisma.convitePar.findUnique({ where: { codigo } });
      if (colisao) continue;
      const convite = await prisma.convitePar.create({
        data: {
          codigo,
          criadoPorId: usuario.id,
          expiraEm: new Date(Date.now() + DURACAO_CONVITE_MS),
        },
      });
      return NextResponse.json({ codigo: convite.codigo });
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
