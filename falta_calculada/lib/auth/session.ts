/** Sessões opacas: o token cru vai no cookie httpOnly, o SHA-256 fica no banco.
 *
 * `set`/`delete` de cookie só funcionam em Route Handler / Server Function —
 * por isso `createSession`/`revokeSession` são chamados apenas nas rotas de auth. */

import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE } from "./cookie";
import { generateToken, hashToken } from "./tokens";

/** 30 dias — o usuário permanece logado entre visitas. */
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

/** Cria uma sessão no banco e grava o token cru no cookie httpOnly. */
export async function createSession(userId: string): Promise<void> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await prisma.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** Usuário da sessão atual, ou `null`. Não altera cookies (seguro em qualquer contexto). */
export async function getSessionUser() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;

  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session.user;
}

/** Revoga a sessão atual (logout) e apaga o cookie. */
export async function revokeSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  jar.delete(SESSION_COOKIE);
}
