/** Emissão de tokens de confirmação de e-mail. */

import { prisma } from "@/lib/db";
import { sendVerificationEmail } from "./email";
import { generateToken, hashToken } from "./tokens";

/** 24h de validade para o link de confirmação. */
const VERIFY_TTL_MS = 1000 * 60 * 60 * 24;

/** Cria um token novo (invalida os pendentes) e envia o e-mail de confirmação. */
export async function sendEmailVerification(
  userId: string,
  email: string,
): Promise<void> {
  await prisma.emailToken.updateMany({
    where: { userId, type: "VERIFY_EMAIL", usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = generateToken();
  await prisma.emailToken.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      type: "VERIFY_EMAIL",
      expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
    },
  });

  const base = process.env.APP_URL ?? "http://localhost:3000";
  await sendVerificationEmail(
    email,
    `${base}/api/auth/verify-email?token=${encodeURIComponent(token)}`,
  );
}
