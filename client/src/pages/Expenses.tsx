import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Lock, Pencil, Plus, CalendarX2, Receipt, Repeat, Trash2, TrendingUp, UserRound, Wallet } from 'lucide-react';
import type { Expense, ExpenseCategory } from '@shared/types';
import { EXPENSE_CATEGORIES, type OpOutput } from '@shared/services';
import { todayISO } from '@shared/dates';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateShort, eur, eur0, monthLabel } from '@/lib/format';
import { Badge, Button, Checkbox, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Select, Spinner, Textarea, cx } from '@/components/ui';
import { SummaryCards } from '@/components/SummaryCards';
import { ProfitColumns } from '@/components/charts';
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
const signed = (n: number) => (n < 0 ? `−${eur(Math.abs(n))}` : eur(n));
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

/** Do recebido ao lucro: cada linha com a sua barra, à escala do recebido (ou dos custos, se forem maiores). */
function ProfitSteps({ data }: { data: Data }) {
  const t = data.totals;
  const scale = Math.max(t.revenue, t.costs, 1);
  const rows = [
    { key: 'rev', label: 'Recebido', value: t.revenue, sign: '', bar: 'bg-chart', to: '/faturacao' },
    { key: 'exp', label: 'Despesas registadas', value: -t.expenses, sign: '−', bar: 'bg-ink/25', to: undefined },
    { key: 'tch', label: 'Professores', value: -t.teachers, sign: '−', bar: 'bg-ink/25', to: '/professores' },
  ];
  return (
    <div>
      <ul className="space-y-3.5">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              {r.to ? <Link to={r.to} className="text-ink hover:underline">{r.label}</Link> : <span className="text-ink">{r.label}</span>}
              <span className="num font-medium text-ink">{r.value ? r.sign : ''}{eur(Math.abs(r.value))}</span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-raised">
              <div className={cx('anim-grow h-full rounded-full', r.bar)} style={{ width: `${(Math.abs(r.value) / scale) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-3">
        <span className="text-sm font-semibold text-ink">Lucro real</span>
        <span className={cx('num text-xl font-semibold', t.profit < 0 ? 'text-danger' : 'text-ink')}>{signed(t.profit)}</span>
      </div>
      {data.isCurrent && data.pending > 0 && (
        <p className="mt-3 rounded-2xl bg-raised px-3.5 py-2.5 text-xs leading-relaxed text-muted">
          Ainda há <span className="num font-medium text-ink">{eur(data.pending)}</span> em faturas deste mês por receber.
          Se forem pagas, o lucro passa para <span className={cx('num font-medium', t.profit + data.pending < 0 ? 'text-danger' : 'text-ink')}>{signed(t.profit + data.pending)}</span>.
        </p>
      )}
    </div>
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
  return (
    <div>
      <PageHeader title="Despesas e lucro"
        description="O que entra, o que sai e o que fica. Os professores entram nas contas automaticamente, a partir da agenda."
        actions={<><MonthPicker month={month} onChange={setMonth} /><Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Nova despesa</Button></>} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : data && t ? (
        <>
          <SummaryCards items={[
            { label: 'Lucro real', value: signed0(t.profit), icon: <TrendingUp />, tone: data.isFuture ? undefined : t.profit < 0 ? 'alert' : 'highlight',
              hint: data.isFuture ? 'só com os custos já previstos' : t.profit < 0 ? (data.isCurrent ? 'prejuízo até hoje' : 'prejuízo no mês') : t.margin === null ? 'sem receita neste mês' : `margem de ${pct0(t.margin)}` },
            { label: 'Recebido', value: eur0(t.revenue), icon: <Wallet />, to: '/faturacao', hint: data.isFuture ? 'o mês ainda não começou' : data.pending > 0 ? `+ ${eur0(data.pending)} por receber` : 'tudo recebido' },
            { label: 'Despesas', value: eur0(t.expenses), icon: <Receipt />, hint: data.recurringTotal > 0 ? `${eur0(data.recurringTotal)} fixas/mês` : 'sem despesas fixas' },
            { label: 'Professores', value: eur0(t.teachers), icon: <UserRound />, to: '/professores', hint: data.isCurrent ? 'aulas até hoje' : data.isFuture ? 'só valores fixos' : 'aulas dadas' },
          ]} />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <Panel className="h-full" title={`Contas de ${monthLabel(month)}`} meta={data.isCurrent ? 'Mês em curso: recebido e professores até hoje, despesas do mês inteiro.' : data.isFuture ? 'Mês futuro: só as despesas mensais e os ordenados fixos já previstos.' : 'Mês fechado.'}>
              <ProfitSteps data={data} />
            </Panel>

            <Panel className="h-full" title="Lucro nos últimos seis meses"
              meta={`${signed(data.history.reduce((n, h) => n + h.profit, 0))} no total${data.isCurrent ? ', com o mês em curso até hoje' : ''}`}>
              <ProfitColumns
                label={`Lucro por mês: ${data.history.map((h) => `${monthShort(h.month)} ${signed(h.profit)}`).join(', ')}`}
                data={data.history.map((h) => ({
                  key: h.month, label: monthShort(h.month), value: h.profit, current: h.month === month,
                  tip: `${monthLabel(h.month)}: recebido ${eur0(h.revenue)}, despesas ${eur0(h.expenses)}, professores ${eur0(h.teachers)}, lucro ${signed(h.profit)}`,
                }))} />
            </Panel>

            <Panel className="h-full" title="Para onde vai o dinheiro" meta={t.costs > 0 ? `${eur0(t.costs)} em custos neste mês` : undefined}>
              {t.costs > 0 ? (
                <ul className="space-y-3">
                  {[...data.byCategory.map((c) => ({ key: c.category, label: c.label, total: c.total })), ...(t.teachers > 0 ? [{ key: 'teachers', label: 'Professores (agenda)', total: t.teachers }] : [])]
                    .sort((a, b) => b.total - a.total)
                    .map((c) => (
                      <li key={c.key}>
                        <div className="flex items-baseline justify-between gap-3 text-[13px]">
                          <span className="truncate text-ink">{c.label}</span>
                          <span className="num whitespace-nowrap text-muted"><span className="text-ink">{eur(c.total)}</span> · {pct0(c.total / t.costs)}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 rounded-full bg-raised" role="meter" aria-label={`${c.label}: ${pct0(c.total / t.costs)} dos custos`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((c.total / t.costs) * 100)}>
                          <div className="anim-grow h-full rounded-full bg-chart/75" style={{ width: `${(c.total / t.costs) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                </ul>
              ) : <p className="text-sm text-muted">Ainda não há custos neste mês.</p>}
            </Panel>

            <Panel className="h-full" title="Despesas do mês" meta={data.items.length ? `${data.items.length} ${data.items.length === 1 ? 'despesa' : 'despesas'} · ${eur(t.expenses)}` : undefined} pad={false}
              action={<button className="inline-flex shrink-0 items-center gap-1 text-[13px] text-accent hover:underline" onClick={() => setEditing('new')}>Registar <ArrowRight className="size-3.5" aria-hidden /></button>}>
              {data.items.length ? (
                <ul className="divide-y divide-line border-t border-line">
                  {data.items.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="num w-12 shrink-0 text-xs text-muted">{dateShort(e.occurrence)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink">
                          <span className="truncate">{e.description}</span>
                          {e.recurring && <Badge className="gap-1"><Repeat className="size-3" aria-hidden />Mensal</Badge>}
                        </p>
                        <p className="truncate text-xs text-muted">{[CATEGORY_LABEL[e.category], e.supplier].filter(Boolean).join(' · ')}</p>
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
