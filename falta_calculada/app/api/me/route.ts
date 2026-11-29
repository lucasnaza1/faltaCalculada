import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { toUserDto, type MeResponse } from "@/lib/auth/dto";

/** GET /api/me — usuário logado (ou 401). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const payload: MeResponse = { user: toUserDto(user) };
  return NextResponse.json(payload);
}
