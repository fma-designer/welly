import type { AgendaSession } from '@shared/services';
import { Repeat2, Ban } from 'lucide-react';
import { useLookups } from '@/lib/lookups';
import { Badge, Dot, cx } from './ui';

export function Occupancy({ booked, capacity }: { booked: number; capacity: number }) {
  const ratio = capacity ? Math.min(1, booked / capacity) : 0;
  const full = booked >= capacity;
  return (
    <div className="flex items-center gap-2" aria-label={`${booked} de ${capacity} lugares ocupados`}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-raised">
        <div className={cx('progress-fill h-full rounded-full', full ? 'bg-warn' : 'bg-accent')} style={{ width: `${ratio * 100}%` }} />
      </div>
      <span className={cx('num text-xs', full ? 'text-warn' : 'text-muted')}>{booked}/{capacity}</span>
    </div>
  );
}

export function SessionRow({ s, onClick, trailing }: { s: AgendaSession; onClick?: () => void; trailing?: React.ReactNode }) {
  const L = useLookups();
  const substituted = s.teacherId !== s.originalTeacherId;
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left',
        onClick && 'transition-colors hover:bg-raised',
        s.cancelled && 'opacity-60',
      )}
    >
      <div className="num w-12 shrink-0 text-sm font-medium text-ink">{s.startTime}</div>
      <Dot color={L.modColor(s.modalityId)} />
      <div className="min-w-0 flex-1">
        <p className={cx('truncate text-sm font-medium text-ink', s.cancelled && 'line-through')}>{L.modName(s.modalityId)}</p>
        <p className="flex min-w-0 items-center gap-1 text-xs text-muted">
          {substituted && !s.cancelled && <Repeat2 className="size-3 shrink-0 text-warn" aria-label="Substituição" />}
          <span className="truncate">{L.tchName(s.teacherId)}{substituted && !s.cancelled ? ' (substituição)' : ''} · {s.room}</span>
        </p>
      </div>
      {s.cancelled ? (
        <Badge tone="danger"><Ban className="size-3" aria-hidden />Cancelada</Badge>
      ) : null}
      {!s.cancelled && <Occupancy booked={s.booked} capacity={s.capacity} />}
      {trailing}
    </Comp>
  );
}
