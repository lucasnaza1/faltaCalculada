import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { obterUsuarioAtual } from "@/lib/auth/dal";
import type { InfoParceiro } from "@/lib/auth/dto";

/** GET /api/couple — dados do parceiro(a), se houver vínculo. */
export async function GET() {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (!usuario.casalId) {
    return NextResponse.json({ parceiro: null, dadosParceiro: null });
  }

  const parceiro = await prisma.usuario.findFirst({
    where: { casalId: usuario.casalId, id: { not: usuario.id } },
    select: { id: true, nomeExibicao: true, documento: { select: { dados: true } } },
  });

  if (!parceiro) {
    return NextResponse.json({ parceiro: null, dadosParceiro: null });
  }

  const info: InfoParceiro = {
    usuarioId: parceiro.id,
    nomeExibicao: parceiro.nomeExibicao ?? "Parceiro(a)",
  };
  return NextResponse.json({
    parceiro: info,
    dadosParceiro: parceiro.documento?.dados ?? null,
  });
}
