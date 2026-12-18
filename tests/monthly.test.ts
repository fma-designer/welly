import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers';

test('faturar o mês: quem já tem a mensalidade não aparece por faturar, e emitir não repete', () => {
  const t = setup();
  const dec = t.op('billing.prepareMonth', { month: '2026-12' });
  assert.ok(dec.rows.length > 0);
  assert.ok(dec.rows.filter((r) => r.done).length > dec.pending, 'dezembro já está quase todo faturado na demo');
  const jan = t.op('billing.prepareMonth', { month: '2027-01' });
  assert.equal(jan.rows.every((r) => !r.done), true);
  assert.ok(jan.pending > 0);
  const discounted = jan.rows.find((r) => r.discount > 0);
  if (discounted) assert.equal(discounted.total, discounted.price - discounted.discount);
  const pick = jan.rows.slice(0, 3).map((r) => r.clientId);
  const res = t.op('billing.issueMonth', { month: '2027-01', clientIds: pick });
  assert.equal(res.count, 3);
  const again = t.op('billing.prepareMonth', { month: '2027-01' });
  assert.equal(again.pending, jan.pending - 3);
  assert.throws(() => t.op('billing.issueMonth', { month: '2027-01', clientIds: pick }), /Não há faturas/);
});

test('faturar o mês: sem preços na ficha do estúdio não há nada a faturar', () => {
  const t = setup();
  t.op('studio.update', { planPrices: {} } as never);
  const r = t.op('billing.prepareMonth', { month: '2027-01' });
  assert.equal(r.rows.length, 0);
  assert.equal(r.plansWithoutPrice, true);
});
