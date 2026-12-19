import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Check, Copy, CreditCard, ExternalLink, KeyRound, Smartphone } from 'lucide-react';
import { stripeConnect, stripeDashboard, stripeRefresh } from '@/lib/api';
import { invalidate, useMutation, useOp } from '@/lib/hooks';
import { STATIC } from '@/lib/env';
import { useToast } from './toast';
import { useConfirm } from './confirm';
import { Badge, Button, ErrorBox, Field, Input, Spinner } from './ui';

/** Copia um texto e confirma no botão. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button size="sm" icon={done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* sem acesso */ }
    }}>{done ? 'Copiado' : label}</Button>
  );
}

/**
 * Pagamentos do estúdio: cada estúdio recebe na sua própria conta.
 * MB WAY e Multibanco pela conta ifthenpay do estúdio (chaves guardadas só no servidor) e cartão pela Stripe Connect.
 */
export function PaymentsPanel() {
  const toast = useToast();
  const ask = useConfirm();
  const { data, error, reload } = useOp('payments.status', {} as never);
  const { run, pending } = useMutation();
  const [keys, setKeys] = useState({ mbwayKey: '', antiPhishingKey: '' });
  const [busy, setBusy] = useState('');
  const { search, hash } = useLocation();
  const ref = useRef<HTMLElement>(null);

  // De volta do registo na Stripe: pergunta logo se a conta já pode receber.
  useEffect(() => {
    const back = new URLSearchParams(search).get('stripe') ?? new URLSearchParams(window.location.search).get('stripe');
    if (hash === '#pagamentos' || back) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!back) return;
    void stripeRefresh().then(() => { invalidate(); if (back === 'feito') toast('Registo na Stripe guardado.'); }).catch(() => undefined);
  }, [search, hash, toast]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;
  const { ifthenpay: ip, stripe: st } = data;
  const origin = STATIC ? 'https://o-teu-servidor.pt' : window.location.origin;
  const callback = `${origin}${ip.callbackPath}?key=[ANTI_PHISHING_KEY]&entity=[ENTITY]&reference=[REFERENCE]&amount=[AMOUNT]&payment_datetime=[PAYMENT_DATETIME]&requestId=[REQUEST_ID]`;

  const saveKeys = async () => {
    if (!keys.mbwayKey && !keys.antiPhishingKey) return;
    try { await run('payments.setIfthenpay', keys); setKeys({ mbwayKey: '', antiPhishingKey: '' }); toast('Chaves da ifthenpay guardadas.'); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const removeKey = async (k: 'mbwayKey' | 'antiPhishingKey') => {
    if (!(await ask({ title: 'Apagar esta chave?', message: k === 'mbwayKey' ? 'O botão «Pagar com MB WAY» deixa de aparecer no link dos clientes.' : 'Os avisos de pagamento da ifthenpay deixam de ser aceites.', confirmLabel: 'Apagar', danger: true })).ok) return;
    try { await run('payments.setIfthenpay', { [k]: null }); toast('Chave apagada.'); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const connect = async () => {
    setBusy('connect');
    try {
      const r = await stripeConnect();
      if (r.url) { window.location.href = r.url; return; }
      invalidate();
      toast('Pagamentos com cartão ligados (demonstração).');
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy('');
  };
  const openDashboard = async () => {
    setBusy('dash');
    try { const r = await stripeDashboard(); if (r.url) window.open(r.url, '_blank', 'noopener'); else toast('Na demonstração não há painel da Stripe.'); } catch (e) { toast((e as Error).message, 'error'); }
    setBusy('');
  };
  const disconnect = async () => {
    if (!(await ask({ title: 'Desligar os pagamentos com cartão?', message: 'O botão «Pagar com cartão» deixa de aparecer no link dos clientes. A conta continua na Stripe e podes voltar a ligá-la.', confirmLabel: 'Desligar', danger: true })).ok) return;
    try { await run('payments.stripeDisconnect', {} as never); toast('Pagamentos com cartão desligados.'); } catch (e) { toast((e as Error).message, 'error'); }
  };

  const STATE = {
    desligado: { tone: 'neutral' as const, label: 'Por ligar' },
    'por terminar': { tone: 'warn' as const, label: 'Registo por terminar' },
    ligado: { tone: 'ok' as const, label: 'A receber pagamentos' },
  }[st.state];

  return (
    <section ref={ref} id="pagamentos" className="panel scroll-mt-20 p-5 sm:p-6" aria-labelledby="pagamentos-titulo">
      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span className="mt-0.5 shrink-0 text-ink [&>svg]:size-5" aria-hidden><CreditCard /></span>
        <div className="min-w-0 flex-1 basis-[calc(100%-2.75rem)] sm:basis-0">
          <h2 id="pagamentos-titulo" className="font-semibold text-ink">Pagamentos</h2>
          <p className="mt-0.5 text-sm text-muted">Os clientes pagam pelo link de marcações e o dinheiro vai direto para a conta deste estúdio. A fatura fica paga e o recibo é emitido sozinho.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Cartão: Stripe Connect */}
        <div className="flex flex-col rounded-3xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-ink">Cartão</h3>
            <span className="text-sm text-muted">com a Stripe</span>
            <Badge tone={STATE.tone} className="ml-auto">{STATE.label}</Badge>
          </div>
          <p className="mt-2 text-sm text-muted">
            {st.state === 'ligado' ? `Conta ${st.account}. Os clientes veem «Pagar com cartão» nas faturas em aberto e a Stripe transfere para o IBAN do estúdio.`
              : st.state === 'por terminar' ? 'A conta foi criada, mas a Stripe ainda precisa de dados do estúdio (identificação e IBAN) antes de deixar receber.'
              : 'Liga a conta Stripe do estúdio: indicas os dados da empresa e o IBAN na página da Stripe e ficas a receber por cartão, Apple Pay e Google Pay.'}
          </p>
          <p className="mt-2 text-xs text-muted">{st.feePercent > 0 ? `A Welly fica com ${String(st.feePercent).replace('.', ',')} % de cada pagamento, além da comissão da Stripe.` : 'A Welly não fica com nenhuma parte. Só se paga a comissão da Stripe.'}</p>
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            {!st.available ? (
              <p className="text-xs text-muted">O servidor ainda não tem a Stripe ligada (variável WELLY_STRIPE_SECRET_KEY).</p>
            ) : st.state === 'ligado' ? (
              <>
                <Button size="sm" icon={<ExternalLink className="size-3.5" />} loading={busy === 'dash'} onClick={openDashboard}>Abrir painel da Stripe</Button>
                <Button size="sm" variant="ghost" onClick={disconnect}>Desligar</Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="primary" loading={busy === 'connect'} onClick={connect}>{st.state === 'por terminar' ? 'Continuar registo' : 'Ligar pagamentos'}</Button>
                {st.state === 'por terminar' && <Button size="sm" variant="ghost" onClick={async () => { try { await stripeRefresh(); reload(); } catch (e) { toast((e as Error).message, 'error'); } }}>Ver estado</Button>}
              </>
            )}
          </div>
        </div>

        {/* MB WAY e Multibanco: ifthenpay */}
        <div className="flex flex-col rounded-3xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-ink">MB WAY e Multibanco</h3>
            <span className="text-sm text-muted">com a ifthenpay</span>
            <Badge tone={ip.mbwayKey || ip.legacyMbway ? 'ok' : 'neutral'} className="ml-auto">{ip.mbwayKey ? 'MB WAY ligado' : ip.legacyMbway ? 'MB WAY pela conta do servidor' : 'Por ligar'}</Badge>
          </div>
          <p className="mt-2 text-sm text-muted">Cria a conta do estúdio na ifthenpay e cola aqui as chaves que eles te dão. A entidade e a subentidade Multibanco ficam em «Ligações», acima.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Chave MB WAY" hint={ip.mbwayKey ? `Guardada: ${ip.mbwayKey}` : 'Ex.: ABC-123456'}>
              {(id) => <Input id={id} type="password" autoComplete="off" value={keys.mbwayKey} placeholder={ip.mbwayKey ? 'Substituir…' : 'Cola a chave'} onChange={(e) => setKeys((k) => ({ ...k, mbwayKey: e.target.value }))} />}
            </Field>
            <Field label="Chave anti-phishing" hint={ip.antiPhishingKey ? `Guardada: ${ip.antiPhishingKey}` : 'Para os avisos de pagamento'}>
              {(id) => <Input id={id} type="password" autoComplete="off" value={keys.antiPhishingKey} placeholder={ip.antiPhishingKey ? 'Substituir…' : 'Cola a chave'} onChange={(e) => setKeys((k) => ({ ...k, antiPhishingKey: e.target.value }))} />}
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" icon={<KeyRound className="size-3.5" />} disabled={pending || (!keys.mbwayKey && !keys.antiPhishingKey)} onClick={saveKeys}>Guardar chaves</Button>
            {ip.mbwayKey && <Button size="sm" variant="ghost" onClick={() => removeKey('mbwayKey')}>Apagar chave MB WAY</Button>}
            {ip.antiPhishingKey && <Button size="sm" variant="ghost" onClick={() => removeKey('antiPhishingKey')}>Apagar anti-phishing</Button>}
          </div>
          <div className="mt-4 rounded-2xl bg-raised/60 p-3 text-xs text-muted">
            <p className="flex items-center gap-1.5 font-medium text-ink"><Smartphone className="size-3.5" aria-hidden />Endereço dos avisos de pagamento (callback)</p>
            <p className="mt-1">Cola-o no backoffice da ifthenpay para as faturas ficarem pagas sozinhas.{!ip.autoConfirm && ' A confirmação automática do Multibanco faz parte do plano Multi-espaço.'}</p>
            <p className="num mt-2 break-all rounded-xl bg-surface px-2.5 py-2 text-[11px] text-ink">{callback}</p>
            <div className="mt-2"><CopyButton text={callback} label="Copiar endereço" /></div>
          </div>
        </div>
      </div>
    </section>
  );
}
