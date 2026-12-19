import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck2, CalendarPlus, CheckCircle2, CreditCard, Loader2, Mail, Phone, Smartphone, Ticket } from 'lucide-react';
import { portalCall, portalCard, portalMbway, portalMbwayStatus, type MbwayState, type PortalView } from '@/lib/api';
import { dateLong, plural } from '@/lib/format';
import { Badge, Button, Dot, Empty, Segmented, Spinner, cx } from '@/components/ui';
import { useConfirm } from '@/components/confirm';
import { useToast } from '@/components/toast';
import { PaymentBlock } from '@/components/PaymentDetails';
import { webcal } from '@/components/CalendarLinkModal';
import { STATIC } from '@/lib/env';
import { dateFull, eur } from '@/lib/format';

type Item = PortalView['mine'][number];

/** Agrupa as aulas por dia, mantendo a ordem. */
function byDay(list: Item[]) {
  const out: Array<{ date: string; items: Item[] }> = [];
  for (const it of list) {
    const last = out[out.length - 1];
    if (last?.date === it.date) last.items.push(it);
    else out.push({ date: it.date, items: [it] });
  }
  return out;
}

function Row({ it, action }: { it: Item; action: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <span className="num w-12 shrink-0 text-sm font-medium text-ink">{it.startTime}</span>
      <Dot color={it.color} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{it.modality}</span>
        <span className="block truncate text-xs text-muted">{it.teacher ? `com ${it.teacher} · ` : ''}{it.room}</span>
      </span>
      {action}
    </li>
  );
}

/** Pagar com cartão: abre a página segura da Stripe; o dinheiro vai direto para a conta do estúdio. */
function CardPay({ token, invoice, onPaid }: { token: string; invoice: string; onPaid: () => void }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Button size="sm" icon={<CreditCard className="size-3.5" />} loading={busy} onClick={async () => {
      setBusy(true);
      try {
        const r = await portalCard(token, invoice);
        if (r.url) { window.location.href = r.url; return; }
        if (r.paid) onPaid();
      } catch (e) { toast((e as Error).message, 'error'); }
      setBusy(false);
    }}>Pagar com cartão</Button>
  );
}

/**
 * Pagar uma fatura com MB WAY: o cliente indica o telemóvel, aceita o pedido na app e a fatura fica paga.
 * Pergunta o estado a cada 3 segundos durante 5 minutos (o MB WAY dá 4 minutos para aceitar).
 */
function MbwayPay({ token, invoice, total, onPaid }: { token: string; invoice: string; total: number; onPaid: () => void }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<MbwayState | null>(null);
  const [error, setError] = useState('');
  const started = useRef(0);
  useEffect(() => {
    if (state?.status !== 'pendente') return;
    const t = setInterval(async () => {
      if (Date.now() - started.current > 5 * 60_000) { setState((s) => s && { ...s, status: 'expirado' }); return; }
      try {
        const s = await portalMbwayStatus(token, state.requestId);
        if (s.status !== 'pendente') { setState(s); if (s.status === 'pago') onPaid(); }
      } catch { /* tenta outra vez no próximo ciclo */ }
    }, 3000);
    return () => clearInterval(t);
  }, [state, token, onPaid]);

  if (state?.status === 'pago') {
    return <p className="flex items-center gap-2 text-sm font-medium text-ok"><CheckCircle2 className="size-4" aria-hidden />Pago com MB WAY. Obrigado!</p>;
  }
  if (state?.status === 'pendente') {
    return (
      <div className="flex items-start gap-3 rounded-2xl bg-accent-soft p-4 text-sm text-ink" role="status">
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
        <p>Abre a app MB WAY e aceita o pagamento de <span className="num font-medium">{eur(total)}</span>. Tens 4 minutos.</p>
      </div>
    );
  }
  if (!open) {
    return (
      <div>
        {(state?.status === 'recusado' || state?.status === 'expirado') && <p className="mb-2 text-sm text-danger">{state.status === 'recusado' ? 'O pagamento foi recusado na app.' : 'O pedido expirou.'} Podes tentar outra vez.</p>}
        <Button size="sm" variant="primary" icon={<Smartphone className="size-3.5" />} onClick={() => { setOpen(true); setError(''); }}>Pagar com MB WAY</Button>
      </div>
    );
  }
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError('');
      try { const s = await portalMbway(token, invoice, phone); started.current = Date.now(); setState(s); setOpen(false); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
    }}>
      <label className="min-w-[180px] flex-1">
        <span className="label">Telemóvel com MB WAY</span>
        <input className="field num" inputMode="tel" autoComplete="tel" placeholder="912 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus />
      </label>
      <Button type="submit" variant="primary" loading={busy}>Enviar pedido</Button>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
      {error && <p className="w-full text-sm text-danger" role="alert">{error}</p>}
    </form>
  );
}

/**
 * Link pessoal de marcações (/marcar/<segredo>): o cliente vê as suas aulas dos próximos dias, desmarca
 * (o lugar fica livre para outra pessoa) e marca aulas com vaga. Não precisa de conta nem de palavra-passe.
 */
export function Portal({ token }: { token: string }) {
  const [data, setData] = useState<PortalView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  // Filtro das vagas: começa nas modalidades do cliente, quando tem vagas nelas.
  const [mod, setMod] = useState<string | null>(null);
  const ask = useConfirm();
  const toast = useToast();

  const load = useCallback(async () => {
    try { setData(await portalCall('view', token)); setError(''); } catch (e) { setError((e as Error).message); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  // De volta da página de pagamento da Stripe: o aviso de pagamento pode demorar uns segundos a chegar.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('pago') !== 'cartao') return;
    toast('Pagamento com cartão recebido. O recibo aparece em instantes.');
    const t = setTimeout(() => void load(), 4000);
    return () => clearTimeout(t);
  }, [load, toast]);

  async function act(action: 'book' | 'cancel', it: Item) {
    if (action === 'cancel') {
      const r = await ask({
        title: `Desmarcar ${it.modality}?`,
        message: `${dateLong(it.date)} às ${it.startTime}. ${it.own ? 'O teu lugar fica livre só nesse dia; a tua turma mantém-se.' : 'O lugar fica livre para outra pessoa.'}`,
        confirmLabel: 'Desmarcar',
      });
      if (!r.ok) return;
    }
    setBusy(it.key);
    try {
      setData(await portalCall(action, token, it.key));
      toast(action === 'book' ? `Marcado: ${it.modality}, ${dateLong(it.date)} às ${it.startTime}.` : 'Aula desmarcada. Obrigado por avisares!');
    } catch (e) {
      toast((e as Error).message, 'error');
      void load();
    } finally { setBusy(null); }
  }

  const hasMine = !!data?.modalities.some((m) => m.mine);
  const filter = mod ?? (hasMine ? 'minhas' : 'todas');
  const open = useMemo(() => {
    if (!data) return [];
    const mine = new Set(data.modalities.filter((m) => m.mine).map((m) => m.id));
    return data.open.filter((x) => filter === 'todas' || (filter === 'minhas' ? mine.has(x.modalityId) : x.modalityId === filter));
  }, [data, filter]);
  const filterOptions = data ? [
    ...(hasMine ? [{ value: 'minhas', label: 'As minhas' }] : []),
    { value: 'todas', label: 'Todas' },
    ...data.modalities.map((m) => ({ value: m.id, label: <span className="inline-flex items-center gap-1.5"><Dot color={m.color} />{m.name}</span> })),
  ] : [];

  if (error) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg items-center px-4">
        <div className="panel w-full p-6"><Empty icon={<CalendarCheck2 className="size-5" />} title="Link sem efeito">{error}</Empty></div>
      </div>
    );
  }
  if (!data) return <Spinner label="A abrir as tuas aulas…" />;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-16 pt-8 sm:px-6">
      <header className="mb-6">
        <p className="text-sm text-muted">{data.studio.name}</p>
        <h1 className="mt-1 text-[32px] font-semibold leading-tight tracking-tight text-ink">Olá, {data.client.firstName}</h1>
        <p className="mt-1 text-sm text-muted">As tuas aulas e as vagas dos próximos {data.days} dias. Podes desmarcar até {plural(data.cancelHours, 'hora', 'horas')} antes.</p>
      </header>

      {data.pack && (
        <div className={cx('mb-5 flex items-center gap-3 rounded-2xl p-4 text-sm', data.pack.left <= 2 || data.pack.expired ? 'bg-warn/15 text-ink' : 'bg-accent-soft text-ink')}>
          <Ticket className="size-5 shrink-0" aria-hidden />
          <p className="num">{data.pack.expired ? `O teu pack de ${data.pack.size} aulas caducou. Fala connosco para renovar.`
            : data.pack.left === 0 ? `O teu pack de ${data.pack.size} aulas acabou. Fala connosco para renovar.`
            : `Tens ${plural(data.pack.left, 'aula', 'aulas')} por gastar no teu pack de ${data.pack.size}${data.pack.expiresOn ? `, até ${dateFull(data.pack.expiresOn)}` : ''}.`}</p>
        </div>
      )}

      {data.invoices.length > 0 && (
        <section className="panel mb-5 p-4 sm:p-5" aria-labelledby="pay">
          <h2 id="pay" className="text-[15px] font-semibold">Pagamentos em aberto</h2>
          <ul className="mt-3 space-y-5">
            {data.invoices.map((i) => (
              <li key={i.number}>
                <p className="num mb-2 text-sm"><span className="font-medium text-ink">{eur(i.total)}</span> · fatura {i.number} · <span className={i.overdue ? 'text-danger' : 'text-muted'}>{i.overdue ? 'venceu' : 'vence'} a {dateFull(i.dueDate)}</span></p>
                <PaymentBlock pay={i.pay} total={i.total} reference={i.number} />
                {(data.canPayMbway || data.canPayCard) && (
                  <div className="mt-3 flex flex-wrap items-start gap-2">
                    {data.canPayCard && <CardPay token={token} invoice={i.number} onPaid={() => { toast('Pagamento recebido. O recibo foi emitido.'); void load(); }} />}
                    {data.canPayMbway && <div className="min-w-0 flex-1"><MbwayPay token={token} invoice={i.number} total={i.total} onPaid={() => { toast('Pagamento recebido. O recibo foi emitido.'); setTimeout(() => void load(), 1500); }} /></div>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel mb-5" aria-labelledby="mine">
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
          <h2 id="mine" className="text-[15px] font-semibold">As tuas aulas</h2>
          {!STATIC && (
            <a href={webcal(`${window.location.origin}/api/portal/${encodeURIComponent(token)}/aulas.ics`)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
              <CalendarPlus className="size-3.5" aria-hidden />Pôr no calendário
            </a>
          )}
        </div>
        {data.mine.length ? byDay(data.mine).map((d) => (
          <div key={d.date}>
            <p className="border-t border-line/60 px-4 pb-1 pt-3 text-xs font-medium text-muted first-letter:uppercase sm:px-5">{dateLong(d.date)}</p>
            <ul>
              {d.items.map((it) => (
                <Row key={it.key} it={it} action={it.canCancel
                  ? <Button size="sm" loading={busy === it.key} onClick={() => act('cancel', it)}>Desmarcar</Button>
                  : <Badge>Já não dá para desmarcar</Badge>} />
              ))}
            </ul>
          </div>
        )) : <p className="border-t border-line/60 px-4 py-4 text-sm text-muted sm:px-5">Não tens aulas marcadas nos próximos dias.</p>}
      </section>

      <section className="panel" aria-labelledby="open">
        <h2 id="open" className="px-4 pb-1 pt-4 text-[15px] font-semibold sm:px-5">Marcar uma aula</h2>
        <p className="px-4 pb-2 text-xs text-muted sm:px-5">Aulas com lugar livre. Uma aula marcada aqui é só para esse dia.</p>
        {data.modalities.length > 1 && (
          <div className="px-4 pb-3 pt-1 sm:px-5">
            <Segmented label="Modalidade" value={filter} onChange={setMod} options={filterOptions} />
          </div>
        )}
        {open.length ? byDay(open).map((d) => (
          <div key={d.date}>
            <p className="border-t border-line/60 px-4 pb-1 pt-3 text-xs font-medium text-muted first-letter:uppercase sm:px-5">{dateLong(d.date)}</p>
            <ul>
              {d.items.map((it) => (
                <Row key={it.key} it={it} action={
                  <span className="flex items-center gap-3">
                    <span className="num hidden text-xs text-muted sm:inline">{plural(it.free, 'vaga', 'vagas')}</span>
                    <Button size="sm" variant="primary" icon={<CalendarPlus className="size-3.5" />} loading={busy === it.key} onClick={() => act('book', it)}>Marcar</Button>
                  </span>
                } />
              ))}
            </ul>
          </div>
        )) : <p className="border-t border-line/60 px-4 py-4 text-sm text-muted sm:px-5">{data.open.length ? <>Não há vagas nesta modalidade nos próximos dias. <button className="font-medium text-ink underline" onClick={() => setMod('todas')}>Ver todas</button></> : 'Não há vagas nos próximos dias.'}</p>}
      </section>

      {(data.studio.phone || data.studio.email) && (
        <footer className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
          <span>Dúvidas? Fala com o estúdio:</span>
          {data.studio.phone && <a className="inline-flex items-center gap-1.5 text-ink hover:underline" href={`tel:${data.studio.phone.replace(/\s/g, '')}`}><Phone className="size-4" aria-hidden />{data.studio.phone}</a>}
          {data.studio.email && <a className="inline-flex items-center gap-1.5 text-ink hover:underline" href={`mailto:${data.studio.email}`}><Mail className="size-4" aria-hidden />{data.studio.email}</a>}
        </footer>
      )}
    </div>
  );
}
