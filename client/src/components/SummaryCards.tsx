import type { ReactNode } from 'react';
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
 * Versão 2 (Cobalto): os números da página como blocos. O principal é um bloco cobalto com o número em lima;
 * os outros são cartões brancos. Números grandes em Archivo condensado.
 */
function SummaryStrip({ items, label }: { items: SummaryItem[]; label: string }) {
  const lead = Math.max(0, items.findIndex((it) => it.tone === 'highlight'));
  return (
    <section aria-label={label} className={cx('mb-6 grid grid-cols-2 gap-3', items.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {items.map((it, i) => {
        const strong = i === lead;
        const body = (
          <>
            <p className={cx('flex items-center gap-2 text-[13px] font-medium [&>span>svg]:size-4', strong ? 'text-white/80' : 'text-muted')}>
              <span aria-hidden className={strong ? 'text-[#D6F36A]' : 'text-ink'}>{it.icon}</span>{it.label}
            </p>
            <p className={cx('font-display num mt-4 truncate text-[44px] leading-none sm:text-[56px]', strong ? 'text-[#D6F36A]' : it.tone === 'alert' ? 'text-danger' : 'text-ink')}>{it.value}</p>
            {it.hint && <p className={cx('mt-2 truncate text-xs', strong ? 'text-white/70' : 'text-muted')}>{it.hint}</p>}
          </>
        );
        const cls = cx('flex min-w-0 flex-col rounded-3xl p-5 transition-transform', strong ? 'bg-[#3157E8]' : 'bg-surface', it.to && 'hover:-translate-y-0.5');
        return it.to
          ? <Link key={it.label} to={it.to} className={cls}>{body}</Link>
          : <div key={it.label} className={cls}>{body}</div>;
      })}
    </section>
  );
}
