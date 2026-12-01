import { NextResponse } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/dal";
import { paraUsuarioDto, type RespostaEu } from "@/lib/auth/dto";

/** GET /api/me — usuário logado (ou 401). */
export async function GET() {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const payload: RespostaEu = { usuario: paraUsuarioDto(usuario) };
  return NextResponse.json(payload);
}
