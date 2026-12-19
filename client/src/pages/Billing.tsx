import { useState } from 'react';
import { ClientLink } from '@/components/ClientLink';
import { SummaryCards } from '@/components/SummaryCards';
import { AlertTriangle, Clock3, Wallet } from 'lucide-react';
import { Ban, Banknote, CalendarRange, FileText, Plus, Printer, Receipt as ReceiptIcon, Send, Trash2 } from 'lucide-react';
import type { InvoiceItem, PaymentMethod } from '@shared/types';
import { addDays, todayISO } from '@shared/dates';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateFull, eur, monthLabel, time } from '@/lib/format';
import { PaymentDetailsModal } from '@/components/PaymentDetails';
import { Badge, Button, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, Spinner, Textarea, cx } from '@/components/ui';
import { Link } from 'react-router-dom';
import { useToast } from '@/components/toast';
import { MonthPicker } from './Teachers';
import { Logo } from '@/components/Layout';
import { useConfirm } from '@/components/confirm';
import { STATIC } from '@/lib/env';
import { activeDiscount, discountAmount } from '@shared/services';
import { DiscountFields, discountText, emptyDiscount, parseValue, type DiscountDraft } from '@/components/DiscountFields';

const METHODS: PaymentMethod[] = ['MB WAY', 'Multibanco', 'Numerário', 'Transferência', 'Cartão'];
const PLAN_PRICES = [
  { label: 'Mensal 1x/semana', price: 75 }, { label: 'Mensal 2x/semana', price: 119 }, { label: 'Ilimitado', price: 159 },
  { label: 'Pack 10 aulas', price: 190 }, { label: 'Aula avulsa Reformer', price: 28 }, { label: 'Aula avulsa Mat', price: 16 },
];

function InvoiceForm({ onClose }: { onClose: () => void }) {
  const { isAdmin } = useApp();
  const clients = useOp('clients.list', {});
  const [discount, setDiscount] = useState<DiscountDraft>(emptyDiscount);
  const { run, pending } = useMutation();
  const toast = useToast();
  const [clientId, setClientId] = useState('');
  const [items, setItems] = useState<Array<{ description: string; quantity: string; unitPrice: string }>>([{ description: '', quantity: '1', unitPrice: '' }]);
  const [dueDate, setDueDate] = useState(addDays(todayISO(), 8));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const parsed: InvoiceItem[] = items.map((i) => ({ description: i.description, quantity: Number(i.quantity.replace(',', '.')) || 0, unitPrice: Number(i.unitPrice.replace(',', '.')) || 0 }));
  const subtotal = parsed.reduce((n, i) => n + i.quantity * i.unitPrice, 0);
  const discountValue = discount.type ? discountAmount(subtotal, { type: discount.type, value: parseValue(discount.value) }) : 0;
  const total = subtotal - discountValue;
  // Ao escolher o cliente: linha da mensalidade do plano dele (se a fatura estiver vazia) e o desconto da ficha.
  function pickClient(id: string) {
    setClientId(id);
    const c = (clients.data ?? []).find((x) => x.id === id);
    if (!c) { setDiscount(emptyDiscount()); return; }
    const plan = PLAN_PRICES.find((p) => p.label === c.plan);
    const empty = items.every((x) => !x.description && !x.unitPrice);
    if (plan && empty) setItems([{ description: `${plan.label} · ${monthLabel(todayISO().slice(0, 7))}`, quantity: '1', unitPrice: String(plan.price) }]);
    const rule = activeDiscount(c, todayISO());
    setDiscount(rule ? { type: rule.type, value: String(rule.value).replace('.', ','), reason: rule.reason } : emptyDiscount());
  }
  const clientRule = (() => { const c = (clients.data ?? []).find((x) => x.id === clientId); return c ? activeDiscount(c, todayISO()) : null; })();
  const setItem = (idx: number, k: 'description' | 'quantity' | 'unitPrice', v: string) => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, [k]: v } : x)));

  return (
    <Modal open wide onClose={onClose} title="Nova fatura" description="Faturação manual: o recibo interno é emitido quando registares o pagamento."
      footer={<><span className="num mr-auto self-center text-sm">{discountValue > 0 && <span className="mr-3 text-muted">{eur(subtotal)} − {eur(discountValue)}</span>}Total <span className="ml-1 text-lg font-medium">{eur(total)}</span></span><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={async () => {
        setError('');
        // Admin: envia o desconto escolhido (ou nenhum). Equipa: o servidor aplica o desconto da ficha.
        const disc = isAdmin ? (discount.type ? { type: discount.type, value: parseValue(discount.value), note: discount.reason } : null) : undefined;
        try { const inv = await run('billing.create', { clientId, items: parsed, dueDate, note, discount: disc }); toast(`Fatura ${inv.number} emitida.`); onClose(); } catch (e) { setError((e as Error).message); }
      }}>Emitir fatura</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_180px]">
          <Field label="Cliente *">{(id) => <Select id={id} value={clientId} onChange={(e) => pickClient(e.target.value)}><option value="">Escolhe…</option>{(clients.data ?? []).filter((c) => !c.anonymizedAt).map((c) => <option key={c.id} value={c.id}>{c.name}{c.nif ? ` · NIF ${c.nif}` : ''}</option>)}</Select>}</Field>
          <Field label="Vencimento">{(id) => <Input id={id} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}</Field>
        </div>
        <div>
          <p className="label">Atalhos</p>
          <div className="flex flex-wrap gap-2">
            {PLAN_PRICES.map((p) => (
              <button key={p.label} type="button" onClick={() => setItems((xs) => [...xs.filter((x) => x.description || x.unitPrice), { description: p.label, quantity: '1', unitPrice: String(p.price) }])}
                className="rounded-full border border-line px-3 py-1 text-xs text-muted transition-colors hover:border-accent/60 hover:text-ink">
                {p.label} · <span className="num">{eur(p.price)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_70px_100px_36px] gap-2 text-xs text-muted"><span>Descrição</span><span>Qtd.</span><span>Preço (€)</span><span /></div>
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_70px_100px_36px] gap-2">
              <Input aria-label="Descrição" value={it.description} onChange={(e) => setItem(idx, 'description', e.target.value)} placeholder="Ex.: Mensal 2x/semana · dezembro" />
              <Input aria-label="Quantidade" inputMode="decimal" value={it.quantity} onChange={(e) => setItem(idx, 'quantity', e.target.value)} />
              <Input aria-label="Preço unitário" inputMode="decimal" value={it.unitPrice} onChange={(e) => setItem(idx, 'unitPrice', e.target.value)} />
              <button type="button" aria-label="Remover linha" disabled={items.length === 1} onClick={() => setItems((xs) => xs.filter((_, i) => i !== idx))} className="flex items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-danger disabled:opacity-30"><Trash2 className="size-4" /></button>
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setItems((xs) => [...xs, { description: '', quantity: '1', unitPrice: '' }])}>Adicionar linha</Button>
        </div>
        <fieldset className="space-y-3 rounded-2xl border border-line p-4">
          <legend className="px-1 text-sm font-medium">Desconto</legend>
          <p className="text-xs text-muted">
            {clientRule ? `Desconto da ficha: ${discountText(clientRule.type, clientRule.value, clientRule.reason)}.` : clientId ? 'Este cliente não tem desconto na ficha.' : 'Escolhe o cliente para ver o desconto da ficha.'}
            {!isAdmin && ' Só administradores podem mudar o desconto de uma fatura.'}
          </p>
          <DiscountFields value={discount} onChange={setDiscount} disabled={!isAdmin} />
          {discountValue > 0 && <p className="num text-sm">Desconto nesta fatura: <span className="font-medium">−{eur(discountValue)}</span></p>}
        </fieldset>
        <Field label="Nota interna">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[60px]" />}</Field>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

/** Mês que faz sentido faturar: a partir do dia 20 já se prepara o mês seguinte. */
function billingMonth() {
  const t = todayISO();
  return Number(t.slice(8)) >= 20 ? addDays(`${t.slice(0, 7)}-28`, 7).slice(0, 7) : t.slice(0, 7);
}

/** Faturas das mensalidades de todos os clientes, revistas numa lista e emitidas de uma vez. */
function MonthInvoicesModal({ onClose }: { onClose: () => void }) {
  const [month, setMonth] = useState(billingMonth);
  const { data, error, loading } = useOp('billing.prepareMonth', { month });
  const { run, pending } = useMutation();
  const toast = useToast();
  const [off, setOff] = useState<Set<string>>(new Set());
  const todo = (data?.rows ?? []).filter((r) => !r.done);
  const picked = todo.filter((r) => !off.has(r.clientId));
  const total = picked.reduce((n, r) => n + r.total, 0);
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <Modal open wide onClose={onClose} title="Faturar o mês" description="Mensalidades de todos os clientes ativos, com o preço do plano e o desconto da ficha de cada um."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} disabled={!picked.length} icon={<FileText className="size-4" />} onClick={async () => {
        try {
          const r = await run('billing.issueMonth', { month, clientIds: picked.map((x) => x.clientId) });
          toast(`${r.count} faturas emitidas (${eur(r.total)}).`); onClose();
        } catch (e) { toast((e as Error).message, 'error'); }
      }}>{picked.length ? `Emitir ${picked.length} ${picked.length === 1 ? 'fatura' : 'faturas'} · ${eur(total)}` : 'Nada por emitir'}</Button></>}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <MonthPicker month={month} onChange={(m) => { setMonth(m); setOff(new Set()); }} />
        {data && <p className="num text-sm text-muted">{data.rows.length - todo.length} já faturadas · {todo.length} por faturar</p>}
      </div>
      {error ? <ErrorBox message={error} /> : loading && !data ? <Spinner /> : data && !data.rows.length ? (
        <Empty icon={<CalendarRange className="size-5" />} title={data.plansWithoutPrice ? 'Faltam os preços das mensalidades' : 'Ninguém com mensalidade'}
          action={data.plansWithoutPrice && <Link to="/estudio" className="text-sm text-accent hover:underline">Preencher na ficha do estúdio</Link>}>
          {data.plansWithoutPrice ? 'Indica o preço de cada plano mensal na ficha do estúdio.' : 'Não há clientes ativos com um plano mensal.'}
        </Empty>
      ) : data && (
        <ul className="max-h-[52vh] divide-y divide-line overflow-y-auto rounded-2xl border border-line">
          {data.rows.map((r) => (
            <li key={r.clientId}>
              <label className={cx('flex items-center gap-3 px-4 py-2.5 text-sm', r.done ? 'text-muted' : 'cursor-pointer hover:bg-raised/60')}>
                <input type="checkbox" disabled={r.done} checked={!r.done && !off.has(r.clientId)} onChange={() => toggle(r.clientId)} className="size-4 shrink-0 accent-[rgb(var(--accent))]" />
                <span className="min-w-0 flex-1">
                  <ClientLink id={r.clientId} name={r.name} className={cx('block truncate font-medium', !r.done && 'text-ink')} />
                  <span className="block truncate text-xs text-muted">{r.plan}{r.special ? ` · preço especial (${r.special})` : r.discount > 0 && ` · desconto de ${eur(r.discount)}`}</span>
                </span>
                {r.done ? <Badge>Já faturada</Badge> : <span className="num font-medium text-ink">{eur(r.total)}</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function PayModal({ invoice, onClose, onPaid }: { invoice: { id: string; number: string; total: number; clientName: string }; onClose: () => void; onPaid: (receiptId: string) => void }) {
  const [method, setMethod] = useState<PaymentMethod>('MB WAY');
  const { run, pending } = useMutation();
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title={`Registar pagamento · ${invoice.number}`} description={`${invoice.clientName} · ${eur(invoice.total)}`}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} icon={<ReceiptIcon className="size-4" />} onClick={async () => {
        try { const r = await run('billing.markPaid', { id: invoice.id, method }); toast(`Recibo ${r.number} emitido.`); onPaid(r.id); } catch (e) { toast((e as Error).message, 'error'); }
      }}>Emitir recibo</Button></>}>
      <Field label="Método de pagamento">{(id) => <Select id={id} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</Select>}</Field>
    </Modal>
  );
}

function ReceiptModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = useOp('billing.receipt', { id });
  return (
    <Modal open wide onClose={onClose} title={data ? `Recibo ${data.receipt.number}` : 'Recibo'}
      footer={<><Button onClick={onClose}>Fechar</Button>{!STATIC && <Button variant="primary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Imprimir</Button>}</>}>
      {!data ? <Spinner /> : (
        <div className="print-area rounded-2xl border border-line p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <Logo />
              <p className="mt-2 text-xs leading-relaxed text-muted">{[data.studio.legalName, data.studio.address, [data.studio.postalCode, data.studio.city].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}<br /><span className="num">NIF {data.studio.nif.replace(/(\d{3})(?=\d)/g, '$1 ')}</span></p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted">Recibo interno</p>
              <p className="num text-xl font-medium">{data.receipt.number}</p>
              <p className="num text-xs text-muted">{dateFull(data.receipt.issuedAt)} · {time(data.receipt.issuedAt)}</p>
            </div>
          </div>
          <div className="mt-6 grid gap-4 border-y border-line/70 py-4 text-sm sm:grid-cols-2">
            <div><p className="text-xs text-muted">Recebemos de</p><p className="font-medium">{data.client?.name ?? '—'}</p>{data.client?.nif && <p className="num text-muted">NIF {data.client.nif}</p>}{data.client?.address && <p className="text-muted">{data.client.address}</p>}</div>
            <div className="sm:text-right"><p className="text-xs text-muted">Referente a</p><p className="num font-medium">Fatura {data.invoice.number}</p><p className="text-muted">Pago por {data.receipt.method}</p></div>
          </div>
          <table className="mt-4 w-full text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="py-2 font-medium">Descrição</th><th className="py-2 text-right font-medium">Qtd.</th><th className="py-2 text-right font-medium">Preço</th><th className="py-2 text-right font-medium">Total</th></tr></thead>
            <tbody>{data.invoice.items.map((i, k) => <tr key={k} className="border-t border-line/50"><td className="py-2">{i.description}</td><td className="num py-2 text-right">{i.quantity}</td><td className="num py-2 text-right">{eur(i.unitPrice)}</td><td className="num py-2 text-right">{eur(i.quantity * i.unitPrice)}</td></tr>)}</tbody>
          </table>
          {(data.invoice.discount ?? 0) > 0 && (
            <div className="num mt-3 space-y-1 border-t border-line/50 pt-3 text-right text-sm">
              <p className="text-muted">Subtotal {eur(data.invoice.subtotal ?? data.invoice.total + (data.invoice.discount ?? 0))}</p>
              <p className="text-muted">{data.invoice.discountNote || 'Desconto'} −{eur(data.invoice.discount ?? 0)}</p>
            </div>
          )}
          <div className="mt-4 flex justify-end"><p className="num text-lg font-medium">Total recebido {eur(data.receipt.amount)}</p></div>
          <p className="mt-6 text-xs leading-relaxed text-muted">Emitido por {data.issuedBy}. Documento interno de quitação: não substitui a fatura emitida em programa certificado pela AT.</p>
        </div>
      )}
    </Modal>
  );
}

export function Billing() {
  const { isAdmin } = useApp();
  const toast = useToast();
  const ask = useConfirm();
  const { run } = useMutation();
  const [month, setMonth] = useState(() => todayISO().slice(0, 7));
  const [tab, setTab] = useState<'faturas' | 'recibos'>('faturas');
  const [status, setStatus] = useState<'todas' | 'pendente' | 'em atraso' | 'pago' | 'anulado'>('todas');
  const summary = useOp('billing.summary', { month });
  const invoices = useOp('billing.list', { status, month: status === 'em atraso' || status === 'pendente' ? undefined : month });
  const receipts = useOp('billing.receipts', undefined, { enabled: tab === 'recibos' });
  const [creating, setCreating] = useState(false);
  const [monthly, setMonthly] = useState(false);
  const [paying, setPaying] = useState<{ id: string; number: string; total: number; clientName: string } | null>(null);
  const [payInfo, setPayInfo] = useState<string | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const s = summary.data;

  return (
    <div>
      <PageHeader title="Faturação" description="Faturas e recibos, com o pagamento num clique."
        actions={<><MonthPicker month={month} onChange={setMonth} /><Button icon={<CalendarRange className="size-4" />} onClick={() => setMonthly(true)}>Faturar o mês</Button><Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nova fatura</Button></>} />
      {s && (
        <SummaryCards items={[
          { label: `Recebido em ${monthLabel(month).split(' ')[0]}`, value: eur(s.collected), hint: `${s.receipts} recibos`, icon: <Wallet />, tone: 'highlight' },
          { label: 'Faturado no mês', value: eur(s.issued), icon: <FileText /> },
          { label: 'Por receber (total)', value: eur(s.pending), hint: `${s.pendingCount} faturas`, icon: <Clock3 /> },
          { label: 'Em atraso', value: eur(s.overdue), hint: `${s.overdueCount} faturas`, icon: <AlertTriangle />, tone: s.overdueCount ? 'alert' : undefined },
        ]} />
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented label="Documentos" value={tab} onChange={setTab} options={[{ value: 'faturas', label: 'Faturas' }, { value: 'recibos', label: 'Recibos' }]} />
        {tab === 'faturas' && <Segmented label="Estado" value={status} onChange={setStatus} options={[
          { value: 'todas', label: 'Todas' }, { value: 'pendente', label: 'Pendentes' }, { value: 'em atraso', label: 'Em atraso' }, { value: 'pago', label: 'Pagas' }, { value: 'anulado', label: 'Anuladas' },
        ]} />}
      </div>

      {tab === 'faturas' ? (
        invoices.error ? <ErrorBox message={invoices.error} onRetry={invoices.reload} /> : invoices.loading && !invoices.data ? <Spinner /> : (
          <div className="panel overflow-x-auto">
            {invoices.data?.length ? (
              <table className="w-full min-w-[720px] text-sm">
                <thead><tr className="border-b border-line/70 text-left text-xs text-muted">
                  <th className="px-4 py-3 font-medium">Número</th><th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">Vencimento</th><th className="px-4 py-3 text-right font-medium">Total</th><th className="px-4 py-3 font-medium">Estado</th><th className="px-4 py-3"><span className="sr-only">Ações</span></th>
                </tr></thead>
                <tbody className="divide-y divide-line/50">
                  {invoices.data.map((i) => (
                    <tr key={i.id} className={i.status === 'anulado' ? 'opacity-60' : ''}>
                      <td className="num whitespace-nowrap px-4 py-3"><p className="font-medium">{i.number}</p><p className="text-xs text-muted">emitida a {dateFull(i.issueDate)}</p></td>
                      <td className="px-4 py-3"><p><ClientLink id={i.clientId} name={i.clientName} /></p><p className="max-w-[260px] truncate text-xs text-muted">{i.items.map((x) => x.description).join(', ')}</p></td>
                      <td className={`num whitespace-nowrap px-4 py-3 ${i.overdue ? 'text-danger' : 'text-muted'}`}>{dateFull(i.dueDate)}</td>
                      <td className="num whitespace-nowrap px-4 py-3 text-right font-medium">{eur(i.total)}{(i.discount ?? 0) > 0 && <span className="block text-xs font-normal text-muted" title={i.discountNote}>com desconto de {eur(i.discount ?? 0)}</span>}</td>
                      <td className="px-4 py-3">{i.status === 'pago' ? <Badge tone="ok">Paga · {i.method}</Badge> : i.status === 'anulado' ? <Badge>Anulada</Badge> : i.overdue ? <Badge tone="danger">Em atraso</Badge> : <Badge tone="warn">Pendente</Badge>}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {i.status === 'pendente' && <IconButton label={`Dados de pagamento de ${i.number}`} className="size-8" onClick={() => setPayInfo(i.id)}><Send className="size-3.5" /></IconButton>}
                          {i.status === 'pendente' && <Button size="sm" variant="primary" icon={<Banknote className="size-3.5" />} onClick={() => setPaying(i)}>Pagamento</Button>}
                          {i.receiptId && <Button size="sm" icon={<FileText className="size-3.5" />} onClick={() => setReceiptId(i.receiptId)}>Recibo</Button>}
                          {i.status === 'pendente' && isAdmin && <IconButton label={`Anular ${i.number}`} className="size-8" onClick={async () => {
                            const r = await ask({ title: `Anular ${i.number}?`, confirmLabel: 'Anular fatura', danger: true, input: { label: 'Motivo da anulação', placeholder: 'Ex.: plano pausado' } });
                            if (!r.ok) return;
                            const reason = r.value;
                            try { await run('billing.cancel', { id: i.id, reason }); toast(`${i.number} anulada.`); } catch (e) { toast((e as Error).message, 'error'); }
                          }}><Ban className="size-3.5" /></IconButton>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty icon={<FileText className="size-5" />} title="Sem faturas aqui">Muda o filtro ou o mês, ou emite uma nova fatura.</Empty>}
          </div>
        )
      ) : (
        receipts.loading && !receipts.data ? <Spinner /> : (
          <div className="panel overflow-x-auto">
            {receipts.data?.length ? (
              <table className="w-full min-w-[640px] text-sm">
                <thead><tr className="border-b border-line/70 text-left text-xs text-muted"><th className="px-4 py-3 font-medium">Recibo</th><th className="px-4 py-3 font-medium">Cliente</th><th className="px-4 py-3 font-medium">Data</th><th className="px-4 py-3 font-medium">Método</th><th className="px-4 py-3 text-right font-medium">Valor</th><th /></tr></thead>
                <tbody className="divide-y divide-line/50">
                  {receipts.data.map((r) => (
                    <tr key={r.id}>
                      <td className="num whitespace-nowrap px-4 py-3 font-medium">{r.number}</td><td className="px-4 py-3"><ClientLink id={r.clientId} name={r.clientName} /></td>
                      <td className="num px-4 py-3 text-muted">{dateFull(r.issuedAt)}</td><td className="px-4 py-3 text-muted">{r.method}</td>
                      <td className="num px-4 py-3 text-right font-medium">{eur(r.amount)}</td>
                      <td className="px-4 py-3 text-right"><Button size="sm" onClick={() => setReceiptId(r.id)}>Ver</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty icon={<ReceiptIcon className="size-5" />} title="Ainda sem recibos" />}
          </div>
        )
      )}
      {creating && <InvoiceForm onClose={() => setCreating(false)} />}
      {monthly && <MonthInvoicesModal onClose={() => setMonthly(false)} />}
      {paying && <PayModal invoice={paying} onClose={() => setPaying(null)} onPaid={(rid) => { setPaying(null); setReceiptId(rid); }} />}
      {payInfo && <PaymentDetailsModal invoiceId={payInfo} onClose={() => setPayInfo(null)} />}
      {receiptId && <ReceiptModal id={receiptId} onClose={() => setReceiptId(null)} />}
    </div>
  );
}
