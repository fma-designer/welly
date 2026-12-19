import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { OutgoingEmail } from '../shared/types';
import { setup } from './helpers';

test('relatório: os números do mês batem com as outras páginas', () => {
  const t = setup();
  const r = t.op('report.preview', { month: '2026-11' });
  const exp = t.op('expenses.month', { month: '2026-11' });
  assert.equal(r.data.money.collected, exp.totals.revenue);
  assert.equal(r.data.money.profit, exp.totals.profit);
  assert.match(r.subject, /relatório de novembro de 2026/);
  assert.match(r.text, /DINHEIRO/);
  assert.match(r.html, /^<!doctype html>/);
  assert.ok(r.recipients.some((x) => x.email === 'marta@welly.pt'));
  assert.ok(r.recipients.every((x) => x.email !== 'rui@welly.pt'), 'só administradores');
});

test('relatório: sai uma vez no dia 1, a partir das 8h, e só ligado', () => {
  const sent: OutgoingEmail[] = [];
  const early = setup(new Date(2027, 0, 1, 7, 30));
  const ctxE = early.ctxFor('stf_marta', { sendEmails: (m) => { sent.push(...m); } });
  early.op('report.settings', { monthlyReport: true });
  assert.equal(early.op('report.run', {} as never, ctxE).sent, 0, 'antes das 8h não sai');

  const t = setup(new Date(2027, 0, 1, 9, 0));
  const ctx = t.ctxFor('stf_marta', { sendEmails: (m) => { sent.push(...m); } });
  assert.equal(t.op('report.run', {} as never, ctx).sent, 0, 'desligado não sai');
  t.op('report.settings', { monthlyReport: true });
  const first = t.op('report.run', {} as never, ctx);
  assert.ok(first.sent >= 1);
  assert.ok(sent.every((m) => m.subject.includes('dezembro de 2026') && m.html));
  assert.equal(t.op('report.run', {} as never, ctx).sent, 0, 'não repete no mesmo mês');
});

test('relatório: quem não é administrador não o vê', () => {
  const t = setup();
  assert.throws(() => t.op('report.preview', {}, t.ctxFor('stf_rui')), /administradores/);
});
