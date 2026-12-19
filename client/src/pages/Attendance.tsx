import { useEffect, useMemo, useState } from 'react';
import { ClientLink } from '@/components/ClientLink';
import { SummaryCards } from '@/components/SummaryCards';
import { CalendarCheck2, ClipboardList, UserCheck, UserX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, HeartPulse, Sparkles, UserPlus, X, Clock } from 'lucide-react';
import type { AttendanceStatus } from '@shared/types';
import { addDays, todayISO } from '@shared/dates';
import { parseSessionKey } from '@shared/projection';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { dateLong } from '@/lib/format';
import { Avatar, Badge, Button, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Select, Spinner, cx } from '@/components/ui';
import { SessionRow } from '@/components/SessionRow';
import { useToast } from '@/components/toast';
import { PackBadge } from '@/components/Pack';

const OPTIONS: Array<{ value: AttendanceStatus; label: string; icon: React.ReactNode; on: string }> = [
  { value: 'presente', label: 'Presente', icon: <Check className="size-3.5" />, on: 'bg-lime text-[#0E0F11] border-transparent' },
  { value: 'falta', label: 'Falta', icon: <X className="size-3.5" />, on: 'bg-danger-soft text-danger border-[rgb(var(--danger)/0.45)]' },
  { value: 'justificada', label: 'Justificada', icon: <Clock className="size-3.5" />, on: 'bg-raised text-ink border-muted/50' },
];

function DropInModal({ sessionKey, exclude, onClose }: { sessionKey: string; exclude: string[]; onClose: () => void }) {
  const clients = useOp('clients.list', {});
  const { run, pending } = useMutation();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [clientId, setClientId] = useState('');
  const options = (clients.data ?? []).filter((c) => !exclude.includes(c.id) && !c.anonymizedAt && c.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal open onClose={onClose} title="Adicionar aluno avulso" description="Fica marcado como presente nesta aula, sem inscrição fixa na série."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" disabled={!clientId} loading={pending} onClick={async () => {
        try {
          const r = await run('attendance.record', { key: sessionKey, clientId, status: 'presente' });
          toast('Presença registada.');
          r.automations.forEach((a) => toast(a, 'auto'));
          onClose();
        } catch (e) { toast((e as Error).message, 'error'); }
      }}>Registar presença</Button></>}>
      <div className="space-y-3">
        <Field label="Procurar">{(id) => <Input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome do cliente" />}</Field>
        <Field label="Cliente">{(id) => (
          <Select id={id} value={clientId} onChange={(e) => setClientId(e.target.value)} size={6} className="h-auto">
            {options.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === 'experimental' ? ' · experimental' : ''}</option>)}
          </Select>
        )}</Field>
      </div>
    </Modal>
  );
}

function Roster({ sessionKey }: { sessionKey: string }) {
  const { isAdmin } = useApp();
  const L = useLookups();
  const toast = useToast();
  const { data, error, loading, reload } = useOp('attendance.session', { key: sessionKey });
  const { run } = useMutation();
  const [busy, setBusy] = useState<string | null>(null);
  const [dropIn, setDropIn] = useState(false);
  const today = todayISO();

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Spinner />;
  if (!data) return null;
  const { session: s, roster } = data;
  const future = s.date > today;
  const locked = future || s.cancelled;

  async function mark(clientId: string, status: AttendanceStatus | null) {
    setBusy(clientId);
    try {
      const r = await run('attendance.record', { key: sessionKey, clientId, status });
      r.automations.forEach((a) => toast(a, 'auto'));
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(null); }
  }
  async function markAll() {
    const pending = roster.filter((r) => !r.attendance);
    let fired: string[] = [];
    for (const r of pending) {
      try { fired = fired.concat((await run('attendance.record', { key: sessionKey, clientId: r.clientId, status: 'presente' })).automations); }
      catch (e) { toast((e as Error).message, 'error'); break; }
    }
    toast(`${pending.length} presenças registadas.`);
    fired.forEach((a) => toast(a, 'auto'));
  }

  const counts = { presente: roster.filter((r) => r.attendance === 'presente').length, falta: roster.filter((r) => r.attendance === 'falta').length };

  return (
    <section className="panel">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/60 p-5">
        <div>
          <h2 className="text-lg font-semibold">{L.modName(s.modalityId)} · <span className="num">{s.startTime}</span></h2>
          <p className="text-sm text-muted">{L.tchName(s.teacherId)} · {s.room} · <span className="num">{roster.length}/{s.capacity}</span> na lista</p>
        </div>
        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<UserPlus className="size-3.5" />} onClick={() => setDropIn(true)}>Avulso</Button>
            <Button size="sm" variant="primary" icon={<CheckCheck className="size-3.5" />} disabled={!roster.some((r) => !r.attendance)} onClick={markAll}>Todos presentes</Button>
          </div>
        )}
      </div>
      {s.cancelled ? <p className="p-5 text-sm text-muted">Esta aula foi cancelada{s.note ? `: ${s.note}` : '.'}</p>
        : future ? <p className="p-5 text-sm text-muted">Esta aula ainda não aconteceu. Poderás registar presenças no próprio dia.</p> : null}
      {roster.length ? (
        <ul className="divide-y divide-line/50">
          {roster.map((r) => (
            <li key={r.clientId} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <Avatar name={r.name} size="sm" />
              <div className="min-w-[160px] flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <ClientLink id={r.clientId} name={r.name} />
                  {isAdmin && r.hasHealthNotes && <span title="Tem notas de saúde"><HeartPulse className="size-3.5 text-danger" aria-label="Tem notas de saúde" /></span>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-1.5">
                  {r.status === 'experimental' && <Badge tone="accent">Experimental</Badge>}
                  {r.visits === 0 && <Badge tone="accent">1.ª visita</Badge>}
                  {!r.enrolled && r.notice !== 'extra' && <Badge>Avulso</Badge>}
                  {r.pack && <PackBadge pack={r.pack} />}
                  {r.notice === 'ausencia' && <Badge tone="warn">Avisou que não vem</Badge>}
                  {r.notice === 'extra' && <Badge tone="accent">Marcou esta aula</Badge>}
                  {r.absenceStreak >= 2 && <Badge tone={r.absenceStreak >= 3 ? 'danger' : 'warn'}><AlertTriangle className="size-3" aria-hidden />{r.absenceStreak} faltas seguidas</Badge>}
                </p>
              </div>
              <div role="radiogroup" aria-label={`Presença de ${r.name}`} className="flex w-full gap-1.5 sm:w-auto">
                {OPTIONS.map((o) => {
                  const on = r.attendance === o.value;
                  return (
                    <button key={o.value} role="radio" aria-checked={on} disabled={locked || busy === r.clientId}
                      onClick={() => mark(r.clientId, on ? null : o.value)}
                      className={cx('inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium sm:h-8 sm:flex-none transition-[background-color,color,transform] active:scale-95 disabled:opacity-40',
                        on ? o.on : 'border-line text-muted hover:bg-raised hover:text-ink')}>
                      {o.icon}<span>{o.label}</span>
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty icon={<ClipboardCheck className="size-5" />} title="Ninguém inscrito">Adiciona alunos avulsos ou inscreve clientes na série.</Empty>}
      {roster.length > 0 && !locked && (
        <p className="num border-t border-line/60 px-5 py-3 text-xs text-muted">{counts.presente} presentes · {counts.falta} faltas · {roster.length - counts.presente - counts.falta} por registar</p>
      )}
      {dropIn && <DropInModal sessionKey={sessionKey} exclude={roster.map((r) => r.clientId)} onClose={() => setDropIn(false)} />}
    </section>
  );
}

export function Attendance() {
  const [params, setParams] = useSearchParams();
  const selected = params.get('sessao');
  const [date, setDate] = useState(() => (selected ? parseSessionKey(selected).date : todayISO()));
  const { data, error, loading, reload } = useOp('attendance.day', { date });
  const sessions = useMemo(() => data ?? [], [data]);

  useEffect(() => {
    if (!data) return;
    if (selected && sessions.some((s) => s.key === selected)) return;
    const pick = sessions.find((s) => !s.cancelled && s.recorded < s.booked) ?? sessions.find((s) => !s.cancelled);
    if (pick) setParams({ sessao: pick.key }, { replace: true });
  }, [data, sessions, selected, setParams]);

  return (
    <div className="flex flex-col">
      <PageHeader title="Presenças" description="Regista quem veio. O Welly trata do resto." />
      {data && (() => {
        const live = sessions.filter((s) => !s.cancelled);
        const present = live.reduce((n, s) => n + s.present, 0);
        const recorded = live.reduce((n, s) => n + s.recorded, 0);
        const booked = live.reduce((n, s) => n + s.booked, 0);
        const pending = live.filter((s) => s.recorded < s.booked).length;
        return (
          <div className="order-last mt-6 lg:order-none lg:mt-0">
          <SummaryCards items={[
            { label: 'Aulas neste dia', value: live.length, hint: date === todayISO() ? 'hoje' : dateLong(date), icon: <CalendarCheck2 />, tone: 'highlight' },
            { label: 'Presentes', value: present, hint: `de ${booked} inscritos`, icon: <UserCheck /> },
            { label: 'Faltas e justificadas', value: recorded - present, icon: <UserX /> },
            { label: 'Aulas por registar', value: pending, hint: pending ? 'falta marcar presenças' : 'tudo registado', icon: <ClipboardList />, tone: pending ? 'alert' : undefined },
          ]} />
          </div>
        );
      })()}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(300px,380px)_1fr] lg:items-start">
        <div className="space-y-4 lg:col-start-1 lg:row-start-1">
          <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
            <IconButton label="Dia anterior" className="size-8" onClick={() => { setDate(addDays(date, -1)); setParams({}); }}><ChevronLeft className="size-4" /></IconButton>
            <span className="flex-1 text-center text-sm font-medium first-letter:uppercase">{dateLong(date)}</span>
            <IconButton label="Dia seguinte" className="size-8" onClick={() => { setDate(addDays(date, 1)); setParams({}); }}><ChevronRight className="size-4" /></IconButton>
          </div>
          {date !== todayISO() && <Button size="sm" variant="ghost" onClick={() => { setDate(todayISO()); setParams({}); }}>Voltar a hoje</Button>}
          <section className="panel p-2">
            {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : sessions.length ? (
              <ul className="space-y-0.5">
                {sessions.map((s) => (
                  <li key={s.key} aria-current={s.key === selected ? 'true' : undefined}
                    className={cx('relative rounded-xl', sessions.length > 1 && s.key === selected && 'before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-full before:bg-ink before:content-[\'\']')}>
                    <SessionRow s={s} onClick={() => setParams({ sessao: s.key })}
                      trailing={!s.cancelled && s.recorded > 0 && s.recorded >= s.booked ? <Check className="size-4 text-ink" aria-label="Registada" /> : null} />
                  </li>
                ))}
              </ul>
            ) : <Empty icon={<ClipboardCheck className="size-5" />} title="Sem aulas neste dia" />}
          </section>
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">{selected ? <Roster key={selected} sessionKey={selected} /> : !loading && <div className="panel"><Empty icon={<ClipboardCheck className="size-5" />} title="Escolhe uma aula">Seleciona uma aula à esquerda para registar presenças.</Empty></div>}</div>
        <div className="lg:col-start-1 lg:row-start-2">
          <div className="flex gap-3 rounded-2xl border border-line/70 p-4 text-sm text-muted">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <p><span className="font-medium text-ink">Automações ativas.</span> Na primeira presença ou numa aula experimental é criada uma tarefa de follow-up para o dia seguinte. À 3.ª falta seguida, uma tarefa para contactar a pessoa. Faltas justificadas não contam.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
