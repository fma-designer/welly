import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CalendarCheck2, ChevronLeft, ChevronRight, ListTodo, Pencil, Sparkles } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { dateShort, eur0, monthLabel, plural, relative, weekdayName } from '@/lib/format';
import { Badge, Button, Empty, ErrorBox, IconButton, Spinner, cx } from '@/components/ui';
import { RateBars, TrendChart } from '@/components/charts';
import { GoalsModal } from './Dashboard';

/**
 * Visão geral, versão 2 («Aveia», inspirada na Mem). Mesmos dados e ações da Lima, contados com calma:
 * 1. uma abertura com a frase do mês e quatro círculos (faturação, novos clientes, a próxima aula e a ocupação),
 *    com um balão para o que precisa de atenção;
 * 2. o dia num cartão de aveia e os alertas num cartão escuro, em balões, cada um com a sua ação;
 * 3. faturação, saúde do mês em anéis, ocupação, tarefas e atividade.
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
const SAND = 'rgb(var(--sand))';

function Card({ title, meta, action, children, className, tone = 'white' }: { title?: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; tone?: 'white' | 'oat' | 'ink' }) {
  return (
    <section className={cx('flex min-w-0 flex-col rounded-[28px] p-6 sm:p-7', tone === 'white' ? 'bg-surface' : tone === 'oat' ? 'bg-raised' : 'bg-[#11132E] text-[#F8F4EC] dark:bg-[#0B0C1E]', className)}>
      {title && (
        <header className="mb-5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className={cx('font-display text-[26px] leading-tight', tone === 'ink' ? 'text-[#F8F4EC]' : 'text-ink')}>{title}</h2>
            {meta && <p className={cx('mt-1 text-sm', tone === 'ink' ? 'text-[#F8F4EC]/65' : 'text-muted')}>{meta}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const linkCls = 'inline-flex shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-ink/80 px-3.5 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-ink hover:text-bg';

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

  const circle = 'relative flex aspect-square flex-col items-center justify-center rounded-full p-4 text-center transition-transform hover:scale-[1.02]';

  return (
    <div className="space-y-4">
      {/* Abertura: a frase do mês e os quatro círculos */}
      <section className="grid grid-cols-1 items-center gap-10 pb-8 pt-4 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-sm text-muted">
            <IconButton label="Mês anterior" className="size-8" onClick={() => setMonth(shiftMonth(g.month, -1))}><ChevronLeft className="size-4" /></IconButton>
            <span className="text-ink">{cap(monthLabel(g.month))}</span>
            <IconButton label="Mês seguinte" disabled={g.month >= currentMonth} className="size-8 disabled:pointer-events-none disabled:opacity-30" onClick={() => setMonth(shiftMonth(g.month, 1) >= currentMonth ? undefined : shiftMonth(g.month, 1))}><ChevronRight className="size-4" /></IconButton>
            <span className="ml-1">{g.isCurrent ? (g.daysLeft ? `· faltam ${plural(g.daysLeft, 'dia', 'dias')}` : '· último dia') : '· mês fechado'}</span>
          </div>
          <h1 className="mt-4 text-[48px] text-ink sm:text-[72px]">{greeting()},<br />{firstName}<span className="text-[rgb(var(--tomato))]">.</span></h1>
          <p className="mt-6 max-w-[34rem] text-[17px] leading-relaxed text-ink/75">
            Em {monthName}, o estúdio recebeu <strong className="font-medium text-ink">{eur0(g.actual.revenue)}</strong>, ganhou{' '}
            <strong className="font-medium text-ink">{plural(g.actual.newClients, 'cliente novo', 'clientes novos')}</strong> e as turmas estão a{' '}
            <strong className="font-medium text-ink">{pct0(g.actual.occupancy)}</strong>. Tens{' '}
            <Link to="/clientes" className="font-medium text-ink underline decoration-[rgb(var(--periwinkle))] decoration-2 underline-offset-4">{k.activeClients} clientes ativos</Link>
            {k.trialClients ? ` e ${k.trialClients} em aula experimental` : ''}.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="primary" icon={<CalendarCheck2 />} onClick={() => nav('/presencas')}>Registar presenças</Button>
            {isAdmin && <Button icon={<Pencil />} onClick={() => setEditing(true)}>{g.saved ? 'Editar metas' : 'Rever metas'}</Button>}
          </div>
          <p className="mt-4 text-xs text-muted">{g.saved ? 'Metas definidas para este mês.' : 'As metas foram sugeridas pelo Welly a partir dos últimos meses.'}</p>
        </div>

        <div className="relative mx-auto grid w-full max-w-[520px] grid-cols-2 gap-3 sm:gap-4">
          <Link to="/faturacao" className={circle} style={{ background: PERI, color: '#11132E' }}>
            <span className="text-[13px]">Faturação</span>
            <span className="font-display num mt-1 text-[30px] leading-none sm:text-[40px]">{eur0(g.actual.revenue)}</span>
            <span className="num mt-2 text-[12px] opacity-75">{pct0(revRatio)} da meta<span className="hidden sm:inline"> de {eur0(g.targets.revenue)}</span></span>
          </Link>
          <Link to="/clientes" className={cx(circle, 'bg-[#11132E] text-[#F8F4EC] dark:bg-[#F8F4EC] dark:text-[#11132E]')}>
            <span className="text-[13px] opacity-75">Novos clientes</span>
            <span className="font-display num mt-1 text-[48px] leading-none sm:text-[64px]">{g.actual.newClients}<span className="text-[0.5em] opacity-50">/{g.targets.newClients}</span></span>
            <span className="mt-2 text-[12px] opacity-60">{g.actual.newClients >= g.targets.newClients ? 'meta atingida' : 'até à meta'}</span>
          </Link>
          <button onClick={() => nav(next ? `/presencas?sessao=${encodeURIComponent(next.key)}` : '/agenda')} className={circle} style={{ background: TOMATO, color: '#fff' }}>
            <ArrowRight className="size-14 sm:size-20" strokeWidth={2.5} aria-hidden />
            <span className="mt-1 text-[13px] font-medium">{next ? `${running ? 'A decorrer' : 'A seguir'}, ${next.startTime}` : 'Ver a agenda'}</span>
            {next && <span className="max-w-[80%] truncate text-[12px] opacity-85">{L.modName(next.modalityId)}</span>}
          </button>
          <Link to="/vagas" className={circle} style={{ background: SAND, color: '#11132E' }}>
            <span className="text-[13px]">Ocupação</span>
            <span className="font-display num mt-1 text-[44px] leading-none sm:text-[56px]">{pct0(g.actual.occupancy)}</span>
            <span className="num mt-2 text-[12px] opacity-70">meta {pct0(g.targets.occupancy)}</span>
          </Link>
          {attention.length > 0 && (
            <a href="#atencao" onClick={(e) => { e.preventDefault(); document.getElementById('atencao')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
              className="absolute left-1/2 top-[44%] w-[min(260px,70%)] -translate-x-[62%] rounded-[18px] rounded-bl-md bg-surface px-4 py-3 text-left text-[14px] leading-snug text-ink shadow-pop transition-transform hover:-translate-y-0.5">
              {plural(attention.length, 'assunto precisa', 'assuntos precisam')} de ti hoje
              <span className="mt-0.5 block text-xs text-muted">{attention[0].text}</span>
            </a>
          )}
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
                      className={cx('flex w-full items-center gap-4 rounded-[20px] bg-surface px-4 py-3.5 text-left transition-shadow hover:shadow-pop', (past && !isNext) || s.cancelled ? 'opacity-70' : '')}>
                      <span className="font-display num w-16 text-[24px] leading-none text-ink">{s.startTime}</span>
                      <span className="min-w-0 flex-1">
                        <span className={cx('flex items-center gap-2 truncate text-[15px] text-ink', s.cancelled && 'line-through')}><span className="size-2.5 shrink-0 rounded-full" style={{ background: L.modColor(s.modalityId) }} aria-hidden />{L.modName(s.modalityId)}</span>
                        <span className="block truncate text-[13px] text-muted">{L.tchName(s.teacherId)} · {s.room}</span>
                      </span>
                      <span className={cx('hidden rounded-full px-2.5 py-1 text-xs font-medium sm:inline', isNext ? 'bg-[rgb(var(--tomato))] text-white' : past && !s.recorded ? 'bg-[rgb(var(--sand))] text-[#11132E]' : 'bg-bg text-ink/70')}>{status}</span>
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
                      <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-[rgb(var(--tomato))] text-white" aria-hidden><ArrowUpRight className="size-3.5" strokeWidth={2.75} /></span>
                      <div className="min-w-0 flex-1 rounded-[18px] rounded-tl-md bg-[#F8F4EC]/[0.08] px-4 py-3">
                        <p className="text-[11.5px] text-[#F8F4EC]/55">{a.kind}</p>
                        <p className="mt-0.5 text-[14.5px] leading-snug text-[#F8F4EC]">{a.text}</p>
                        <Link to={a.to} className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F8F4EC] px-3.5 text-[13px] font-medium text-[#11132E] transition-colors hover:bg-[rgb(var(--periwinkle))]">{a.tag}<ArrowRight className="size-3.5" aria-hidden /></Link>
                      </div>
                    </li>
                  ))}
                </ul>
                {attention.length > 3 && (
                  <button onClick={() => setAllAlerts((v) => !v)} className="mt-4 self-start rounded-full border-[1.5px] border-[#F8F4EC]/40 px-4 py-1.5 text-[13px] font-medium text-[#F8F4EC] transition-colors hover:bg-[#F8F4EC]/10">
                    {allAlerts ? 'Mostrar menos' : `Ver mais ${attention.length - 3}`}
                  </button>
                )}
              </>
            ) : <p className="text-[15px] text-[#F8F4EC]/75">Sem faltas acumuladas nem pagamentos em atraso.</p>}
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
                <li key={t.id} className="flex items-start gap-3 rounded-[20px] bg-bg px-4 py-3.5">
                  <span className={cx('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', t.source === 'manual' ? 'bg-raised text-ink' : 'bg-[rgb(var(--periwinkle))] text-[#11132E]')}>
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
              <span className={cx('mt-0.5 size-3 shrink-0 rounded-full', a.kind === 'automacao' ? 'bg-[rgb(var(--periwinkle))]' : 'bg-[rgb(var(--sand))]')} aria-hidden />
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
