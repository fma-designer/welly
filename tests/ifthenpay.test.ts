import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ifthenpayPaid, paymentInfo } from '../shared/services';
import { mbReference } from '../shared/multibanco';
import { DEMO_STUDIO_ID } from '../shared/seed';
import { setup } from './helpers';

test('referência Multibanco igual ao exemplo da documentação da ifthenpay', () => {
  assert.equal(mbReference('11604', '999', '1234', 25.86), '999123490');
});

function openInvoice() {
  const t = setup();
  const studio = t.db.get('studios', DEMO_STUDIO_ID)!;
  const inv = t.op('billing.list', { status: 'pendente' }).find((i) => i.total > 0)!;
  const mb = paymentInfo(studio, inv).multibanco!;
  return { t, inv, mb };
}

test('o aviso da ifthenpay marca a fatura como paga e emite o recibo, uma só vez', () => {
  const { t, inv, mb } = openInvoice();
  const r = ifthenpayPaid(t.db, t.now, { entity: mb.entity, reference: mb.reference, amount: inv.total.toFixed(2) });
  assert.equal(r.status, 'pago');
  const after = t.op('billing.list', {}).find((i) => i.id === inv.id)!;
  assert.equal(after.status, 'pago');
  assert.equal(after.method, 'Multibanco');
  const rec = t.op('billing.receipt', { id: after.receiptId! });
  assert.equal(rec.receipt.amount, inv.total);
  assert.equal(rec.issuedBy, 'ifthenpay (automático)');
  // A ifthenpay repete o aviso se não tiver resposta: não pode pagar duas vezes.
  const again = ifthenpayPaid(t.db, t.now, { entity: mb.entity, reference: mb.reference, amount: inv.total.toFixed(2) });
  assert.equal(again.status, 'já paga');
  assert.equal(t.op('billing.receipts', {}).filter((x) => x.invoiceId === inv.id).length, 1);
});

test('valor, referência ou entidade que não batem não pagam nada', () => {
  const { t, inv, mb } = openInvoice();
  assert.equal(ifthenpayPaid(t.db, t.now, { entity: mb.entity, reference: mb.reference, amount: (inv.total + 1).toFixed(2) }).status, 'desconhecida');
  assert.equal(ifthenpayPaid(t.db, t.now, { entity: '99999', reference: mb.reference, amount: inv.total }).status, 'desconhecida');
  assert.equal(ifthenpayPaid(t.db, t.now, { entity: mb.entity, reference: '999000000', amount: inv.total }).status, 'desconhecida');
  assert.throws(() => ifthenpayPaid(t.db, t.now, { entity: mb.entity, reference: '12', amount: inv.total }), /incompleto/);
  assert.equal(t.op('billing.list', {}).find((i) => i.id === inv.id)!.status, 'pendente');
});
