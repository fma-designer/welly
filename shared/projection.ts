import type { Db } from './db';
import type { Series, SessionException, Session } from './types';
import { addMinutes, eachDay, isoWeekday } from './dates';

export const sessionKey = (seriesId: string, date: string) => `${seriesId}@${date}`;

export function parseSessionKey(key: string): { seriesId: string; date: string } {
  const at = key.lastIndexOf('@');
  if (at < 0) throw new Error('Chave de sessão inválida');
  return { seriesId: key.slice(0, at), date: key.slice(at + 1) };
}

/** A série ocorre nesta data? Função pura: só depende da série e da data. */
export function occursOn(series: Series, date: string): boolean {
  return (
    isoWeekday(date) === series.weekday &&
    date >= series.startDate &&
    (series.endDate === null || date <= series.endDate)
  );
}

/** Último dia de cada cliente que avisou que vai sair: a partir do dia seguinte deixa de ocupar lugar. */
export function leavingMap(db: Db): Map<string, string> {
  return new Map(db.all('clients').filter((c) => c.leavingOn).map((c) => [c.id, c.leavingOn as string]));
}

/**
 * Inscritos de uma série que contam nesta data: já começaram (inscrições com data de início)
 * e ainda não saíram do estúdio.
 */
export function seatedOn(clientIds: string[], leaving: Map<string, string>, date: string, starts?: Record<string, string> | null): string[] {
  return clientIds.filter((id) => {
    const last = leaving.get(id);
    const first = starts?.[id];
    return (!last || date <= last) && (!first || date >= first);
  });
}

/**
 * Lugares que a série precisa a partir de uma data: o máximo de inscritos ao mesmo tempo, olhando para as
 * datas em que alguém começa. Garante que uma inscrição futura não enche a turma acima da lotação.
 */
export function peakFrom(series: Pick<Series, 'clientIds' | 'clientStarts'>, leaving: Map<string, string>, from: string): number {
  const dates = new Set([from, ...Object.values(series.clientStarts ?? {}).filter((d) => d > from)]);
  return Math.max(...[...dates].map((d) => seatedOn(series.clientIds, leaving, d, series.clientStarts).length));
}

function build(series: Series, date: string, exc: SessionException | undefined, leaving: Map<string, string>): Session {
  return {
    key: sessionKey(series.id, date),
    seriesId: series.id,
    date,
    startTime: series.startTime,
    endTime: addMinutes(series.startTime, series.durationMin),
    durationMin: series.durationMin,
    modalityId: series.modalityId,
    teacherId: exc?.teacherId || series.teacherId,
    originalTeacherId: series.teacherId,
    room: series.room,
    capacity: series.capacity,
    cancelled: exc?.cancelled ?? false,
    note: exc?.note ?? '',
    clientIds: seatedOn(series.clientIds, leaving, date, series.clientStarts),
  };
}

/**
 * Projeção determinística em leitura: as sessões nunca são materializadas.
 * Para o mesmo conjunto (séries, exceções, intervalo) o resultado é sempre igual e ordenado.
 */
export function projectSessions(db: Db, from: string, to: string): Session[] {
  const series = db.all('series');
  const exceptions = new Map(db.all('exceptions').map((e) => [e.id, e]));
  const leaving = leavingMap(db);
  const out: Session[] = [];
  for (const date of eachDay(from, to)) {
    for (const s of series) {
      if (occursOn(s, date)) out.push(build(s, date, exceptions.get(sessionKey(s.id, date)), leaving));
    }
  }
  return out.sort(
    (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.key.localeCompare(b.key),
  );
}

export function projectOne(db: Db, key: string): Session | null {
  const { seriesId, date } = parseSessionKey(key);
  const s = db.get('series', seriesId);
  if (!s || !occursOn(s, date)) return null;
  return build(s, date, db.get('exceptions', key), leavingMap(db));
}
