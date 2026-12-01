/** Data Access Layer: ponto único para saber "quem é o usuário logado". */

import { obterUsuarioSessao } from "./session";

/** Usuário autenticado ou `null` (nunca lança — bancos fora do ar viram "não logado"). */
export async function obterUsuarioAtual() {
  try {
    return await obterUsuarioSessao();
  } catch {
    return null;
  }
}
