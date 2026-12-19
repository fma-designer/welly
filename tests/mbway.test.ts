import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mbwayClosed, mbwayOwn, mbwayPaid, mbwayPhone, mbwayPrepare, mbwayRecord } from '../shared/services';
import { setup } from './helpers';

function clientWithOpenInvoice(t: ReturnType<typeof setup>) {
  const inv = t.op('billing.list', { status: 'pendente' }).find((i) => i.total > 0)!;
  const { token } = t.op('clients.bookingLink', { id: inv.clientId });
  return { inv, token };
}

test('telemóvel MB WAY: aceita +351 e espaços, recusa o resto', () => {
  assert.equal(mbwayPhone('+351 912 345 678'), '912345678');
  assert.equal(mbwayPhone('912345678'), '912345678');
  assert.equal(mbwayPhone('212345678'), null);
  assert.equal(mbwayPhone('91234'), null);
});

test('MB WAY pelo link: o pedido fica guardado sem o número inteiro e o pagamento passa o recibo uma vez', () => {
  const t = setup();
  const { inv, token } = clientWithOpenInvoice(t);
  const p = mbwayPrepare(t.db, token, { invoice: inv.number, phone: '912 345 678' });
  assert.equal(p.amount, inv.total.toFixed(2));
  assert.ok(p.orderId.length <= 15);
  const row = mbwayRecord(t.db, t.now, p, 'req-1');
  assert.equal(row.phone, '•••••678');
  assert.equal(mbwayPaid(t.db, t.now, 'req-1').status, 'pago');
  assert.equal(mbwayPaid(t.db, t.now, 'req-1').status, 'já paga');
  const after = t.op('billing.list', {}).find((i) => i.id === inv.id)!;
  assert.equal(after.status, 'pago');
  assert.equal(after.method, 'MB WAY');
  assert.throws(() => mbwayPrepare(t.db, token, { invoice: inv.number, phone: '912345678' }), /já não está por pagar/);
});

test('MB WAY pelo link: pedido recusado não paga, e outro cliente não vê o pedido', () => {
  const t = setup();
  const { inv, token } = clientWithOpenInvoice(t);
  mbwayRecord(t.db, t.now, mbwayPrepare(t.db, token, { invoice: inv.number, phone: '912345678' }), 'req-2');
  mbwayClosed(t.db, 'req-2', 'recusado');
  assert.equal(mbwayOwn(t.db, token, 'req-2').status, 'recusado');
  const other = t.op('clients.list', {}).find((c) => c.id !== inv.clientId && c.status === 'ativo')!;
  const { token: tok2 } = t.op('clients.bookingLink', { id: other.id });
  assert.throws(() => mbwayOwn(t.db, tok2, 'req-2'), /desconhecido/);
  assert.equal(t.op('billing.list', {}).find((i) => i.id === inv.id)!.status, 'pendente');
});
