/** Tokens opacos (sessão e e-mail).
 *
 * O token vai cru para o cliente (cookie/link); guardamos apenas o SHA-256
 * no banco — assim um vazamento do banco não permite forjar sessões. */

import { createHash, randomBytes } from "node:crypto";

/** Token aleatório, seguro para URL. */
export function gerarToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Hash determinístico do token (o que fica no banco). */
export function gerarHashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
