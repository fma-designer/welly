import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { OutgoingEmail } from '../shared/types';
import { setup } from './helpers';

test('lembretes: com email ligado saem uma vez e não se repetem no mesmo dia', () => {
  const evening = new Date(2026, 11, 18, 18, 0, 0);
  const t = setup(evening);
  const sent: OutgoingEmail[] = [];
  const ctx = t.ctxFor('stf_marta', { sendEmails: (m) => { sent.push(...m); } });
  // Os lembretes vêm desligados: o estúdio liga-os nas opções.
  t.op('reminders.settings', { remindClasses: true, remindPayments: true });
  const first = t.op('reminders.run', {} as never, ctx) as { sent: number };
  assert.ok(first.sent > 0, 'devia haver lembretes para enviar');
  assert.equal(sent.length, first.sent);
  assert.ok(sent.every((m) => m.to.includes('@')));
  const again = t.op('reminders.run', {} as never, ctx) as { sent: number };
  assert.equal(again.sent, 0);
});

test('lembretes: desligados ou sem email configurado não envia nada', () => {
  const t = setup(new Date(2026, 11, 18, 18, 0, 0));
  assert.equal((t.op('reminders.run', {} as never, t.ctxFor('stf_marta', { sendEmails: () => {} })) as { sent: number }).sent, 0);
  t.op('reminders.settings', { remindClasses: true, remindPayments: true });
  assert.equal((t.op('reminders.run', {} as never) as { sent: number }).sent, 0);
});

test('faturas: o recibo é numerado, a fatura só se paga uma vez e uma fatura paga não se anula', () => {
  const t = setup();
  const client = t.op('clients.list', {}).find((c) => c.status === 'ativo' && !c.discountType)!;
  const inv = t.op('billing.create', { clientId: client.id, items: [{ description: 'Aula avulsa', quantity: 2, unitPrice: 15 }] });
  assert.equal(inv.total, 30);
  assert.equal(inv.status, 'pendente');
  const r = t.op('billing.markPaid', { id: inv.id, method: 'MB WAY' });
  assert.match(r.number, /^RI 2026\/\d{4}$/);
  assert.throws(() => t.op('billing.markPaid', { id: inv.id, method: 'MB WAY' }), /já está pago/);
  assert.throws(() => t.op('billing.cancel', { id: inv.id }), /nota de crédito/);
});

test('faturas: desconto aplicado ao total', () => {
  const t = setup();
  const client = t.op('clients.list', {}).find((c) => c.status === 'ativo' && !c.discountType)!;
  const inv = t.op('billing.create', { clientId: client.id, items: [{ description: 'Mensal', quantity: 1, unitPrice: 100 }], discount: { type: 'percent', value: 10 } } as never);
  assert.equal(inv.subtotal, 100);
  assert.equal(inv.total, 90);
});
