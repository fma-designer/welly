// Erros da API e acesso aos estúdios: pequeno e sem dependências, para o arranque da app não ter de carregar
// a camada de serviços inteira (a landing page e o link de marcações abrem sem ela).
import type { PublicStaff } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Estúdio ativo: o pedido, se a pessoa tiver acesso, senão o primeiro dela. */
export function resolveStudioId(user: Pick<PublicStaff, 'memberships'>, requested?: string | null): string {
  const ids = (user.memberships ?? []).map((m) => m.studioId);
  if (requested && ids.includes(requested)) return requested;
  if (requested && !ids.includes(requested)) throw new ApiError(403, 'Não tens acesso a esse estúdio.');
  if (!ids.length) throw new ApiError(403, 'A tua conta não está associada a nenhum estúdio.');
  return ids[0];
}

/** A pessoa tal como age num estúdio: papel e função vêm do acesso a esse estúdio. */
export function asMember<T extends PublicStaff>(user: T, studioId: string): T {
  const m = (user.memberships ?? []).find((x) => x.studioId === studioId);
  if (!m) throw new ApiError(403, 'Não tens acesso a esse estúdio.');
  return { ...user, role: m.role, title: m.title };
}
