import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cx } from './ui';
import { useVersion } from '@/lib/app';

export interface SummaryItem {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: ReactNode;
  /** `highlight`: o número principal da página (verde-lima no tema Lima). `alert`: valor a vermelho. */
  tone?: 'highlight' | 'alert';
  to?: string;
}

/**
 * Cartões de resumo no topo de cada página, com os números principais. Mesma linguagem dos blocos da home:
 * ícone sem fundo, número grande, etiqueta e, se houver, uma linha de contexto.
 */
export function SummaryCards({ items, label = 'Resumo' }: { items: SummaryItem[]; label?: string }) {
  if (useVersion() === 2) return <SummaryStrip items={items} label={label} />;
  return (
    <section aria-label={label} className={cx('mb-6 grid grid-cols-2 gap-3 sm:gap-4', items.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {items.map((it) => {
        const body = (
          <>
            <span className="goal-icon text-ink [&>svg]:size-6" aria-hidden>{it.icon}</span>
            <div className="min-w-0">
              <p className={cx('num truncate text-[28px] font-semibold leading-none tracking-tight sm:text-[32px]', it.tone === 'alert' ? 'text-danger' : 'text-ink')}>{it.value}</p>
              <p className={cx('mt-1.5 text-sm', it.tone === 'highlight' ? 'text-ink/75' : 'text-muted')}>{it.label}</p>
            </div>
            {it.hint && <p className={cx('mt-auto truncate text-xs', it.tone === 'highlight' ? 'text-ink/70' : 'text-muted')}>{it.hint}</p>}
          </>
        );
        const cls = cx(
          'flex min-w-0 flex-col gap-3 rounded-3xl p-4 sm:p-5',
          it.tone === 'highlight' ? 'goal-tile bg-accent-soft text-ink' : 'panel',
          it.to && 'transition-transform hover:-translate-y-0.5',
        );
        return it.to
          ? <Link key={it.label} to={it.to} className={cls}>{body}</Link>
          : <div key={it.label} className={cls}>{body}</div>;
      })}
    </section>
  );
}

/**
 * Versão 2 (Sálvia): cartões de vidro sálvia com um fio de contorno, como os do Halora: etiqueta pequena
 * em maiúsculas com o ícone em linha, o número grande na geométrica leve e uma nota por baixo.
 */
function SummaryStrip({ items, label }: { items: SummaryItem[]; label: string }) {
  return (
    <section aria-label={label} className={cx('mb-8 grid grid-cols-2 gap-3 sm:gap-4', items.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {items.map((it, i) => {
        const body = (
          <>
            <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted [&>svg]:size-3.5">
              <span className="text-ink [&>svg]:size-3.5" aria-hidden>{it.icon}</span>
              <span className="truncate">{it.label}</span>
            </p>
            <p className={cx('font-display num mt-5 truncate text-[40px] leading-none sm:text-[48px]', it.tone === 'alert' ? 'text-danger' : 'text-ink')}>{it.value}</p>
            {it.hint && <p className="mt-2 truncate text-[12.5px] text-muted">{it.hint}</p>}
          </>
        );
        const cls = cx('v2-settle flex min-w-0 flex-col rounded-[20px] border border-line p-5 transition-colors sm:p-6',
          it.tone === 'highlight' ? 'bg-[rgb(var(--sand))]' : 'bg-surface/70', it.to && 'hover:border-ink/40');
        const style = { '--d': `${80 + i * 70}ms` } as CSSProperties;
        return it.to
          ? <Link key={it.label} to={it.to} className={cls} style={style}>{body}</Link>
          : <div key={it.label} className={cls} style={style}>{body}</div>;
      })}
    </section>
  );
}
