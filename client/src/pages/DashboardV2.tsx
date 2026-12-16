import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ArrowUpRight, CalendarCheck2, ChevronLeft, ChevronRight, CircleDollarSign, Hourglass, ListTodo, Pencil, Sparkles, Activity as ActivityIcon, Check } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { dateShort, eur0, monthLabel, plural, relative, weekdayName } from '@/lib/format';
import { Badge, Button, Empty, ErrorBox, IconButton, Spinner, cx } from '@/components/ui';
import { GoalsModal } from './Dashboard';

/**
 * Visão geral, versão 2 («Cobalto»). Mesmos dados e ações da Lima, num painel denso de blocos:
 * metas como colunas (o que falta até à meta fica pontilhado), faturação num bloco tinta com o mês em lima,
 * o dia como colunas por hora, os alertas num bloco cobalto, saúde e ocupação com barras segmentadas.
 */

const C = { cobalt: '#3157E8', lime: '#D6F36A', navy: '#171D35', lilac: '#C989F2', coral: '#F07868', porcelain: '#F4F0E8' };
const pct0 = (n: number) => `${Math.round(n * 100)} %`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const shiftMonth = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthShort = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');
const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} mil` : String(Math.round(n)));
function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
}

function Card({ title, meta, action, children, className, dark }: { title?: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; dark?: boolean }) {
  return (
    <section className={cx('flex min-w-0 flex-col rounded-3xl p-5', dark ? 'text-white' : 'bg-surface', className)}>
      {title && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className={cx('text-[15px] font-semibold', dark ? 'text-white' : 'text-ink')}>{title}</h2>
            {meta && <p className={cx('mt-0.5 text-xs', dark ? 'text-white/65' : 'text-muted')}>{meta}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const linkCls = 'inline-flex shrink-0 items-center gap-1 rounded-full bg-raised px-3 py-1.5 text-[12.5px] font-semibold text-ink transition-colors hover:bg-ink hover:text-bg';

/** Barra segmentada: n segmentos, os primeiros na cor, o resto apagado. */
function Segments({ ratio, color, n = 20, label, dim = 'rgb(var(--raised))' }: { ratio: number; color: string; n?: number; label: string; dim?: string }) {
  const on = Math.round(Math.max(0, Math.min(1, ratio)) * n);
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} className="flex h-6 gap-[3px]">
      {Array.from({ length: n }, (_, i) => <span key={i} className="flex-1 rounded-[4px]" style={{ background: i < on ? color : dim }} />)}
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
    ...data.atRisk.map((c) => ({ key: c.id, to: `/clientes/${c.id}`, icon: <AlertTriangle className="size-4" aria-hidden />, text: `${c.name} tem ${c.streak} faltas seguidas`, tag: 'Contactar' })),
    ...(k.overdueCount ? [{ key: 'overdue', to: '/faturacao', icon: <CircleDollarSign className="size-4" aria-hidden />, text: plural(k.overdueCount, 'fatura em atraso', 'faturas em atraso'), tag: 'Cobrar' }] : []),
    ...data.topWaitlist.filter((w) => w.demand >= 2).map((w) => ({
      key: w.key, to: w.openSeats ? '/vagas' : isAdmin ? '/agenda' : '/lista-de-espera', icon: <Hourglass className="size-4" aria-hidden />,
      text: `${w.demand} pessoas querem ${L.modName(w.modalityId)}${w.weekday ? ` à ${weekdayName(w.weekday)}` : ''}${w.dayPart ? ` (${w.dayPart})` : ''}${w.openSeats ? ` · ${plural(w.openSeats, 'vaga', 'vagas')}` : ' · turmas cheias'}`,
      tag: w.openSeats ? 'Inscrever' : isAdmin ? 'Abrir turma' : 'Ver pedidos',
    })),
  ];
  const [lead, ...rest] = attention;

  const revDelta = g.previous.revenue ? (g.actual.revenue - g.previous.revenue) / g.previous.revenue : null;
  const hist = g.history.slice(-6);
  const histMax = Math.max(1, ...hist.map((h) => h.revenue));

  const goals = [
    { key: 'revenue', label: 'Faturação recebida', value: eur0(g.actual.revenue), ratio: g.targets.revenue ? g.actual.revenue / g.targets.revenue : 0, target: eur0(g.targets.revenue), color: C.cobalt, ink: '#fff', to: '/faturacao' },
    { key: 'clients', label: 'Novos clientes', value: String(g.actual.newClients), ratio: g.targets.newClients ? g.actual.newClients / g.targets.newClients : 0, target: String(g.targets.newClients), color: C.lilac, ink: C.navy, to: '/clientes' },
    { key: 'occupancy', label: 'Ocupação das turmas', value: pct0(g.actual.occupancy), ratio: g.targets.occupancy ? g.actual.occupancy / g.targets.occupancy : 0, target: pct0(g.targets.occupancy), color: C.coral, ink: C.navy, to: '/vagas' },
  ];

  const h = g.health;
  const health = [
    { key: 'attendance', label: 'Assiduidade', to: '/presencas', rate: h.attendance.rate, color: C.cobalt,
      detail: h.attendance.expected ? `${h.attendance.came} de ${plural(h.attendance.expected, 'inscrito veio', 'inscritos vieram')}` : 'Sem presenças registadas' },
    { key: 'collection', label: 'Cobrança', to: '/faturacao', rate: h.collection.rate, color: C.lilac,
      detail: h.collection.issued ? (h.collection.pending > 0 ? `${eur0(h.collection.pending)} por receber de ${eur0(h.collection.issued)}` : `${eur0(h.collection.issued)} faturados, tudo pago`) : 'Sem faturas emitidas' },
    { key: 'retention', label: 'Retenção', to: '/acompanhamento', rate: h.retention.rate, color: C.coral,
      detail: h.retention.base ? `${h.retention.returned} dos ${h.retention.base} clientes de ${monthLabel(shiftMonth(g.month, -1)).split(' ')[0]} voltaram` : 'Sem visitas no mês anterior' },
  ];

  const occ = g.actual.byModality;
  const occSeats = occ.reduce((a, m) => a + m.booked, 0) || 1;

  // O dia em colunas por hora: a altura é a lotação ocupada das aulas dessa hora.
  const hours = Array.from({ length: 14 }, (_, i) => 8 + i);
  const nowH = d.getHours();
  const byHour = hours.map((hr) => {
    const ss = data.todaySessions.filter((s) => !s.cancelled && Math.floor(toMin(s.startTime) / 60) === hr);
    const booked = ss.reduce((a, s) => a + s.booked, 0);
    const cap_ = ss.reduce((a, s) => a + s.capacity, 0);
    return { hr, ss, ratio: cap_ ? booked / cap_ : 0 };
  });

  return (
    <div className="space-y-3">
      {/* Cabeçalho: mês enorme, contexto e ações */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-3 pt-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[13px] font-medium text-muted">
            <span className="size-2 rounded-full bg-[#3157E8]" aria-hidden />{greeting()}, {firstName} · {cap(new Date(`${data.today}T12:00:00`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))}
          </p>
          <div className="mt-2 flex items-end gap-3">
            <h1 className="text-[64px] text-ink sm:text-[104px]">{cap(monthLabel(g.month).split(' ')[0])}</h1>
            <span className="mb-2 inline-flex items-center gap-1 sm:mb-4">
              <IconButton label="Mês anterior" className="size-9 bg-surface" onClick={() => setMonth(shiftMonth(g.month, -1))}><ChevronLeft className="size-4" /></IconButton>
              <IconButton label="Mês seguinte" disabled={g.month >= currentMonth} className="size-9 bg-surface disabled:pointer-events-none disabled:opacity-30" onClick={() => setMonth(shiftMonth(g.month, 1) >= currentMonth ? undefined : shiftMonth(g.month, 1))}><ChevronRight className="size-4" /></IconButton>
            </span>
          </div>
          <p className="mt-2 text-sm text-muted">{g.month.slice(0, 4)} · {g.isCurrent ? (g.daysLeft ? `faltam ${plural(g.daysLeft, 'dia', 'dias')}` : 'último dia do mês') : 'mês fechado'} · {g.saved ? 'metas definidas' : 'metas sugeridas pelo Welly'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && <Button size="sm" icon={<Pencil />} onClick={() => setEditing(true)}>{g.saved ? 'Editar metas' : 'Rever metas'}</Button>}
          <Button size="sm" variant="primary" icon={<CalendarCheck2 />} onClick={() => nav('/presencas')}>Registar presenças</Button>
        </div>
      </div>

      {/* Linha 1: metas em colunas + faturação */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Card className="xl:col-span-8" title="Metas do mês" meta="O pontilhado é o que falta até à meta"
          action={<span className="hidden items-center gap-3 text-xs text-muted sm:flex"><span className="flex items-center gap-1.5"><span className="dots size-2.5 rounded-[3px] bg-raised" aria-hidden />Por fazer</span></span>}>
          <div className="grid flex-1 grid-cols-3 gap-2.5 sm:gap-3">
            {goals.map((x) => {
              const fill = Math.min(1, x.ratio);
              const met = x.ratio >= 1;
              return (
                <Link key={x.key} to={x.to} className="group flex min-w-0 flex-col">
                  <p className="truncate text-xs font-medium text-muted sm:text-[13px]">{x.label}</p>
                  <p className="font-display num mt-1 truncate text-[30px] leading-none text-ink sm:text-[44px]">{x.value}</p>
                  <p className="num mt-1 truncate text-xs text-muted">meta {x.target}</p>
                  <div className="relative mt-3 h-32 overflow-hidden rounded-2xl bg-raised sm:h-52">
                    <div className="dots absolute inset-0" aria-hidden />
                    <div className="anim-grow-y absolute inset-x-0 bottom-0 flex items-start justify-between rounded-2xl p-3 transition-[filter] group-hover:brightness-95"
                      style={{ height: `${Math.max(fill, 0.08) * 100}%`, background: x.color, color: x.ink }}>
                      <span className="font-display num text-xl leading-none sm:text-2xl">{pct0(x.ratio)}</span>
                      {met && <span className="grid size-6 place-items-center rounded-full bg-[#D6F36A] text-[#171D35]" aria-label="Meta atingida"><Check className="size-3.5" /></span>}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>

        <Card dark className="bg-[#171D35] ring-1 ring-inset ring-white/5 xl:col-span-4" title="Faturação recebida" meta={g.isCurrent ? 'Este mês, até hoje' : 'No mês'}
          action={<Link to="/faturacao" aria-label="Ver faturação" className="grid size-8 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-[#D6F36A] hover:text-[#171D35]"><ArrowUpRight className="size-4" /></Link>}>
          <p className="font-display num text-[64px] leading-[0.9] text-[#D6F36A] sm:text-[76px]">{eur0(g.actual.revenue)}</p>
          {revDelta != null && (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/70">
              <span className={cx('num rounded-full px-2 py-0.5 font-semibold', revDelta >= 0 ? 'bg-[#D6F36A] text-[#171D35]' : 'bg-[#F07868] text-[#171D35]')}>{revDelta >= 0 ? '↗ +' : '↘ −'}{Math.abs(Math.round(revDelta * 100))} %</span>
              {g.isCurrent ? 'vs. mês anterior até ao mesmo dia' : 'vs. mês anterior'}
            </p>
          )}
          <div className="mt-auto pt-6">
            <div className="flex h-32 items-end gap-2" role="img" aria-label={`Faturação recebida nos últimos meses: ${hist.map((x) => `${monthShort(x.month)} ${eur0(x.revenue)}`).join(', ')}`}>
              {hist.map((x) => {
                const cur = x.month === g.month;
                return (
                  <div key={x.month} className="flex h-full flex-1 flex-col justify-end gap-1.5">
                    <span className={cx('num text-center text-[10.5px] font-semibold', cur ? 'text-[#D6F36A]' : 'text-white/55')}>{compact(x.revenue)}</span>
                    <span className="block rounded-[8px]" style={{ height: `${Math.max(4, (x.revenue / histMax) * 100)}%`, background: cur ? C.lime : 'rgb(255 255 255 / 0.14)' }} />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              {hist.map((x) => <span key={x.month} className={cx('flex-1 text-center text-[11px] font-medium', x.month === g.month ? 'text-white' : 'text-white/55')}>{cap(monthShort(x.month))}</span>)}
            </div>
            {isAdmin && <Link to="/despesas" className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-semibold text-white/80 hover:text-white">Ver lucro <ArrowRight className="size-3.5" aria-hidden /></Link>}
          </div>
        </Card>
      </div>

      {/* Linha 2: clientes ativos, o dia, alertas */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
        <Link to="/clientes" className="flex min-w-0 flex-col rounded-3xl p-5 text-[#171D35] transition-transform hover:-translate-y-0.5 xl:col-span-3" style={{ background: C.lilac }}>
          <p className="text-[15px] font-semibold">Clientes ativos</p>
          <p className="font-display num mt-auto pt-8 text-[96px] leading-[0.85]">{k.activeClients}</p>
          <p className="mt-3 flex items-center justify-between gap-2 text-[13px] font-medium">
            {k.trialClients ? `+ ${k.trialClients} em aula experimental` : 'Ninguém em aula experimental'}
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#171D35] text-[#C989F2]"><ArrowUpRight className="size-4" aria-hidden /></span>
          </p>
        </Link>

        <Card className="xl:col-span-5" title="Hoje no estúdio"
          meta={`${plural(live.length, 'aula', 'aulas')}${next ? ` · ${running ? 'a decorrer' : 'a seguir'} ${L.modName(next.modalityId)} às ${next.startTime}` : ''}`}
          action={<Link to="/agenda" className={linkCls}>Agenda <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          <div className="flex h-24 items-end gap-1" aria-hidden>
            {byHour.map((x) => {
              const isNow = x.hr === nowH;
              return (
                <div key={x.hr} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div className="relative w-full flex-1 overflow-hidden rounded-[8px] bg-raised">
                    {x.ss.length > 0 && <span className="absolute inset-x-0 bottom-0 rounded-[8px]" style={{ height: `${Math.max(18, x.ratio * 100)}%`, background: L.modColor(x.ss[0].modalityId) }} />}
                    {isNow && <span className="absolute inset-0 rounded-[8px] ring-2 ring-inset ring-ink" />}
                  </div>
                  <span className={cx('num text-[10.5px]', isNow ? 'font-bold text-ink' : 'text-muted')}>{x.hr}</span>
                </div>
              );
            })}
          </div>
          {data.todaySessions.length ? (
            <ul className="mt-4 space-y-1.5">
              {data.todaySessions.map((s) => {
                const isNext = next?.key === s.key;
                const past = !s.cancelled && s.endTime <= hm;
                const status = isNext ? (running ? 'A decorrer' : 'A seguir') : s.cancelled ? 'Cancelada' : s.teacherId !== s.originalTeacherId ? 'Substituição'
                  : past ? (s.recorded ? 'Presenças feitas' : 'Presenças por marcar') : s.booked >= s.capacity ? 'Cheia' : plural(s.capacity - s.booked, 'vaga', 'vagas');
                return (
                  <li key={s.key}>
                    <button onClick={() => nav(`/presencas?sessao=${encodeURIComponent(s.key)}`)}
                      className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors', isNext ? 'bg-ink text-bg' : 'bg-raised/60 hover:bg-raised')}>
                      <span className="font-display num w-12 text-xl leading-none">{s.startTime}</span>
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: L.modColor(s.modalityId) }} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={cx('block truncate text-sm font-semibold', s.cancelled && 'line-through')}>{L.modName(s.modalityId)}</span>
                        <span className={cx('block truncate text-xs', isNext ? 'text-bg/70' : 'text-muted')}>{L.tchName(s.teacherId)} · {s.room}</span>
                      </span>
                      <span className={cx('hidden rounded-full px-2 py-0.5 text-[11.5px] font-semibold sm:inline', isNext ? 'bg-[#D6F36A] text-[#171D35]' : past && !s.recorded ? 'bg-[#F07868]/25 text-ink' : 'bg-surface text-ink/75')}>{status}</span>
                      {!s.cancelled && <span className={cx('num w-10 text-right text-xs font-semibold', isNext ? 'text-bg' : 'text-muted')}>{s.recorded > 0 ? `${s.present}/${s.booked}` : `${s.booked}/${s.capacity}`}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <Empty icon={<CalendarCheck2 />} title="Dia livre">Não há aulas hoje. Aproveita para pôr as tarefas em dia.</Empty>}
        </Card>

        <section className="flex min-w-0 flex-col rounded-3xl p-5 text-white md:col-span-2 xl:col-span-4" style={{ background: C.cobalt }}>
          <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[12px] font-semibold"><AlertTriangle className="size-3.5 text-[#D6F36A]" aria-hidden />Precisa de atenção</p>
          {lead ? (
            <>
              <p className="font-display num mt-5 text-[72px] leading-[0.85] text-[#D6F36A]">{attention.length}</p>
              <p className="mt-1 text-sm text-white/80">{attention.length === 1 ? 'assunto para resolver' : 'assuntos para resolver'}</p>
              <p className="mt-4 text-[15px] font-semibold leading-snug">{lead.text}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={lead.to} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D6F36A] px-4 text-[13px] font-semibold text-[#171D35] transition-colors hover:bg-white">{lead.tag}<ArrowRight className="size-3.5" aria-hidden /></Link>
                {rest.length > 0 && <button onClick={() => setAllAlerts((v) => !v)} className="inline-flex h-9 items-center rounded-full px-4 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/40 transition-colors hover:bg-white/10">{allAlerts ? 'Esconder' : `Ver mais ${rest.length}`}</button>}
              </div>
              {allAlerts && (
                <ul className="mt-4 space-y-1">
                  {rest.map((a) => (
                    <li key={a.key}>
                      <Link to={a.to} className="flex items-start gap-2.5 rounded-xl px-2 py-2 text-[13px] transition-colors hover:bg-white/10">
                        <span className="mt-0.5 text-[#D6F36A]">{a.icon}</span>
                        <span className="min-w-0 flex-1 leading-snug">{a.text}</span>
                        <span className="shrink-0 font-semibold text-[#D6F36A]">{a.tag}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <p className="font-display mt-5 text-[44px] leading-[0.9] text-[#D6F36A]">Tudo em ordem</p>
              <p className="mt-2 text-sm text-white/80">Sem faltas acumuladas nem pagamentos em atraso.</p>
            </>
          )}
        </section>
      </div>

      {/* Linha 3: saúde e ocupação */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Card className="xl:col-span-5" title="Saúde do mês" meta={g.isCurrent ? 'Até hoje' : 'No mês inteiro'}>
          <ul className="space-y-5">
            {health.map((r) => (
              <li key={r.key}>
                <Link to={r.to} className="group block">
                  <div className="mb-2 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink group-hover:underline">{r.label}</p>
                      <p className="num truncate text-xs text-muted">{r.detail}</p>
                    </div>
                    <p className="font-display num text-[36px] leading-none text-ink">{r.rate === null ? '—' : pct0(r.rate)}</p>
                  </div>
                  <Segments ratio={r.rate ?? 0} color={r.color} label={`${r.label}: ${r.rate === null ? 'sem dados' : pct0(r.rate)}`} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="xl:col-span-7" title="Ocupação por modalidade" meta={`${g.isCurrent ? 'Aulas dadas este mês' : 'Aulas do mês'} · meta de ${pct0(g.targets.occupancy)}`}
          action={<Link to="/vagas" className={linkCls}>Vagas <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {occ.length ? (
            <>
              <p className="text-xs font-medium text-muted">Lugares ocupados, por modalidade</p>
              <div className="mt-2 flex h-11 gap-1" aria-hidden>
                {occ.map((m) => <span key={m.modalityId} className="rounded-[10px]" style={{ flex: `${m.booked} 1 0`, background: L.modColor(m.modalityId) }} />)}
              </div>
              <ul className="mt-4 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {occ.map((m) => (
                  <li key={m.modalityId} className="flex items-center gap-2.5 border-b border-line py-2.5 text-sm">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: L.modColor(m.modalityId) }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-ink">{L.modName(m.modalityId)}</span>
                    <span className="num text-xs text-muted">{m.booked}/{m.seats}</span>
                    <span className={cx('num w-12 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold', m.rate >= g.targets.occupancy ? 'bg-[#D6F36A] text-[#171D35]' : 'bg-raised text-ink')}>{pct0(m.rate)}</span>
                  </li>
                ))}
              </ul>
              <p className="sr-only">{occ.map((m) => `${L.modName(m.modalityId)} ${pct0(m.rate)}, ${Math.round((m.booked / occSeats) * 100)} % dos lugares ocupados`).join('; ')}</p>
            </>
          ) : <p className="text-sm text-muted">Ainda não houve aulas neste mês.</p>}
        </Card>
      </div>

      {/* Linha 4: tarefas e atividade */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <Card className="xl:col-span-5" title="As tuas tarefas" meta={data.myTasks.length ? plural(data.myTasks.length, 'por fazer', 'por fazer') : undefined}
          action={<Link to="/tarefas" className={linkCls}>Ver todas <ArrowRight className="size-3.5" aria-hidden /></Link>}>
          {data.myTasks.length ? (
            <ul className="space-y-1.5">
              {data.myTasks.map((t) => (
                <li key={t.id} className="flex items-start gap-3 rounded-2xl bg-raised/60 px-3 py-2.5">
                  {t.source === 'manual' ? <ListTodo className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /> : <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-label="Criada por automação" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug text-ink">{t.title}</p>
                    {t.dueDate && <p className={cx('num mt-0.5 text-xs', t.dueDate < data.today ? 'text-danger' : 'text-muted')}>Prazo {dateShort(t.dueDate)}</p>}
                  </div>
                  {t.priority === 'alta' && <Badge tone="danger">Alta</Badge>}
                </li>
              ))}
            </ul>
          ) : <Empty icon={<ListTodo />} title="Nada pendente">Não tens tarefas atribuídas.</Empty>}
        </Card>
        <Card className="xl:col-span-7" title="Atividade recente">
          <ol>
            {data.activity.slice(0, 6).map((a, i, arr) => (
              <li key={a.id} className="relative flex gap-3 pb-3">
                {i < arr.length - 1 && <span className="absolute left-[11px] top-7 h-[calc(100%-20px)] w-0.5 rounded-full bg-raised" aria-hidden />}
                <span className={cx('grid size-6 shrink-0 place-items-center rounded-full', a.kind === 'automacao' ? 'bg-[#D6F36A] text-[#171D35]' : 'bg-raised text-ink')} aria-hidden>
                  {a.kind === 'automacao' ? <Sparkles className="size-3" /> : <ActivityIcon className="size-3" />}
                </span>
                <div className="min-w-0 flex-1 pt-0.5 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                  <p className="text-sm leading-snug text-ink">{a.message}</p>
                  <p className="mt-0.5 shrink-0 text-xs text-muted">{relative(a.createdAt)}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {editing && <GoalsModal g={g} onClose={() => setEditing(false)} />}
    </div>
  );
}
