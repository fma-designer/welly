import { useMemo, useRef, useState } from 'react';
import { SummaryCards } from '@/components/SummaryCards';
import { Armchair, Clock3, Repeat } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Ban, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Pencil, Plus, Repeat2, RotateCcw, StopCircle } from 'lucide-react';
import type { AgendaSession, OpOutput } from '@shared/services';
import type { Series } from '@shared/types';
import { addDays, eachDay, isoWeekday, startOfWeek, todayISO } from '@shared/dates';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { dateFull, dateLong, dateShort, WEEKDAYS, WEEKDAYS_SHORT, weekdayName } from '@/lib/format';
import { Avatar, Badge, Button, Dot, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, Spinner, cx } from '@/components/ui';
import { Occupancy } from '@/components/SessionRow';
import { useToast } from '@/components/toast';
import { useConfirm } from '@/components/confirm';

type RosterEntry = OpOutput<'attendance.session'>['roster'][number];
const ATTENDANCE: Record<NonNullable<RosterEntry['attendance']>, { label: string; tone: 'ok' | 'danger' | 'warn' }> = {
  presente: { label: 'Presente', tone: 'ok' }, falta: { label: 'Faltou', tone: 'danger' }, justificada: { label: 'Justificou', tone: 'warn' },
};

/** Quem está inscrito nesta aula (e avulsos já registados), com ligação para a ficha de cada um. */
function Roster({ roster, error, capacity, onNavigate }: { roster?: RosterEntry[]; error?: string | null; capacity: number; onNavigate: () => void }) {
  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!roster) return <Spinner label="A carregar inscritos…" />;
  const enrolled = roster.filter((r) => r.enrolled).length;
  return (
    <section aria-labelledby="roster-title">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 id="roster-title" className="text-sm font-semibold text-ink">Inscritos</h3>
        <span className="num text-xs text-muted">{enrolled} de {capacity}{roster.length > enrolled ? ` · ${roster.length - enrolled} avulso${roster.length - enrolled === 1 ? '' : 's'}` : ''}</span>
      </div>
      {roster.length ? (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-2xl border border-line">
          {roster.map((r) => (
            <li key={r.clientId}>
              <Link to={`/clientes/${r.clientId}`} onClick={onNavigate} className="flex items-center gap-3 px-3 py-2 transition-colors hover:bg-raised">
                <Avatar name={r.name} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{r.name}</span>
                <span className="flex shrink-0 flex-wrap justify-end gap-1">
                  {!r.enrolled && <Badge>Avulso</Badge>}
                  {r.status === 'experimental' && <Badge tone="accent">Experimental</Badge>}
                  {r.visits === 0 && r.status !== 'experimental' && <Badge tone="accent">1.ª aula</Badge>}
                  {r.absenceStreak >= 2 && !r.attendance && <Badge tone="warn">{r.absenceStreak} faltas seguidas</Badge>}
                  {r.attendance && <Badge tone={ATTENDANCE[r.attendance].tone}>{ATTENDANCE[r.attendance].label}</Badge>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">Ainda ninguém inscrito nesta turma. Inscreve clientes em Vagas disponíveis.</p>
      )}
    </section>
  );
}

function SessionModal({ s, onClose }: { s: AgendaSession; onClose: () => void }) {
  const L = useLookups();
  const { isAdmin } = useApp();
  const { run, pending } = useMutation();
  const toast = useToast();
  const [teacherId, setTeacherId] = useState(s.teacherId);
  const [note, setNote] = useState(s.note);
  const substituted = s.teacherId !== s.originalTeacherId;
  const isPast = s.date <= todayISO();
  const detail = useOp('attendance.session', { key: s.key });

  async function save(patch: { cancelled?: boolean }) {
    try {
      await run('agenda.setException', { key: s.key, teacherId: teacherId === s.originalTeacherId ? null : teacherId, note, ...patch });
      toast(patch.cancelled === true ? 'Aula cancelada só neste dia.' : patch.cancelled === false ? 'Aula reativada.' : 'Alterações guardadas para este dia.');
      onClose();
    } catch (e) { toast((e as Error).message, 'error'); }
  }

  return (
    <Modal open onClose={onClose} title={L.modName(s.modalityId)} description={<span className="first-letter:uppercase">{dateLong(s.date)} · {s.startTime}–{s.endTime} · {s.room}</span>}
      footer={<>
        {isAdmin && (s.cancelled
          ? <Button icon={<RotateCcw className="size-4" />} onClick={() => save({ cancelled: false })} loading={pending}>Reativar aula</Button>
          : <Button variant="danger" icon={<Ban className="size-4" />} onClick={() => save({ cancelled: true })} loading={pending}>Cancelar este dia</Button>)}
        <div className="flex-1" />
        {isPast && !s.cancelled && <Link to={`/presencas?sessao=${encodeURIComponent(s.key)}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium hover:bg-raised"><ClipboardCheck className="size-4" aria-hidden />Presenças</Link>}
        {isAdmin && <Button variant="primary" onClick={() => save({})} loading={pending}>Guardar</Button>}
      </>}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {s.cancelled ? <Badge tone="danger">Cancelada</Badge> : <Occupancy booked={s.booked} capacity={s.capacity} />}
          {substituted && <Badge tone="warn"><Repeat2 className="size-3" aria-hidden />Substitui {L.tchName(s.originalTeacherId)}</Badge>}
          {s.recorded > 0 && <Badge tone="ok">{s.present} presentes</Badge>}
        </div>
        <Roster roster={detail.data?.roster} error={detail.error} capacity={s.capacity} onNavigate={onClose} />
        <p className="rounded-xl bg-raised/70 p-3 text-xs leading-relaxed text-muted">
          Esta aula vem da série semanal de {weekdayName(isoWeekday(s.date))}. As alterações abaixo aplicam-se só a este dia; a série continua igual.
        </p>
        <Field label="Professor neste dia">{(id) => (
          <Select id={id} value={teacherId} disabled={!isAdmin} onChange={(e) => setTeacherId(e.target.value)}>
            {L.teacherList.filter((t) => t.active || t.id === teacherId).map((t) => <option key={t.id} value={t.id}>{t.name}{t.id === s.originalTeacherId ? ' (titular)' : ''}</option>)}
          </Select>
        )}</Field>
        <Field label="Nota para a equipa">{(id) => <Input id={id} value={note} disabled={!isAdmin} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: trazer bolas pequenas" />}</Field>
        {!isAdmin && <p className="text-xs text-muted">Só administradores podem cancelar aulas ou mudar o professor.</p>}
      </div>
    </Modal>
  );
}

function SeriesForm({ series, onClose }: { series?: Series; onClose: () => void }) {
  const L = useLookups();
  const { run, pending } = useMutation();
  const toast = useToast();
  const first = L.modalityList[0];
  const [d, setD] = useState({
    modalityId: series?.modalityId ?? first?.id ?? '', teacherId: series?.teacherId ?? L.teacherList.find((t) => t.active)?.id ?? '',
    weekday: String(series?.weekday ?? 1), startTime: series?.startTime ?? '18:00', durationMin: String(series?.durationMin ?? first?.durationMin ?? 50),
    capacity: String(series?.capacity ?? first?.capacity ?? 8), room: series?.room ?? 'Sala Grande', startDate: series?.startDate ?? todayISO(), endDate: series?.endDate ?? '',
  });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof d>(k: K, v: string) => setD((x) => ({ ...x, [k]: v }));
  const onModality = (id: string) => {
    const m = L.modalities.get(id);
    setD((x) => ({ ...x, modalityId: id, durationMin: String(m?.durationMin ?? x.durationMin), capacity: String(m?.capacity ?? x.capacity) }));
  };
  async function save() {
    setError('');
    const payload = { ...d, weekday: Number(d.weekday), durationMin: Number(d.durationMin), capacity: Number(d.capacity), endDate: d.endDate || null };
    try {
      if (series) await run('agenda.updateSeries', { id: series.id, ...payload }); else await run('agenda.createSeries', payload);
      toast(series ? 'Série atualizada.' : 'Série criada: as aulas já aparecem na agenda.'); onClose();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Modal open onClose={onClose} wide title={series ? 'Editar série semanal' : 'Nova série semanal'}
      description="As aulas são projetadas a partir da série sempre que abres a agenda. Nada é duplicado."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={save}>Guardar série</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Modalidade">{(id) => <Select id={id} value={d.modalityId} onChange={(e) => onModality(e.target.value)}>{L.modalityList.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}</Field>
        <Field label="Professor">{(id) => <Select id={id} value={d.teacherId} onChange={(e) => set('teacherId', e.target.value)}>{L.teacherList.filter((t) => t.active || t.id === d.teacherId).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}</Field>
        <Field label="Sala">{(id) => <Input id={id} value={d.room} onChange={(e) => set('room', e.target.value)} />}</Field>
        <Field label="Dia da semana">{(id) => <Select id={id} value={d.weekday} onChange={(e) => set('weekday', e.target.value)}>{WEEKDAYS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}</Select>}</Field>
        <Field label="Hora de início">{(id) => <Input id={id} type="time" value={d.startTime} onChange={(e) => set('startTime', e.target.value)} />}</Field>
        <Field label="Duração (min)">{(id) => <Input id={id} type="number" min={15} step={5} value={d.durationMin} onChange={(e) => set('durationMin', e.target.value)} />}</Field>
        <Field label="Lotação">{(id) => <Input id={id} type="number" min={1} value={d.capacity} onChange={(e) => set('capacity', e.target.value)} />}</Field>
        <Field label="Começa a">{(id) => <Input id={id} type="date" value={d.startDate} onChange={(e) => set('startDate', e.target.value)} />}</Field>
        <Field label="Termina a" hint="Vazio = sem fim">{(id) => <Input id={id} type="date" value={d.endDate} onChange={(e) => set('endDate', e.target.value)} />}</Field>
        {error && <p className="text-sm text-danger sm:col-span-3" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function WeekView() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(todayISO()));
  const days = eachDay(weekStart, addDays(weekStart, 6));
  const { data, error, loading, reload } = useOp('agenda.range', { from: weekStart, to: addDays(weekStart, 6) });
  const L = useLookups();
  const [open, setOpen] = useState<AgendaSession | null>(null);
  const today = todayISO();
  // No telemóvel vê-se um dia de cada vez: começa em hoje e mantém o dia da semana ao mudar de semana.
  const [dayIdx, setDayIdx] = useState(() => Math.max(0, days.indexOf(today)));
  const touch = useRef<number | null>(null);
  function goDay(i: number) {
    if (i < 0) { setWeekStart(addDays(weekStart, -7)); setDayIdx(6); }
    else if (i > 6) { setWeekStart(addDays(weekStart, 7)); setDayIdx(0); }
    else setDayIdx(i);
  }
  const byDay = useMemo(() => {
    const m = new Map<string, AgendaSession[]>();
    for (const s of data ?? []) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return m;
  }, [data]);

  const live = (data ?? []).filter((s) => !s.cancelled);
  const seats = live.reduce((n, s) => n + s.capacity, 0);
  const booked = live.reduce((n, s) => n + Math.min(s.booked, s.capacity), 0);
  return (
    <>
      {data && (
        <SummaryCards items={[
          { label: 'Aulas nesta semana', value: live.length, hint: `${(data ?? []).length - live.length} canceladas`, icon: <CalendarDays />, tone: 'highlight' },
          { label: 'Lugares ocupados', value: `${seats ? Math.round((booked / seats) * 100) : 0} %`, hint: `${booked} de ${seats} lugares`, icon: <Armchair /> },
          { label: 'Aulas hoje', value: live.filter((s) => s.date === today).length, hint: weekStart <= today && today <= addDays(weekStart, 6) ? 'nesta semana' : 'hoje não está nesta semana', icon: <Clock3 /> },
          { label: 'Substituições', value: live.filter((s) => s.teacherId !== s.originalTeacherId).length, hint: 'professor trocado só no dia', icon: <Repeat /> },
        ]} />
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
          <IconButton label="Semana anterior" className="size-8" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeft className="size-4" /></IconButton>
          <span className="num min-w-[170px] text-center text-sm font-medium">{dateShort(weekStart)} – {dateShort(addDays(weekStart, 6))}</span>
          <IconButton label="Semana seguinte" className="size-8" onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRight className="size-4" /></IconButton>
        </div>
        <Button size="sm" variant="ghost" onClick={() => { setWeekStart(startOfWeek(today)); setDayIdx(eachDay(startOfWeek(today), addDays(startOfWeek(today), 6)).indexOf(today)); }}>Hoje</Button>
      </div>
      <div role="tablist" aria-label="Dia" className="mb-3 grid grid-cols-7 gap-1 md:hidden">
        {days.map((day, i) => {
          const n = (byDay.get(day) ?? []).filter((x) => !x.cancelled).length;
          const on = i === dayIdx;
          return (
            <button key={day} role="tab" aria-selected={on} aria-label={`${dateLong(day)}: ${n} ${n === 1 ? 'aula' : 'aulas'}`} onClick={() => setDayIdx(i)}
              className={cx('flex flex-col items-center rounded-xl py-1.5 transition-colors', on ? 'bg-accent text-accent-ink' : day === today ? 'text-accent' : 'text-muted hover:bg-raised')}>
              <span className="text-[10px] font-medium uppercase tracking-wide">{WEEKDAYS_SHORT[i]}</span>
              <span className={cx('num text-base font-semibold', !on && day !== today && 'text-ink')}>{Number(day.slice(8))}</span>
              <span className={cx('mt-0.5 size-1 rounded-full', n ? (on ? 'bg-accent-ink/70' : 'bg-accent') : 'bg-transparent')} aria-hidden />
            </button>
          );
        })}
      </div>
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7"
          onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touch.current == null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            touch.current = null;
            if (Math.abs(dx) > 60 && window.innerWidth < 768) goDay(dayIdx + (dx < 0 ? 1 : -1));
          }}>
          {days.map((day, i) => {
            const list = byDay.get(day) ?? [];
            const isToday = day === today;
            return (
              <section key={day} aria-label={dateLong(day)} className={cx('panel min-h-[120px] p-2', i !== dayIdx && 'hidden md:block', isToday && 'border-accent/60 ring-1 ring-accent/30')}>
                <div className="flex items-baseline justify-between px-1.5 pb-2 pt-1">
                  <span className={cx('hidden text-xs font-medium uppercase tracking-wide md:inline', isToday ? 'text-accent' : 'text-muted')}>{WEEKDAYS_SHORT[i]}</span>
                  <span className={cx('text-sm font-medium first-letter:uppercase md:hidden', isToday ? 'text-accent' : 'text-ink')}>{dateLong(day)}</span>
                  <span className={cx('num hidden text-sm font-medium md:inline', isToday ? 'text-accent' : 'text-ink')}>{Number(day.slice(8))}</span>
                </div>
                <ul className="space-y-1.5">
                  {list.map((s) => (
                    <li key={s.key}>
                      <button onClick={() => setOpen(s)}
                        className={cx('w-full rounded-xl border border-line/60 bg-bg/50 p-2 text-left transition-[background-color,border-color] hover:border-accent/60 hover:bg-raised', s.cancelled && 'opacity-50')}>
                        <span className="num block text-[11px] text-muted">{s.startTime}–{s.endTime}</span>
                        <span className="flex items-start gap-1.5" title={L.modName(s.modalityId)}><span className="mt-[3px] shrink-0"><Dot color={L.modColor(s.modalityId)} /></span><span className={cx('line-clamp-2 break-words text-[13px] font-medium leading-tight', s.cancelled && 'line-through')}>{L.modName(s.modalityId)}</span></span>
                        <span className="mt-0.5 flex items-center justify-between gap-1">
                          <span className="flex min-w-0 items-center gap-1 text-[11px] text-muted"><span className="truncate">{L.tchName(s.teacherId).split(' ')[0]}</span>{s.teacherId !== s.originalTeacherId && <Repeat2 className="size-3 shrink-0 text-warn" aria-label="Substituição" />}</span>
                          {!s.cancelled && <span className={cx('num text-[11px]', s.booked >= s.capacity ? 'text-warn' : 'text-muted')}>{s.booked}/{s.capacity}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                  {!list.length && <li className="px-1.5 py-2 text-xs text-muted">Sem aulas</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {open && <SessionModal s={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function SeriesView() {
  const { isAdmin } = useApp();
  const { data, error, loading, reload } = useOp('agenda.series');
  const L = useLookups();
  const { run } = useMutation();
  const toast = useToast();
  const ask = useConfirm();
  const [editing, setEditing] = useState<Series | 'new' | null>(null);
  const today = todayISO();
  const current = (data ?? []).filter((s) => s.endDate === null || s.endDate >= today);
  const ended = (data ?? []).filter((s) => s.endDate !== null && s.endDate < today);

  return (
    <>
      {isAdmin && <div className="mb-4"><Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Nova série</Button></div>}
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : current.length ? (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b border-line/70 text-left text-xs text-muted">
              <th className="px-4 py-3 font-medium">Quando</th><th className="px-4 py-3 font-medium">Modalidade</th><th className="px-4 py-3 font-medium">Professor</th>
              <th className="px-4 py-3 font-medium">Sala</th><th className="px-4 py-3 font-medium">Inscritos</th><th className="px-4 py-3 font-medium">Desde</th>
              {isAdmin && <th className="w-24 px-2"><span className="sr-only">Ações</span></th>}
            </tr></thead>
            <tbody className="divide-y divide-line/50">
              {current.map((s) => (
                <tr key={s.id}>
                  <td className="num px-4 py-3"><span className="first-letter:uppercase">{weekdayName(s.weekday)}</span> · {s.startTime}</td>
                  <td className="px-4 py-3"><span className="flex items-center gap-2"><Dot color={L.modColor(s.modalityId)} />{L.modName(s.modalityId)}</span></td>
                  <td className="px-4 py-3">{L.tchName(s.teacherId)}</td>
                  <td className="px-4 py-3 text-muted">{s.room}</td>
                  <td className="px-4 py-3"><Occupancy booked={s.clientIds.length} capacity={s.capacity} /></td>
                  <td className="num px-4 py-3 text-muted">{dateFull(s.startDate)}{s.endDate && <span className="block text-xs">até {dateFull(s.endDate)}</span>}</td>
                  {isAdmin && (
                    <td className="px-2 py-3">
                      <div className="flex justify-end gap-1">
                        <IconButton label="Editar série" onClick={() => setEditing(s)}><Pencil className="size-4" /></IconButton>
                        <IconButton label="Terminar série" onClick={async () => {
                          if (!(await ask({ title: 'Terminar esta série?', message: 'As aulas passadas e as presenças ficam no histórico.', confirmLabel: 'Terminar série', danger: true })).ok) return;
                          try { await run('agenda.endSeries', { id: s.id }); toast('Série terminada.'); } catch (e) { toast((e as Error).message, 'error'); }
                        }}><StopCircle className="size-4" /></IconButton>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="panel"><Empty icon={<CalendarDays className="size-5" />} title="Sem séries ativas">Cria uma série semanal para começar a encher a agenda.</Empty></div>}
      {ended.length > 0 && <p className="mt-3 text-xs text-muted">{ended.length} série(s) terminada(s) mantêm o histórico de presenças.</p>}
      {editing && <SeriesForm series={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

export function Agenda() {
  const [tab, setTab] = useState<'semana' | 'series'>('semana');
  return (
    <div>
      <PageHeader title="Agenda" description="As aulas da semana, com substituições."
        actions={<Segmented label="Vista" value={tab} onChange={setTab} options={[{ value: 'semana', label: 'Semana' }, { value: 'series', label: 'Séries semanais' }]} />} />
      {tab === 'semana' ? <WeekView /> : <SeriesView />}
    </div>
  );
}
