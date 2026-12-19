import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers';

test('todos os estúdios: só os estúdios da pessoa, com o total certo', () => {
  const t = setup();
  const o = t.op('studios.overview', {} as never);
  assert.equal(o.studios.length, 2);
  assert.equal(o.studios[0].current, true);
  assert.equal(o.totals.activeClients, o.studios.reduce((n, s) => n + s.activeClients, 0));
  const porto = t.op('dashboard.overview', {} as never);
  assert.equal(o.studios[0].activeClients, porto.kpis.activeClients);
  assert.ok(o.studios.every((s) => s.money));

  const rui = t.op('studios.overview', {} as never, t.ctxFor('stf_rui'));
  assert.equal(rui.studios.length, 1);
  assert.equal(rui.studios[0].money, null, 'quem é equipa não vê valores');
  assert.equal(rui.totals.money, null);
});

test('todos os estúdios: os valores só aparecem onde a pessoa é administradora', () => {
  const t = setup();
  const o = t.op('studios.overview', {} as never, t.ctxFor('stf_ines'));
  const porto = o.studios.find((s) => s.role === 'member')!;
  const lisboa = o.studios.find((s) => s.role === 'admin')!;
  assert.equal(porto.money, null);
  assert.ok(lisboa.money);
  assert.equal(o.totals.money?.partial, true);
  assert.equal(o.totals.money?.collected, lisboa.money!.collected);
});
