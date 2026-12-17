import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { SqliteDb } from './sqlite';
import { buildSeed, buildStudio, DEMO_PASSWORD } from '../shared/seed';
import { TENANT_TABLES } from '../shared/db';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DB_PATH = process.env.WELLY_DB ?? resolve(root, 'data', 'welly.db');

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

export function verifyPassword(password: string, stored: string | undefined | null) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex');
  const b = scryptSync(password, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function seed(db: SqliteDb) {
  // Dados reais do estúdio Ana Belchior, se foram importados neste computador (ver scripts/importar-excel.py).
  const local = new URL('../shared/belchior.local.json', import.meta.url);
  const data = buildSeed(new Date(), existsSync(fileURLToPath(local)) ? JSON.parse(readFileSync(fileURLToPath(local), 'utf8')) : undefined);
  data.staff = data.staff.map((s) => ({ ...s, passwordHash: hashPassword(DEMO_PASSWORD) }));
  db.load(data);
}

export function openDatabase(path = DB_PATH) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new SqliteDb(new Database(path));
  if (db.isEmpty()) {
    seed(db);
    console.log('[welly] Base de dados criada com dados de demonstração.');
  } else {
    migrate(db);
  }
  return db;
}

/** Bases de dados criadas antes de haver vários estúdios: tudo o que não tem dono fica no primeiro estúdio. */
function migrate(db: SqliteDb) {
  if (db.all('studios').length === 0) {
    db.insert('studios', buildStudio());
    console.log('[welly] Ficha do estúdio criada.');
  }
  const home = db.all('studios')[0].id;
  db.transaction(() => {
    let changed = 0;
    for (const t of TENANT_TABLES) changed += db.sql.prepare(`UPDATE ${t} SET studio_id = ? WHERE studio_id IS NULL`).run(home).changes;
    // Acessos por estúdio: converte a coluna antiga studio_ids (se existir) e o papel global.
    const cols = new Set((db.sql.prepare('PRAGMA table_info(staff)').all() as Array<{ name: string }>).map((c) => c.name));
    for (const s of db.all('staff')) {
      if (s.memberships?.length) continue;
      const raw = cols.has('studio_ids') ? (db.sql.prepare('SELECT studio_ids FROM staff WHERE id = ?').get(s.id) as { studio_ids: string | null }).studio_ids : null;
      const ids: string[] = raw ? JSON.parse(raw) : [];
      db.update('staff', s.id, { memberships: (ids.length ? ids : [home]).map((studioId) => ({ studioId, role: s.role, title: s.title })) });
      changed++;
    }
    if (changed) console.log(`[welly] ${changed} registos associados ao estúdio ${home}.`);
  });
}
