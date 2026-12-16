import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ArrowUpRight, CalendarCheck2, ChevronLeft, ChevronRight, CircleDollarSign, Hourglass, ListTodo, Pencil, Sparkles, Activity as ActivityIcon } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { dateShort, eur0, monthLabel, plural, relative, weekdayName } from '@/lib/format';
import { Badge, Button, Empty, ErrorBox, IconButton, Spinner, cx } from '@/components/ui';
import { RateBars, TrendChart } from '@/components/charts';
import { GoalsModal } from './Dashboard';

/**
 * Visão geral, versão 2 («Pinho»). Mesmos dados e ações da versão Lima, outra hierarquia:
 * 1. o mês num só livro de registo (quatro números em serifa, cada meta com a sua régua);
 * 2. o dia como uma linha do tempo do estúdio, das primeiras às últimas aulas, com a hora atual marcada;
 * 3. faturação e saúde do mês lado a lado; depois ocupação, tarefas e atividade.
 */

const pct0 = (n: number) => `${Math.round(n * 100)} %`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const shiftMonth = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthShort = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');
const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
}

/** Assinatura da versão 2: o progresso como uma régua de marcas, como a escala das molas do reformer. */
export function Ruler({ ratio, label, ticks = 24 }: { ratio: number; label: string; ticks?: number }) {
  const filled = Math.round(Math.max(0, Math.min(1, ratio)) * ticks);
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} className="flex h-3.5 items-end gap-[3px]">
      {Array.from({ length: ticks }, (_, i) => (
        <span key={i} className={cx('min-w-0 flex-1 rounded-[1px] transition-colors', i === ticks - 1 ? 'h-full' : 'h-2.5', i < filled ? 'bg-accent' : 'bg-line')} />
      ))}
    </div>
  );
}

function Section({ title, meta, action, children, className, flush }: { title: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx('panel flex min-w-0 flex-col', className)}>
      <header className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 className="font-display text-[19px] leading-tight text-ink">{title}</h2>
          {meta && <p className="mt-0.5 text-xs text-muted">{meta}</p>}
        </div>
        {action}
      </header>
      <div className={cx('flex-1', !flush && 'px-5 pb-5')}>{children}</div>
    </section>
  );
}

const linkCls = 'inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-accent hover:underline';

/**
 * O dia como uma régua: marcas de meia em meia hora, cada aula é um troço na cor da modalidade
 * (aulas à mesma hora ficam em pistas diferentes) e a hora atual é um traço de pinho.
 */
function DayRuler({ sessions, now, onOpen }: { sessions: Array<{ key: string; startTime: string; endTime: string; modalityId: string; cancelled: boolean; room: string }>; now: string; onOpen: (key: string) => void }) {
  const L = useLookups();
  const from = Math.min(8 * 60, ...sessions.map((s) => Math.floor(toMin(s.startTime) / 60) * 60));
  const to = Math.max(21 * 60, ...sessions.map((s) => Math.ceil(toMin(s.endTime) / 60) * 60));
  const span = to - from;
  const x = (m: number) => ((m - from) / span) * 100;
  const lanes: number[] = [];
  const placed = [...sessions].sort((a, b) => toMin(a.startTime) - toMin(b.startTime)).map((s) => {
    let lane = lanes.findIndex((end) => end <= toMin(s.startTime));
    if (lane < 0) { lane = lanes.length; lanes.push(0); }
    lanes[lane] = toMin(s.endTime);
    return { s, lane };
  });
  const laneH = 10, gap = 4;
  const top = 18;
  const height = top + Math.max(1, lanes.length) * (laneH + gap);
  const nowMin = toMin(now);
  const marks = Array.from({ length: span / 30 + 1 }, (_, i) => from + i * 30);
  return (
    <div className="px-5 pb-5 pt-6">
      <div className="relative" style={{ height }}>
        {marks.map((m) => (
          <span key={m} className={cx('absolute top-0 w-px bg-line', m % 60 === 0 ? 'h-3' : 'h-1.5')} style={{ left: `${x(m)}%` }} aria-hidden />
        ))}
        <span className="absolute inset-x-0 top-0 h-px bg-line" aria-hidden />
        {placed.map(({ s, lane }) => (
          <button key={s.key} onClick={() => onOpen(s.key)} aria-label={`${s.startTime} ${L.modName(s.modalityId)}, ${s.room}${s.cancelled ? ', cancelada' : ''}`} title={`${s.startTime}–${s.endTime} · ${L.modName(s.modalityId)} · ${s.room}`}
            className={cx('absolute rounded-[3px] transition-[filter] hover:brightness-90', s.cancelled && 'opacity-35')}
            style={{ left: `${x(toMin(s.startTime))}%`, width: `max(6px, calc(${x(toMin(s.endTime)) - x(toMin(s.startTime))}% - 2px))`, top: top + lane * (laneH + gap), height: laneH, background: L.modColor(s.modalityId) }} />
        ))}
        {nowMin >= from && nowMin <= to && (
          <span className="pointer-events-none absolute -bottom-1 top-0 w-0 border-l-2 border-accent" style={{ left: `${x(nowMin)}%` }} aria-hidden>
            <span className="num absolute -top-5 -translate-x-1/2 rounded-[4px] bg-accent px-1 text-[10.5px] font-medium leading-4 text-accent-ink">{now}</span>
          </span>
        )}
      </div>
      <div className="relative mt-2 h-4 text-[11px] text-muted" aria-hidden>
        {marks.filter((m) => m % 120 === 0).map((m) => <span key={m} className="num absolute -translate-x-1/2" style={{ left: `${x(m)}%` }}>{m / 60}h</span>)}
      </div>
    </div>
  );
}

export function DashboardV2() {
  const { isAdmin, user } = useApp();
  const L = useLookups();
  const nav = useNavigate();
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
  const d = new Date();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const live = data.todaySessions.filter((s) => !s.cancelled);
  const running = live.find((s) => s.startTime <= hm && hm < s.endTime);
  const next = running ?? live.find((s) => s.startTime > hm);
  const firstName = (user?.name ?? data.greetingName).split(' ')[0];

  const attention = [
    ...data.atRisk.map((c) => ({ key: c.id, to: `/clientes/${c.id}`, icon: <AlertTriangle className={cx('size-4', c.streak >= 3 ? 'text-danger' : 'text-warn')} aria-hidden />, text: `${c.name} tem ${c.streak} faltas seguidas`, tag: 'Contactar' })),
    ...(k.overdueCount ? [{ key: 'overdue', to: '/faturacao', icon: <CircleDollarSign className="size-4 text-warn" aria-hidden />, text: plural(k.overdueCount, 'fatura em atraso', 'faturas em atraso'), tag: 'Cobrar' }] : []),
    ...data.topWaitlist.filter((w) => w.demand >= 2).map((w) => ({
      key: w.key, to: w.openSeats ? '/vagas' : isAdmin ? '/agenda' : '/lista-de-espera', icon: <Hourglass className="size-4 text-muted" aria-hidden />,
      text: `${w.demand} pessoas querem ${L.modName(w.modalityId)}${w.weekday ? ` à ${weekdayName(w.weekday)}` : ''}${w.dayPart ? ` (${w.dayPart})` : ''}${w.openSeats ? ` · ${plural(w.openSeats, 'vaga', 'vagas')}` : ' · turmas cheias'}`,
      tag: w.openSeats ? 'Inscrever' : isAdmin ? 'Abrir turma' : 'Ver pedidos',
    })),
  ];

  const occRows = g.actual.byModality.map((m) => ({ key: m.modalityId, label: L.modName(m.modalityId), color: L.modColor(m.modalityId), rate: m.rate, detail: `${m.booked} de ${m.seats} lugares` }));
  const trend = g.history.map((h) => ({ key: h.month, label: cap(monthShort(h.month)), value: h.revenue, note: h.month === currentMonth ? 'mês em curso' : undefined }));
  const revDelta = g.previous.revenue ? (g.actual.revenue - g.previous.revenue) / g.previous.revenue : null;

  const h = g.health;
  const health = [
    { key: 'attendance', label: 'Assiduidade', to: '/presencas', rate: h.attendance.rate,
      detail: h.attendance.expected ? `${h.attendance.came} de ${plural(h.attendance.expected, 'inscrito veio', 'inscritos vieram')}` : 'Sem presenças registadas' },
    { key: 'collection', label: 'Cobrança', to: '/faturacao', rate: h.collection.rate,
      detail: h.collection.issued ? (h.collection.pending > 0 ? `${eur0(h.collection.pending)} por receber de ${eur0(h.collection.issued)}` : `${eur0(h.collection.issued)} faturados, tudo pago`) : 'Sem faturas emitidas' },
    { key: 'retention', label: 'Retenção', to: '/acompanhamento', rate: h.retention.rate,
      detail: h.retention.base ? `${h.retention.returned} dos ${h.retention.base} clientes de ${monthLabel(shiftMonth(g.month, -1)).split(' ')[0]} voltaram` : 'Sem visitas no mês anterior' },
  ];

  const goals = [
    { key: 'revenue', label: 'Faturação recebida', value: eur0(g.actual.revenue), ratio: g.targets.revenue ? g.actual.revenue / g.targets.revenue : 0, target: eur0(g.targets.revenue), to: '/faturacao' },
    { key: 'clients', label: 'Novos clientes', value: String(g.actual.newClients), ratio: g.targets.newClients ? g.actual.newClients / g.targets.newClients : 0, target: String(g.targets.newClients), to: '/clientes' },
    { key: 'occupancy', label: 'Ocupação das turmas', value: pct0(g.actual.occupancy), ratio: g.targets.occupancy ? g.actual.occupancy / g.targets.occupancy : 0, target: pct0(g.targets.occupancy), to: '/vagas' },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho: o contexto (dia e pessoa) em pequeno, o mês em grande */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-line pb-5">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">{greeting()}, {firstName} · {cap(new Date(`${data.today}T12:00:00`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <h1 className="text-[40px] leading-none text-ink sm:text-[52px]">{cap(monthLabel(g.month).split(' ')[0])}<span className="text-muted/70"> {g.month.slice(0, 4)}</span></h1>
            <span className="ml-1 inline-flex items-center gap-0.5 self-center">
              <IconButton label="Mês anterior" className="size-8" onClick={() => setMonth(shiftMonth(g.month, -1))}><ChevronLeft className="size-4" /></IconButton>
              <IconButton label="Mês seguinte" disabled={g.month >= currentMonth} className="size-8 disabled:pointer-events-none disabled:opacity-30" onClick={() => setMonth(shiftMonth(g.month, 1) >= currentMonth ? undefined : shiftMonth(g.month, 1))}><ChevronRight className="size-4" /></IconButton>
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">{g.isCurrent ? (g.daysLeft ? `Faltam ${plural(g.daysLeft, 'dia', 'dias')}` : 'Último dia do mês') : 'Mês fechado'} · {g.saved ? 'metas definidas' : 'metas sugeridas pelo Welly'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && <Button size="sm" icon={<Pencil />} onClick={() => setEditing(true)}>{g.saved ? 'Editar metas' : 'Rever metas'}</Button>}
          <Button size="sm" variant="primary" icon={<CalendarCheck2 />} onClick={() => nav('/presencas')}>Registar presenças</Button>
        </div>
      </div>

      {/* O mês: um só painel, quatro colunas. As metas têm a régua; os clientes ativos não são meta. */}
      <section aria-label="O mês em números" className="panel grid grid-cols-2 gap-px overflow-hidden !bg-line xl:grid-cols-4">
        <Link to="/clientes" className="flex min-w-0 flex-col bg-surface p-4 transition-colors hover:bg-raised/50 sm:p-5">
          <p className="text-[13px] text-muted">Clientes ativos</p>
          <p className="font-display num mt-3 truncate text-[30px] leading-none text-ink sm:text-[44px]">{k.activeClients}</p>
          <p className="mt-auto pt-4 text-xs text-muted">{k.trialClients ? `+ ${k.trialClients} em aula experimental` : 'Ninguém em aula experimental'}</p>
        </Link>
        {goals.map((x) => {
          const over = x.ratio >= 1;
          return (
            <Link key={x.key} to={x.to} className="flex min-w-0 flex-col bg-surface p-4 transition-colors hover:bg-raised/50 sm:p-5">
              <p className="flex items-baseline justify-between gap-2 text-[13px] text-muted"><span className="truncate">{x.label}</span><span className={cx('num shrink-0 whitespace-nowrap text-xs', over ? 'text-ok' : 'text-muted')}>{pct0(x.ratio)}</span></p>
              <p className="font-display num mt-3 truncate text-[30px] leading-none text-ink sm:text-[44px]">{x.value}</p>
              <div className="mt-4"><Ruler ratio={x.ratio} label={`${x.label}: ${x.value} de ${x.target}`} /></div>
              <p className="num mt-2 text-xs text-muted">meta {x.target}{over ? ' · atingida' : ''}</p>
            </Link>
          );
        })}
      </section>

      {/* O dia */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Section className="xl:col-span-2" title="Hoje no estúdio" flush
          meta={`${plural(live.length, 'aula', 'aulas')}${next ? ` · ${running ? 'a decorrer' : 'a seguir'}: ${L.modName(next.modalityId)} às ${next.startTime}` : ''}`}
          action={<Link to="/agenda" className={linkCls}>Agenda <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {data.todaySessions.length ? (
            <>
              <DayRuler sessions={data.todaySessions} now={hm} onOpen={(key) => nav(`/presencas?sessao=${encodeURIComponent(key)}`)} />
              <ul className="divide-y divide-line border-t border-line">
                {data.todaySessions.map((s) => {
                  const isNext = next?.key === s.key;
                  const past = !s.cancelled && s.endTime <= hm;
                  const status = isNext ? (running ? 'A decorrer' : 'A seguir')
                    : s.cancelled ? 'Cancelada'
                    : s.teacherId !== s.originalTeacherId ? 'Substituição'
                    : past ? (s.recorded ? 'Presenças feitas' : 'Presenças por marcar')
                    : s.booked >= s.capacity ? 'Cheia'
                    : plural(s.capacity - s.booked, 'vaga', 'vagas');
                  return (
                    <li key={s.key}>
                      <button onClick={() => nav(`/presencas?sessao=${encodeURIComponent(s.key)}`)} className="grid w-full grid-cols-[52px_1fr_auto] items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-raised/50">
                        <span className={cx('num text-sm', isNext ? 'font-medium text-accent' : past || s.cancelled ? 'text-muted' : 'text-ink')}>{s.startTime}</span>
                        <span className="min-w-0">
                          <span className={cx('block truncate text-sm', s.cancelled && 'line-through text-muted', past && !isNext ? 'text-muted' : 'text-ink')}>{L.modName(s.modalityId)}</span>
                          <span className="block truncate text-xs text-muted">{L.tchName(s.teacherId)} · {s.room}</span>
                        </span>
                        <span className="flex items-center gap-3">
                          <Badge tone={isNext ? 'accent' : s.cancelled ? 'danger' : past && !s.recorded ? 'warn' : 'neutral'} className="hidden sm:inline-flex">{status}</Badge>
                          {!s.cancelled && <span className="num w-12 text-right text-xs text-muted">{s.recorded > 0 ? `${s.present}/${s.booked}` : `${s.booked}/${s.capacity}`}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : <Empty icon={<CalendarCheck2 />} title="Dia livre">Não há aulas hoje. Aproveita para pôr as tarefas em dia.</Empty>}
        </Section>

        <Section title="Precisa de atenção" meta={attention.length ? plural(attention.length, 'assunto', 'assuntos') : undefined} flush>
          {attention.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {(allAlerts ? attention : attention.slice(0, 5)).map((a) => (
                <li key={a.key}>
                  <Link to={a.to} className="group flex items-start gap-3 px-5 py-3 text-sm transition-colors hover:bg-raised/50">
                    <span className="mt-0.5">{a.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug text-ink">{a.text}</span>
                      <span className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-medium text-accent">{a.tag}<ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
                    </span>
                  </Link>
                </li>
              ))}
              {attention.length > 5 && (
                <li><button onClick={() => setAllAlerts((v) => !v)} className="w-full px-5 py-3 text-left text-[13px] font-medium text-muted transition-colors hover:bg-raised/50 hover:text-ink">
                  {allAlerts ? 'Mostrar menos' : `Mostrar mais ${attention.length - 5}`}
                </button></li>
              )}
            </ul>
          ) : <Empty icon={<Sparkles />} title="Está tudo em ordem">Sem faltas acumuladas nem pagamentos em atraso.</Empty>}
        </Section>
      </div>

      {/* Dinheiro e saúde do mês */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Section className="xl:col-span-2" title="Faturação por mês" meta="Receita recebida nos últimos seis meses" flush
          action={<span className="flex items-center gap-4">
            {isAdmin && <Link to="/despesas" className={linkCls}>Lucro <ArrowUpRight className="size-3.5" aria-hidden /></Link>}
            <Link to="/faturacao" className={linkCls}>Faturação <ArrowUpRight className="size-3.5" aria-hidden /></Link>
          </span>}>
          <div className="px-5 pb-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="font-display num text-[36px] leading-none text-ink">{eur0(g.actual.revenue)}</p>
              {revDelta != null && (
                <p className="num text-[13px] text-muted">
                  <span className={revDelta >= 0 ? 'text-ok' : 'text-danger'}>{revDelta >= 0 ? '+' : '−'}{Math.abs(Math.round(revDelta * 100))} %</span>
                  {' '}{g.isCurrent ? 'vs. mês anterior até ao mesmo dia' : 'vs. mês anterior'}
                </p>
              )}
            </div>
            <div className="mt-4">
              <TrendChart points={trend} format={eur0} label={`Faturação recebida nos últimos seis meses: ${trend.map((t) => `${t.label} ${eur0(t.value)}`).join(', ')}`} />
            </div>
          </div>
        </Section>

        <Section title="Saúde do mês" meta={g.isCurrent ? 'Até hoje' : 'No mês inteiro'} flush>
          <ul className="divide-y divide-line border-t border-line">
            {health.map((r) => (
              <li key={r.key}>
                <Link to={r.to} className="block px-5 py-4 transition-colors hover:bg-raised/50">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm text-ink">{r.label}</p>
                    <p className="font-display num text-[26px] leading-none text-ink">{r.rate === null ? '—' : pct0(r.rate)}</p>
                  </div>
                  <div className="mt-3"><Ruler ratio={r.rate ?? 0} ticks={30} label={`${r.label}: ${r.rate === null ? 'sem dados' : pct0(r.rate)}`} /></div>
                  <p className="num mt-2 truncate text-xs text-muted">{r.detail}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Ocupação por modalidade" meta={`${g.isCurrent ? 'Aulas dadas este mês' : 'Aulas do mês'} · meta de ${pct0(g.targets.occupancy)}`}
          action={<Link to="/vagas" className={linkCls}>Vagas <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {occRows.length ? <RateBars rows={occRows} /> : <p className="text-sm text-muted">Ainda não houve aulas neste mês.</p>}
        </Section>
        <Section title="As tuas tarefas" flush action={<Link to="/tarefas" className={linkCls}>Ver todas <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {data.myTasks.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {data.myTasks.map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-5 py-3">
                  {t.source === 'manual' ? <ListTodo className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /> : <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-label="Criada por automação" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug text-ink">{t.title}</p>
                    {t.dueDate && <p className={cx('num mt-0.5 text-xs', t.dueDate < data.today ? 'text-danger' : 'text-muted')}>Prazo {dateShort(t.dueDate)}</p>}
                  </div>
                  {t.priority === 'alta' && <Badge tone="danger">Alta</Badge>}
                </li>
              ))}
            </ul>
          ) : <Empty icon={<ListTodo />} title="Nada pendente">Não tens tarefas atribuídas.</Empty>}
        </Section>
      </div>

      <Section title="Atividade recente" flush>
        <ol className="border-t border-line px-5 py-2">
          {data.activity.slice(0, 6).map((a, i, arr) => (
            <li key={a.id} className="relative flex gap-4 py-2.5">
              {i < arr.length - 1 && <span className="absolute left-[7px] top-7 h-[calc(100%-12px)] w-px bg-line" aria-hidden />}
              <span className="mt-1 grid size-[15px] shrink-0 place-items-center rounded-full border border-line bg-surface text-muted" aria-hidden>
                {a.kind === 'automacao' ? <Sparkles className="size-2.5" /> : <ActivityIcon className="size-2.5" />}
              </span>
              <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                <p className="text-sm leading-snug text-ink">{a.message}</p>
                <p className="mt-0.5 shrink-0 text-xs text-muted">{relative(a.createdAt)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {editing && <GoalsModal g={g} onClose={() => setEditing(false)} />}
    </div>
  );
}
