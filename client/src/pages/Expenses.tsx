import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Lock, Pencil, Plus, CalendarX2, Receipt, Repeat, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import type { Expense, ExpenseCategory } from '@shared/types';
import { EXPENSE_CATEGORIES, type OpOutput } from '@shared/services';
import { todayISO } from '@shared/dates';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateShort, eur, eur0, monthLabel } from '@/lib/format';
import { Badge, Button, Checkbox, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Select, Spinner, Textarea, cx } from '@/components/ui';
import { InOutLines } from '@/components/charts';
import { useToast } from '@/components/toast';
import { useConfirm } from '@/components/confirm';
import { MonthPicker } from './Teachers';

/*
 * Despesas e lucro: o dono do estúdio regista o que paga (renda, anúncios, limpeza, …) e vê o lucro real do mês:
 * recebido − despesas − professores. Os professores não se registam aqui: vêm da agenda (página Professores).
 */

type Data = OpOutput<'expenses.month'>;
type Item = Data['items'][number];

const CATEGORY_LABEL = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.value, c.label])) as Record<ExpenseCategory, string>;
const pct0 = (n: number) => `${Math.round(n * 100)} %`;
const signed0 = (n: number) => (n <= -0.5 ? `−${eur0(Math.abs(n))}` : eur0(Math.max(0, n)));
const monthShort = (m: string) => {
  const s = new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'short' }).replace('.', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function ExpenseForm({ expense, month, onClose }: { expense?: Expense; month: string; onClose: () => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const today = todayISO();
  // Nova despesa: hoje, se estiveres no mês corrente; senão o dia 1 do mês que estás a ver.
  const defaultDate = today.slice(0, 7) === month ? today : `${month}-01`;
  const [d, setD] = useState({
    category: expense?.category ?? ('publicidade' as ExpenseCategory), description: expense?.description ?? '', supplier: expense?.supplier ?? '',
    amount: expense ? String(expense.amount).replace('.', ',') : '', date: expense?.date ?? defaultDate, recurring: expense?.recurring ?? false, note: expense?.note ?? '',
  });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  async function save() {
    setError('');
    try {
      if (expense) await run('expenses.update', { id: expense.id, ...d });
      else await run('expenses.create', d);
      toast(expense ? 'Despesa atualizada.' : 'Despesa registada.');
      onClose();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Modal open onClose={onClose} title={expense ? 'Editar despesa' : 'Nova despesa'} wide
      description={expense?.recurring ? 'É uma despesa mensal: as alterações valem para todos os meses em que conta.' : 'Regista o valor pago, com IVA.'}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={save}>{expense ? 'Guardar' : 'Registar despesa'}</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Categoria">{(id) => (
          <Select id={id} value={d.category} onChange={(e) => set('category', e.target.value as ExpenseCategory)}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
        )}</Field>
        <Field label="Valor pago (€) *">{(id) => <Input id={id} inputMode="decimal" placeholder="0,00" value={d.amount} onChange={(e) => set('amount', e.target.value)} />}</Field>
        <div className="sm:col-span-2">
          <Field label="Descrição *">{(id) => <Input id={id} placeholder="Ex.: Anúncios no Instagram de novembro" value={d.description} onChange={(e) => set('description', e.target.value)} />}</Field>
        </div>
        <Field label="Fornecedor">{(id) => <Input id={id} placeholder="Ex.: Meta, senhorio, contabilista" value={d.supplier} onChange={(e) => set('supplier', e.target.value)} />}</Field>
        <Field label={d.recurring ? 'Primeiro pagamento' : 'Data'}>{(id) => <Input id={id} type="date" value={d.date} onChange={(e) => set('date', e.target.value)} />}</Field>
        <div className="sm:col-span-2">
          <Checkbox label="Repete todos os meses" checked={d.recurring} onChange={(v) => set('recurring', v)}
            description="Para custos fixos como a renda, a limpeza ou subscrições. Conta em todos os meses a partir desta data, até a terminares." />
        </div>
        <div className="sm:col-span-2"><Field label="Nota">{(id) => <Textarea id={id} rows={2} value={d.note} onChange={(e) => set('note', e.target.value)} />}</Field></div>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function Panel({ title, meta, action, children, className, pad = true }: { title: string; meta?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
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

/** Cores das categorias de custos: tons da mesma família, do mais forte ao mais suave. */
const CAT_COLORS = ['rgb(var(--ink))', 'rgb(var(--accent))', 'rgb(var(--goal-active, var(--accent)))', 'rgb(var(--goal-clients, var(--accent-soft)))', 'rgb(var(--muted) / 0.55)', 'rgb(var(--raised))'];

/** O resultado do mês em destaque: o número, o que entrou contra o que saiu, e o que falta receber. */
function ResultHero({ data }: { data: Data }) {
  const t = data.totals;
  const loss = t.profit < 0;
  const scale = Math.max(t.revenue, t.costs, 1);
  const w = (n: number) => `${Math.max(n > 0 ? 1.5 : 0, (n / scale) * 100)}%`;
  const prev = data.previous;
  const status = data.isFuture ? 'Previsão com os custos já conhecidos'
    : loss ? (data.isCurrent ? 'Prejuízo até hoje' : 'Prejuízo no mês')
      : t.margin === null ? 'Sem receita neste mês' : `Lucro · margem de ${pct0(t.margin)}`;
  return (
    <section className="panel mb-5 grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10" aria-label="Resultado do mês">
      <div className="flex flex-col">
        <p className="text-sm text-muted">Resultado de {monthLabel(data.month)}</p>
        <p className={cx('num mt-2 text-[44px] font-semibold leading-none tracking-tight sm:text-[52px]', loss ? 'text-loss-ink' : 'text-ink')}>{signed0(t.profit)}</p>
        <p className="mt-3">
          <span className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium', loss ? 'bg-loss/20 text-loss-ink' : 'bg-accent-soft text-ink')}>
            {loss ? <TrendingDown className="size-3.5" aria-hidden /> : <TrendingUp className="size-3.5" aria-hidden />}{status}
          </span>
        </p>
        <p className="mt-auto pt-5 text-sm text-muted">
          No mês passado: <span className={cx('num font-medium', prev.profit < 0 ? 'text-loss-ink' : 'text-ink')}>{signed0(prev.profit)}</span>
          {prev.revenue > 0 && <> com <span className="num text-ink">{eur0(prev.revenue)}</span> recebidos</>}.
        </p>
      </div>

      <div className="flex flex-col justify-center">
        <div className="space-y-4">
          <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <Link to="/faturacao" className="font-medium text-ink hover:underline">Entrou</Link>
              <span className="num font-semibold text-ink">{eur(t.revenue)}</span>
            </div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-raised">
              <div className="anim-grow h-full rounded-full bg-accent" style={{ width: w(t.revenue) }} />
            </div>
            {data.pending > 0 && !data.isFuture && <p className="mt-1.5 text-xs text-muted">+ <span className="num">{eur(data.pending)}</span> em faturas deste mês por receber</p>}
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-ink">Saiu</span>
              <span className="num font-semibold text-ink">{eur(t.costs)}</span>
            </div>
            <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-raised" role="img" aria-label={`Despesas ${eur(t.expenses)}, professores ${eur(t.teachers)}`}>
              <div className="anim-grow h-full bg-ink" style={{ width: `${(t.expenses / scale) * 100}%` }} />
              <div className="anim-grow h-full bg-ink/30" style={{ width: `${(t.teachers / scale) * 100}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-ink" aria-hidden />Despesas <span className="num text-ink">{eur0(t.expenses)}</span></span>
              <Link to="/professores" className="flex items-center gap-1.5 hover:text-ink"><span className="size-2 rounded-full bg-ink/30" aria-hidden />Professores <span className="num text-ink">{eur0(t.teachers)}</span></Link>
            </div>
          </div>
        </div>
        <p className="mt-5 rounded-2xl bg-raised/70 px-4 py-3 text-xs leading-relaxed text-muted">
          {data.isFuture ? 'Mês futuro: só as despesas mensais e os ordenados fixos já previstos.'
            : data.isCurrent
              ? <>Recebido e professores até hoje, despesas do mês inteiro.{data.pending > 0 && <> Se as faturas em aberto forem pagas, o resultado passa para <span className={cx('num font-medium', t.profit + data.pending < 0 ? 'text-loss-ink' : 'text-ink')}>{signed0(t.profit + data.pending)}</span>.</>}</>
              : 'Mês fechado: tudo o que foi recebido, pago e dado em aulas.'}
        </p>
      </div>
    </section>
  );
}

export function Expenses() {
  const { isAdmin } = useApp();
  const [month, setMonth] = useState(() => todayISO().slice(0, 7));
  const { data, error, loading, reload } = useOp('expenses.month', { month }, { enabled: isAdmin });
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const { run } = useMutation();
  const toast = useToast();
  const confirm = useConfirm();

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="Despesas e lucro" />
        <div className="panel"><Empty icon={<Lock className="size-5" />} title="Só para administradores">As contas do estúdio só estão visíveis para quem gere o estúdio.</Empty></div>
      </div>
    );
  }

  async function stop(e: Item) {
    const ok = await confirm({
      title: `Terminar "${e.description}"?`,
      message: `Deixa de contar a partir de ${monthLabel(month)}. Os meses anteriores ficam como estão.`,
      confirmLabel: 'Terminar',
    });
    if (!ok.ok) return;
    try { await run('expenses.stop', { id: e.id, fromMonth: month }); toast('Despesa mensal terminada.'); } catch (err) { toast((err as Error).message, 'error'); }
  }
  async function remove(e: Item) {
    const ok = await confirm({
      title: `Apagar "${e.description}"?`,
      message: e.recurring
        ? 'É uma despesa mensal: desaparece de todos os meses, incluindo os anteriores. Para manter o histórico, usa "Terminar".'
        : 'A despesa deixa de contar nas contas deste mês.',
      confirmLabel: 'Apagar', danger: true,
    });
    if (!ok.ok) return;
    try { await run('expenses.remove', { id: e.id }); toast('Despesa apagada.'); } catch (err) { toast((err as Error).message, 'error'); }
  }

  const t = data?.totals;
  // Os meses antes de haver movimento (estúdio novo) não entram no gráfico.
  const firstActive = data ? data.history.findIndex((h) => h.revenue > 0 || h.costs > 0) : -1;
  const history = data && firstActive >= 0 ? data.history.slice(firstActive) : [];
  const allCosts = data && t ? [...data.byCategory.map((c) => ({ key: c.category, label: c.label, total: c.total })), ...(t.teachers > 0 ? [{ key: 'teachers', label: 'Professores (agenda)', total: t.teachers }] : [])]
    .sort((a, b) => b.total - a.total) : [];
  // As cinco maiores à vista; as restantes juntam-se numa linha só.
  const costs = allCosts.length > 6
    ? [...allCosts.slice(0, 5), { key: 'resto', label: `Outras ${allCosts.length - 5} categorias`, total: allCosts.slice(5).reduce((n, c) => n + c.total, 0) }]
    : allCosts;
  return (
    <div>
      <PageHeader title="Despesas e lucro"
        description="O que entra, o que sai e o que fica no mês."
        actions={<><MonthPicker month={month} onChange={setMonth} /><Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Nova despesa</Button></>} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : data && t ? (
        <>
          <ResultHero data={data} />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <Panel className="h-full xl:col-span-3" title="Últimos meses"
              meta={history.length > 1 ? `Entrou e saiu em cada mês, com o resultado por baixo. Total: ${signed0(history.reduce((n, h) => n + h.profit, 0))}.` : undefined}
              action={history.length > 1 ? (
                <div className="flex shrink-0 items-center gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full bg-accent" aria-hidden />Entrou</span>
                  <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-ink/55" aria-hidden />Saiu</span>
                </div>
              ) : undefined}>
              {history.length > 1 ? (
                <InOutLines format={signed0}
                  label={`Entrou e saiu por mês: ${history.map((h) => `${monthShort(h.month)} entrou ${eur0(h.revenue)}, saiu ${eur0(h.costs)}`).join('; ')}`}
                  data={history.map((h) => ({
                    key: h.month, label: monthShort(h.month), income: h.revenue, costs: h.costs, result: h.profit, current: h.month === month,
                    tip: `${monthLabel(h.month)}: entrou ${eur0(h.revenue)}, despesas ${eur0(h.expenses)}, professores ${eur0(h.teachers)}, resultado ${signed0(h.profit)}`,
                  }))} />
              ) : (
                <p className="py-10 text-center text-sm text-muted">O gráfico aparece quando houver mais do que um mês com movimento.</p>
              )}
            </Panel>

            <Panel className="h-full xl:col-span-2" title="Para onde vai o dinheiro" meta={t.costs > 0 ? `${eur0(t.costs)} em custos neste mês` : undefined}>
              {t.costs > 0 ? (
                <>
                  <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={costs.map((c) => `${c.label} ${pct0(c.total / t.costs)}`).join(', ')}>
                    {costs.map((c, i) => <div key={c.key} className="anim-grow h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(c.total / t.costs) * 100}%`, background: CAT_COLORS[Math.min(i, CAT_COLORS.length - 1)] }} />)}
                  </div>
                  <ul className="mt-4 divide-y divide-line/60">
                    {costs.map((c, i) => (
                      <li key={c.key} className="flex items-center gap-3 py-2.5 text-[13px]">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: CAT_COLORS[Math.min(i, CAT_COLORS.length - 1)] }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-ink">{c.label}</span>
                        <span className="num w-10 text-right text-muted">{pct0(c.total / t.costs)}</span>
                        <span className="num w-24 text-right font-medium text-ink">{eur(c.total)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="text-sm text-muted">Ainda não há custos neste mês.</p>}
            </Panel>

            <Panel className="h-full xl:col-span-5" title="Despesas do mês" meta={data.items.length ? `${data.items.length} ${data.items.length === 1 ? 'despesa' : 'despesas'} · ${eur(t.expenses)}` : undefined} pad={false}
              action={<button className="inline-flex shrink-0 items-center gap-1 text-[13px] text-accent hover:underline" onClick={() => setEditing('new')}>Registar <ArrowRight className="size-3.5" aria-hidden /></button>}>
              {data.items.length ? (
                <ul className="divide-y divide-line border-t border-line">
                  {data.items.map((e) => (
                    <li key={e.id} className="flex items-center gap-2 px-4 py-3 sm:gap-3 sm:px-5">
                      <span className="num hidden w-12 shrink-0 text-xs text-muted sm:block">{dateShort(e.occurrence)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink">
                          <span className="line-clamp-2 sm:truncate">{e.description}</span>
                          {e.recurring && <Badge className="hidden gap-1 sm:inline-flex"><Repeat className="size-3" aria-hidden />Mensal</Badge>}
                        </p>
                        <p className="truncate text-xs text-muted">
                          <span className="sm:hidden">{dateShort(e.occurrence)}{e.recurring ? ' · mensal' : ''} · </span>
                          {[CATEGORY_LABEL[e.category], e.supplier].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <span className="num shrink-0 text-sm font-medium text-ink">{eur(e.amount)}</span>
                      <div className="flex shrink-0 items-center">
                        <IconButton label={`Editar ${e.description}`} onClick={() => setEditing(e)}><Pencil className="size-4" /></IconButton>
                        {e.recurring && !e.firstMonth
                          ? <IconButton label={`Terminar ${e.description} a partir deste mês`} onClick={() => stop(e)}><CalendarX2 className="size-4" /></IconButton>
                          : <IconButton label={`Apagar ${e.description}`} onClick={() => remove(e)}><Trash2 className="size-4" /></IconButton>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon={<Receipt className="size-5" />} title="Sem despesas neste mês"
                  action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Registar despesa</Button>}>
                  Regista a renda, os anúncios e os outros custos para veres o lucro real.
                </Empty>
              )}
            </Panel>
          </div>
        </>
      ) : null}
      {editing && <ExpenseForm expense={editing === 'new' ? undefined : editing} month={month} onClose={() => setEditing(null)} />}
    </div>
  );
}
