/** Envio de e-mail transacional (Resend).
 *
 * Sem RESEND_API_KEY (ambiente de desenvolvimento) apenas registra o link no
 * console, para não bloquear a confirmação de e-mail. */

import { Resend } from "resend";

const chaveApi = process.env.RESEND_API_KEY?.trim();
const resend = chaveApi ? new Resend(chaveApi) : null;
const REMETENTE = process.env.EMAIL_FROM ?? "faltaCalculada <onboarding@resend.dev>";

export async function enviarEmailConfirmacao(
  para: string,
  urlConfirmacao: string,
): Promise<void> {
  if (!resend) {
    console.info(`[email:dev] confirmação de ${para} → ${urlConfirmacao}`);
    return;
  }

  await resend.emails.send({
    from: REMETENTE,
    to: para,
    subject: "Confirme seu e-mail — faltaCalculada",
    html: `
      <p>Bem-vindo(a) ao <strong>faltaCalculada</strong>!</p>
      <p>Confirme seu e-mail para ativar a conta:</p>
      <p><a href="${urlConfirmacao}">Confirmar meu e-mail</a></p>
      <p>Se não foi você, ignore esta mensagem.</p>
    `,
    text: `Confirme seu e-mail: ${urlConfirmacao}`,
  });
}
