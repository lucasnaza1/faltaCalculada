import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verificarSenha } from "@/lib/auth/password";
import { criarSessao } from "@/lib/auth/session";
import { esquemaLogin, primeiroProblema } from "@/lib/auth/schemas";
import { paraUsuarioDto } from "@/lib/auth/dto";

/** POST /api/auth/login — valida credenciais e abre a sessão. */
export async function POST(request: Request) {
  const corpo = await request.json().catch(() => null);
  const analisado = esquemaLogin.safeParse(corpo);
  if (!analisado.success) {
    return NextResponse.json(
      { error: primeiroProblema(analisado.error) },
      { status: 400 },
    );
  }
  const { email, senha } = analisado.data;

  try {
    const usuario = await prisma.usuario.findUnique({ where: { email } });
    if (!usuario || !(await verificarSenha(usuario.hashSenha, senha))) {
      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }

    await criarSessao(usuario.id);
    return NextResponse.json({ usuario: paraUsuarioDto(usuario) });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível entrar. Tente novamente." },
      { status: 500 },
    );
  }
}
