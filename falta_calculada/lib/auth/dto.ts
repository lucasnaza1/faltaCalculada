/** DTOs de auth — tipos + serialização, sem dependências de servidor
 * (podem ser importados por componentes client). */

import type { User } from "@prisma/client";

export interface UserDto {
  id: string;
  email: string;
  displayName: string | null;
  emailVerified: boolean;
}

export interface PartnerInfo {
  userId: string;
  displayName: string;
}

export interface MeResponse {
  user: UserDto;
}

/** Converte o registro Prisma no que é seguro expor ao cliente (sem hash de senha). */
export function toUserDto(
  user: Pick<User, "id" | "email" | "displayName" | "emailVerified">,
): UserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerified !== null,
  };
}
