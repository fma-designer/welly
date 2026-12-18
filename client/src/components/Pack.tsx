import type { PackBalance } from '@shared/types';
import { PACK_LOW } from '@shared/services';
import { dateShort } from '@/lib/format';
import { Badge, cx } from './ui';

const tone = (p: PackBalance): 'danger' | 'warn' | 'neutral' => (p.left === 0 ? 'danger' : p.left <= PACK_LOW ? 'warn' : 'neutral');
const short = (p: PackBalance) => (p.left === 0 ? 'Pack gasto' : `Pack: ${p.left === 1 ? 'resta 1' : `restam ${p.left}`}`);

/** Etiqueta curta com as aulas que restam no pack (na chamada e na lista de clientes). */
export function PackBadge({ pack, className }: { pack: PackBalance; className?: string }) {
  return <Badge tone={tone(pack)} className={cx('num', className)}>{short(pack)}</Badge>;
}

/** Saldo do pack na ficha do cliente: uma bolinha por aula, cheia quando já foi gasta. */
export function PackMeter({ pack }: { pack: PackBalance }) {
  const t = tone(pack);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="num text-2xl font-semibold tracking-tight text-ink">{pack.left}<span className="text-sm font-normal text-muted"> de {pack.size} aulas por gastar</span></p>
        <PackBadge pack={pack} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" role="meter" aria-valuemin={0} aria-valuemax={pack.size} aria-valuenow={pack.used} aria-label={`${pack.used} de ${pack.size} aulas gastas`}>
        {Array.from({ length: pack.size }, (_, i) => (
          <span key={i} className={cx('size-3.5 rounded-full border', i < pack.used
            ? t === 'danger' ? 'border-transparent bg-danger' : t === 'warn' ? 'border-transparent bg-warn' : 'border-transparent bg-accent'
            : 'border-line bg-surface')} aria-hidden />
        ))}
      </div>
      <p className="num mt-3 text-xs text-muted">
        {pack.used > pack.size && <span className="font-medium text-danger">Veio a mais {pack.used - pack.size} {pack.used - pack.size === 1 ? 'aula' : 'aulas'} depois de o pack acabar. </span>}
        {pack.invoiceNumber} de {dateShort(pack.since)}{pack.paid ? '' : ' · por pagar'}. Contam as presenças e as faltas sem aviso; as justificadas não gastam aulas.
      </p>
    </div>
  );
}
