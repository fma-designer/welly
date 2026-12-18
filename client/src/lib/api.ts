import type { OpInput, OpName, OpOutput, portal } from '@shared/services';
import { resolveStudioId } from '@shared/access';
import { STATIC } from './env';
import type { PublicStaff } from '@shared/types';

type Engine = typeof import('./engine');
let engine: Promise<Engine> | null = null;
/** Carrega o motor da demo e dos serviços (uma vez). */
export const loadEngine = () => (engine ??= import('./engine'));

export type Mode = 'server' | 'demo';
const TOKEN_KEY = 'welly-auth';

export class RequestError extends Error {
  constructor(message: string, public status = 0) {
    super(message);
  }
}

// O output é clonado para que o estado da demo nunca seja mutado por componentes.
const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

let mode: Mode = 'server';
let token: string | null = null;
let demoUser: PublicStaff | null = null;
let studioId: string | null = null;
const STUDIO_KEY = 'welly-studio';

export const session = {
  get mode() { return mode; },
  useDemo(user: PublicStaff) { mode = 'demo'; demoUser = user; token = null; },
  useServer(t: string) { mode = 'server'; token = t; demoUser = null; try { localStorage.setItem(TOKEN_KEY, t); } catch { /* ignore */ } },
  storedToken() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  clear() { token = null; demoUser = null; studioId = null; try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } },
  /** Estúdio ativo: enviado em cada pedido e lembrado neste browser. */
  get studioId() { return studioId; },
  setStudio(id: string) { studioId = id; try { localStorage.setItem(STUDIO_KEY, id); } catch { /* ignore */ } },
  storedStudio() { try { return localStorage.getItem(STUDIO_KEY); } catch { return null; } },
};

async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(studioId ? { 'x-welly-studio': studioId } : {}), ...init.headers },
    });
  } catch {
    throw new RequestError('Não foi possível falar com o servidor. Verifica se a API está a correr ou usa o Modo Demo.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new RequestError(body.error ?? `Erro ${res.status}`, res.status);
  return body as T;
}

export async function call<K extends OpName>(op: K, input?: OpInput<K>): Promise<OpOutput<K>> {
  const { demo, runOp, ApiError, READ_OPS } = await loadEngine();
  if (mode === 'demo') {
    if (!demoUser) throw new RequestError('Sessão demo inválida.', 401);
    try {
      const user = demo.userById(demoUser.id) ?? demoUser;
      return clone(runOp(demo.db(), { user, now: new Date(), studioId: resolveStudioId(user, studioId) }, op, input ?? {})) as OpOutput<K>;
    } catch (e) {
      if (e instanceof ApiError) throw new RequestError(e.message, e.status);
      throw e;
    }
  }
  const isRead = READ_OPS.has(op);
  const res = isRead
    ? await http<{ data: OpOutput<K> }>(`/rpc/${op}?input=${encodeURIComponent(JSON.stringify(input ?? {}))}`)
    : await http<{ data: OpOutput<K> }>(`/rpc/${op}`, { method: 'POST', body: JSON.stringify(input ?? {}) });
  return res.data;
}

export const auth = {
  async health(): Promise<boolean> {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch('/api/health', { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) return false;
      const body = await res.json().catch(() => null);
      return body?.ok === true;
    } catch {
      return false;
    }
  },
  login: (email: string, password: string) =>
    http<{ token: string; user: PublicStaff }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => http<{ user: PublicStaff }>('/auth/me'),
  changePassword: (current: string, next: string) =>
    http<{ user: PublicStaff }>('/auth/password', { method: 'POST', body: JSON.stringify({ current, next }) }),
  logout: () => http('/auth/logout', { method: 'POST' }).catch(() => undefined),
};

export type PortalView = ReturnType<typeof portal.view>;

/**
 * Link de marcações do cliente. Tenta o servidor; sem servidor (versão online ou Modo Demo) usa os dados da demo
 * neste browser, para se poder experimentar o link de um cliente de demonstração.
 */
export async function portalCall(action: 'view' | 'book' | 'cancel', token: string, key = ''): Promise<PortalView> {
  // Os dados da demo só são carregados quando o servidor não responde pelo link.
  const local = async () => {
    const { demo, portal, ApiError } = await loadEngine();
    try {
      const db = demo.db();
      return clone(action === 'view' ? portal.view(db, token, new Date()) : portal[action](db, token, new Date(), { key }));
    } catch (e) {
      if (e instanceof ApiError) throw new RequestError(e.message, e.status);
      throw e;
    }
  };
  if (STATIC) return local();
  try {
    const path = `/portal/${encodeURIComponent(token)}${action === 'view' ? '' : `/${action}`}`;
    const res = action === 'view'
      ? await http<{ data: PortalView }>(path)
      : await http<{ data: PortalView }>(path, { method: 'POST', body: JSON.stringify({ key }) });
    // Só o frontend a correr (sem API): o pedido devolve a página e não os dados.
    return res?.data ?? await local();
  } catch (e) {
    // Sem servidor, ou link desconhecido no servidor: pode ser um link da demo.
    // (Com o Vite sem API, o proxy responde 500.)
    if (e instanceof RequestError && (e.status === 0 || e.status === 404 || e.status >= 500)) {
      try { return await local(); } catch (d) { if (e.status !== 404) throw d; }
    }
    throw e;
  }
}
