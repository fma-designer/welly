import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers';

test('professores: o mês aula a aula bate certo com o resumo, e as substituições contam para quem deu a aula', () => {
  const t = setup();
  const list = t.op('teachers.list', { month: '2026-12' });
  for (const tc of list.filter((x) => x.active)) {
    const m = t.op('teachers.month', { id: tc.id, month: '2026-12' });
    assert.equal(m.rows.filter((r) => r.status === 'dada').length, tc.payroll.sessionsDone, tc.name);
    assert.equal(m.rows.filter((r) => r.status === 'entregue').length, tc.payroll.handedOver, tc.name);
    assert.equal(m.rows.filter((r) => r.swapWith && r.status !== 'entregue' && r.status !== 'cancelada').length, tc.payroll.covered, tc.name);
    if (tc.payType === 'per_session') assert.equal(m.rows.reduce((n, r) => n + r.amount, 0), tc.payroll.amountDue, tc.name);
  }
  const covered = list.reduce((n, x) => n + x.payroll.covered, 0);
  const handed = list.reduce((n, x) => n + x.payroll.handedOver, 0);
  assert.equal(covered, handed, 'cada aula entregue é coberta por alguém');
});

test('professores: quem não é administrador vê as aulas mas não os valores', () => {
  const t = setup();
  const staff = t.db.all('staff').find((s) => s.role !== 'admin')!;
  const id = t.db.all('teachers')[0].id;
  const m = t.op('teachers.month', { id, month: '2026-12' }, t.ctxFor(staff.id));
  assert.equal(m.payHidden, true);
  assert.equal(m.payroll.amountDue, 0);
  assert.ok(m.rows.every((r) => r.amount === 0));
});
