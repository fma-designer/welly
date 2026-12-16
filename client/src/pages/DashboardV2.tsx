import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, CalendarCheck2, ChevronLeft, ChevronRight, Euro, ListTodo, Pencil, Sparkles, UserPlus } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { dateShort, eur0, monthLabel, plural, relative, weekdayName } from '@/lib/format';
import { Badge, Empty, ErrorBox, Spinner, cx } from '@/components/ui';
import { LoopVideo } from '@/components/LoopVideo';
import leavesVideo from '@/assets/v2/folhas.mp4';
import leavesPoster from '@/assets/v2/folhas-poster.jpg';
import stretchImg from '@/assets/v2/mulher-alongamento.webp';
import { RateBars, TrendChart } from '@/components/charts';
import { GoalsModal } from './Dashboard';

/**
 * Visão geral, versão 2 («Sálvia», a partir do design Halora do MotionSites). Mesmos dados e ações da Lima:
 * 1. a abertura do Halora: a parede de sálvia com as sombras das folhas em vídeo e uma mulher a alongar (foto do Unsplash, sem fundo), a saudação em duas linhas que sobem
 *    da sua máscara, a frase do mês, as ações e três cartões de vidro (faturação, novos clientes, ocupação);
 * 2. o dia num cartão sálvia e os alertas num cartão verde-floresta, cada um com a sua ação;
 * 3. faturação, saúde do mês em anéis, ocupação, tarefas e atividade, em cartões de vidro com um fio de contorno.
 */

const pct0 = (n: number) => `${Math.round(n * 100)} %`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const shiftMonth = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthShort = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');
function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
}

const PERI = 'rgb(var(--periwinkle))';
const TOMATO = 'rgb(var(--tomato))';

function Card({ title, meta, action, children, className, tone = 'white' }: { title?: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; tone?: 'white' | 'oat' | 'ink' }) {
  return (
    <section className={cx('flex min-w-0 flex-col rounded-[24px] p-6 sm:p-7', tone === 'white' ? 'border border-line bg-surface/70' : tone === 'oat' ? 'bg-[rgb(var(--sand))]' : 'bg-[#1E3227] text-[#E4E8D8] dark:bg-[#0E1611]', className)}>
      {title && (
        <header className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className={cx('font-display text-[26px] leading-tight', tone === 'ink' ? 'text-[#E4E8D8]' : 'text-ink')}>{title}</h2>
            {meta && <p className={cx('mt-1 text-sm', tone === 'ink' ? 'text-[#E4E8D8]/65' : 'text-muted')}>{meta}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const linkCls = 'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ink/25 px-3.5 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-ink';

/** Anel de progresso, para a saúde do mês. */
function Ring({ value, color, size = 112 }: { value: number | null; color: string; size?: number }) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value ?? 0));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--raised))" strokeWidth="10" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} className="transition-[stroke-dasharray] duration-700" />
    </svg>
  );
}

/** A fotografia (Unsplash, Alireza Skndari) recortada sem fundo, sobre a parede de sálvia: um círculo de vidro
 *  atrás, como no Halora, uma sombra suave no chão e uma respiração lenta. */
function StretchFigure({ className }: { className?: string }) {
  return (
    <div className={cx('pointer-events-none absolute bottom-0 top-[6%]', className)} aria-hidden>
      <div className="v2-settle absolute left-1/2 top-[4%] aspect-square h-[82%] -translate-x-1/2 rounded-full border border-white/60 bg-white/[0.07] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)]" style={{ '--d': '300ms' } as CSSProperties} />
      <div className="absolute bottom-[4%] left-1/2 h-8 w-[78%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(30_50_39/0.28),transparent)]" />
      <div className="v2-settle absolute inset-x-0 bottom-[6%] top-0 flex items-end justify-center" style={{ '--d': '450ms' } as CSSProperties}>
        <img src={stretchImg} alt="" className="v2-breathe max-h-full max-w-full object-contain object-bottom" />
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
  const monthName = monthLabel(g.month).split(' ')[0];

  const attention = [
    ...data.atRisk.map((c) => ({ key: c.id, to: `/clientes/${c.id}`, kind: 'Faltas', text: `${c.name} tem ${c.streak} faltas seguidas.`, tag: 'Contactar' })),
    ...(k.overdueCount ? [{ key: 'overdue', to: '/faturacao', kind: 'Pagamentos', text: `Há ${plural(k.overdueCount, 'fatura em atraso', 'faturas em atraso')}.`, tag: 'Cobrar' }] : []),
    ...data.topWaitlist.filter((w) => w.demand >= 2).map((w) => ({
      key: w.key, to: w.openSeats ? '/vagas' : isAdmin ? '/agenda' : '/lista-de-espera', kind: 'Lista de espera',
      text: `${w.demand} pessoas querem ${L.modName(w.modalityId)}${w.weekday ? ` à ${weekdayName(w.weekday)}` : ''}${w.dayPart ? ` (${w.dayPart})` : ''}${w.openSeats ? `, e há ${plural(w.openSeats, 'vaga', 'vagas')}.` : ', mas as turmas estão cheias.'}`,
      tag: w.openSeats ? 'Inscrever' : isAdmin ? 'Abrir turma' : 'Ver pedidos',
    })),
  ];
  const shownAlerts = allAlerts ? attention : attention.slice(0, 3);

  const revRatio = g.targets.revenue ? g.actual.revenue / g.targets.revenue : 0;
  const revDelta = g.previous.revenue ? (g.actual.revenue - g.previous.revenue) / g.previous.revenue : null;
  const trend = g.history.map((h) => ({ key: h.month, label: cap(monthShort(h.month)), value: h.revenue, note: h.month === currentMonth ? 'mês em curso' : undefined }));

  const h = g.health;
  const health = [
    { key: 'attendance', label: 'Assiduidade', to: '/presencas', rate: h.attendance.rate, color: PERI,
      detail: h.attendance.expected ? `${h.attendance.came} de ${plural(h.attendance.expected, 'inscrito veio', 'inscritos vieram')}` : 'Sem presenças registadas' },
    { key: 'collection', label: 'Cobrança', to: '/faturacao', rate: h.collection.rate, color: TOMATO,
      detail: h.collection.issued ? (h.collection.pending > 0 ? `${eur0(h.collection.pending)} por receber` : 'Tudo pago') : 'Sem faturas emitidas' },
    { key: 'retention', label: 'Retenção', to: '/acompanhamento', rate: h.retention.rate, color: 'rgb(var(--ink))',
      detail: h.retention.base ? `${h.retention.returned} de ${h.retention.base} voltaram` : 'Sem visitas no mês anterior' },
  ];
  const occRows = g.actual.byModality.map((m) => ({ key: m.modalityId, label: L.modName(m.modalityId), color: L.modColor(m.modalityId), rate: m.rate, detail: `${m.booked} de ${m.seats} lugares` }));

  const metrics = [
    { key: 'rev', to: '/faturacao', icon: Euro, label: 'Faturação', value: eur0(g.actual.revenue), sub: `${pct0(revRatio)} da meta` },
    { key: 'new', to: '/clientes', icon: UserPlus, label: 'Novos', value: <>{g.actual.newClients}<span className="text-[0.55em] text-[#3F5447]">/{g.targets.newClients}</span></>, sub: g.actual.newClients >= g.targets.newClients ? 'Na meta' : 'Este mês' },
    { key: 'occ', to: '/vagas', icon: Activity, label: 'Ocupação', value: pct0(g.actual.occupancy), sub: `Meta ${pct0(g.targets.occupancy)}` },
  ];

  return (
    <div className="space-y-4">
      {/* Abertura, à maneira do Halora: a parede de sálvia com as folhas em vídeo e a mulher a alongar, o texto à esquerda e
          três cartões de vidro com os números do mês à direita. */}
      <section className="relative -mx-5 flex flex-col overflow-hidden bg-[#CBCFB8] text-[#1E3227] sm:mx-0 sm:rounded-[28px] lg:min-h-[600px] lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-12 lg:py-14 xl:px-14">
        <LoopVideo src={leavesVideo} poster={leavesPoster} position="50% 0%" className="hidden lg:left-auto lg:block lg:w-[46%] lg:[mask-image:linear-gradient(90deg,transparent,#000_40%)]" />
        <StretchFigure className="hidden lg:top-[17%] lg:block lg:left-[45%] lg:w-[33%] xl:left-[46%]" />
        <div className="relative z-10 min-w-0 px-6 pt-8 sm:px-8 lg:max-w-[29rem] lg:p-0">
          <div className="flex items-center gap-1 text-[13px] text-[#3F5447]">
            <span className="v2-dot mr-1.5 size-2 rounded-full bg-[#9B8A3E]" style={{ '--d': '420ms' } as CSSProperties} aria-hidden />
            <span className="v2-settle flex items-center gap-0.5" style={{ '--d': '480ms' } as CSSProperties}>
              <button aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(g.month, -1))} className="grid size-7 place-items-center rounded-full hover:bg-[#1E3227]/[0.08]"><ChevronLeft className="size-4" /></button>
              <span className="text-[#1E3227]">{cap(monthLabel(g.month))}</span>
              <button aria-label="Mês seguinte" disabled={g.month >= currentMonth} onClick={() => setMonth(shiftMonth(g.month, 1) >= currentMonth ? undefined : shiftMonth(g.month, 1))} className="grid size-7 place-items-center rounded-full hover:bg-[#1E3227]/[0.08] disabled:pointer-events-none disabled:opacity-30"><ChevronRight className="size-4" /></button>
              <span>{g.isCurrent ? (g.daysLeft ? `faltam ${plural(g.daysLeft, 'dia', 'dias')}` : 'último dia') : 'mês fechado'}</span>
            </span>
          </div>
          <h1 className="mt-5 text-[42px] text-[#1E3227] sm:text-[54px] xl:text-[58px]">
            <span className="v2-line"><span style={{ '--d': '520ms' } as CSSProperties}>{greeting()}, {firstName}.</span></span>
            <span className="v2-line"><span style={{ '--d': '620ms' } as CSSProperties}>{live.length ? `Hoje há ${plural(live.length, 'aula', 'aulas')}.` : 'Hoje é dia livre.'}</span></span>
          </h1>
          <p className="v2-settle mt-6 text-[16.5px] leading-relaxed text-[#3F5447] lg:max-w-[25rem]" style={{ '--d': '760ms' } as CSSProperties}>
            Em {monthName}, o estúdio recebeu <strong className="font-medium text-[#1E3227]">{eur0(g.actual.revenue)}</strong>, ganhou{' '}
            <strong className="font-medium text-[#1E3227]">{plural(g.actual.newClients, 'cliente novo', 'clientes novos')}</strong> e tem{' '}
            <Link to="/clientes" className="font-medium text-[#1E3227] underline decoration-[#9B8A3E] decoration-2 underline-offset-4">{k.activeClients} clientes ativos</Link>
            {k.trialClients ? `, mais ${k.trialClients} em aula experimental` : ''}.
            {next && <> {running ? 'A decorrer' : 'A seguir'}: <button onClick={() => nav(`/presencas?sessao=${encodeURIComponent(next.key)}`)} className="font-medium text-[#1E3227] underline decoration-[#1E3227]/30 decoration-1 underline-offset-4 hover:decoration-[#1E3227]">{L.modName(next.modalityId)} às {next.startTime}</button>.</>}
          </p>
          <div className="v2-settle mt-8 flex flex-wrap items-center gap-3" style={{ '--d': '860ms' } as CSSProperties}>
            <button onClick={() => nav('/presencas')} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#1E3227] px-5 text-[15px] font-medium text-[#EEF0E5] transition-colors hover:bg-[#2B4436]">
              <CalendarCheck2 className="size-4" aria-hidden />Registar presenças
            </button>
            {isAdmin && (
              <button onClick={() => setEditing(true)} className="pill-moss inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] transition-opacity hover:opacity-90">
                <Pencil className="size-4" aria-hidden />{g.saved ? 'Editar metas' : 'Rever metas'}
              </button>
            )}
          </div>
          {attention.length > 0 && (
            <a href="#atencao" onClick={(e) => { e.preventDefault(); document.getElementById('atencao')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
              className="v2-settle mt-5 inline-flex items-center gap-2 text-[13.5px] text-[#3F5447] hover:text-[#1E3227]" style={{ '--d': '940ms' } as CSSProperties}>
              <span className="size-1.5 rounded-full bg-[#B27052]" aria-hidden />{plural(attention.length, 'assunto precisa', 'assuntos precisam')} de ti hoje<ArrowDown className="size-3.5" aria-hidden />
            </a>
          )}
        </div>

        <ul className="relative z-10 grid grid-cols-3 gap-2.5 px-6 pb-6 pt-8 sm:gap-3 sm:px-8 lg:flex lg:w-[222px] lg:shrink-0 lg:flex-col lg:p-0">
          {metrics.map((m, i) => (
            <li key={m.key} className="v2-settle" style={{ '--d': `${900 + i * 120}ms` } as CSSProperties}>
              <Link to={m.to} className="glass-sage flex min-h-[112px] flex-col rounded-[18px] p-3 transition-colors hover:bg-[rgb(214_219_199/0.6)] sm:p-5 lg:min-h-[160px]">
                <span className="flex items-center gap-1.5 text-[9.5px] font-medium uppercase tracking-[0.03em] text-[#3F5447] sm:text-[11px] sm:tracking-[0.14em]"><m.icon className="size-3.5 shrink-0" strokeWidth={1.6} aria-hidden /><span className="truncate">{m.label}</span></span>
                <span className="font-display num mt-auto whitespace-nowrap pt-3 text-[23px] leading-none text-[#1E3227] sm:text-[40px] lg:text-[46px]">{m.value}</span>
                <span className="mt-2 truncate text-[9.5px] font-medium uppercase tracking-[0.08em] text-[#8A7A34] sm:text-[11px] sm:tracking-[0.14em]">{m.sub}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="relative h-[320px] sm:h-[400px] lg:hidden">
          <LoopVideo src={leavesVideo} poster={leavesPoster} position="50% 0%" className="left-auto w-[55%] [mask-image:linear-gradient(90deg,transparent,#000_40%)]" />
          <StretchFigure className="inset-x-0" />
        </div>
      </section>

      {/* O dia e os alertas */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card tone="oat" title="Hoje no estúdio"
          meta={`${cap(new Date(`${data.today}T12:00:00`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))} · ${plural(live.length, 'aula', 'aulas')}`}
          action={<Link to="/agenda" className={linkCls}>Agenda <ArrowUpRight className="size-3.5" aria-hidden /></Link>}>
          {data.todaySessions.length ? (
            <ul className="space-y-2">
              {data.todaySessions.map((s) => {
                const isNext = next?.key === s.key;
                const past = !s.cancelled && s.endTime <= hm;
                const status = isNext ? (running ? 'A decorrer' : 'A seguir') : s.cancelled ? 'Cancelada' : s.teacherId !== s.originalTeacherId ? 'Substituição'
                  : past ? (s.recorded ? 'Presenças feitas' : 'Presenças por marcar') : s.booked >= s.capacity ? 'Cheia' : plural(s.capacity - s.booked, 'vaga', 'vagas');
                return (
                  <li key={s.key}>
                    <button onClick={() => nav(`/presencas?sessao=${encodeURIComponent(s.key)}`)}
                      className={cx('flex w-full items-center gap-4 rounded-[18px] bg-surface/75 px-4 py-3.5 text-left transition-colors hover:bg-surface', (past && !isNext) || s.cancelled ? 'opacity-70' : '')}>
                      <span className="font-display num w-16 text-[24px] leading-none text-ink">{s.startTime}</span>
                      <span className="min-w-0 flex-1">
                        <span className={cx('flex items-center gap-2 truncate text-[15px] text-ink', s.cancelled && 'line-through')}><span className="size-2.5 shrink-0 rounded-full" style={{ background: L.modColor(s.modalityId) }} aria-hidden />{L.modName(s.modalityId)}</span>
                        <span className="block truncate text-[13px] text-muted">{L.tchName(s.teacherId)} · {s.room}</span>
                      </span>
                      <span className={cx('hidden rounded-full px-2.5 py-1 text-xs font-medium sm:inline', isNext ? 'bg-ink text-bg' : past && !s.recorded ? 'bg-[rgb(var(--periwinkle)/0.2)] text-ink' : 'border border-ink/15 text-ink/70')}>{status}</span>
                      {!s.cancelled && <span className="num w-10 text-right text-[13px] text-muted">{s.recorded > 0 ? `${s.present}/${s.booked}` : `${s.booked}/${s.capacity}`}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <Empty icon={<CalendarCheck2 />} title="Dia livre">Não há aulas hoje. Aproveita para pôr as tarefas em dia.</Empty>}
        </Card>

        <div id="atencao" className="scroll-mt-24">
          <Card tone="ink" className="h-full" title="Precisa de atenção"
            meta={attention.length ? `O Welly encontrou ${plural(attention.length, 'assunto', 'assuntos')} para hoje` : 'Nada por agora'}>
            {attention.length ? (
              <>
                <ul className="space-y-2.5">
                  {shownAlerts.map((a) => (
                    <li key={a.key} className="flex items-start gap-3">
                      <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full border border-[#E4E8D8]/30 text-[#C4B262]" aria-hidden><ArrowUpRight className="size-3.5" strokeWidth={2} /></span>
                      <div className="min-w-0 flex-1 rounded-[18px] rounded-tl-md bg-[#E4E8D8]/[0.08] px-4 py-3">
                        <p className="text-[11.5px] text-[#E4E8D8]/55">{a.kind}</p>
                        <p className="mt-0.5 text-[14.5px] leading-snug text-[#E4E8D8]">{a.text}</p>
                        <Link to={a.to} className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-[#E4E8D8] px-3.5 text-[13px] font-medium text-[#1E3227] transition-colors hover:bg-[#C4B262]">{a.tag}<ArrowRight className="size-3.5" aria-hidden /></Link>
                      </div>
                    </li>
                  ))}
                </ul>
                {attention.length > 3 && (
                  <button onClick={() => setAllAlerts((v) => !v)} className="mt-4 self-start rounded-full border-[1.5px] border-[#E4E8D8]/40 px-4 py-1.5 text-[13px] font-medium text-[#E4E8D8] transition-colors hover:bg-[#E4E8D8]/10">
                    {allAlerts ? 'Mostrar menos' : `Ver mais ${attention.length - 3}`}
                  </button>
                )}
              </>
            ) : <p className="text-[15px] text-[#E4E8D8]/75">Sem faltas acumuladas nem pagamentos em atraso.</p>}
          </Card>
        </div>
      </div>

      {/* Dinheiro e saúde */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Faturação por mês" meta="Receita recebida nos últimos seis meses"
          action={<span className="flex gap-2">{isAdmin && <Link to="/despesas" className={linkCls}>Lucro</Link>}<Link to="/faturacao" className={linkCls}>Faturação <ArrowUpRight className="size-3.5" aria-hidden /></Link></span>}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="font-display num text-[44px] leading-none text-ink">{eur0(g.actual.revenue)}</p>
            {revDelta != null && (
              <p className="num text-sm text-muted">
                <span className={cx('font-medium', revDelta >= 0 ? 'text-ok' : 'text-danger')}>{revDelta >= 0 ? '+' : '−'}{Math.abs(Math.round(revDelta * 100))} %</span>{' '}
                {g.isCurrent ? 'face ao mês anterior até ao mesmo dia' : 'face ao mês anterior'}
              </p>
            )}
          </div>
          <div className="mt-5">
            <TrendChart points={trend} format={eur0} label={`Faturação recebida nos últimos seis meses: ${trend.map((t) => `${t.label} ${eur0(t.value)}`).join(', ')}`} />
          </div>
        </Card>
        <Card title="Saúde do mês" meta={g.isCurrent ? 'Até hoje' : 'No mês inteiro'}>
          <ul className="grid grid-cols-3 gap-2">
            {health.map((r) => (
              <li key={r.key}>
                <Link to={r.to} className="group flex flex-col items-center text-center">
                  <span className="relative">
                    <Ring value={r.rate} color={r.color} />
                    <span className="font-display num absolute inset-0 grid place-items-center text-[24px] text-ink">{r.rate === null ? '—' : pct0(r.rate)}</span>
                  </span>
                  <span className="mt-3 text-[15px] text-ink group-hover:underline">{r.label}</span>
                  <span className="num mt-0.5 text-xs leading-snug text-muted">{r.detail}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Ocupação por modalidade" meta={`${g.isCurrent ? 'Aulas dadas este mês' : 'Aulas do mês'} · meta de ${pct0(g.targets.occupancy)}`}
          action={<Link to="/vagas" className={linkCls}>Vagas <ArrowUpRight className="size-3.5" aria-hidden /></Link>}>
          {occRows.length ? <RateBars rows={occRows} /> : <p className="text-sm text-muted">Ainda não houve aulas neste mês.</p>}
        </Card>
        <Card title="As tuas tarefas" action={<Link to="/tarefas" className={linkCls}>Ver todas <ArrowUpRight className="size-3.5" aria-hidden /></Link>}>
          {data.myTasks.length ? (
            <ul className="space-y-2">
              {data.myTasks.map((t) => (
                <li key={t.id} className="flex items-start gap-3 rounded-[18px] bg-ink/[0.04] px-4 py-3.5">
                  <span className={cx('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', t.source === 'manual' ? 'border border-ink/15 text-ink' : 'bg-[rgb(var(--periwinkle)/0.22)] text-ink')}>
                    {t.source === 'manual' ? <ListTodo className="size-3.5" aria-hidden /> : <Sparkles className="size-3.5" aria-label="Criada por automação" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] leading-snug text-ink">{t.title}</p>
                    {t.dueDate && <p className={cx('num mt-0.5 text-xs', t.dueDate < data.today ? 'text-danger' : 'text-muted')}>Prazo {dateShort(t.dueDate)}</p>}
                  </div>
                  {t.priority === 'alta' && <Badge tone="danger">Alta</Badge>}
                </li>
              ))}
            </ul>
          ) : <Empty icon={<ListTodo />} title="Nada pendente">Não tens tarefas atribuídas.</Empty>}
        </Card>
      </div>

      <Card title="Atividade recente" meta="O que aconteceu no estúdio, pela ordem em que aconteceu">
        <ul className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
          {data.activity.slice(0, 6).map((a) => (
            <li key={a.id} className="flex items-start gap-3">
              <span className={cx('mt-0.5 size-3 shrink-0 rounded-full', a.kind === 'automacao' ? 'bg-[rgb(var(--periwinkle))]' : 'border border-ink/30')} aria-hidden />
              <div className="min-w-0">
                <p className="text-[15px] leading-snug text-ink">{a.message}</p>
                <p className="mt-0.5 text-xs text-muted">{a.kind === 'automacao' ? 'Automação · ' : ''}{relative(a.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {editing && <GoalsModal g={g} onClose={() => setEditing(false)} />}
    </div>
  );
}
