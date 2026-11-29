/** Data Access Layer: ponto único para saber "quem é o usuário logado". */

import { getSessionUser } from "./session";

/** Usuário autenticado ou `null` (nunca lança — bancos fora do ar viram "não logado"). */
export async function getCurrentUser() {
  try {
    return await getSessionUser();
  } catch {
    return null;
  }
}
