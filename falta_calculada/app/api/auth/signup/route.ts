import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { sendEmailVerification } from "@/lib/auth/verification";
import { signupSchema, firstIssue } from "@/lib/auth/schemas";
import { toUserDto } from "@/lib/auth/dto";

/** POST /api/auth/signup — cria a conta, envia o e-mail de confirmação e loga. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  }
  const { email, password, displayName } = parsed.data;

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Este e-mail já tem uma conta. Faça login." },
        { status: 409 },
      );
    }

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        displayName: displayName || email.split("@")[0],
      },
    });

    // e-mail é "best effort": falha no envio não impede o cadastro
    await sendEmailVerification(user.id, user.email).catch(() => {});
    await createSession(user.id);

    return NextResponse.json({ user: toUserDto(user) }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível criar a conta. Tente novamente." },
      { status: 500 },
    );
  }
}
