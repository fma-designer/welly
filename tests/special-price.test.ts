import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers';

test('preço especial: a mensalidade do mês sai com o valor combinado e a promoção na fatura', () => {
  const t = setup();
  const c = t.op('clients.list', {} as never).find((x) => x.status === 'ativo' && x.plan === 'Mensal 2x/semana' && !x.discountType)!;
  t.op('clients.update', { id: c.id, discountType: 'price', discountValue: 89, discountReason: 'Promoção de inverno', discountUntil: null } as never);
  const plan = t.op('billing.prepareMonth', { month: '2027-01' });
  const row = plan.rows.find((r) => r.clientId === c.id)!;
  assert.equal(row.price, 119);
  assert.equal(row.total, 89);
  assert.equal(row.special, 'Promoção de inverno');
  t.op('billing.issueMonth', { month: '2027-01', clientIds: [c.id] });
  const inv = t.op('billing.list', {} as never).find((i: { clientId: string; total: number }) => i.clientId === c.id && i.total === 89)!;
  assert.match(inv.discountNote ?? '', /preço especial de 89,00 € · Promoção de inverno/);
});

test('preço especial: nunca aumenta a mensalidade e só um administrador o dá', () => {
  const t = setup();
  const c = t.op('clients.list', {} as never).find((x) => x.status === 'ativo' && x.plan === 'Mensal 1x/semana' && !x.discountType)!;
  assert.throws(() => t.op('clients.update', { id: c.id, discountType: 'price', discountValue: 60, discountReason: '' } as never, t.ctxFor('stf_rui')), /administradores/);
  t.op('clients.update', { id: c.id, discountType: 'price', discountValue: 200, discountReason: '' } as never);
  const row = t.op('billing.prepareMonth', { month: '2027-01' }).rows.find((r) => r.clientId === c.id)!;
  assert.equal(row.total, 75);
});
