import type { ReactNode } from 'react';
import { cx } from './ui';

/*
 * Peças da versão «Lavanda»: a mascote do Welly (um seixo lavanda com um rebento na cabeça) e o selo de ícone
 * que entra a meio dos títulos. Desenho original do Welly.
 */

/** A mascote. Flutua devagar e pisca (CSS .lav-mascot), salvo com movimento reduzido. */
export function Mascot({ className, still, title }: { className?: string; still?: boolean; title?: string }) {
  return (
    <svg viewBox="0 0 120 110" className={cx(!still && 'lav-mascot', 'inline-block shrink-0', className)} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d="M60 20c-.5-7 1.5-12.5 6-17" fill="none" stroke="#3C315B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M64.5 8.5C71 .5 83 .5 87.5 4.5 82 13.5 71 15 64.5 8.5Z" fill="#7C6CDE" />
      <path d="M60 18c28 0 48 22 50 48 2 24-16 38-50 38S8 90 10 66c2-26 22-48 50-48Z" fill="#AB9FF2" />
      <path d="M30 44c6-10 16-16 26-17" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="5" strokeLinecap="round" />
      <circle cx="37" cy="74" r="6" fill="#F6B9D6" opacity=".75" />
      <circle cx="83" cy="74" r="6" fill="#F6B9D6" opacity=".75" />
      <ellipse className="lav-eye" cx="47" cy="62" rx="4.6" ry="6.2" fill="#3C315B" />
      <ellipse className="lav-eye" cx="73" cy="62" rx="4.6" ry="6.2" fill="#3C315B" />
      <path d="M53 75q7 6.5 14 0" fill="none" stroke="#3C315B" strokeWidth="3.2" strokeLinecap="round" />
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
