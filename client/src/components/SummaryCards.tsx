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
 * Versão 2: os números da página numa só faixa, separados por linhas finas, como as colunas de um livro de registo.
 * Etiqueta em cima, número grande em serifa, contexto por baixo. O número principal leva um traço de pinho.
 */
function SummaryStrip({ items, label }: { items: SummaryItem[]; label: string }) {
  return (
    <section aria-label={label} className={cx('panel mb-6 grid grid-cols-2 overflow-hidden', items.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {items.map((it, i) => {
        const body = (
          <>
            <p className="flex items-center gap-2 text-[13px] text-muted [&>span>svg]:size-4">
              <span aria-hidden className="text-muted">{it.icon}</span>{it.label}
            </p>
            <p className={cx('font-display num mt-3 truncate text-[34px] leading-none sm:text-[40px]', it.tone === 'alert' ? 'text-danger' : 'text-ink')}>{it.value}</p>
            {it.hint && <p className="mt-2 truncate text-xs text-muted">{it.hint}</p>}
            {it.tone === 'highlight' && <span className="absolute inset-x-5 top-0 h-[2px] bg-accent" aria-hidden />}
          </>
        );
        const cls = cx(
          'relative flex min-w-0 flex-col p-5',
          // linhas entre colunas e entre linhas da grelha (2 colunas no telemóvel, 3 ou 4 no computador)
          i % 2 === 1 && 'border-l border-line',
          i >= 2 && 'max-lg:border-t max-lg:border-line',
          i > 0 && 'lg:border-l lg:border-line',
          i % 2 === 0 && i > 0 && 'max-lg:border-l-0',
          it.to && 'transition-colors hover:bg-raised/50',
        );
        return it.to
          ? <Link key={it.label} to={it.to} className={cls}>{body}</Link>
          : <div key={it.label} className={cls}>{body}</div>;
      })}
    </section>
  );
}
