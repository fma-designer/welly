import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { OutgoingEmail } from '../shared/types';
import { birthdayThisYear } from '../shared/services';
import { setup } from './helpers';

/** Põe um cliente a fazer anos hoje (18 de dezembro), com ou sem consentimento de comunicações. */
function birthdayToday(t: ReturnType<typeof setup>, consent: boolean) {
  const c = t.db.all('clients').find((x) => x.status === 'ativo' && x.email)!;
  for (const x of t.db.all('clients')) if (x.birthDate?.slice(5) === '12-18') t.db.update('clients', x.id, { birthDate: '1990-01-01' });
  t.db.update('clients', c.id, { birthDate: '1988-12-18', consentMarketing: consent });
  return c;
}

test('parabéns: sai um por ano, à hora certa, e só com a opção ligada', () => {
  const t = setup(new Date(2026, 11, 18, 9, 30));
  const c = birthdayToday(t, true);
  const sent: OutgoingEmail[] = [];
  const ctx = t.ctxFor('stf_marta', { sendEmails: (m) => { sent.push(...m); } });
  t.op('reminders.run', {} as never, ctx);
  assert.equal(sent.filter((m) => m.subject.startsWith('Parabéns')).length, 0, 'desligado não envia');

  t.op('reminders.settings', { remindBirthdays: true, birthdayGift: 'uma aula extra à tua escolha.' });
  t.op('reminders.run', {} as never, ctx);
  const mail = sent.filter((m) => m.subject.startsWith('Parabéns'));
  assert.equal(mail.length, 1);
  assert.equal(mail[0].to, c.email);
  assert.match(mail[0].text, /uma aula extra à tua escolha\. É só dizeres/);
  t.op('reminders.run', {} as never, ctx);
  assert.equal(sent.filter((m) => m.subject.startsWith('Parabéns')).length, 1, 'não repete no mesmo ano');
});

test('parabéns: a oferta só vai para quem aceitou comunicações, e antes das 9h não sai', () => {
  const early = setup(new Date(2026, 11, 18, 8, 0));
  birthdayToday(early, false);
  early.op('reminders.settings', { remindBirthdays: true, birthdayGift: 'um chá' });
  const sent: OutgoingEmail[] = [];
  early.op('reminders.run', {} as never, early.ctxFor('stf_marta', { sendEmails: (m) => { sent.push(...m); } }));
  assert.equal(sent.filter((m) => m.subject.startsWith('Parabéns')).length, 0);
  const p = early.op('reminders.preview', {} as never);
  assert.ok(p.sample.aniversario);
  const planned = p.planned.filter((r) => r.kind === 'aniversario');
  assert.equal(planned.length, 1);
  const t = setup(new Date(2026, 11, 18, 12, 0));
  birthdayToday(t, false);
  t.op('reminders.settings', { remindBirthdays: true, birthdayGift: 'um chá' });
  t.op('reminders.run', {} as never, t.ctxFor('stf_marta', { sendEmails: (m) => { sent.push(...m); } }));
  const mail = sent.find((m) => m.subject.startsWith('Parabéns'))!;
  assert.ok(mail);
  assert.doesNotMatch(mail.text, /um chá/);
});

test('parabéns: quem nasceu a 29 de fevereiro recebe a 28 nos anos comuns', () => {
  assert.equal(birthdayThisYear('1992-02-29', 2027), '2027-02-28');
  assert.equal(birthdayThisYear('1992-02-29', 2028), '2028-02-29');
  assert.equal(birthdayThisYear('1980-07-03', 2027), '2027-07-03');
});
