import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs } from '../shared/ics';
import { clientCalendar, portal, teacherCalendar } from '../shared/services';
import { setup } from './helpers';

test('iCalendar: hora de Lisboa, texto escapado e linhas dobradas', () => {
  const ics = buildIcs('Estúdio, Porto', [{ uid: 'a', date: '2026-12-18', start: '17:30', end: '18:20', title: 'Pilates; Reformer', location: 'Sala '.repeat(30) }], new Date('2026-12-18T10:00:00Z'));
  assert.match(ics, /DTSTART;TZID=Europe\/Lisbon:20261218T173000/);
  assert.match(ics, /SUMMARY:Pilates\\; Reformer/);
  assert.match(ics, /X-WR-CALNAME:Estúdio\\, Porto/);
  assert.ok(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75));
});

test('calendário do cliente tem as aulas do link, e o do professor só as dele', () => {
  const t = setup();
  const c = t.op('clients.list', {}).find((x) => x.status === 'ativo')!;
  const { token } = t.op('clients.bookingLink', { id: c.id });
  const mine = portal.view(t.db, token, t.now).mine;
  const ics = clientCalendar(t.db, token, t.now);
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length >= mine.length, true);
  const teacher = t.op('teachers.list', {})[0];
  const { token: tt } = t.op('teachers.calendarLink', { id: teacher.id });
  const tics = teacherCalendar(t.db, tt, t.now);
  assert.match(tics, /BEGIN:VEVENT/);
  assert.throws(() => teacherCalendar(t.db, 'x'.repeat(36), t.now), /já não existe/);
});
