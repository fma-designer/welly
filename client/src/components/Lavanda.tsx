import type { ReactNode } from 'react';
import { cx } from './ui';

/*
 * Peças da versão «Lavanda»: a mascote do Welly (um seixo lavanda com um rebento na cabeça) e o selo de ícone
 * que entra a meio dos títulos. Desenho original do Welly.
 */

/**
 * A mascote: uma gota lavanda, lisa e sem contornos, com dois olhos brancos. Desenho plano (uma cor, sem brilhos nem
 * sombras). Flutua devagar e pisca (CSS .lav-mascot), salvo com movimento reduzido.
 */
export function Mascot({ className, still, title }: { className?: string; still?: boolean; title?: string }) {
  return (
    <svg viewBox="0 0 100 110" className={cx(!still && 'lav-mascot', 'inline-block shrink-0', className)} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g transform="rotate(-10 50 60)">
        <path d="M50 4C63 22 90 45 90 70c0 22-18 37-40 37S10 92 10 70C10 45 37 22 50 4Z" fill="#AB9FF2" />
        <ellipse className="lav-eye" cx="39" cy="66" rx="5.5" ry="8" fill="#FFFDF8" />
        <ellipse className="lav-eye" cx="61" cy="66" rx="5.5" ry="8" fill="#FFFDF8" />
      </g>
    </svg>
  );
}

/** Selo com um ícone, do tamanho de uma maiúscula, para pôr a meio de um título. */
export function InlineBadge({ children, tone = 'lav', className }: { children: ReactNode; tone?: 'lav' | 'mint' | 'peach' | 'sky'; className?: string }) {
  const tones = { lav: 'bg-[#AB9FF2] text-[#3C315B]', mint: 'bg-[#A6E3C3] text-[#1F4D38]', peach: 'bg-[#FFC9A8] text-[#5B3320]', sky: 'bg-[#AFD3FA] text-[#1E3A5F]' };
  return (
    <span aria-hidden className={cx('mx-[0.12em] inline-flex size-[0.92em] -translate-y-[0.06em] -rotate-6 items-center justify-center rounded-[0.3em] align-middle [&>svg]:size-[0.5em]', tones[tone], className)}>
      {children}
    </span>
  );
}

/** Faixa do painel: o dia num relance, em pílulas, com a mascote ao lado. */
export function LavandaBanner({ title, chips }: { title: string; chips: string[] }) {
  return (
    <section aria-label="Hoje" className="relative overflow-hidden rounded-[28px] bg-[#E2DFFE] p-6 text-[#3C315B] sm:p-8">
      <span className="absolute -right-10 -top-16 size-56 rounded-full bg-white/35" aria-hidden />
      <div className="relative flex items-center justify-between gap-6">
        <div className="min-w-0">
          <p className="lav-title text-[26px] leading-tight sm:text-[34px]">{title}</p>
          {chips.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {chips.map((c) => <li key={c} className="inline-flex h-8 items-center rounded-lg bg-white px-3 text-[13px] font-medium">{c}</li>)}
            </ul>
          )}
        </div>
        <Mascot className="h-20 w-24 sm:h-28 sm:w-32" />
      </div>
    </section>
  );
}
