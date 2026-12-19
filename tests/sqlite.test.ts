import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { SqliteDb } from '../server/sqlite';
import { MemoryDb } from '../shared/db';
import { buildSeed } from '../shared/seed';
import { NOW } from './helpers';

test('a base de dados SQLite guarda e lê os dados de demonstração inteiros (colunas com nomes reservados incluídas)', () => {
  const seed = new MemoryDb(buildSeed(NOW));
  const db = new SqliteDb(new Database(':memory:'));
  db.load(buildSeed(NOW));
  for (const t of ['clients', 'invoices', 'series', 'studios'] as const) assert.equal(db.all(t).length, seed.all(t).length, t);
  db.insert('reminders', { id: 'rmd_1', kind: 'aula', ref: 'x', clientId: 'c', to: 'a@b.pt', sentAt: NOW.toISOString() });
  assert.equal(db.get('reminders', 'rmd_1')?.to, 'a@b.pt');
  db.update('reminders', 'rmd_1', { to: 'c@d.pt' });
  assert.equal(db.get('reminders', 'rmd_1')?.to, 'c@d.pt');
});
