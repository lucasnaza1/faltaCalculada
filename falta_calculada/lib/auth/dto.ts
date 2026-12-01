/** DTOs de auth — tipos + serialização, sem dependências de servidor
 * (podem ser importados por componentes client). */

import type { Usuario } from "@prisma/client";

export interface UsuarioDto {
  id: string;
  email: string;
  nomeExibicao: string | null;
  emailVerificado: boolean;
}

export interface InfoParceiro {
  usuarioId: string;
  nomeExibicao: string;
}

export interface RespostaEu {
  usuario: UsuarioDto;
}

/** Converte o registro Prisma no que é seguro expor ao cliente (sem hash de senha). */
export function paraUsuarioDto(
  usuario: Pick<Usuario, "id" | "email" | "nomeExibicao" | "emailVerificado">,
): UsuarioDto {
  return {
    id: usuario.id,
    email: usuario.email,
    nomeExibicao: usuario.nomeExibicao,
    emailVerificado: usuario.emailVerificado !== null,
  };
}
