import type { TableName, Tables } from './types';
import { tableNames } from './schema';

/** Interface de armazenamento síncrona: implementada por SQLite (servidor) e memória+localStorage (demo). */
export interface Db {
  all<T extends TableName>(table: T): Tables[T][];
  get<T extends TableName>(table: T, id: string): Tables[T] | undefined;
  insert<T extends TableName>(table: T, row: Tables[T]): Tables[T];
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Tables[T];
  remove(table: TableName, id: string): void;
  transaction<R>(fn: () => R): R;
}

export type Snapshot = { [K in TableName]: Tables[K][] };

export function emptySnapshot(): Snapshot {
  return Object.fromEntries(tableNames.map((t) => [t, []])) as unknown as Snapshot;
}

/** Base de dados em memória. O Modo Demo persiste o snapshot em localStorage após cada escrita. */
export class MemoryDb implements Db {
  private depth = 0;
  constructor(public data: Snapshot, private onCommit: (data: Snapshot) => void = () => {}) {}

  all<T extends TableName>(table: T): Tables[T][] {
    return [...(this.data[table] as Tables[T][])];
  }
  get<T extends TableName>(table: T, id: string): Tables[T] | undefined {
    return (this.data[table] as Array<Tables[T] & { id: string }>).find((r) => r.id === id);
  }
  insert<T extends TableName>(table: T, row: Tables[T]): Tables[T] {
    (this.data[table] as Tables[T][]).push(row);
    this.commit();
    return row;
  }
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Tables[T] {
    const rows = this.data[table] as Array<Tables[T] & { id: string }>;
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) throw new Error(`Registo não encontrado: ${table}/${id}`);
    rows[i] = { ...rows[i], ...patch, id };
    this.commit();
    return rows[i];
  }
  remove(table: TableName, id: string): void {
    (this.data as Record<string, Array<{ id: string }>>)[table] = (this.data[table] as Array<{ id: string }>).filter(
      (r) => r.id !== id,
    );
    this.commit();
  }
  transaction<R>(fn: () => R): R {
    const backup = JSON.stringify(this.data);
    this.depth++;
    try {
      const r = fn();
      this.depth--;
      this.commit();
      return r;
    } catch (e) {
      this.depth--;
      this.data = JSON.parse(backup);
      throw e;
    }
  }
  private commit() {
    if (this.depth === 0) this.onCommit(this.data);
  }
}

/** Tabelas cujos registos pertencem a um estúdio. `studios` e `staff` são globais. */
export const TENANT_TABLES: ReadonlySet<TableName> = new Set(tableNames.filter((t) => t !== 'studios' && t !== 'staff'));

type Owned = { studioId?: string | null };

/**
 * Vista da base de dados limitada a um estúdio. Lê só os registos desse estúdio, carimba-o em cada inserção
 * e recusa alterar ou apagar registos de outro. Os serviços recebem sempre esta vista, nunca a base inteira.
 */
export function scopedDb(db: Db, studioId: string): Db {
  const mine = (t: TableName, row: unknown) => !TENANT_TABLES.has(t) || (row as Owned).studioId === studioId;
  const owned = <T extends TableName>(t: T, id: string) => {
    const r = db.get(t, id);
    return r && mine(t, r) ? r : undefined;
  };
  return {
    all: (t) => db.all(t).filter((r) => mine(t, r)),
    get: (t, id) => owned(t, id),
    insert: (t, row) => db.insert(t, TENANT_TABLES.has(t) ? { ...row, studioId } : row),
    update: (t, id, patch) => {
      if (!owned(t, id)) throw new Error(`Registo não encontrado: ${t}/${id}`);
      const { studioId: _ignored, ...rest } = patch as Owned & Record<string, unknown>;
      void _ignored;
      return db.update(t, id, (TENANT_TABLES.has(t) ? rest : patch) as typeof patch);
    },
    remove: (t, id) => { if (owned(t, id)) db.remove(t, id); },
    transaction: (fn) => db.transaction(fn),
  };
}
