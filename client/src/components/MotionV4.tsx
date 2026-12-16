import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';

/**
 * Camada de movimento da versão 4 («Lima Viva»). A versão 4 usa a mesma estrutura da Lima (moldura e páginas);
 * esta camada só acrescenta movimento, com GSAP, seguindo os skills de animação do projeto (Emil Kowalski, GSAP):
 * - o indicador da página ativa no menu lateral é uma pílula que desliza de uma entrada para a outra;
 * - na visão geral há um só momento orquestrado ao abrir: o título, os quatro blocos do mês em cascata com os
 *   números a contar até ao valor, e depois os painéis; a linha da faturação desenha-se;
 * - nas outras páginas o conteúdo entra num fade curto (220 ms);
 * - com «reduzir movimento» não corre nada.
 * Tudo é revertido ao sair (gsap.context), por isso a Lima, a Sálvia e a Mola nunca ficam com estilos desta camada.
 */

const EASE = 'power3.out'; // perto do ease-out forte (0.23, 1, 0.32, 1) recomendado para interface
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Espera até um seletor existir dentro de `root` (os dados da página chegam depois da moldura). */
/** No fim de cada entrada devolve-se o elemento ao CSS (sem transform inline), para o hover e o modo escuro continuarem a mandar. */
const CLEAR = 'transform,transformOrigin,opacity,visibility,translate,rotate,scale';

function whenReady(root: Element, selector: string, cb: (el: Element) => void) {
  const found = root.querySelector(selector);
  if (found) { cb(found); return () => {}; }
  const mo = new MutationObserver(() => {
    const el = root.querySelector(selector);
    if (el) { mo.disconnect(); cb(el); }
  });
  mo.observe(root, { childList: true, subtree: true });
  const stop = window.setTimeout(() => mo.disconnect(), 8000);
  return () => { mo.disconnect(); window.clearTimeout(stop); };
}

/** Conta um número de 0 até ao valor dentro do próprio nó de texto (mantém o formato: espaços, €, %). */
function countUp(el: Element, tl: gsap.core.Timeline, at: number) {
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return;
  const final = node.nodeValue ?? '';
  const m = final.match(/^([^\d]*)([\d\s.  ]+)(.*)$/);
  if (!m) return;
  const target = Number(m[2].replace(/[\s.  ]/g, ''));
  if (!Number.isFinite(target) || target === 0) return;
  const fmt = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0 });
  const o = { v: 0 };
  tl.to(o, {
    v: target, duration: 0.9, ease: 'power2.out',
    onUpdate: () => { node.nodeValue = `${m[1]}${fmt.format(Math.round(o.v))}${m[3]}`; },
    onComplete: () => { node.nodeValue = final; },
    onInterrupt: () => { node.nodeValue = final; },
  }, at);
}

/** Pílula deslizante no menu lateral. */
function useNavIndicator(path: string) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const navs = Array.from(document.querySelectorAll('nav[aria-label="Navegação principal"]'));
    const cleanups: Array<() => void> = [];
    for (const nav of navs) {
      const list = nav.querySelector<HTMLElement>('.overflow-y-auto');
      const active = nav.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!list) continue;
      list.style.position = 'relative';
      let pill = list.querySelector<HTMLElement>(':scope > .v4-pill');
      if (!pill) {
        pill = document.createElement('span');
        pill.className = 'v4-pill';
        pill.setAttribute('aria-hidden', 'true');
        list.prepend(pill);
      }
      if (!active) { gsap.to(pill, { autoAlpha: 0, duration: 0.15 }); continue; }
      const top = active.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
      const left = active.getBoundingClientRect().left - list.getBoundingClientRect().left;
      const first = pill.dataset.placed !== '1';
      const to = { y: top, x: left, width: active.offsetWidth, height: active.offsetHeight, autoAlpha: 1 };
      if (first || reduced()) gsap.set(pill, to);
      else gsap.to(pill, { ...to, duration: 0.32, ease: 'power3.inOut' });
      pill.dataset.placed = '1';
      cleanups.push(() => gsap.killTweensOf(pill!));
    }
    return () => cleanups.forEach((c) => c());
  }, [path]);
}

export function MotionV4() {
  const { pathname } = useLocation();
  useNavIndicator(pathname);

  useEffect(() => {
    const main = document.querySelector('main');
    if (!main || reduced()) return;
    let ctx: gsap.Context | null = null;
    let stopWait = () => {};

    if (pathname === '/') {
      stopWait = whenReady(main, 'section[aria-label="Metas do mês"]', (goals) => {
        ctx = gsap.context(() => {
          const tl = gsap.timeline({ defaults: { ease: EASE } });
          const head = Array.from(main.querySelectorAll(':scope > div > :first-child'));
          tl.fromTo(head, { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, clearProps: CLEAR }, 0);
          const tiles = Array.from(goals.children);
          tl.fromTo(tiles, { y: 22, autoAlpha: 0, scale: 0.985, transformOrigin: '50% 100%' }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.6, stagger: 0.07, clearProps: CLEAR }, 0.08);
          tiles.forEach((t, i) => { const n = t.querySelector('p'); if (n) countUp(n, tl, 0.2 + i * 0.07); });
          const panels = Array.from(main.querySelectorAll('section.panel'));
          tl.fromTo(panels, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.05, clearProps: CLEAR }, 0.38);
          // A linha da faturação desenha-se da esquerda para a direita.
          main.querySelectorAll<SVGPathElement>('section.panel svg path[stroke]:not([stroke="none"])').forEach((p) => {
            const len = p.getTotalLength?.() ?? 0;
            if (len < 80) return;
            tl.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, 0.55);
          });
        }, main);
      });
    } else {
      ctx = gsap.context(() => {
        gsap.fromTo(main.children, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.22, ease: EASE, clearProps: CLEAR });
      }, main);
    }
    return () => { stopWait(); ctx?.revert(); };
  }, [pathname]);

  return null;
}
