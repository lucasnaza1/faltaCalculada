/** Proxy (antigo middleware) — checagem otimista de sessão.
 *
 * Só olha a presença do cookie (sem ir ao banco) e redireciona quem não está
 * logado para /entrar. A verificação "de verdade" acontece no /api/me. */

import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO } from "@/lib/auth/cookie";

/** Rotas acessíveis sem sessão. */
const CAMINHOS_PUBLICOS = new Set(["/entrar"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const temSessao = Boolean(request.cookies.get(COOKIE_SESSAO)?.value);

  if (!temSessao && !CAMINHOS_PUBLICOS.has(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|icons|favicon.ico|manifest.webmanifest|.*\\.png$).*)",
  ],
};
