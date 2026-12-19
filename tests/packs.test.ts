import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packState, packSize } from '../shared/services';
import type { PackBalance } from '../shared/types';
import { setup } from './helpers';

const pack = (p: Partial<PackBalance>): PackBalance => ({ size: 10, used: 4, left: 6, since: '2026-12-01', invoiceNumber: 'FI 2026/0001', paid: true, expiresOn: null, ...p });

test('lê o número de aulas da linha da fatura', () => {
  assert.equal(packSize({ items: [{ description: 'Pack 10 aulas · dezembro de 2026', quantity: 1, unitPrice: 190 }] }), 10);
  assert.equal(packSize({ items: [{ description: 'Pack de 5 aulas', quantity: 2, unitPrice: 90 }] }), 10);
  assert.equal(packSize({ items: [{ description: 'Mensal 2x/semana', quantity: 1, unitPrice: 119 }] }), 0);
});

test('estado do pack: normal, a acabar, gasto, a caducar e caducado', () => {
  const t = '2026-12-18';
  assert.equal(packState(pack({}), t).attention, false);
  assert.equal(packState(pack({ used: 8, left: 2 }), t).attention, true);
  assert.match(packState(pack({ used: 12, left: 0 }), t).label, /mais 2 aulas sem pack/);
  assert.match(packState(pack({ expiresOn: '2026-12-25' }), t).label, /6 aulas por gastar até 25\/12/);
  const expired = packState(pack({ expiresOn: '2026-12-10' }), t);
  assert.equal(expired.tone, 'danger');
  assert.match(expired.label, /caducou a 10\/12 com 6 aulas/);
  // Caducado mas sem aulas por gastar: não pede atenção.
  assert.equal(packState(pack({ used: 10, left: 0, expiresOn: '2026-12-10' }), t).attention, false);
});

test('com validade, as aulas depois de caducar não gastam o pack', () => {
  const t = setup();
  t.op('studio.update', { packValidityDays: 60 } as never);
  const c = t.op('clients.list', {}).find((x) => x.pack)!;
  assert.ok(c.pack!.expiresOn, 'o pack tem data de validade');
  assert.ok(c.pack!.expiresOn! >= c.pack!.since);
  t.op('studio.update', { packValidityDays: 0 } as never);
  assert.equal(t.op('clients.list', {}).find((x) => x.id === c.id)!.pack!.expiresOn, null);
});
