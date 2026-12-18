import type { DiscountType } from '@shared/types';
import { Field, Input, Segmented } from './ui';

/** Rascunho de um desconto num formulário: tipo vazio = sem desconto. */
export type DiscountDraft = { type: '' | DiscountType; value: string; reason: string; until?: string };

export const emptyDiscount = (): DiscountDraft => ({ type: '', value: '', reason: '', until: '' });
export const parseValue = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.')) || 0;

/** Etiqueta curta de um desconto, ex.: «−10 % · Família» ou «−10,00 € · Fundadora». */
export function discountText(type: DiscountType | null | undefined, value: number | null | undefined, reason?: string | null) {
  if (!type || !(Number(value) > 0)) return '';
  if (type === 'price') return `${Number(value).toFixed(2).replace('.', ',')} €/mês${reason ? ` · ${reason}` : ''}`;
  const v = type === 'percent' ? `−${String(value).replace('.', ',')} %` : `−${Number(value).toFixed(2).replace('.', ',')} €`;
  return reason ? `${v} · ${reason}` : v;
}

/** Tipo, valor, motivo e (opcional) data de fim. Usado na ficha do cliente e na fatura. */
export function DiscountFields({ value: d, onChange, disabled, withUntil }: { value: DiscountDraft; onChange: (d: DiscountDraft) => void; disabled?: boolean; withUntil?: boolean }) {
  const set = <K extends keyof DiscountDraft>(k: K, v: DiscountDraft[K]) => onChange({ ...d, [k]: v });
  return (
    <div className="space-y-3">
      <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
        <Segmented wrap label="Tipo de desconto" value={d.type || 'none'} onChange={(v) => set('type', v === 'none' ? '' : (v as DiscountType))}
          options={[{ value: 'none', label: 'Sem desconto' }, { value: 'percent', label: 'Percentagem' }, { value: 'amount', label: 'Valor fixo' }, { value: 'price', label: 'Preço especial' }]} />
      </div>
      {d.type && (
        <div className={withUntil ? 'grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr_170px]' : 'grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]'}>
          <Field label={d.type === 'percent' ? 'Desconto (%)' : d.type === 'price' ? 'Mensalidade (€)' : 'Desconto (€)'}>{(id) => <Input id={id} inputMode="decimal" disabled={disabled} value={d.value} placeholder={d.type === 'percent' ? '10' : d.type === 'price' ? '89,00' : '10,00'} onChange={(e) => set('value', e.target.value)} />}</Field>
          <Field label="Motivo">{(id) => <Input id={id} disabled={disabled} value={d.reason} placeholder={d.type === 'price' ? 'Ex.: Promoção de inverno' : 'Ex.: Família, Estudante, Protocolo'} onChange={(e) => set('reason', e.target.value)} />}</Field>
          {withUntil && <Field label="Válido até" hint="Vazio = sem fim">{(id) => <Input id={id} type="date" disabled={disabled} value={d.until ?? ''} onChange={(e) => set('until', e.target.value)} />}</Field>}
        </div>
      )}
    </div>
  );
}
