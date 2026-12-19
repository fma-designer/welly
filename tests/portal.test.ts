import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portal } from '../shared/services';
import { projectSessions } from '../shared/projection';
import { addDays } from '../shared/dates';
import { scopedDb } from '../shared/db';
import { DEMO_STUDIO_ID } from '../shared/seed';
import { setup } from './helpers';

/** Um cliente com link de marcações e a próxima aula fixa dele. */
function clientWithClass(t: ReturnType<typeof setup>) {
  const sdb = scopedDb(t.db, DEMO_STUDIO_ID);
  const day = addDays('2026-12-18', 3);
  const s = projectSessions(sdb, day, addDays(day, 6)).find((x) => !x.cancelled && x.clientIds.length)!;
  const clientId = s.clientIds[0];
  const { token } = t.op('clients.bookingLink', { id: clientId });
  return { s, clientId, token };
}

test('o link mostra as aulas do cliente e recusa segredos inválidos', () => {
  const t = setup();
  const { s, token } = clientWithClass(t);
  const v = portal.view(t.db, token, t.now);
  assert.ok(v.mine.some((x) => x.key === s.key));
  assert.throws(() => portal.view(t.db, 'x'.repeat(36), t.now), /já não é válido/);
});

test('desmarcar liberta o lugar só nesse dia, e voltar a marcar ocupa-o outra vez', () => {
  const t = setup();
  const { s, clientId, token } = clientWithClass(t);
  const before = t.op('agenda.range', { from: s.date, to: s.date }).find((x) => x.key === s.key)!;
  portal.cancel(t.db, token, t.now, { key: s.key });
  const after = t.op('agenda.range', { from: s.date, to: s.date }).find((x) => x.key === s.key)!;
  assert.equal(after.booked, before.booked - 1);
  const roster = t.op('attendance.session', { key: s.key }).roster.find((r) => r.clientId === clientId)!;
  assert.equal(roster.notice, 'ausencia');
  // A semana seguinte não muda.
  const next = addDays(s.date, 7);
  assert.ok(t.op('agenda.range', { from: next, to: next }).find((x) => x.seriesId === s.seriesId)!.clientIds.includes(clientId));
  portal.book(t.db, token, t.now, { key: s.key });
  assert.equal(t.op('agenda.range', { from: s.date, to: s.date }).find((x) => x.key === s.key)!.booked, before.booked);
});

test('não deixa desmarcar em cima da hora', () => {
  const t = setup();
  const { s, token } = clientWithClass(t);
  const [h, m] = s.startTime.split(':').map(Number);
  const late = new Date(`${s.date}T00:00:00`); late.setHours(h, m - 30);
  assert.throws(() => portal.cancel(t.db, token, late, { key: s.key }), /até 2 horas antes/);
});

test('a vaga libertada é oferecida a quem está há mais tempo na lista de espera', () => {
  const t = setup();
  const { s, clientId, token } = clientWithClass(t);
  const sdb = scopedDb(t.db, DEMO_STUDIO_ID);
  // Pôr dois clientes de fora na lista de espera desta modalidade, sem dia nem período.
  const outsiders = sdb.all('clients').filter((c) => c.status === 'ativo' && !s.clientIds.includes(c.id)).slice(0, 2);
  sdb.insert('waitlist', { id: 'w_novo', clientId: outsiders[1].id, modalityId: s.modalityId, weekday: null, dayPart: null, status: 'à espera', note: '', createdAt: '2026-12-10T10:00:00.000Z' });
  sdb.insert('waitlist', { id: 'w_velho', clientId: outsiders[0].id, modalityId: s.modalityId, weekday: null, dayPart: null, status: 'à espera', note: '', createdAt: '2020-01-01T10:00:00.000Z' });
  const sent: unknown[] = [];
  portal.cancel(t.db, token, t.now, { key: s.key }, { sendEmails: (m) => sent.push(...m), publicUrl: 'https://app.exemplo.pt' });
  const task = sdb.all('tasks').find((x) => x.automationKey === `vaga:${s.key}:${outsiders[0].id}`);
  assert.ok(task, 'cria a tarefa para a primeira da lista');
  assert.notEqual(outsiders[0].id, clientId);
  if (outsiders[0].email) {
    assert.equal(sent.length, 1);
    assert.equal(sdb.get('waitlist', 'w_velho')!.status, 'contactado');
  }
});

test('as modalidades das vagas vêm com as do cliente primeiro', () => {
  const t = setup();
  const { s, clientId, token } = clientWithClass(t);
  const v = portal.view(t.db, token, t.now);
  const sdb = scopedDb(t.db, DEMO_STUDIO_ID);
  const own = new Set(sdb.all('series').filter((x) => x.clientIds.includes(clientId)).map((x) => x.modalityId));
  assert.ok(own.has(s.modalityId));
  // Todas as modalidades com vagas aparecem, uma vez cada; as do cliente vêm antes das outras.
  assert.deepEqual(new Set(v.modalities.map((m) => m.id)), new Set(v.open.map((x) => x.modalityId)));
  assert.equal(v.modalities.length, new Set(v.modalities.map((m) => m.id)).size);
  const flags = v.modalities.map((m) => m.mine);
  assert.deepEqual(flags, [...flags].sort((a, b) => Number(b) - Number(a)));
  for (const m of v.modalities) assert.equal(m.mine, own.has(m.id));
});
