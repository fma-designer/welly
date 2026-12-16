import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck2, CalendarDays, ChevronLeft, ChevronRight, ListTodo, Pencil, Sparkles } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { dateShort, eur0, monthLabel, plural, relative, weekdayName } from '@/lib/format';
import { Badge, Button, Empty, ErrorBox, IconButton, Spinner, cx } from '@/components/ui';
import { GoalBar, RateBars, TrendChart } from '@/components/charts';
import { GoalsModal } from './Dashboard';

/**
 * Visão geral, versão 3 («Mola»). Os mesmos dados e ações da Lima e da Sálvia, arrumados para quem trabalha:
 * 1. o dia como uma linha do tempo, com uma faixa por sala, cada aula no seu lugar e o agora a bordeaux.
 *    É a única peça de destaque da página: o que um estúdio tem de mais seu é o horário;
 * 2. o que precisa de atenção, em linhas com a ação ao lado, e o mês contra as metas em três linhas;
 * 3. faturação, ocupação, tarefas e atividade, em painéis brancos com um fio de contorno.
 */

const pct0 = (n: number) => `${Math.round(n * 100)} %`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const shiftMonth = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthShort = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');

function Panel({ title, meta, action, children, className }: { title: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('panel flex min-w-0 flex-col p-5', className)}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          {meta && <p className="mt-0.5 text-[13px] text-muted">{meta}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

const linkCls = 'inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[13px] font-medium text-muted transition-colors hover:bg-raised hover:text-ink';

/** Agora, em minutos desde a meia-noite; acerta-se a cada minuto. */
function useNowMinutes() {
  const [now, setNow] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });
  useEffect(() => {
    const id = window.setInterval(() => { const d = new Date(); setNow(d.getHours() * 60 + d.getMinutes()); }, 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

type Session = { key: string; startTime: string; endTime: string; modalityId: string; teacherId: string; originalTeacherId: string; room: string; booked: number; capacity: number; cancelled: boolean; recorded: number; present: number };

/** A linha do tempo do dia: horas em cima, uma faixa por sala, cada aula ocupa o seu intervalo. */
function DayRail({ sessions, now }: { sessions: Session[]; now: number }) {
  const L = useLookups();
  const nav = useNavigate();
  const starts = sessions.map((s) => toMin(s.startTime));
  const ends = sessions.map((s) => toMin(s.endTime));
  // Da primeira aula (ou de agora) menos uma hora até à última mais uma, com pelo menos seis horas.
  let from = Math.max(6 * 60, Math.floor(Math.min(now, ...starts) / 60) * 60 - 60);
  let to = Math.min(24 * 60, Math.ceil(Math.max(now, ...ends) / 60) * 60 + 60);
  if (to - from < 6 * 60) to = Math.min(24 * 60, from + 6 * 60);
  if (to - from < 6 * 60) from = to - 6 * 60;
  const span = to - from;
  const hours = Array.from({ length: span / 60 + 1 }, (_, i) => from + i * 60);
  const rooms = [...new Set(sessions.map((s) => s.room))].sort();
  const x = (m: number) => `${((m - from) / span) * 100}%`;
  const showNow = now >= from && now <= to;

  // Cada hora tem 150 px: com muitas aulas a faixa desliza na horizontal e abre já com o agora à vista.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const px = 112 + ((Math.min(Math.max(now, from), to) - from) / span) * (el.scrollWidth - 112);
    el.scrollLeft = Math.max(0, px - el.clientWidth / 3);
  }, [from, span, to]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={scroller} className="-mx-5 overflow-x-auto px-5 pb-1">
      <div className="relative" style={{ minWidth: 112 + (span / 60) * 150 }}>
        {/* Escala das horas */}
        <div className="relative ml-[112px] h-6 text-[12px] text-muted">
          {hours.map((h, i) => (
            <span key={h} className={cx('num absolute top-0 -translate-x-1/2 transition-opacity', i === 0 && 'translate-x-0', i === hours.length - 1 && '-translate-x-full', showNow && Math.abs(h - now) < 28 && 'opacity-0')} style={{ left: x(h) }}>
              {String(h / 60).padStart(2, '0')}h
            </span>
          ))}
        </div>
        <div className="relative">
          {/* Linhas das horas e o agora, por trás das faixas */}
          <div className="pointer-events-none absolute inset-y-0 left-[112px] right-0" aria-hidden>
            {hours.map((h) => <span key={h} className="absolute inset-y-0 w-px bg-line" style={{ left: x(h) }} />)}
            {showNow && (
              <span className="absolute -top-6 bottom-0 z-10 w-0.5 -translate-x-1/2 bg-accent" style={{ left: x(now) }}>
                <span className="num absolute -top-0.5 left-1/2 -translate-x-1/2 rounded bg-accent px-1.5 py-px text-[11px] font-medium text-accent-ink">
                  {String(Math.floor(now / 60)).padStart(2, '0')}:{String(now % 60).padStart(2, '0')}
                </span>
              </span>
            )}
          </div>
          <ul>
            {rooms.map((room) => (
              <li key={room} className="flex items-stretch border-t border-line first:border-t-0">
                <span className="sticky left-0 z-20 w-[112px] shrink-0 bg-surface py-3 pr-3 text-[13px] font-medium text-ink">{room}</span>
                <div className="relative h-[76px] flex-1">
                  {sessions.filter((s) => s.room === room).map((s) => {
                    const a = toMin(s.startTime), b = toMin(s.endTime);
                    const past = b <= now, live = a <= now && now < b;
                    const full = s.booked >= s.capacity;
                    const color = L.modColor(s.modalityId);
                    const status = s.cancelled ? 'cancelada' : past ? (s.recorded ? `${s.present} de ${s.booked} vieram` : 'presenças por marcar') : full ? 'cheia' : plural(s.capacity - s.booked, 'vaga', 'vagas');
                    return (
                      <button key={s.key} onClick={() => nav(`/presencas?sessao=${encodeURIComponent(s.key)}`)}
                        title={`${L.modName(s.modalityId)}, ${s.startTime} às ${s.endTime}, ${L.tchName(s.teacherId)}: ${status}`}
                        className={cx('group absolute inset-y-1.5 flex min-w-0 flex-col justify-between overflow-hidden rounded-lg border px-2.5 py-1.5 text-left transition-[transform,box-shadow] duration-150 [transition-timing-function:var(--ease-out)] hover:-translate-y-px hover:shadow-[0_6px_16px_-8px_rgb(16_20_28/0.35)] active:translate-y-0',
                          s.cancelled ? 'border-dashed border-line bg-bg text-muted' : live ? 'border-accent bg-surface ring-1 ring-accent' : 'border-line bg-surface', past && !live && !s.cancelled && 'opacity-70')}
                        style={{ left: x(a), width: `calc(${((b - a) / span) * 100}% - 4px)` }}>
                        <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-ink">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
                          <span className={cx('truncate', s.cancelled && 'line-through')}>{L.modName(s.modalityId)}</span>
                        </span>
                        <span className="flex min-w-0 items-center justify-between gap-2 text-[12px] text-muted">
                          <span className="num truncate">{s.startTime}, {L.tchName(s.teacherId).split(' ')[0]}</span>
                          {!s.cancelled && (
                            <span className="flex shrink-0 gap-[2px]" aria-label={`${s.booked} de ${s.capacity} lugares ocupados`}>
                              {Array.from({ length: Math.min(s.capacity, 14) }, (_, i) => (
                                <span key={i} className={cx('h-2.5 w-[3px] rounded-full', i < s.booked ? 'bg-ink/70' : 'bg-line')} />
                              ))}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function DashboardV3() {
  const { isAdmin, user } = useApp();
  const L = useLookups();
  const nav = useNavigate();
  const now = useNowMinutes();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [allAlerts, setAllAlerts] = useState(false);
  const ov = useOp('dashboard.overview');
  const gq = useOp('goals.month', month ? { month } : {});
  const data = ov.data;
  const g = gq.data;
  if (ov.error || gq.error) return <ErrorBox message={(ov.error || gq.error)!} onRetry={() => { ov.reload(); gq.reload(); }} />;
  if (!data || !g) return <Spinner />;

  const k = data.kpis;
  const currentMonth = data.today.slice(0, 7);
  const live = data.todaySessions.filter((s) => !s.cancelled);
  const hm = `${String(Math.floor(now / 60)).padStart(2, '0')}:${String(now % 60).padStart(2, '0')}`;
  const running = live.find((s) => s.startTime <= hm && hm < s.endTime);
  const next = running ?? live.find((s) => s.startTime > hm);
  const toMark = live.filter((s) => s.endTime <= hm && !s.recorded).length;
  const firstName = (user?.name ?? data.greetingName).split(' ')[0];
  const seats = live.reduce((n, s) => n + s.capacity, 0);
  const booked = live.reduce((n, s) => n + s.booked, 0);

  const attention = [
    ...data.atRisk.map((c) => ({ key: c.id, to: `/clientes/${c.id}`, kind: 'Faltas', text: `${c.name} faltou às últimas ${c.streak} aulas`, tag: 'Contactar' })),
    ...(k.overdueCount ? [{ key: 'overdue', to: '/faturacao', kind: 'Pagamentos', text: `${plural(k.overdueCount, 'fatura em atraso', 'faturas em atraso')}`, tag: 'Cobrar' }] : []),
    ...data.topWaitlist.filter((w) => w.demand >= 2).map((w) => ({
      key: w.key, to: w.openSeats ? '/vagas' : isAdmin ? '/agenda' : '/lista-de-espera', kind: 'Lista de espera',
      text: `${w.demand} pessoas querem ${L.modName(w.modalityId)}${w.weekday ? ` à ${weekdayName(w.weekday)}` : ''}${w.dayPart ? ` (${w.dayPart})` : ''}${w.openSeats ? `, há ${plural(w.openSeats, 'vaga', 'vagas')}` : ', turmas cheias'}`,
      tag: w.openSeats ? 'Inscrever' : isAdmin ? 'Abrir turma' : 'Ver pedidos',
    })),
  ];
  const shownAlerts = allAlerts ? attention : attention.slice(0, 5);

  const revDelta = g.previous.revenue ? (g.actual.revenue - g.previous.revenue) / g.previous.revenue : null;
  const trend = g.history.map((h) => ({ key: h.month, label: cap(monthShort(h.month)), value: h.revenue, note: h.month === currentMonth ? 'mês em curso' : undefined }));
  const goals = [
    { key: 'rev', label: 'Faturação recebida', to: '/faturacao', value: g.actual.revenue, target: g.targets.revenue, shown: eur0(g.actual.revenue), of: eur0(g.targets.revenue) },
    { key: 'new', label: 'Novos clientes', to: '/clientes', value: g.actual.newClients, target: g.targets.newClients, shown: String(g.actual.newClients), of: String(g.targets.newClients) },
    { key: 'occ', label: 'Ocupação das turmas', to: '/vagas', value: g.actual.occupancy, target: g.targets.occupancy, shown: pct0(g.actual.occupancy), of: pct0(g.targets.occupancy) },
  ];
  const occRows = g.actual.byModality.map((m) => ({ key: m.modalityId, label: L.modName(m.modalityId), color: L.modColor(m.modalityId), rate: m.rate, detail: `${m.booked} de ${m.seats} lugares` }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">{cap(new Date(`${data.today}T12:00:00`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
          <h1 className="mt-0.5 text-ink">Olá, {firstName}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<CalendarDays />} onClick={() => nav('/agenda')}>Agenda</Button>
          <Button size="sm" variant="primary" icon={<CalendarCheck2 />} onClick={() => nav(next ? `/presencas?sessao=${encodeURIComponent(next.key)}` : '/presencas')}>Registar presenças</Button>
        </div>
      </div>

      {/* O dia */}
      <Panel title={live.length ? `Hoje: ${plural(live.length, 'aula', 'aulas')}, ${booked} de ${seats} lugares ocupados` : 'Hoje não há aulas'}
        meta={next ? `${running ? 'A decorrer' : 'A seguir'}: ${L.modName(next.modalityId)} às ${next.startTime}, com ${L.tchName(next.teacherId)}${toMark ? `. ${plural(toMark, 'aula tem', 'aulas têm')} presenças por marcar.` : '.'}` : toMark ? `${plural(toMark, 'aula tem', 'aulas têm')} presenças por marcar.` : 'Não há mais aulas hoje.'}
        action={<Link to="/agenda" className={linkCls}>Agenda da semana <ArrowUpRight className="size-3.5" aria-hidden /></Link>}>
        {data.todaySessions.length ? <DayRail sessions={data.todaySessions} now={now} />
          : <Empty icon={<CalendarCheck2 />} title="Dia livre">Não há aulas marcadas para hoje.</Empty>}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div id="atencao">
          <Panel className="h-full" title="Precisa de atenção" meta={attention.length ? `${plural(attention.length, 'assunto', 'assuntos')} para resolver hoje` : 'Sem faltas acumuladas nem pagamentos em atraso'}>
            {attention.length > 0 && (
              <>
                <ul className="-mx-2">
                  {shownAlerts.map((a) => (
                    <li key={a.key} className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-raised/60">
                      <span className="hidden w-28 shrink-0 text-[12.5px] text-muted sm:block">{a.kind}</span>
                      <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{a.text}</span>
                      <Link to={a.to} className="inline-flex h-7 shrink-0 items-center rounded-md border border-line bg-surface px-2.5 text-[12.5px] font-medium text-ink transition-colors hover:border-ink/30">{a.tag}</Link>
                    </li>
                  ))}
                </ul>
                {attention.length > 5 && (
                  <button onClick={() => setAllAlerts((v) => !v)} className="mt-2 self-start text-[13px] font-medium text-accent hover:underline">
                    {allAlerts ? 'Mostrar menos' : `Mostrar mais ${attention.length - 5}`}
                  </button>
                )}
              </>
            )}
          </Panel>
        </div>

        <Panel title={cap(monthLabel(g.month))}
          meta={g.isCurrent ? (g.daysLeft ? `Faltam ${plural(g.daysLeft, 'dia', 'dias')}` : 'Último dia do mês') : 'Mês fechado'}
          action={
            <span className="flex items-center gap-0.5">
              <IconButton label="Mês anterior" className="size-7" onClick={() => setMonth(shiftMonth(g.month, -1))}><ChevronLeft className="size-4" /></IconButton>
              <IconButton label="Mês seguinte" disabled={g.month >= currentMonth} className="size-7 disabled:pointer-events-none disabled:opacity-30" onClick={() => setMonth(shiftMonth(g.month, 1) >= currentMonth ? undefined : shiftMonth(g.month, 1))}><ChevronRight className="size-4" /></IconButton>
              {isAdmin && <IconButton label={g.saved ? 'Editar metas' : 'Rever metas'} className="size-7" onClick={() => setEditing(true)}><Pencil className="size-3.5" /></IconButton>}
            </span>
          }>
          <ul className="space-y-4">
            {goals.map((m) => (
              <li key={m.key}>
                <Link to={m.to} className="group block">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-[13.5px] text-muted group-hover:text-ink">{m.label}</span>
                    <span className="num text-[13px] text-muted"><span className="text-[19px] font-semibold tracking-[-0.01em] text-ink">{m.shown}</span> de {m.of}</span>
                  </span>
                  <span className="mt-2 block"><GoalBar value={m.value} target={m.target} label={`${m.label}: ${m.shown} de ${m.of}`} /></span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-auto pt-4 text-[12.5px] text-muted">{g.saved ? 'Metas definidas para este mês.' : 'Metas sugeridas a partir dos últimos meses.'} {k.activeClients} clientes ativos{k.trialClients ? `, ${k.trialClients} em aula experimental` : ''}.</p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Panel title="Faturação por mês" meta="Receita recebida nos últimos seis meses"
          action={<span className="flex">{isAdmin && <Link to="/despesas" className={linkCls}>Lucro</Link>}<Link to="/faturacao" className={linkCls}>Faturação <ArrowUpRight className="size-3.5" aria-hidden /></Link></span>}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="num text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink">{eur0(g.actual.revenue)}</p>
            {revDelta != null && (
              <p className="num text-[13px] text-muted">
                <span className={cx('font-medium', revDelta >= 0 ? 'text-ok' : 'text-danger')}>{revDelta >= 0 ? '+' : '−'}{Math.abs(Math.round(revDelta * 100))} %</span>{' '}
                {g.isCurrent ? 'face ao mês anterior até ao mesmo dia' : 'face ao mês anterior'}
              </p>
            )}
          </div>
          <div className="mt-4"><TrendChart points={trend} format={eur0} label={`Faturação recebida nos últimos seis meses: ${trend.map((t) => `${t.label} ${eur0(t.value)}`).join(', ')}`} /></div>
        </Panel>
        <Panel title="Ocupação por modalidade" meta={`Meta de ${pct0(g.targets.occupancy)}`} action={<Link to="/vagas" className={linkCls}>Vagas <ArrowUpRight className="size-3.5" aria-hidden /></Link>}>
          {occRows.length ? <RateBars rows={occRows} /> : <p className="text-sm text-muted">Ainda não houve aulas neste mês.</p>}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="As tuas tarefas" action={<Link to="/tarefas" className={linkCls}>Ver todas <ArrowUpRight className="size-3.5" aria-hidden /></Link>}>
          {data.myTasks.length ? (
            <ul className="-mx-2">
              {data.myTasks.map((t) => (
                <li key={t.id} className="flex items-start gap-3 rounded-lg px-2 py-2">
                  <span className="mt-0.5 text-muted [&>svg]:size-4" aria-hidden>{t.source === 'manual' ? <ListTodo /> : <Sparkles aria-label="Criada por automação" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] leading-snug text-ink">{t.title}</p>
                    {t.dueDate && <p className={cx('num mt-0.5 text-[12.5px]', t.dueDate < data.today ? 'text-danger' : 'text-muted')}>Prazo {dateShort(t.dueDate)}</p>}
                  </div>
                  {t.priority === 'alta' && <Badge tone="danger">Alta</Badge>}
                </li>
              ))}
            </ul>
          ) : <Empty icon={<ListTodo />} title="Nada pendente">Não tens tarefas atribuídas.</Empty>}
        </Panel>
        <Panel title="Atividade recente">
          <ul className="space-y-2.5">
            {data.activity.slice(0, 6).map((a) => (
              <li key={a.id} className="flex items-baseline gap-3">
                <span className="num w-20 shrink-0 text-[12.5px] text-muted">{relative(a.createdAt)}</span>
                <p className="min-w-0 flex-1 text-[14px] leading-snug text-ink">{a.message}{a.kind === 'automacao' && <span className="text-muted"> (automação)</span>}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {editing && <GoalsModal g={g} onClose={() => setEditing(false)} />}
    </div>
  );
}
