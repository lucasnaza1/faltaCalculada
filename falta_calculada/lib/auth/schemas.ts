/** Validação de entrada das rotas de auth (zod v4). */

import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "E-mail inválido.");

const senha = z
  .string()
  .min(8, "A senha precisa ter ao menos 8 caracteres.")
  .max(200, "A senha é longa demais.");

export const esquemaCadastro = z.object({
  email,
  senha,
  nomeExibicao: z.string().trim().max(60).optional(),
});

export const esquemaLogin = z.object({
  email,
  senha: z.string().min(1, "Informe a senha."),
});

/** Primeira mensagem de erro legível para exibir no formulário. */
export function primeiroProblema(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos.";
}
