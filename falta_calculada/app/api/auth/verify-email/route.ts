import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { gerarHashToken } from "@/lib/auth/tokens";

/** GET /api/auth/verify-email?token=… — confirma o e-mail e volta para /entrar. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const falhar = (motivo: string) =>
    NextResponse.redirect(new URL(`/entrar?erro=${motivo}`, url.origin));

  if (!token) return falhar("token");

  try {
    const registro = await prisma.tokenEmail.findUnique({
      where: { hashToken: gerarHashToken(token) },
    });

    if (
      !registro ||
      registro.tipo !== "VERIFICAR_EMAIL" ||
      registro.usadoEm ||
      registro.expiraEm.getTime() < Date.now()
    ) {
      return falhar("expirado");
    }

    await prisma.$transaction([
      prisma.usuario.update({
        where: { id: registro.usuarioId },
        data: { emailVerificado: new Date() },
      }),
      prisma.tokenEmail.update({
        where: { id: registro.id },
        data: { usadoEm: new Date() },
      }),
    ]);

    return NextResponse.redirect(new URL("/entrar?verificado=1", url.origin));
  } catch {
    return falhar("falha");
  }
}
