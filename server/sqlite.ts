import Database from 'better-sqlite3';
import type { Db, Snapshot } from '../shared/db';
import type { TableName, Tables } from '../shared/types';
import { schema, tableNames, type ColType } from '../shared/schema';

const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const SQL_TYPE: Record<ColType, string> = { text: 'TEXT', int: 'INTEGER', real: 'REAL', bool: 'INTEGER', json: 'TEXT' };

function toRow(table: TableName, obj: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [field, type] of Object.entries(schema[table])) {
    if (!(field in obj)) continue;
    const v = obj[field];
    out[snake(field)] = v === undefined || v === null ? null : type === 'json' ? JSON.stringify(v) : type === 'bool' ? (v ? 1 : 0) : v;
  }
  return out;
}

function fromRow<T>(table: TableName, row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [field, type] of Object.entries(schema[table])) {
    const v = row[snake(field)];
    out[field] = v === null || v === undefined ? (type === 'json' ? [] : null) : type === 'json' ? JSON.parse(String(v)) : type === 'bool' ? v === 1 : v;
  }
  return out as T;
}

/** Nome de coluna entre aspas: algumas (como «to») são palavras reservadas do SQL. */
const q = (col: string) => `"${col}"`;

/** Implementação SQLite (better-sqlite3) da interface Db partilhada. Cada entidade tem uma tabela com colunas reais. */
export class SqliteDb implements Db {
  constructor(public sql: Database.Database) {
    sql.pragma('journal_mode = WAL');
    sql.pragma('foreign_keys = ON');
    for (const t of tableNames) {
      const cols = Object.entries(schema[t]).map(([f, type]) => `${q(snake(f))} ${SQL_TYPE[type]}${f === 'id' ? ' PRIMARY KEY' : ''}`);
      sql.exec(`CREATE TABLE IF NOT EXISTS ${t} (${cols.join(', ')})`);
      // Migração simples: colunas novas no esquema são acrescentadas a bases de dados já existentes.
      const existing = new Set((sql.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string }>).map((c) => c.name));
      for (const [f, type] of Object.entries(schema[t])) {
        if (!existing.has(snake(f))) sql.exec(`ALTER TABLE ${t} ADD COLUMN ${q(snake(f))} ${SQL_TYPE[type]}`);
      }
    }
    sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_attendance_session ON attendance (session_key);
      CREATE INDEX IF NOT EXISTS idx_attendance_client ON attendance (client_id, date);
      CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices (client_id);
      CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages (channel, created_at);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_email ON staff (email);
      CREATE INDEX IF NOT EXISTS idx_clients_studio ON clients (studio_id);
      CREATE INDEX IF NOT EXISTS idx_attendance_studio ON attendance (studio_id, date);
      CREATE INDEX IF NOT EXISTS idx_contacts_client ON contacts (client_id, created_at);
      CREATE TABLE IF NOT EXISTS auth_sessions (token TEXT PRIMARY KEY, staff_id TEXT NOT NULL, created_at TEXT NOT NULL);
    `);
  }

  all<T extends TableName>(table: T): Tables[T][] {
    return (this.sql.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[]).map((r) => fromRow<Tables[T]>(table, r));
  }
  get<T extends TableName>(table: T, id: string): Tables[T] | undefined {
    const r = this.sql.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    return r ? fromRow<Tables[T]>(table, r) : undefined;
  }
  insert<T extends TableName>(table: T, row: Tables[T]): Tables[T] {
    const data = toRow(table, row as unknown as Record<string, unknown>);
    const cols = Object.keys(data);
    this.sql.prepare(`INSERT INTO ${table} (${cols.map(q).join(', ')}) VALUES (${cols.map((c) => `@${c}`).join(', ')})`).run(data);
    return row;
  }
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Tables[T] {
    const data = toRow(table, patch as Record<string, unknown>);
    delete data.id;
    const cols = Object.keys(data);
    if (cols.length) this.sql.prepare(`UPDATE ${table} SET ${cols.map((c) => `${q(c)} = @${c}`).join(', ')} WHERE id = @__id`).run({ ...data, __id: id });
    const updated = this.get(table, id);
    if (!updated) throw new Error(`Registo não encontrado: ${table}/${id}`);
    return updated;
  }
  remove(table: TableName, id: string): void {
    this.sql.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
  }
  transaction<R>(fn: () => R): R {
    if (this.sql.inTransaction) return fn();
    return this.sql.transaction(fn)();
  }

  isEmpty() {
    return (this.sql.prepare('SELECT COUNT(*) AS n FROM staff').get() as { n: number }).n === 0;
  }

  load(snapshot: Snapshot) {
    this.transaction(() => {
      for (const t of tableNames) this.sql.exec(`DELETE FROM ${t}`);
      this.sql.exec('DELETE FROM auth_sessions');
      for (const t of tableNames) for (const row of snapshot[t] as Tables[typeof t][]) this.insert(t, row);
    });
  }
}
