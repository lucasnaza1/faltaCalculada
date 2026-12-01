import { NextResponse } from "next/server";
import { obterUsuarioAtual } from "@/lib/auth/dal";
import { enviarConfirmacaoEmail } from "@/lib/auth/verification";

/** POST /api/auth/resend-verification — reenvia o link para o usuário logado. */
export async function POST() {
  const usuario = await obterUsuarioAtual();
  if (!usuario) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (usuario.emailVerificado) {
    return NextResponse.json({ error: "E-mail já confirmado." }, { status: 400 });
  }

  try {
    await enviarConfirmacaoEmail(usuario.id, usuario.email);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível enviar o e-mail agora." },
      { status: 500 },
    );
  }
}
