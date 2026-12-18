// Modo Demo: base de dados completa em localStorage (chave welly-demo-v6), sem qualquer pedido de rede.
// Corre exatamente a mesma camada de serviços do servidor, sobre uma MemoryDb.

import { MemoryDb, type Snapshot } from '@shared/db';
import { buildSeed } from '@shared/seed';
import { tableNames } from '@shared/schema';
import { TENANT_TABLES } from '@shared/db';
import { publicStaff } from '@shared/services';
import type { PublicStaff, Staff } from '@shared/types';

import { DEMO_KEY } from './demoKey';
export { DEMO_KEY };

interface DemoBlob {
  version: 11;
  createdAt: string;
  userId: string | null;
  data: Snapshot;
}

function read(): DemoBlob | null {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (!raw) return null;
    const blob = JSON.parse(raw) as DemoBlob;
    return blob.version === 11 && blob.data ? blob : null;
  } catch {
    return null;
  }
}

function write(blob: DemoBlob) {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(blob));
  } catch {
    // Quota cheia ou armazenamento bloqueado: a demo continua em memória nesta sessão.
  }
}

let blob: DemoBlob | null = null;
let db: MemoryDb | null = null;

function ensure(): { blob: DemoBlob; db: MemoryDb } {
  if (!blob || !db) {
    blob = blob ?? read() ?? { version: 11, createdAt: new Date().toISOString(), userId: null, data: buildSeed(new Date()) };
    const b = blob;
    // Demos guardadas antes de existirem tabelas novas (ex.: ficha do estúdio): completa-as sem perder dados.
    const missing = tableNames.filter((t) => !Array.isArray(b.data[t]));
    if (missing.length) {
      const fresh = buildSeed(new Date());
      for (const t of missing) (b.data as Record<string, unknown>)[t] = fresh[t].filter((r) => !('studioId' in r) || r.studioId === fresh.studios[0].id);
      if (missing.includes('studios')) b.data.studios = fresh.studios.slice(0, 1);
    }
    // Demos anteriores a vários estúdios: os registos sem dono passam a ser do primeiro estúdio.
    const home = b.data.studios[0]?.id;
    if (home) {
      for (const t of TENANT_TABLES) for (const r of b.data[t] as Array<{ studioId?: string }>) if (!r.studioId) r.studioId = home;
      // Acessos: versões anteriores guardavam só a lista de estúdios (ou nada) e um papel global.
      for (const s of b.data.staff as Array<Staff & { studioIds?: string[] }>) {
        if (Array.isArray(s.memberships) && s.memberships.length) continue;
        const ids = Array.isArray(s.studioIds) && s.studioIds.length ? s.studioIds : [home];
        s.memberships = ids.map((studioId) => ({ studioId, role: s.role, title: s.title }));
        delete s.studioIds;
      }
    }
    db = new MemoryDb(b.data, (data) => write({ ...b, data }));
    write(b);
  }
  return { blob, db };
}

export const demo = {
  db: () => ensure().db,
  currentUser(): PublicStaff | null {
    const b = read();
    if (!b?.userId) return null;
    const s = b.data.staff.find((x) => x.id === b.userId);
    return s ? publicStaff(s) : null;
  },
  userById(id: string): PublicStaff | null {
    const s = ensure().db.get('staff', id);
    return s ? publicStaff(s) : null;
  },
  staff(): PublicStaff[] {
    return ensure().db.all('staff').map(publicStaff);
  },
  signIn(userId: string) {
    const e = ensure();
    e.blob.userId = userId;
    write({ ...e.blob, data: e.db.data });
  },
  signOut() {
    const e = ensure();
    e.blob.userId = null;
    write({ ...e.blob, data: e.db.data });
  },
  /** Repõe os dados de demonstração mantendo o utilizador atual. */
  reset() {
    const userId = read()?.userId ?? null;
    blob = { version: 11, createdAt: new Date().toISOString(), userId, data: buildSeed(new Date()) };
    db = null;
    write(blob);
  },
  createdAt: () => ensure().blob.createdAt,
};
