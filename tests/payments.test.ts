import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DEMO_STUDIO_ID } from '../shared/seed';
import { cardPaid, cardPrepare, platformFeeCents, portal, studioSecrets, stripeAccountUpdated } from '../shared/services';
import { stripeForm, verifyStripeSignature } from '../server/stripe';
import { setup } from './helpers';

function clientWithInvoice(t: ReturnType<typeof setup>) {
  const inv = t.op('billing.list', {} as never).find((i: { status: string }) => i.status === 'pendente')!;
  const { token } = t.op('clients.bookingLink', { id: inv.clientId } as never);
  return { inv, token };
}

test('pagamentos: as chaves ifthenpay ficam no servidor e a app só vê o fim', () => {
  const t = setup();
  assert.throws(() => t.op('payments.setIfthenpay', { mbwayKey: 'ABC-123456' }, t.ctxFor('stf_rui')), /administradores/);
  assert.throws(() => t.op('payments.setIfthenpay', { mbwayKey: 'x' }), /não parece certa/);
  const st = t.op('payments.setIfthenpay', { mbwayKey: 'ABC-123456', antiPhishingKey: 'segredo-muito-longo' });
  assert.equal(st.ifthenpay.mbwayKey, '••••3456');
  assert.equal(studioSecrets(t.db, DEMO_STUDIO_ID).mbwayKey, 'ABC-123456');
  const json = JSON.stringify(t.op('studio.get', {}));
  assert.ok(!json.includes('ABC-123456') && !json.includes('segredo-muito-longo'), 'a ficha não leva as chaves');
  // Campo vazio mantém; null apaga.
  t.op('payments.setIfthenpay', { mbwayKey: '' });
  assert.equal(studioSecrets(t.db, DEMO_STUDIO_ID).mbwayKey, 'ABC-123456');
  t.op('payments.setIfthenpay', { mbwayKey: null });
  assert.equal(studioSecrets(t.db, DEMO_STUDIO_ID).mbwayKey, '');
});

test('pagamentos: o link do cliente mostra MB WAY só com a chave do estúdio', () => {
  const t = setup();
  const { token } = clientWithInvoice(t);
  assert.equal(portal.view(t.db, token, t.now).canPayMbway, false);
  t.op('payments.setIfthenpay', { mbwayKey: 'ABC-123456' });
  assert.equal(portal.view(t.db, token, t.now).canPayMbway, true);
});

test('pagamentos: cartão só com a conta Stripe aprovada, recibo uma vez e só da conta certa', () => {
  const t = setup();
  const { inv, token } = clientWithInvoice(t);
  assert.throws(() => cardPrepare(t.db, token, { invoice: inv.number }), /ainda não aceita cartão/);
  assert.throws(() => t.op('payments.stripeDemo', {} as never), /Ligar pagamentos/);
  t.op('payments.stripeDemo', {} as never, t.ctxFor('stf_marta', { demo: true }));
  assert.equal(portal.view(t.db, token, t.now).canPayCard, true);
  const p = cardPrepare(t.db, token, { invoice: inv.number });
  assert.equal(p.amountCents, Math.round(inv.total * 100));
  assert.equal(cardPaid(t.db, t.now, { ...p, accountId: 'acct_outra' }).status, 'desconhecida');
  const first = cardPaid(t.db, t.now, p);
  assert.equal(first.status, 'pago');
  assert.equal(cardPaid(t.db, t.now, p).status, 'já paga');
  const rec = t.op('billing.receipts', {} as never).find((r: { invoiceId: string }) => r.invoiceId === inv.id)!;
  assert.equal(rec.method, 'Cartão');
  // A Stripe suspende a conta: o botão desaparece.
  stripeAccountUpdated(t.db, p.accountId, false);
  assert.equal(portal.view(t.db, token, t.now).canPayCard, false);
});

test('pagamentos: comissão da Welly a zero por omissão', () => {
  assert.equal(platformFeeCents(5900, 0), 0);
  assert.equal(platformFeeCents(5900, 1.5), 89);
});

test('stripe: formato dos pedidos e assinatura dos avisos', () => {
  assert.deepEqual(stripeForm({ a: 1, b: { c: 'x y' }, l: [{ q: 1 }], skip: undefined }), ['a=1', 'b%5Bc%5D=x%20y', 'l%5B0%5D%5Bq%5D=1']);
  const secret = 'whsec_teste', body = '{"type":"x"}', t = 1_800_000_000;
  const sig = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
  assert.ok(verifyStripeSignature(body, `t=${t},v1=${sig}`, secret, t * 1000));
  assert.ok(!verifyStripeSignature(body, `t=${t},v1=${sig}`, 'outro', t * 1000), 'segredo errado');
  assert.ok(!verifyStripeSignature(`${body} `, `t=${t},v1=${sig}`, secret, t * 1000), 'corpo alterado');
  assert.ok(!verifyStripeSignature(body, `t=${t},v1=${sig}`, secret, (t + 3600) * 1000), 'aviso antigo');
});
