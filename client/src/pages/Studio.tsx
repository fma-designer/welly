import { RemindersPanel } from '@/components/RemindersPanel';
import { ReportPanel } from '@/components/ReportPanel';
import { PlanPanel } from '@/components/Plans';
import { PaymentsPanel } from '@/components/PaymentsPanel';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Building2, CalendarRange, Calculator, CheckCircle2, Circle, Landmark, Lock, PlugZap, Receipt, Save, Smartphone, Ticket } from 'lucide-react';
import { MONTHLY_PLANS } from '@/components/ClientForm';
import type { AccountingProvider, PaymentProvider, Studio as StudioT, VatRegime } from '@shared/types';
import {
  formatIban, isValidBic, isValidCae, isValidCreditorId, isValidIban, isValidNif, isValidPostalCodePT,
} from '@shared/validation';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateFull, time } from '@/lib/format';
import { Badge, Button, ErrorBox, PageHeader, Spinner, cx } from '@/components/ui';
import { useToast } from '@/components/toast';

type Draft = Omit<StudioT, 'id' | 'updatedAt' | 'updatedBy'>;
type Key = keyof Draft;

const LEGAL_FORMS = [
  'Sociedade por quotas (Lda.)', 'Sociedade unipessoal por quotas', 'Sociedade anónima (S.A.)',
  'Empresário em nome individual', 'Associação', 'Cooperativa',
];
const COUNTRIES: Array<[string, string]> = [['PT', 'Portugal'], ['ES', 'Espanha'], ['FR', 'França'], ['LU', 'Luxemburgo'], ['BE', 'Bélgica']];
const VAT_REGIMES: Array<{ value: VatRegime; label: string; hint: string; code: string }> = [
  { value: 'normal', label: 'Regime normal', hint: 'Faturas com IVA à taxa escolhida.', code: '' },
  { value: 'isento_art53', label: 'Isento (art. 53.º)', hint: 'Pequenos negócios abaixo do limite de faturação anual.', code: 'M10' },
  { value: 'isento_art9', label: 'Isento (art. 9.º)', hint: 'Atividades isentas por natureza. Confirma o enquadramento com o teu contabilista.', code: 'M07' },
];
const VAT_RATES: Array<[number, string]> = [[23, '23 % · Continente'], [22, '22 % · Madeira'], [16, '16 % · Açores'], [13, '13 % · Intermédia'], [6, '6 % · Reduzida']];
const ACCOUNTING: Array<[AccountingProvider, string]> = [['nenhum', 'Nenhum por agora'], ['moloni', 'Moloni'], ['invoicexpress', 'InvoiceXpress'], ['toconline', 'TOConline'], ['outro', 'Outro']];
const PAYMENTS: Array<[PaymentProvider, string]> = [['nenhum', 'Nenhum por agora'], ['gocardless', 'GoCardless'], ['stripe', 'Stripe (SEPA Direct Debit)'], ['easypay', 'easypay'], ['ifthenpay', 'ifthenpay'], ['outro', 'Outro']];

/** Os lembretes guardam-se no painel próprio: ficam fora do rascunho para não o darem como alterado. */
const toDraft = (s: StudioT): Draft => {
  const { id: _i, updatedAt: _u, updatedBy: _b, remindClasses: _c, remindPayments: _p, remindBirthdays: _a, birthdayGift: _g, monthlyReport: _r, lastReportMonth: _l, subscription: _s, stripeAccountId: _sa, stripeChargesEnabled: _sc, ...rest } = s;
  void _i; void _u; void _b; void _c; void _p; void _a; void _g; void _r; void _l; void _s; void _sa; void _sc;
  return rest;
};

/** As mesmas regras do servidor, para mostrar o erro junto ao campo antes de guardar. */
function validate(d: Draft): Partial<Record<Key, string>> {
  const e: Partial<Record<Key, string>> = {};
  if (!d.name.trim()) e.name = 'Indica o nome do estúdio.';
  if (!d.legalName.trim()) e.legalName = 'Indica a denominação social.';
  if (!isValidNif(d.nif)) e.nif = 'NIF inválido. Confirma os 9 dígitos.';
  if (d.cae && !isValidCae(d.cae)) e.cae = 'O CAE tem 5 dígitos.';
  if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) e.email = 'Email inválido.';
  if (d.country === 'PT' && d.postalCode && !isValidPostalCodePT(d.postalCode)) e.postalCode = 'Formato 0000-000.';
  if (d.iban && !isValidIban(d.iban)) e.iban = 'IBAN inválido. Confirma os dígitos.';
  if (d.packValidityDays != null && String(d.packValidityDays) !== '' && !/^\d{1,4}$/.test(String(d.packValidityDays))) e.packValidityDays = 'Indica um número de dias.';
  if (d.mbEntity && !/^\d{5}$/.test(d.mbEntity)) e.mbEntity = 'A entidade tem 5 dígitos.';
  if (d.mbSubEntity && !/^\d{3}$/.test(d.mbSubEntity)) e.mbSubEntity = 'A subentidade tem 3 dígitos.';
  if (!!d.mbEntity !== !!d.mbSubEntity) e[d.mbEntity ? 'mbSubEntity' : 'mbEntity'] = 'Preenche a entidade e a subentidade.';
  if (d.bic && !isValidBic(d.bic)) e.bic = '8 ou 11 caracteres (ex.: CGDIPTPL).';
  if (d.sepaCreditorId && !isValidCreditorId(d.sepaCreditorId)) e.sepaCreditorId = 'Formato PT00ZZZ000000, com dígitos de controlo válidos.';
  return e;
}

function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className="panel p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="mt-0.5 shrink-0 text-ink [&>svg]:size-5" aria-hidden>{icon}</span>
        <div>
          <h2 className="font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-sm text-muted">{description}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function F({ k, label, hint, error, wide, children }: { k: Key; label: string; hint?: ReactNode; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cx(wide && 'sm:col-span-2')}>
      <label htmlFor={`f-${k}`} className="label">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-danger" role="alert">{error}</p> : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function Readiness({ icon, title, items, provider, onJump }: { icon: ReactNode; title: string; items: Array<{ key: string; label: string; ok: boolean }>; provider: string | null; onJump: (k: string) => void }) {
  const done = items.filter((i) => i.ok).length;
  const ready = done === items.length;
  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold text-ink [&>svg]:size-[18px] [&>svg]:text-accent">{icon}{title}</h2>
        {ready ? <Badge tone="ok">Pronto a ligar</Badge> : <Badge tone="warn">{items.length - done === 1 ? 'Falta 1 dado' : `Faltam ${items.length - done} dados`}</Badge>}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised"><div className={cx('progress-fill h-full rounded-full transition-[width] duration-500', ready ? 'bg-ok' : 'bg-accent')} style={{ width: `${(done / items.length) * 100}%` }} /></div>
      <ul className="mt-4 grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.key}>
            <button type="button" onClick={() => onJump(i.key)} className={cx('flex items-center gap-2 text-left', i.ok ? 'text-muted' : 'text-ink hover:text-accent')}>
              {i.ok ? <CheckCircle2 className="check-lime size-[18px] shrink-0" aria-hidden /> : <Circle className="size-4 shrink-0 text-muted/60" aria-hidden />}
              {i.label}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">{provider ? <>Prestador escolhido: <span className="text-ink">{provider}</span>. </> : null}A ligação faz-se no servidor com as chaves de API do prestador. As chaves nunca ficam guardadas nesta ficha.</p>
    </section>
  );
}

export function Studio() {
  const { isAdmin, can } = useApp();
  const toast = useToast();
  const { data, error, loading, reload } = useOp('studio.get');
  const { run, pending } = useMutation();
  const [d, setD] = useState<Draft | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState('');

  const [loadedId, setLoadedId] = useState('');
  // Carrega o rascunho na primeira leitura e sempre que o estúdio ativo muda.
  useEffect(() => {
    if (data && data.studio.id !== loadedId) { setD(toDraft(data.studio)); setLoadedId(data.studio.id); setShowErrors(false); setServerError(''); }
  }, [data, loadedId]);
  const original = useMemo(() => (data ? JSON.stringify(toDraft(data.studio)) : ''), [data]);
  const dirty = !!d && JSON.stringify(d) !== original;
  const errors = useMemo(() => (d ? validate(d) : {}), [d]);
  const hasErrors = Object.keys(errors).length > 0;

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if ((loading && !data) || !data || !d) return <Spinner />;

  const set = <K extends Key>(k: K, v: Draft[K]) => setD((x) => (x ? { ...x, [k]: v } : x));
  const err = (k: Key) => (showErrors || (d[k] !== '' && d[k] !== toDraft(data.studio)[k]) ? errors[k] : undefined);
  const ro = !isAdmin;
  const input = (k: Key, extra: Record<string, unknown> = {}) => ({
    id: `f-${k}`,
    className: cx('field', err(k) && 'border-danger/70'),
    value: String(d[k] ?? ''),
    disabled: ro,
    'aria-invalid': !!err(k),
    onChange: (e: { target: { value: string } }) => set(k, e.target.value as never),
    ...extra,
  });
  const jump = (k: string) => {
    const el = document.getElementById(`f-${k}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => el?.focus({ preventScroll: true }), 350);
  };

  async function save() {
    setShowErrors(true);
    setServerError('');
    if (hasErrors) { toast('Há campos por corrigir.', 'error'); return; }
    try {
      const out = await run('studio.update', d!);
      setD(toDraft(out.studio));
      setShowErrors(false);
      toast('Ficha do estúdio guardada.');
    } catch (e) { setServerError((e as Error).message); }
  }

  const regime = VAT_REGIMES.find((r) => r.value === d.vatRegime)!;
  const live = { ...data.studio, ...d };
  const ibanOk = d.iban ? isValidIban(d.iban) : null;
  const accLabel = ACCOUNTING.find(([v]) => v === live.accountingProvider && v !== 'nenhum')?.[1] ?? null;
  const payLabel = PAYMENTS.find(([v]) => v === live.paymentProvider && v !== 'nenhum')?.[1] ?? null;

  return (
    <div className="pb-24">
      <PageHeader
        title="Ficha do estúdio"
        description="Dados da empresa para recibos, SEPA e faturação."
        actions={data.studio.updatedAt && <p className="text-xs text-muted">Atualizada a <span className="num">{dateFull(data.studio.updatedAt)} às {time(data.studio.updatedAt)}</span>{data.studio.updatedBy && ` por ${data.studio.updatedBy}`}</p>}
      />

      {ro && (
        <p className="mb-5 flex items-center gap-2 rounded-2xl border border-line bg-raised/50 px-4 py-3 text-sm text-muted">
          <Lock className="size-4 shrink-0" aria-hidden />Só administradores podem alterar a ficha do estúdio.
        </p>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Readiness icon={<Calculator />} title="Contabilidade e faturação" items={data.readiness.accounting} provider={accLabel} onJump={jump} />
        <Readiness icon={<Landmark />} title="Cobranças SEPA" items={data.readiness.sepa} provider={payLabel} onJump={jump} />
      </div>
      {dirty && <p className="-mt-3 mb-5 text-xs text-muted">A lista acima reflete os dados guardados. Guarda as alterações para a atualizar.</p>}

      <div className="space-y-5">
        <Section icon={<Building2 />} title="Identificação" description="Como o estúdio aparece para os clientes e para a AT.">
          <F k="name" label="Nome do estúdio *" hint="O nome que os clientes conhecem." error={err('name')}><input {...input('name')} /></F>
          <F k="legalName" label="Denominação social *" hint="Exatamente como na certidão permanente." error={err('legalName')}><input {...input('legalName')} /></F>
          <F k="legalForm" label="Forma jurídica">
            <select {...input('legalForm')} className="field cursor-pointer pr-8">{LEGAL_FORMS.map((f) => <option key={f}>{f}</option>)}</select>
          </F>
          <F k="nif" label="NIF / NIPC *" error={err('nif')} hint={isValidNif(d.nif) ? <span className="text-ok">NIF válido</span> : undefined}>
            <input {...input('nif', { inputMode: 'numeric', maxLength: 11, className: cx('field num', err('nif') && 'border-danger/70') })} />
          </F>
          <F k="cae" label="CAE principal" hint="Ex.: 93130 (atividades de ginásio)." error={err('cae')}>
            <input {...input('cae', { inputMode: 'numeric', maxLength: 5, className: cx('field num', err('cae') && 'border-danger/70') })} />
          </F>
        </Section>

        <Section icon={<Receipt />} title="Morada fiscal e contactos" description="A morada da sede, usada nos documentos fiscais.">
          <F k="address" label="Morada *" wide><input {...input('address')} /></F>
          <F k="postalCode" label="Código postal *" error={err('postalCode')}><input {...input('postalCode', { placeholder: '0000-000', className: cx('field num', err('postalCode') && 'border-danger/70') })} /></F>
          <F k="city" label="Localidade *"><input {...input('city')} /></F>
          <F k="country" label="País">
            <select {...input('country')} className="field cursor-pointer pr-8">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          </F>
          <F k="email" label="Email" error={err('email')}><input {...input('email', { type: 'email' })} /></F>
          <F k="phone" label="Telefone"><input {...input('phone', { type: 'tel' })} /></F>
          <F k="website" label="Website"><input {...input('website', { placeholder: 'oteuestudio.pt' })} /></F>
        </Section>

        <Section icon={<Calculator />} title="IVA" description="O regime define a taxa ou o motivo de isenção que vai em cada fatura.">
          <div className="sm:col-span-2" role="radiogroup" aria-label="Regime de IVA" id="f-vatRegime" tabIndex={-1}>
            <p className="label">Regime de IVA *</p>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              {VAT_REGIMES.map((r) => (
                <button key={r.value} type="button" role="radio" aria-checked={d.vatRegime === r.value} disabled={ro}
                  onClick={() => setD((x) => x && { ...x, vatRegime: r.value, vatExemptionCode: r.code, defaultVatRate: r.value === 'normal' ? (x.defaultVatRate || 23) : 0 })}
                  className={cx('rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed', d.vatRegime === r.value ? 'border-accent/70 bg-accent/10' : 'border-line hover:bg-raised')}>
                  <span className="block text-sm font-medium text-ink">{r.label}</span>
                  <span className="mt-0.5 block text-xs text-muted">{r.hint}</span>
                </button>
              ))}
            </div>
          </div>
          {d.vatRegime === 'normal' ? (
            <F k="defaultVatRate" label="Taxa de IVA dos serviços">
              <select id="f-defaultVatRate" className="field cursor-pointer pr-8" disabled={ro} value={d.defaultVatRate} onChange={(e) => set('defaultVatRate', Number(e.target.value))}>
                {VAT_RATES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </F>
          ) : (
            <div className="sm:col-span-2 rounded-xl bg-raised/60 px-4 py-3 text-sm">
              <span className="text-muted">Motivo de isenção nas faturas: </span><span className="num font-medium text-ink">{regime.code}</span>
              <span className="text-muted"> · {regime.value === 'isento_art53' ? 'Regime de isenção (art. 53.º do CIVA)' : 'Isento nos termos do art. 9.º do CIVA'}</span>
            </div>
          )}
        </Section>

        <Section icon={<Landmark />} title="Dados bancários e SEPA" description="A conta onde recebes os pagamentos. O identificador de credor é necessário para cobrar por débito direto.">
          <F k="accountHolder" label="Titular da conta"><input {...input('accountHolder')} /></F>
          <F k="bankName" label="Banco"><input {...input('bankName')} /></F>
          <F k="iban" label="IBAN" wide error={err('iban')} hint={ibanOk ? <span className="text-ok">IBAN válido</span> : undefined}>
            <input {...input('iban', {
              value: formatIban(d.iban), placeholder: 'PT50 0000 0000 0000 0000 0000 0',
              autoComplete: 'off', spellCheck: false,
              className: cx('field num tracking-wide', err('iban') && 'border-danger/70'),
              onChange: (e: { target: { value: string } }) => set('iban', e.target.value.replace(/\s+/g, '').toUpperCase()),
            })} />
          </F>
          <F k="bic" label="BIC / SWIFT" error={err('bic')}><input {...input('bic', { className: cx('field num uppercase', err('bic') && 'border-danger/70') })} /></F>
          <F k="sepaCreditorId" label="Identificador de credor SEPA (ICS)" error={err('sepaCreditorId')}
            hint={d.sepaCreditorId && isValidCreditorId(d.sepaCreditorId) ? <span className="text-ok">ICS válido</span> : 'Pede-o ao teu banco. Formato PT00ZZZ000000.'}>
            <input {...input('sepaCreditorId', { placeholder: 'PT00ZZZ000000', className: cx('field num uppercase', err('sepaCreditorId') && 'border-danger/70') })} />
          </F>
        </Section>

        <Section icon={<Ticket />} title="Packs de aulas" description="Quanto tempo tem um cliente para gastar um pack, a contar da data da fatura. Duas semanas antes de caducar, o Welly avisa se ainda houver aulas por gastar.">
          <F k="packValidityDays" label="Validade (dias)" error={err('packValidityDays')} hint="0 ou vazio: os packs não caducam.">
            <input {...input('packValidityDays', { inputMode: 'numeric', placeholder: '60', className: cx('field num', err('packValidityDays') && 'border-danger/70') })} />
          </F>
        </Section>

        <Section icon={<CalendarRange />} title="Mensalidades" description="Preço de cada plano mensal. Com os preços preenchidos, a faturação prepara as faturas do mês de todos os clientes de uma vez.">
          {MONTHLY_PLANS.map((name) => {
            const v = d.planPrices?.[name];
            return (
              <div key={name}>
                <label htmlFor={`plan-${name}`} className="label">{name} (€)</label>
                <input id={`plan-${name}`} className="field num" inputMode="decimal" placeholder="0,00" disabled={ro}
                  value={v == null ? '' : String(v).replace('.', ',')}
                  onChange={(e) => set('planPrices', { ...(d.planPrices ?? {}), [name]: e.target.value.replace(',', '.') as unknown as number })} />
              </div>
            );
          })}
        </Section>

        <Section icon={<Smartphone />} title="Multibanco e MB WAY" description="Para as faturas levarem uma referência Multibanco e o número MB WAY. As referências são geradas pelo Welly com a entidade e a subentidade que a ifthenpay te dá. Com o aviso de pagamento da ifthenpay ligado, a fatura fica paga e o recibo sai sozinho quando o cliente paga.">
          <F k="mbEntity" label="Entidade Multibanco" error={err('mbEntity')} hint="5 dígitos.">
            <input {...input('mbEntity', { inputMode: 'numeric', maxLength: 5, placeholder: '00000', className: cx('field num', err('mbEntity') && 'border-danger/70') })} />
          </F>
          <F k="mbSubEntity" label="Subentidade" error={err('mbSubEntity')} hint="3 dígitos.">
            <input {...input('mbSubEntity', { inputMode: 'numeric', maxLength: 3, placeholder: '000', className: cx('field num', err('mbSubEntity') && 'border-danger/70') })} />
          </F>
          <F k="mbwayPhone" label="Telemóvel MB WAY" hint="Para onde os clientes enviam o pagamento.">
            <input {...input('mbwayPhone', { inputMode: 'tel', placeholder: '912 345 678', className: 'field num' })} />
          </F>
        </Section>

        <Section icon={<PlugZap />} title="Ligações" description="Escolhe os serviços externos. Os dados acima são enviados a eles quando a ligação estiver ativa.">
          <F k="accountingProvider" label="Programa de faturação certificado">
            <select {...input('accountingProvider')} className="field cursor-pointer pr-8">{ACCOUNTING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </F>
          <F k="accountingCompanyId" label="ID da empresa no programa" hint="No Moloni é o company_id da tua empresa.">
            <input {...input('accountingCompanyId', { disabled: ro || d.accountingProvider === 'nenhum' })} />
          </F>
          <F k="accountingDocumentSeries" label="Série de documentos" hint="Opcional. Se ficar vazio, usamos a série por omissão.">
            <input {...input('accountingDocumentSeries', { disabled: ro || d.accountingProvider === 'nenhum' })} />
          </F>
          <F k="paymentProvider" label="Prestador de pagamentos SEPA">
            <select {...input('paymentProvider')} className="field cursor-pointer pr-8">{PAYMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </F>
          <div className="sm:col-span-2 flex flex-wrap gap-2 text-xs">
            <Badge>{accLabel ? `${accLabel}: por ligar` : 'Faturação: sem programa'}</Badge>
            <Badge>{payLabel ? `${payLabel}: por ligar` : 'SEPA: sem prestador'}</Badge>
          </div>
        </Section>
        <PlanPanel />
        {isAdmin && can('faturacao') && <PaymentsPanel />}
        {can('lembretes') && <RemindersPanel />}
        {isAdmin && can('relatorio') && <ReportPanel />}
      </div>

      {isAdmin && (dirty || serverError) && (
        <div className="fixed inset-x-0 bottom-20 z-30 lg:bottom-0 border-t border-line bg-surface/95 backdrop-blur-md lg:left-[264px]">
          <div className="mx-auto flex max-w-none flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-10">
            <p className={cx('flex-1 text-sm', serverError ? 'text-danger' : 'text-muted')} role={serverError ? 'alert' : undefined}>
              {serverError || (showErrors && hasErrors ? 'Há campos por corrigir.' : 'Tens alterações por guardar.')}
            </p>
            <Button onClick={() => { setD(toDraft(data.studio)); setShowErrors(false); setServerError(''); }}>Descartar</Button>
            <Button variant="primary" loading={pending} icon={<Save className="size-4" />} onClick={save}>Guardar alterações</Button>
          </div>
        </div>
      )}
    </div>
  );
}
