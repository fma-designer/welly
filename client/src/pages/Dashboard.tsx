import { useState, type ReactNode } from 'react';
import { TextWithClients } from '@/components/ClientLink';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, ArrowUpRight, CalendarCheck2, ChevronLeft, ChevronRight, CircleDollarSign, Hourglass,
  ListTodo, Pencil, Ticket, Sparkles, Clock3, CalendarDays, ClipboardCheck, UserRound, Bell, Wallet, UserPlus, Armchair, Users,
} from 'lucide-react';
import type { OpOutput } from '@shared/services';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { LavandaBanner } from '@/components/Lavanda';
import { dateShort, eur0, monthLabel, plural, relative, weekdayName } from '@/lib/format';
import { ArrowBadge, Avatar, Badge, Button, Dot, Empty, ErrorBox, Field, IconButton, Input, Modal, Spinner, cx } from '@/components/ui';
import { GoalBar, RateBars, RingsChart, TrendChart, type Ring } from '@/components/charts';
import { Occupancy } from '@/components/SessionRow';
import { useToast } from '@/components/toast';

type Goals = OpOutput<'goals.month'>;

const pct0 = (n: number) => `${Math.round(n * 100)} %`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const shiftMonth = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthShort = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');

/** Linha por baixo da barra de uma meta: qual é a meta e quanto falta (ou que já foi cumprida). */
function goalNote(value: number, target: number, targetLabel: string, missing: (n: number) => string) {
  if (!(target > 0)) return 'sem meta definida';
  return value >= target ? `meta de ${targetLabel} cumprida` : `meta ${targetLabel} · ${missing(target - value)}`;
}

/** Alertas visíveis de início: o cartão fica da altura do gráfico ao lado; os outros abrem com «Ver mais». */
const ALERTS_SHOWN = 5;

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
}

// Fundo suave, ícone e barra na mesma cor (as cores das modalidades).
const TILE = {
  revenue: { box: 'bg-goal-revenue/15 dark:bg-goal-revenue/20', icon: 'text-goal-revenue', bar: 'bg-goal-revenue' },
  clients: { box: 'bg-goal-clients/15 dark:bg-goal-clients/20', icon: 'text-goal-clients', bar: 'bg-goal-clients' },
  occupancy: { box: 'bg-goal-occupancy/15 dark:bg-goal-occupancy/20', icon: 'text-goal-occupancy', bar: 'bg-goal-occupancy' },
  active: { box: 'bg-goal-active/15 dark:bg-goal-active/20', icon: 'text-goal-active', bar: 'bg-goal-active' },
} as const;

/** Bloco pastel de uma meta: ícone num círculo branco, número grande, nome e a barra de progresso. */
function GoalCell({ title, value, children, tone, icon, note }: { title: string; value: ReactNode; children: ReactNode; tone: keyof typeof TILE; icon: ReactNode; note?: ReactNode }) {
  return (
    <div className={cx('goal-tile flex min-w-0 flex-col gap-3 rounded-3xl p-4 text-ink sm:gap-4 sm:p-6', TILE[tone].box)}>
      <span className={cx('goal-icon [&>svg]:size-6 sm:[&>svg]:size-7', TILE[tone].icon)} aria-hidden>{icon}</span>
      <div>
        <p className="goal-num truncate text-[28px] font-semibold leading-none tracking-tight sm:text-[40px]">{value}</p>
        <h2 className="mt-1.5 text-sm font-medium opacity-75">{title}</h2>
      </div>
      <div className="mt-auto space-y-2">
        {children}
        {note && <p className="goal-sub num truncate text-xs font-medium text-muted">{note}</p>}
      </div>
    </div>
  );
}

export function GoalsModal({ g, onClose }: { g: Goals; onClose: () => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const [d, setD] = useState({ revenue: String(Math.round(g.targets.revenue)), newClients: String(g.targets.newClients), occupancy: String(Math.round(g.targets.occupancy * 100)) });
  const [error, setError] = useState('');
  return (
    <Modal open onClose={onClose} title={`Metas de ${monthLabel(g.month)}`}
      description={g.saved ? `Definidas por ${g.updatedBy}. Valem só para este estúdio.` : 'Estes valores foram sugeridos a partir dos últimos três meses. Ajusta-os e guarda.'}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={async () => {
        setError('');
        try {
          await run('goals.set', { month: g.month, revenue: Number(d.revenue.replace(/\s/g, '').replace(',', '.')), newClients: Number(d.newClients), occupancy: Number(d.occupancy.replace(',', '.')) / 100 });
          toast('Metas guardadas.'); onClose();
        } catch (e) { setError((e as Error).message); }
      }}>Guardar metas</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Faturação recebida (€)">{(id) => <Input id={id} inputMode="decimal" value={d.revenue} onChange={(e) => setD({ ...d, revenue: e.target.value })} />}</Field>
        <Field label="Novos clientes">{(id) => <Input id={id} inputMode="numeric" value={d.newClients} onChange={(e) => setD({ ...d, newClients: e.target.value })} />}</Field>
        <Field label="Ocupação (%)">{(id) => <Input id={id} inputMode="numeric" value={d.occupancy} onChange={(e) => setD({ ...d, occupancy: e.target.value })} />}</Field>
      </div>
      <p className="mt-3 text-xs text-muted">No mês anterior, até ao mesmo dia: <span className="num text-ink">{eur0(g.previous.revenue)}</span>, <span className="num text-ink">{plural(g.previous.newClients, 'cliente novo', 'clientes novos')}</span>, <span className="num text-ink">{pct0(g.previous.occupancy)}</span> de ocupação.</p>
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
    </Modal>
  );
}

function Panel({ title, meta, action, children, className, pad = true }: { title: string; meta?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('panel flex flex-col', className)}>
      <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          {meta && <p className="mt-0.5 text-xs text-muted">{meta}</p>}
        </div>
        {action}
      </div>
      <div className={cx('flex-1', pad && 'px-5 pb-5')}>{children}</div>
    </section>
  );
}

const linkCls = 'inline-flex shrink-0 items-center gap-1 text-[13px] text-accent hover:underline';

export function Dashboard() {
  const { isAdmin, user, version, can } = useApp();
  // No plano Essencial a visão geral fica simples: sem metas, anéis, faturação nem tarefas.
  const full = can('metas');
  const L = useLookups();
  const nav = useNavigate();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [allAlerts, setAllAlerts] = useState(false);
  const ov = useOp('dashboard.overview');
  // Para os nomes de clientes na atividade e nas tarefas abrirem a ficha.
  const clientList = useOp('clients.list', {});
  const people = (clientList.data ?? []).filter((c) => !c.anonymizedAt).map((c) => ({ id: c.id, name: c.name }));
  const gq = useOp('goals.month', month ? { month } : {});
  const data = ov.data;
  const g = gq.data;
  if (ov.error || gq.error) return <ErrorBox message={(ov.error || gq.error)!} onRetry={() => { ov.reload(); gq.reload(); }} />;
  if (!data || !g) return <Spinner />;

  const k = data.kpis;
  const currentMonth = data.today.slice(0, 7);
  const now = new Date();
  const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const live = data.todaySessions.filter((s) => !s.cancelled);
  const running = live.find((s) => s.startTime <= hm && hm < s.endTime);
  const next = running ?? live.find((s) => s.startTime > hm);

  // Cada alerta termina com a ação que o resolve.
  // Ícones em círculos da paleta (lilás forte, lilás suave e neutro), em vez de vermelho, âmbar e cinzento:
  // o mais urgente vem no tom mais forte.
  const attention = [
    ...data.atRisk.map((c) => ({ key: c.id, to: `/clientes/${c.id}`, icon: <AlertTriangle />, chip: c.streak >= 3 ? 'strong' as const : 'soft' as const, text: `${c.name} tem ${c.streak} faltas seguidas`, tag: 'Contactar' })),
    ...data.packsLow.map((c) => ({ key: `pack-${c.id}`, to: `/clientes/${c.id}`, icon: <Ticket />, chip: c.tone === 'danger' ? 'strong' as const : 'soft' as const, text: `${c.name}: ${c.label}`, tag: 'Renovar' })),
    ...(k.overdueCount && can('faturacao') ? [{ key: 'overdue', to: '/faturacao', icon: <CircleDollarSign />, chip: 'soft' as const, text: plural(k.overdueCount, 'fatura em atraso', 'faturas em atraso'), tag: 'Cobrar' }] : []),
    ...data.topWaitlist.filter((w) => w.demand >= 2 && can('vagas')).map((w) => ({
      key: w.key, to: w.openSeats ? '/vagas' : isAdmin ? '/agenda' : '/lista-de-espera', icon: <Hourglass />, chip: 'neutral' as const,
      text: `${w.demand} pessoas querem ${L.modName(w.modalityId)}${w.weekday ? ` à ${weekdayName(w.weekday)}` : ''}${w.dayPart ? ` (${w.dayPart})` : ''}${w.openSeats ? ` · ${plural(w.openSeats, 'vaga', 'vagas')}` : ' · turmas cheias'}`,
      tag: w.openSeats ? 'Inscrever' : isAdmin ? 'Abrir turma' : 'Ver pedidos',
    })),
  ];
  const CHIP = { strong: 'bg-accent text-accent-ink', soft: 'bg-accent-soft text-ink', neutral: 'bg-raised text-muted' } as const;
  // Atividade recente: a mesma lógica de círculos; as automações no tom forte, dinheiro e clientes no suave.
  const ACT: Record<string, { icon: ReactNode; chip: keyof typeof CHIP }> = {
    automacao: { icon: <Sparkles />, chip: 'strong' },
    pagamento: { icon: <Wallet />, chip: 'soft' },
    cliente: { icon: <UserRound />, chip: 'soft' },
    presenca: { icon: <ClipboardCheck />, chip: 'neutral' },
    agenda: { icon: <CalendarDays />, chip: 'neutral' },
    tarefa: { icon: <ListTodo />, chip: 'neutral' },
  };

  const occRows = g.actual.byModality.map((m) => ({
    key: m.modalityId, label: L.modName(m.modalityId), color: L.modColor(m.modalityId), rate: m.rate,
    detail: `${m.booked} de ${m.seats} lugares`,
  }));
  // Tendência dos últimos 6 meses; o mês corrente ainda não terminou e fica assinalado.
  const trend = g.history.map((h) => ({
    key: h.month, label: cap(monthShort(h.month)), value: h.revenue,
    note: h.month === currentMonth ? 'mês em curso' : undefined,
  }));
  const revDelta = g.previous.revenue ? (g.actual.revenue - g.previous.revenue) / g.previous.revenue : null;

  // Anéis do mês: três sinais de saúde do estúdio que as metas não mostram. Cada anel enche até 100 %.
  const h = g.health;
  const rings: Array<Ring & { to: string; detail: string; rate: number | null }> = [
    { key: 'attendance', label: 'Assiduidade', to: '/presencas', color: '--goal-revenue', rate: h.attendance.rate,
      detail: h.attendance.expected ? `${h.attendance.came} de ${plural(h.attendance.expected, 'inscrito veio', 'inscritos vieram')}` : 'Sem presenças registadas' },
    { key: 'collection', label: 'Cobrança', to: '/faturacao', color: '--goal-clients', rate: h.collection.rate,
      detail: h.collection.issued ? (h.collection.pending > 0 ? `${eur0(h.collection.pending)} por receber de ${eur0(h.collection.issued)}` : `${eur0(h.collection.issued)} faturados, tudo pago`) : 'Sem faturas emitidas' },
    { key: 'retention', label: 'Retenção', to: '/acompanhamento', color: '--goal-occupancy', rate: h.retention.rate,
      detail: h.retention.base ? `${h.retention.returned} dos ${h.retention.base} clientes de ${monthLabel(shiftMonth(g.month, -1)).split(' ')[0]} voltaram` : 'Sem visitas no mês anterior' },
  ].map((r) => ({ ...r, value: r.rate ?? 0, target: 1, display: r.rate === null ? '—' : pct0(r.rate), targetDisplay: '100 %' }));

  return (
    <div className="space-y-5">
      {/* Cumprimento, como numa app: avatar, nome e atalho para as tarefas */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={user?.name ?? data.greetingName} color={user?.color} size="lg" />
          <div className="min-w-0">
            <p className="text-sm text-muted">{greeting()}</p>
            <p className="truncate text-[17px] font-semibold text-ink">{user?.name ?? data.greetingName}</p>
          </div>
        </div>
        {can('tarefas') && <Link to="/tarefas" aria-label={`Tarefas: ${k.openTasks} por fazer`} className="relative flex size-12 items-center justify-center rounded-full text-ink transition-colors hover:bg-raised">
          <Bell className="size-5" aria-hidden />
          {k.openTasks > 0 && <span className="num absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-ink">{k.openTasks}</span>}
        </Link>}
      </div>

      {version === 'lavanda' && (
        <LavandaBanner title={live.length ? `Hoje há ${plural(live.length, 'aula', 'aulas')} no estúdio` : 'Hoje o estúdio descansa'}
          chips={live.slice(0, 4).map((s) => `${s.startTime} · ${L.modName(s.modalityId)}`)} />
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[32px] font-semibold leading-tight tracking-tight text-ink sm:text-[40px]">O teu estúdio em {monthLabel(g.month).split(' ')[0]}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span className="inline-flex items-center">
              <IconButton label="Mês anterior" className="size-8" onClick={() => setMonth(shiftMonth(g.month, -1))}><ChevronLeft className="size-4" /></IconButton>
              <span className="px-1 font-medium text-ink">{cap(monthLabel(g.month))}</span>
              <IconButton label="Mês seguinte" disabled={g.month >= currentMonth} className="size-8 disabled:pointer-events-none disabled:opacity-30" onClick={() => setMonth(shiftMonth(g.month, 1) >= currentMonth ? undefined : shiftMonth(g.month, 1))}><ChevronRight className="size-4" /></IconButton>
            </span>
            <span>{g.isCurrent ? (g.daysLeft ? `faltam ${plural(g.daysLeft, 'dia', 'dias')}` : 'último dia do mês') : 'mês fechado'}{full && <> · {g.saved ? 'metas definidas' : 'metas sugeridas pelo Welly'}</>}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && full && <Button icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>{g.saved ? 'Editar metas' : 'Rever metas'}</Button>}
          <Link to="/presencas" className="group inline-flex h-11 items-center gap-2 rounded-full bg-accent pl-5 pr-1.5 text-sm font-medium text-accent-ink transition hover:bg-accent/90 active:scale-[0.97]">
            Registar presenças <ArrowBadge />
          </Link>
        </div>
      </div>

      {/* Metas do mês: número grande e barra de progresso até à meta */}
      <section aria-label="Metas do mês" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {/* Clientes ativos: não é uma meta, por isso não tem barra; mostra quem está em aula experimental e leva à lista. */}
        <Link to="/clientes" className={cx('goal-tile flex min-w-0 flex-col gap-3 rounded-3xl p-4 text-ink transition-transform hover:-translate-y-0.5 sm:gap-4 sm:p-6', TILE.active.box)}>
          <span className={cx('goal-icon [&>svg]:size-6 sm:[&>svg]:size-7', TILE.active.icon)} aria-hidden><Users /></span>
          <div>
            <p className="goal-num truncate text-[28px] font-semibold leading-none tracking-tight sm:text-[40px]">{k.activeClients}</p>
            <h2 className="mt-1.5 text-sm font-medium opacity-75">Clientes ativos</h2>
          </div>
          <p className="goal-sub mt-auto text-xs font-medium text-muted">{k.trialClients ? `+ ${plural(k.trialClients, 'em aula experimental', 'em aula experimental')}` : 'Ninguém em aula experimental'}</p>
        </Link>
        {full ? <>
        <GoalCell tone="revenue" icon={<Wallet />} title="Faturação recebida" value={eur0(g.actual.revenue)}
          note={goalNote(g.actual.revenue, g.targets.revenue, eur0(g.targets.revenue), (n) => `faltam ${eur0(n)}`)}>
          <GoalBar value={g.actual.revenue} target={g.targets.revenue} label={`Faturação: ${eur0(g.actual.revenue)} de ${eur0(g.targets.revenue)} (${pct0(g.targets.revenue ? g.actual.revenue / g.targets.revenue : 0)} da meta)`} onTile fill={cx('goal-bar', TILE.revenue.bar)} />
        </GoalCell>
        <GoalCell tone="clients" icon={<UserPlus />} title="Novos clientes" value={g.actual.newClients}
          note={goalNote(g.actual.newClients, g.targets.newClients, String(g.targets.newClients), (n) => `faltam ${n}`)}>
          <GoalBar value={g.actual.newClients} target={g.targets.newClients} label={`Novos clientes: ${g.actual.newClients} de ${g.targets.newClients}`} onTile fill={cx('goal-bar', TILE.clients.bar)} />
        </GoalCell>
        <GoalCell tone="occupancy" icon={<Armchair />} title="Ocupação das turmas" value={pct0(g.actual.occupancy)}
          note={goalNote(g.actual.occupancy, g.targets.occupancy, pct0(g.targets.occupancy), (n) => `faltam ${Math.round(n * 100)} pontos`)}>
          <GoalBar value={g.actual.occupancy} target={g.targets.occupancy} label={`Ocupação: ${pct0(g.actual.occupancy)}, meta ${pct0(g.targets.occupancy)}`} onTile fill={cx('goal-bar', TILE.occupancy.bar)} />
        </GoalCell>
        </> : <>
        <GoalCell tone="clients" icon={<UserPlus />} title="Novos clientes" value={g.actual.newClients} note={g.isCurrent ? 'este mês, até hoje' : 'no mês'}>{null}</GoalCell>
        <GoalCell tone="occupancy" icon={<Armchair />} title="Ocupação das turmas" value={pct0(g.actual.occupancy)} note={g.isCurrent ? 'aulas dadas este mês' : 'aulas do mês'}>{null}</GoalCell>
        <Link to="/estudio#plano" className="goal-tile flex min-w-0 flex-col gap-3 rounded-3xl border-[1.5px] border-dashed border-line p-4 text-ink transition-transform hover:-translate-y-0.5 sm:gap-4 sm:p-6">
          <span className="goal-icon text-accent [&>svg]:size-6 sm:[&>svg]:size-7" aria-hidden><Sparkles /></span>
          <div>
            <p className="text-[17px] font-semibold leading-snug">Metas, faturação e anéis do mês</p>
            <p className="mt-1.5 text-sm text-muted">Fazem parte do plano Estúdio.</p>
          </div>
          <span className="mt-auto inline-flex items-center gap-1 text-[13px] font-medium text-accent">Ver planos <ArrowRight className="size-3.5" aria-hidden /></span>
        </Link>
        </>}
      </section>

      {/* Uma só grelha de duas colunas iguais: os cartões de cada linha partilham a altura, por isso os topos
          e as bases ficam alinhados. A ordem segue a prioridade: anéis do mês, hoje, alertas,
          faturação, ocupação, tarefas, atividade. */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {full && <Panel className="h-full order-1" title="Anéis do mês" meta={g.isCurrent ? 'Saúde do estúdio até hoje' : 'Saúde do estúdio no mês'}>
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
            <RingsChart rings={rings} size={210} />
            <ul className="w-full min-w-0 flex-1 space-y-2">
              {rings.map((r) => (
                <li key={r.key}>
                  <Link to={r.to} className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-raised">
                    <span className="size-4 shrink-0 rounded-full border-[3.5px]" style={{ borderColor: `rgb(var(${r.color}))` }} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{r.label}</p>
                      <p className="num truncate text-xs text-muted">{r.detail}</p>
                    </div>
                    <span className="num text-lg font-semibold text-ink">{r.display}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Panel>}
        {can('faturacao') && <Panel className="h-full order-4" title="Faturação por mês" meta="Uma visão clara da evolução do estúdio." pad={false}>
          <div className="px-5 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="text-[34px] font-semibold leading-none tracking-tight text-ink">{eur0(g.actual.revenue)}</p>
                {revDelta != null && (
                  <span className={cx('num rounded-full px-2.5 py-1 text-xs font-medium', revDelta >= 0 ? 'bg-lime text-[#0E0F11]' : 'bg-danger-soft text-danger')}>
                    {revDelta >= 0 ? '+' : '−'}{Math.abs(Math.round(revDelta * 100))}%
                  </span>
                )}
                {revDelta != null && <span className="text-xs text-muted">{g.isCurrent ? 'vs. mês anterior até ao mesmo dia' : 'vs. mês anterior'}</span>}
              </div>
              <span className="flex items-center gap-1.5 text-xs text-muted"><span className="size-2 rounded-full bg-lime ring-1 ring-ink/40" aria-hidden />Receita recebida</span>
            </div>
            <div className="mt-4">
              <TrendChart points={trend} format={eur0} label={`Faturação recebida nos últimos seis meses: ${trend.map((t) => `${t.label} ${eur0(t.value)}`).join(', ')}`} />
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 border-t border-line px-5 py-3 text-xs">
            <span className="flex items-center gap-4">
              {isAdmin && <Link to="/despesas" className="inline-flex items-center gap-1 text-[13px] text-ink hover:underline">Ver lucro <ArrowUpRight className="size-3.5" aria-hidden /></Link>}
              <Link to="/faturacao" className="inline-flex items-center gap-1 text-[13px] text-ink hover:underline">Ver faturação <ArrowUpRight className="size-3.5" aria-hidden /></Link>
            </span>
          </div>
        </Panel>}
        <Panel className="h-full order-3" title="Precisa de atenção" meta={attention.length ? plural(attention.length, 'assunto', 'assuntos') : undefined} pad={false}>
          {attention.length ? (<div className="flex h-full flex-col">
            <ul className="divide-y divide-line border-t border-line">
              {(allAlerts ? attention : attention.slice(0, ALERTS_SHOWN)).map((a) => (
                <li key={a.key}>
                  <Link to={a.to} className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-raised">
                    <span className={cx('grid size-8 shrink-0 place-items-center rounded-full [&>svg]:size-4', CHIP[a.chip])} aria-hidden>{a.icon}</span>
                    <span className="min-w-0 flex-1 leading-snug">{a.text}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-accent">{a.tag}<ArrowRight className="size-3.5" aria-hidden /></span>
                  </Link>
                </li>
              ))}
            </ul>
            {attention.length > ALERTS_SHOWN && (
              <div className="mt-auto flex justify-end border-t border-line px-5 py-3 text-xs">
                <button type="button" onClick={() => setAllAlerts((v) => !v)} className={cx(linkCls, 'num')}>
                  {allAlerts ? 'Mostrar menos' : `Ver mais ${attention.length - ALERTS_SHOWN}`}
                  <ChevronRight className={cx('size-3.5 transition-transform', allAlerts ? '-rotate-90' : 'rotate-90')} aria-hidden />
                </button>
              </div>
            )}
          </div>) : <Empty icon={<Sparkles className="size-5" />} title="Está tudo em ordem">Sem faltas acumuladas nem pagamentos em atraso.</Empty>}
        </Panel>
        <Panel className="h-full order-2" title="Hoje no estúdio" meta={`${cap(new Date(`${data.today}T12:00:00`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))} · ${plural(live.length, 'aula', 'aulas')}`}
          action={<Link to="/agenda" className={linkCls}>Agenda <ArrowRight className="size-3.5" aria-hidden /></Link>} pad={false}>
          <div className="flex h-full flex-col">
          {data.todaySessions.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {data.todaySessions.map((s) => {
                const isNext = next?.key === s.key;
                const past = !s.cancelled && s.endTime <= hm;
                return (
                  <li key={s.key}>
                    <button onClick={() => nav(`/presencas?sessao=${encodeURIComponent(s.key)}`)}
                      className={cx('flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-raised', (s.cancelled || (past && !isNext)) && 'text-muted')}>
                      <span className={cx('num w-11 shrink-0 text-sm font-medium', isNext ? 'text-accent' : past ? 'text-muted' : 'text-ink')}>{s.startTime}</span>
                      <Dot color={L.modColor(s.modalityId)} />
                      <span className="min-w-0 flex-1">
                        <span className={cx('block truncate text-sm', s.cancelled && 'line-through', !past || isNext ? 'text-ink' : 'text-muted')}>{L.modName(s.modalityId)}</span>
                        <span className="block truncate text-xs text-muted">{L.tchName(s.teacherId)} · {s.room}</span>
                      </span>
                      <span className="hidden w-[104px] shrink-0 text-xs sm:block">
                        {isNext ? <span className="inline-flex items-center gap-1 font-medium text-accent"><Clock3 className="size-3.5" aria-hidden />{running ? 'A decorrer' : 'A seguir'}</span>
                          : s.cancelled ? <span className="text-muted">Cancelada</span>
                          : s.teacherId !== s.originalTeacherId ? <span className="text-ink">Substituição</span>
                          : past ? <span className="text-muted">{s.recorded ? 'Presenças feitas' : 'Presenças por marcar'}</span>
                          : s.booked >= s.capacity ? <span className="text-ink">Cheia</span>
                          : s.booked / s.capacity < 0.4 ? <span className="text-ink">Pouca procura</span>
                          : <span className="text-muted">{plural(s.capacity - s.booked, 'vaga', 'vagas')}</span>}
                      </span>
                      {!s.cancelled && (s.recorded > 0 ? <span className="num w-[92px] shrink-0 text-right text-xs text-muted">{s.present}/{s.booked} presentes</span> : <Occupancy booked={s.booked} capacity={s.capacity} />)}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon={<CalendarCheck2 className="size-5" />} title="Dia livre">Não há aulas hoje. Aproveita para pôr as tarefas em dia.</Empty>
          )}
          </div>
        </Panel>
        <Panel className="h-full order-5" title="Ocupação por modalidade" meta={`${g.isCurrent ? 'Aulas dadas este mês' : 'Aulas do mês'}${full ? ` · meta de ${pct0(g.targets.occupancy)}` : ''}`}
          action={can('vagas') ? <Link to="/vagas" className={linkCls}>Vagas <ArrowRight className="size-3.5" aria-hidden /></Link> : undefined}>
          {occRows.length ? <RateBars rows={occRows} /> : <p className="text-sm text-muted">Ainda não houve aulas neste mês.</p>}
        </Panel>
        {can('tarefas') && <Panel className="h-full order-6" title="As tuas tarefas" action={<Link to="/tarefas" className={linkCls}>Ver todas <ArrowRight className="size-3.5" aria-hidden /></Link>} pad={false}>
          {data.myTasks.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {data.myTasks.map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-5 py-3">
                  {t.source === 'manual' ? <ListTodo className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden /> : <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-label="Criada por automação" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug text-ink">{t.clientId && t.clientName ? <TextWithClients text={t.title} clients={[{ id: t.clientId, name: t.clientName }]} /> : t.title}</p>
                    {t.dueDate && <p className={cx('num mt-0.5 text-xs', t.dueDate < data.today ? 'text-danger' : 'text-muted')}>Prazo {dateShort(t.dueDate)}</p>}
                  </div>
                  {t.priority === 'alta' && <Badge tone="danger">Alta</Badge>}
                </li>
              ))}
            </ul>
          ) : <Empty icon={<ListTodo className="size-5" />} title="Nada pendente">Não tens tarefas atribuídas.</Empty>}
        </Panel>}
        <Panel className="h-full order-7 xl:col-span-2" title="Atividade recente" pad={false}>
          <ul className="divide-y divide-line border-t border-line">
            {data.activity.slice(0, 6).map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                <span className={cx('grid size-8 shrink-0 place-items-center rounded-full [&>svg]:size-4', CHIP[(ACT[a.kind] ?? ACT.agenda).chip])} aria-hidden>{(ACT[a.kind] ?? ACT.agenda).icon}</span>
                <div className="min-w-0">
                  <p className="text-sm leading-snug text-ink"><TextWithClients text={a.message} clients={people} /></p>
                  <p className="mt-0.5 text-xs text-muted">{relative(a.createdAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {editing && <GoalsModal g={g} onClose={() => setEditing(false)} />}
    </div>
  );
}
