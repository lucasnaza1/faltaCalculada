import { NextResponse } from "next/server";
import { revogarSessao } from "@/lib/auth/session";

/** POST /api/auth/logout — encerra a sessão atual. */
export async function POST() {
  try {
    await revogarSessao();
  } catch {
    // cookie inválido/DB fora: ainda assim respondemos ok (estado final é "deslogado")
  }
  return NextResponse.json({ ok: true });
}
