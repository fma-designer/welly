import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_STUDIO_ID } from '../shared/seed';
import { FEATURE_PLAN, featureOfOp, hasFeature, ROUTE_FEATURE } from '../shared/plans';
import { portal, services, studioHas, type OpName } from '../shared/services';
import { setup } from './helpers';

test('planos: estúdios sem plano gravado ficam com tudo', () => {
  const t = setup();
  assert.equal(t.op('studio.get', {}).plan, 'multi');
  assert.ok(t.op('studio.list', {}).every((s) => s.plan === 'multi'));
  assert.ok(Array.isArray(t.op('expenses.month', { month: '2026-11' }).items));
});

test('planos: o Essencial fecha no servidor o que não inclui e deixa o resto', () => {
  const t = setup();
  // A equipa da demo passa o limite do Essencial: ninguém perde acesso, só deixa de dar para juntar mais.
  const team = t.op('team.list', {}).length;
  t.op('studio.setPlan', { plan: 'essencial' });
  assert.equal(t.op('team.list', {}).length, team);
  for (const op of ['billing.list', 'expenses.month', 'tasks.list', 'chat.channels', 'waitlist.list', 'report.preview', 'studios.overview'] as OpName[]) {
    if (!(op in services)) continue;
    assert.throws(() => t.op(op, { month: '2026-11' } as never), (e: Error & { status?: number }) => e.status === 402, op);
  }
  assert.ok(t.op('clients.list', {} as never));
  assert.ok(t.op('dashboard.overview', {} as never));
  assert.ok(t.op('goals.month', {}));
  assert.throws(() => t.op('team.add', { email: 'nova@welly.pt' }), /plano Estúdio/);
  assert.equal(studioHas(t.db, DEMO_STUDIO_ID, 'lembretes'), false);
});

test('planos: o link de marcações deixa de abrir fora do plano', () => {
  const t = setup();
  const c = t.op('clients.list', {} as never).find((x: { status: string }) => x.status === 'ativo')!;
  const { token } = t.op('clients.bookingLink', { id: c.id } as never);
  assert.ok(portal.view(t.db, token, t.now));
  t.db.update('studios', DEMO_STUDIO_ID, { subscription: 'essencial' });
  assert.throws(() => portal.view(t.db, token, t.now), /não está ativo/);
});

test('planos: mudar de plano é só para administradores e abre as ferramentas logo', () => {
  const t = setup();
  assert.throws(() => t.op('studio.setPlan', { plan: 'estudio' }, t.ctxFor('stf_rui')), /administradores/);
  t.op('studio.setPlan', { plan: 'estudio' });
  assert.equal(t.op('studio.get', {}).plan, 'estudio');
  assert.ok(t.op('expenses.month', { month: '2026-11' }));
  assert.throws(() => t.op('report.preview', {}), (e: Error & { status?: number }) => e.status === 402);
  t.op('studio.setPlan', { plan: 'multi' });
  assert.ok(t.op('report.preview', {}));
});

test('planos: cada página fechada e cada operação fechada têm plano', () => {
  for (const f of Object.values(ROUTE_FEATURE)) assert.ok(FEATURE_PLAN[f]);
  for (const op of Object.keys(services)) {
    const f = featureOfOp(op);
    if (f) assert.ok(hasFeature('multi', f), op);
  }
  assert.equal(featureOfOp('agenda.week'), null);
  assert.equal(featureOfOp('reminders.preview'), null);
});
