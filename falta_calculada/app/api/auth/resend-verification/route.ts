import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { sendEmailVerification } from "@/lib/auth/verification";

/** POST /api/auth/resend-verification — reenvia o link para o usuário logado. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (user.emailVerified) {
    return NextResponse.json({ error: "E-mail já confirmado." }, { status: 400 });
  }

  try {
    await sendEmailVerification(user.id, user.email);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível enviar o e-mail agora." },
      { status: 500 },
    );
  }
}
