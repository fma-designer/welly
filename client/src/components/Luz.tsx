import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { cx } from './ui';
import heroEstudio from '@/assets/luz/hero-estudio.webp';
import turmaMat from '@/assets/luz/turma-mat.webp';
import massagem from '@/assets/luz/massagem.webp';
import terapiaOleo from '@/assets/luz/terapia-oleo.webp';
import meditacao from '@/assets/luz/meditacao.webp';
import porDoSol from '@/assets/luz/por-do-sol.webp';
import treinoPt from '@/assets/luz/treino-pt.webp';
import praiaGrupo from '@/assets/luz/praia-grupo.webp';
import tapete from '@/assets/luz/tapete.webp';
import casaPlantas from '@/assets/luz/casa-plantas.webp';
import alongamentoPb from '@/assets/luz/alongamento-pb.webp';
import aulaGrupo from '@/assets/luz/aula-grupo.webp';

/*
 * Fotos da versão «Luz» (Unsplash, ver assets/luz/CREDITOS.md) e as peças da app que as usam.
 * O texto alternativo descreve a cena; as fotos decorativas levam alt="".
 */
export const PHOTOS = {
  heroEstudio: { src: heroEstudio, alt: 'Mulher numa postura de yoga num estúdio claro com plantas' },
  turmaMat: { src: turmaMat, alt: 'Aula de grupo em tapetes num estúdio com janelas grandes' },
  massagem: { src: massagem, alt: 'Mãos de um terapeuta numa massagem às costas' },
  terapiaOleo: { src: terapiaOleo, alt: 'Terapeuta a preparar óleo para uma massagem' },
  meditacao: { src: meditacao, alt: 'Mulher a meditar de costas numa varanda com plantas' },
  porDoSol: { src: porDoSol, alt: 'Silhueta de uma mulher numa postura de yoga ao pôr do sol' },
  treinoPt: { src: treinoPt, alt: 'Treinadora e cliente numa sessão de treino funcional' },
  praiaGrupo: { src: praiaGrupo, alt: 'Grupo a fazer yoga na praia' },
  tapete: { src: tapete, alt: 'Mulher sentada num tapete de yoga, de perfil' },
  casaPlantas: { src: casaPlantas, alt: 'Mulher numa postura de alongamento numa sala com plantas' },
  alongamentoPb: { src: alongamentoPb, alt: 'Alongamento profundo, a preto e branco' },
  aulaGrupo: { src: aulaGrupo, alt: 'Aula de grupo com várias pessoas em afundo' },
};
export type PhotoKey = keyof typeof PHOTOS;

/** Uma foto por modalidade, pelo nome (Reformer, Mat, Yoga, Barre, Pré-natal, Mobilidade…). */
export function modalityPhoto(name: string | undefined): PhotoKey {
  const n = (name ?? '').toLowerCase();
  if (n.includes('reformer')) return 'turmaMat';
  if (n.includes('yoga') || n.includes('flow')) return 'casaPlantas';
  if (n.includes('natal') || n.includes('parto')) return 'tapete';
  if (n.includes('barre')) return 'aulaGrupo';
  if (n.includes('mobilidade') || n.includes('core')) return 'alongamentoPb';
  if (n.includes('massagem') || n.includes('fisio') || n.includes('terapia')) return 'massagem';
  if (n.includes('treino') || n.includes('funcional')) return 'treinoPt';
  if (n.includes('medita')) return 'meditacao';
  return 'heroEstudio';
}

export function Photo({ k, className, decorative, position, eager }: { k: PhotoKey; className?: string; decorative?: boolean; position?: string; eager?: boolean }) {
  const p = PHOTOS[k];
  return (
    <div className={cx('luz-photo', className)}>
      <img src={p.src} alt={decorative ? '' : p.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" style={position ? { objectPosition: position } : undefined} />
    </div>
  );
}

/** Faixa com foto no topo da visão geral: o dia de hoje em duas linhas sobre a imagem. */
export function LuzBanner({ title, lines }: { title: string; lines: string[] }) {
  return (
    <section aria-label="Hoje" className="relative overflow-hidden rounded-[28px] bg-[rgb(52_40_33)] text-[#F4ECE2]">
      <Photo k="heroEstudio" decorative eager position="62% 18%" className="absolute inset-0 opacity-90" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(38_30_25/0)_15%,rgb(38_30_25/0.9)_85%)] sm:bg-[linear-gradient(90deg,rgb(38_30_25/0.88)_0%,rgb(38_30_25/0.55)_45%,rgb(38_30_25/0)_75%)]" aria-hidden />
      <div className="relative flex min-h-[200px] flex-col justify-end gap-2 p-5 sm:min-h-[210px] sm:p-8">
        <p className="luz-serif max-w-[22ch] text-[24px] font-light leading-[1.1] tracking-[-0.02em] sm:text-[34px]">{title}</p>
        <p className="max-w-[48ch] text-sm text-[#F4ECE2]/80">{lines.join(' · ')}</p>
      </div>
    </section>
  );
}

/** Cartão com foto no fundo do menu lateral: um lembrete calmo e atalho para a agenda. */
export function SidebarPhoto() {
  return (
    <Link to="/agenda" className="group relative mx-1 block overflow-hidden rounded-3xl text-[#F4ECE2] [@media(max-height:1050px)]:hidden">
      <Photo k="meditacao" decorative className="h-[132px] transition-transform duration-500 group-hover:scale-[1.03]" position="50% 35%" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(38_30_25/0)_20%,rgb(38_30_25/0.8)_100%)]" aria-hidden />
      <p className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-2 text-[13px] leading-snug">
        <span><span className="luz-serif block text-[17px]">Respira.</span>A semana está na agenda.</span>
        <ArrowUpRight className="size-4 shrink-0 transition-transform group-hover:rotate-45" aria-hidden />
      </p>
    </Link>
  );
}
