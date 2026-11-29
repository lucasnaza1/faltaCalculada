/** Envio de e-mail transacional (Resend).
 *
 * Sem RESEND_API_KEY (ambiente de desenvolvimento) apenas registra o link no
 * console, para não bloquear a confirmação de e-mail. */

import { Resend } from "resend";

const apiKey = process.env.RESEND_API_KEY?.trim();
const resend = apiKey ? new Resend(apiKey) : null;
const FROM = process.env.EMAIL_FROM ?? "faltaCalculada <onboarding@resend.dev>";

export async function sendVerificationEmail(
  to: string,
  verifyUrl: string,
): Promise<void> {
  if (!resend) {
    console.info(`[email:dev] confirmação de ${to} → ${verifyUrl}`);
    return;
  }

  await resend.emails.send({
    from: FROM,
    to,
    subject: "Confirme seu e-mail — faltaCalculada",
    html: `
      <p>Bem-vindo(a) ao <strong>faltaCalculada</strong>!</p>
      <p>Confirme seu e-mail para ativar a conta:</p>
      <p><a href="${verifyUrl}">Confirmar meu e-mail</a></p>
      <p>Se não foi você, ignore esta mensagem.</p>
    `,
    text: `Confirme seu e-mail: ${verifyUrl}`,
  });
}
