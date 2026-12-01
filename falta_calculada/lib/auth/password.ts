/** Hash de senha com Argon2id (@node-rs/argon2 — binário pré-compilado). */

import { hash, verify } from "@node-rs/argon2";

export function gerarHashSenha(senha: string): Promise<string> {
  return hash(senha);
}

export function verificarSenha(hashSenha: string, senha: string): Promise<boolean> {
  return verify(hashSenha, senha);
}
