import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashToken } from "@/lib/auth/tokens";

/** GET /api/auth/verify-email?token=… — confirma o e-mail e volta para /entrar. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const fail = (motivo: string) =>
    NextResponse.redirect(new URL(`/entrar?erro=${motivo}`, url.origin));

  if (!token) return fail("token");

  try {
    const record = await prisma.emailToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });

    if (
      !record ||
      record.type !== "VERIFY_EMAIL" ||
      record.usedAt ||
      record.expiresAt.getTime() < Date.now()
    ) {
      return fail("expirado");
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { emailVerified: new Date() },
      }),
      prisma.emailToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return NextResponse.redirect(new URL("/entrar?verificado=1", url.origin));
  } catch {
    return fail("falha");
  }
}
