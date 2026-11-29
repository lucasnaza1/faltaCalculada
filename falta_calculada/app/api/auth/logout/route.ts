import { NextResponse } from "next/server";
import { revokeSession } from "@/lib/auth/session";

/** POST /api/auth/logout — encerra a sessão atual. */
export async function POST() {
  try {
    await revokeSession();
  } catch {
    // cookie inválido/DB fora: ainda assim respondemos ok (estado final é "deslogado")
  }
  return NextResponse.json({ ok: true });
}
