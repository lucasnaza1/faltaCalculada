/** Emissão de tokens de confirmação de e-mail. */

import { prisma } from "@/lib/db";
import { enviarEmailConfirmacao } from "./email";
import { gerarToken, gerarHashToken } from "./tokens";

/** 24h de validade para o link de confirmação. */
const DURACAO_CONFIRMACAO_MS = 1000 * 60 * 60 * 24;

/** Cria um token novo (invalida os pendentes) e envia o e-mail de confirmação. */
export async function enviarConfirmacaoEmail(
  usuarioId: string,
  email: string,
): Promise<void> {
  await prisma.tokenEmail.updateMany({
    where: { usuarioId, tipo: "VERIFICAR_EMAIL", usadoEm: null },
    data: { usadoEm: new Date() },
  });

  const token = gerarToken();
  await prisma.tokenEmail.create({
    data: {
      hashToken: gerarHashToken(token),
      usuarioId,
      tipo: "VERIFICAR_EMAIL",
      expiraEm: new Date(Date.now() + DURACAO_CONFIRMACAO_MS),
    },
  });

  const base = process.env.APP_URL ?? "http://localhost:3000";
  await enviarEmailConfirmacao(
    email,
    `${base}/api/auth/verify-email?token=${encodeURIComponent(token)}`,
  );
}
