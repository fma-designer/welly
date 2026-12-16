import { useEffect, useRef, useState } from 'react';
import { cx } from './ui';

/**
 * Vídeo de fundo em ciclo, como pede o design Halora do MotionSites: sem som, aparece em 0,8 s quando o primeiro
 * fotograma está pronto e, no último segundo, cruza com o início numa segunda cópia, para nunca saltar.
 * Com «reduzir movimento» fica só a imagem parada.
 */
const FADE = 1; // segundos de cruzamento no fim do ciclo

export function LoopVideo({ src, poster, className, position = '50% 100%' }: { src: string; poster: string; className?: string; position?: string }) {
  const a = useRef<HTMLVideoElement>(null);
  const b = useRef<HTMLVideoElement>(null);
  const [front, setFront] = useState<0 | 1>(0);
  const [ready, setReady] = useState(false);
  const [still] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (still) return;
    const vids = [a.current, b.current];
    let cur: 0 | 1 = 0;
    let raf = 0;
    let crossing = false;
    const tick = () => {
      const v = vids[cur];
      if (v && v.duration && !crossing && v.duration - v.currentTime <= FADE) {
        crossing = true;
        const next = (1 - cur) as 0 | 1;
        const n = vids[next];
        if (n) { n.currentTime = 0; void n.play().catch(() => {}); }
        setFront(next);
        const old = cur;
        cur = next;
        window.setTimeout(() => { vids[old]?.pause(); crossing = false; }, FADE * 1000 + 50);
      }
      raf = requestAnimationFrame(tick);
    };
    void vids[0]?.play().catch(() => {});
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still]);

  const vidCls = 'absolute inset-0 size-full object-cover transition-opacity ease-linear';
  return (
    <div className={cx('pointer-events-none absolute inset-0', className)} aria-hidden>
      <img src={poster} alt="" className="absolute inset-0 size-full object-cover" style={{ objectPosition: position }} />
      {!still && (
        <div className={cx('absolute inset-0 transition-opacity duration-[800ms]', ready ? 'opacity-100' : 'opacity-0')}>
          {[a, b].map((r, i) => (
            <video key={i} ref={r} src={src} muted playsInline preload="auto" tabIndex={-1}
              onLoadedData={i === 0 ? () => setReady(true) : undefined}
              className={vidCls} style={{ objectPosition: position, opacity: front === i ? 1 : 0, transitionDuration: `${FADE * 1000}ms` }} />
          ))}
        </div>
      )}
    </div>
  );
}
