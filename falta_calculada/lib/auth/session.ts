/** Sessões opacas: o token cru vai no cookie httpOnly, o SHA-256 fica no banco.
 *
 * `set`/`delete` de cookie só funcionam em Route Handler / Server Function —
 * por isso `criarSessao`/`revogarSessao` são chamados apenas nas rotas de auth. */

import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { COOKIE_SESSAO } from "./cookie";
import { gerarToken, gerarHashToken } from "./tokens";

/** 30 dias — o usuário permanece logado entre visitas. */
const DURACAO_SESSAO_MS = 1000 * 60 * 60 * 24 * 30;

/** Cria uma sessão no banco e grava o token cru no cookie httpOnly. */
export async function criarSessao(usuarioId: string): Promise<void> {
  const token = gerarToken();
  const expiraEm = new Date(Date.now() + DURACAO_SESSAO_MS);
  await prisma.sessao.create({
    data: { hashToken: gerarHashToken(token), usuarioId, expiraEm },
  });
  const jar = await cookies();
  jar.set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiraEm,
  });
}

/** Usuário da sessão atual, ou `null`. Não altera cookies (seguro em qualquer contexto). */
export async function obterUsuarioSessao() {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (!token) return null;

  const sessao = await prisma.sessao.findUnique({
    where: { hashToken: gerarHashToken(token) },
    include: { usuario: true },
  });
  if (!sessao) return null;

  if (sessao.expiraEm.getTime() < Date.now()) {
    await prisma.sessao.delete({ where: { id: sessao.id } }).catch(() => {});
    return null;
  }
  return sessao.usuario;
}

/** Revoga a sessão atual (logout) e apaga o cookie. */
export async function revogarSessao(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) {
    await prisma.sessao.deleteMany({ where: { hashToken: gerarHashToken(token) } });
  }
  jar.delete(COOKIE_SESSAO);
}
