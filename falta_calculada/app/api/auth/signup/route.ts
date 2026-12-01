import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { gerarHashSenha } from "@/lib/auth/password";
import { criarSessao } from "@/lib/auth/session";
import { enviarConfirmacaoEmail } from "@/lib/auth/verification";
import { esquemaCadastro, primeiroProblema } from "@/lib/auth/schemas";
import { paraUsuarioDto } from "@/lib/auth/dto";

/** POST /api/auth/signup — cria a conta, envia o e-mail de confirmação e loga. */
export async function POST(request: Request) {
  const corpo = await request.json().catch(() => null);
  const analisado = esquemaCadastro.safeParse(corpo);
  if (!analisado.success) {
    return NextResponse.json(
      { error: primeiroProblema(analisado.error) },
      { status: 400 },
    );
  }
  const { email, senha, nomeExibicao } = analisado.data;

  try {
    const existente = await prisma.usuario.findUnique({ where: { email } });
    if (existente) {
      return NextResponse.json(
        { error: "Este e-mail já tem uma conta. Faça login." },
        { status: 409 },
      );
    }

    const usuario = await prisma.usuario.create({
      data: {
        email,
        hashSenha: await gerarHashSenha(senha),
        nomeExibicao: nomeExibicao || email.split("@")[0],
      },
    });

    // e-mail é "best effort": falha no envio não impede o cadastro
    await enviarConfirmacaoEmail(usuario.id, usuario.email).catch(() => {});
    await criarSessao(usuario.id);

    return NextResponse.json({ usuario: paraUsuarioDto(usuario) }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível criar a conta. Tente novamente." },
      { status: 500 },
    );
  }
}
