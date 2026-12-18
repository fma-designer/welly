import { useEffect, useId, useRef, useState } from 'react';
import { cx } from './ui';
import { int } from '@/lib/format';

/*
 * Gráficos da Welly em SVG, sem biblioteca. Regras: marcas finas (linhas de 2 px, barras até 24 px com
 * topo arredondado de 4 px), grelha em filete sólido, texto sempre nas cores de texto, e o acento laranja
 * em tons de azul (o acento #6980FD e variações). Cada gráfico tem dica ao passar o rato/teclado e um nome acessível.
 */

const compact = (n: number) => (Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} mil` : int(n));
/** Topo «redondo» de escala: 1, 2, 2.5, 5 × 10^n acima do máximo. */
export function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((m) => m >= v)!;
}

/** Largura real do contentor, para o texto dos gráficos ficar sempre no mesmo tamanho. */
function useWidth(initial: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Barra com topo arredondado (4 px) e base reta, a crescer de baixo. */
function colPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return '';
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/* ───────────── Metas: barra de progresso com o ritmo esperado ───────────── */

/** Progresso de uma meta: `value`/`target` definem o enchimento. Sem riscos verticais. */
export function GoalBar({ value, target, label, onTile, fill }: { value: number; target: number; label: string; onTile?: boolean; fill?: string }) {
  const ratio = target > 0 ? Math.min(1, value / target) : 0;
  const met = target > 0 && value >= target;
  return (
    <div className="relative h-2.5 w-full" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((target ? value / target : 0) * 100)}>
      <div className={cx('absolute inset-0 rounded-full', onTile ? 'bg-surface/70' : 'bg-raised')} />
      <div className={cx('progress-fill anim-grow absolute inset-y-0 left-0 rounded-full', fill ?? (met ? 'bg-ok' : onTile ? 'bg-tile-ink' : 'bg-accent'))} style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}

/* ───────────── Faturação acumulada do mês contra o ritmo da meta ───────────── */

export function CumulativeChart({ daily, target, today, monthLabel }: { daily: number[]; target: number; today: number; monthLabel: string }) {
  const [box, W] = useWidth(640);
  const H = W < 480 ? 200 : 236, P = { l: 52, r: 16, t: 16, b: 28 };
  const days = daily.length;
  const cum: number[] = [];
  daily.forEach((v, i) => cum.push((cum[i - 1] ?? 0) + v));
  const shown = today > 0 ? cum.slice(0, today) : cum;
  const max = niceMax(Math.max(target, ...shown, 1) * 1.08);
  const x = (d: number) => P.l + ((d - 1) / Math.max(1, days - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const ticks = [0, max / 2, max];
  const line = shown.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const area = shown.length ? `${line}L${x(shown.length).toFixed(1)},${y(0)}L${x(1)},${y(0)}Z` : '';
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const gid = useId();
  const last = shown.length;
  const pick = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((clientX - r.left) / r.width) * W;
    const d = Math.round(((px - P.l) / (W - P.l - P.r)) * (days - 1)) + 1;
    setHover(Math.max(1, Math.min(last || days, d)));
  };
  const h = hover;
  const xTicks = W < 480 ? [1, 15, days] : [1, 8, 15, 22, days];
  return (
    <div ref={box} className="relative">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-none select-none" role="img"
        aria-label={`Faturação acumulada em ${monthLabel}: ${compact(shown[last - 1] ?? 0)} euros até ao dia ${last}, meta de ${compact(target)} euros.`}
        onPointerMove={(e) => pick(e.clientX)} onPointerLeave={() => setHover(null)}
        tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowLeft') setHover((v) => Math.max(1, (v ?? last) - 1)); if (e.key === 'ArrowRight') setHover((v) => Math.min(last, (v ?? 0) + 1)); }}
        onBlur={() => setHover(null)}>
        <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--chart))" stopOpacity="0.28" /><stop offset="1" stopColor="rgb(var(--chart))" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="rgb(var(--line))" strokeWidth="1" />
            <text x={P.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="num fill-muted text-[11px]">{compact(t)} €</text>
          </g>
        ))}
        {xTicks.map((d) => <text key={d} x={x(d)} y={H - 8} textAnchor="middle" className="num fill-muted text-[11px]">{d}</text>)}
        {/* Ritmo da meta: de 0 no dia 1 até à meta no último dia */}
        <line x1={x(1)} y1={y(0)} x2={x(days)} y2={y(target)} stroke="rgb(var(--muted))" strokeWidth="1.5" strokeDasharray="4 5" />
        <text x={x(days)} y={y(target) - 8} textAnchor="end" className="fill-muted text-[11px]">meta {compact(target)} €</text>
        {area && <path d={area} fill={`url(#${gid})`} />}
        {line && <path d={line} fill="none" stroke="rgb(var(--chart))" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {last > 0 && <circle cx={x(last)} cy={y(shown[last - 1])} r="4.5" fill="rgb(var(--chart))" stroke="rgb(var(--surface))" strokeWidth="2" />}
        {h != null && (
          <g>
            <line x1={x(h)} x2={x(h)} y1={P.t} y2={H - P.b} stroke="rgb(var(--muted))" strokeOpacity="0.5" strokeWidth="1" />
            <circle cx={x(h)} cy={y(cum[h - 1])} r="4.5" fill="rgb(var(--chart))" stroke="rgb(var(--surface))" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h != null && (
        <div role="status" className="pointer-events-none absolute left-[9%] top-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-pop">
          <p className="font-medium text-ink">Dia {h}</p>
          <p className="num text-muted">Acumulado <span className="text-ink">{int(cum[h - 1])} €</span> · nesse dia <span className="text-ink">{int(daily[h - 1])} €</span></p>
          <p className="num text-muted">Ritmo da meta <span className="text-ink">{int((target * (h - 1)) / Math.max(1, days - 1))} €</span></p>
        </div>
      )}
    </div>
  );
}

/* ───────────── Colunas mensais (último mês = agora, no acento) ───────────── */

export function MonthColumns({ data, label }: { data: Array<{ key: string; label: string; value: number; target?: number | null; current?: boolean; tip: string }>; label: string }) {
  const [box, W] = useWidth(360);
  const H = 190, P = { l: 8, r: 8, t: 22, b: 24 };
  const max = niceMax(Math.max(1, ...data.map((d) => Math.max(d.value, d.target ?? 0))));
  const band = (W - P.l - P.r) / data.length;
  const bw = Math.min(24, band * 0.5);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={label}>
        <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="rgb(var(--line))" />
        {data.map((d, i) => {
          const cx0 = P.l + band * i + band / 2;
          return (
            <g key={d.key} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={d.tip} role="img">
              <rect x={cx0 - band / 2} y={P.t} width={band} height={H - P.t - P.b} fill="transparent" />
              <path d={colPath(cx0 - bw / 2, y(d.value), bw, y(0) - y(d.value))} fill={d.current ? 'rgb(var(--chart))' : 'rgb(var(--chart) / 0.4)'} opacity={hover === null || hover === i ? 1 : 0.45} />
              {d.target != null && d.target > 0 && <line x1={cx0 - bw / 2 - 4} x2={cx0 + bw / 2 + 4} y1={y(d.target)} y2={y(d.target)} stroke="rgb(var(--ink))" strokeWidth="2" strokeLinecap="round" />}
              {(d.current || hover === i) && <text x={cx0} y={Math.min(y(d.value), d.target ? y(d.target) : Infinity) - 8} textAnchor="middle" className="num fill-ink text-[11px] font-medium">{compact(d.value)}</text>}
              <text x={cx0} y={H - 7} textAnchor="middle" className={cx('text-[11px]', d.current ? 'fill-ink font-medium' : 'fill-muted')}>{d.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ───────────── Lucro por mês (colunas com valores negativos abaixo da linha do zero) ───────────── */

export function ProfitColumns({ data, label }: { data: Array<{ key: string; label: string; value: number; current?: boolean; tip: string }>; label: string }) {
  const [box, W] = useWidth(360);
  const hi = Math.max(0, ...data.map((d) => d.value));
  const lo = Math.min(0, ...data.map((d) => d.value));
  // Espaço extra em baixo para o valor de um prejuízo não tocar no nome do mês.
  const H = 210, P = { l: 8, r: 8, t: 22, b: lo < 0 ? 42 : 26 };
  // Escala comum aos dois lados do zero, com o mesmo «topo redondo».
  const top = hi > 0 ? niceMax(hi) : 0;
  const bottom = lo < 0 ? niceMax(-lo) : 0;
  const span = top + bottom || 1;
  const y = (v: number) => P.t + ((top - v) / span) * (H - P.t - P.b);
  const band = (W - P.l - P.r) / data.length;
  const bw = Math.min(24, band * 0.5);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={label}>
        <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="rgb(var(--line))" />
        {data.map((d, i) => {
          const cx0 = P.l + band * i + band / 2;
          const neg = d.value < 0;
          const h = Math.abs(y(d.value) - y(0));
          // Topo arredondado na ponta do valor: para cima nos lucros, para baixo nos prejuízos.
          const path = neg
            ? `M${cx0 - bw / 2},${y(0)}V${y(0) + h - Math.min(4, h)}Q${cx0 - bw / 2},${y(0) + h} ${cx0 - bw / 2 + Math.min(4, h)},${y(0) + h}H${cx0 + bw / 2 - Math.min(4, h)}Q${cx0 + bw / 2},${y(0) + h} ${cx0 + bw / 2},${y(0) + h - Math.min(4, h)}V${y(0)}Z`
            : colPath(cx0 - bw / 2, y(d.value), bw, h);
          const fill = neg ? 'rgb(var(--danger))' : 'rgb(var(--chart))';
          const show = d.current || hover === i;
          return (
            <g key={d.key} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={d.tip} role="img">
              <title>{d.tip}</title>
              <rect x={cx0 - band / 2} y={P.t} width={band} height={H - P.t - P.b} fill="transparent" />
              {h > 0 && <path d={path} fill={fill} fillOpacity={d.current ? 1 : 0.45} opacity={hover === null || hover === i ? 1 : 0.5} />}
              {show && <text x={cx0} y={neg ? y(d.value) + 14 : y(d.value) - 8} textAnchor="middle" className="num fill-ink text-[11px] font-medium">{d.value < 0 ? '−' : ''}{compact(Math.abs(d.value))}</text>}
              <text x={cx0} y={H - 8} textAnchor="middle" className={cx('text-[11px]', d.current ? 'fill-ink font-medium' : 'fill-muted')}>{d.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ───────────── Entrou e saiu, mês a mês (duas linhas, o resultado por baixo de cada mês) ───────────── */

/**
 * Duas linhas na mesma escala: o que entrou (acento, com área suave por baixo) e o que saiu (tinta, tracejada).
 * O resultado do mês fica escrito por baixo do nome; ao passar o rato aparece a guia com os dois valores.
 */
export function InOutLines({ data, label, format }: {
  data: Array<{ key: string; label: string; income: number; costs: number; result: number; current?: boolean; tip: string }>;
  label: string;
  format: (n: number) => string;
}) {
  const [box, W] = useWidth(420);
  const gid = useId().replace(/:/g, '');
  const H = 236, P = { l: 4, r: 4, t: 26, b: 50 };
  const max = niceMax(Math.max(1, ...data.map((d) => Math.max(d.income, d.costs))));
  const band = (W - P.l - P.r) / data.length;
  const x = (i: number) => P.l + band * i + band / 2;
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const [hover, setHover] = useState<number | null>(null);
  const inPts = data.map((d, i) => [x(i), y(d.income)] as [number, number]);
  const outPts = data.map((d, i) => [x(i), y(d.costs)] as [number, number]);
  const inPath = smoothPath(inPts);
  const area = data.length > 1 ? `${inPath}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z` : '';
  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={label}>
        <defs>
          <linearGradient id={`in-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity="0.28" />
            <stop offset="100%" stopColor="rgb(var(--accent))" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.5, 1].map((f) => <line key={f} x1={P.l} x2={W - P.r} y1={y(max * f)} y2={y(max * f)} stroke="rgb(var(--line))" strokeDasharray="2 4" />)}
        <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="rgb(var(--line))" />
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={P.t - 6} y2={y(0)} stroke="rgb(var(--ink) / 0.25)" />}
        {area && <path d={area} fill={`url(#in-${gid})`} className="anim-fade" />}
        <path d={smoothPath(outPts)} fill="none" stroke="rgb(var(--ink) / 0.55)" strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" />
        <path d={inPath} fill="none" stroke="rgb(var(--accent))" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" />
        {data.map((d, i) => {
          const on = hover === i || (hover === null && d.current);
          return (
            <g key={d.key} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={d.tip} role="img" className="outline-none">
              <title>{d.tip}</title>
              <rect x={x(i) - band / 2} y={P.t - 20} width={band} height={H - P.t + 20} fill="transparent" />
              <circle cx={x(i)} cy={y(d.costs)} r={on ? 4.5 : 3} fill="rgb(var(--panel, var(--surface)))" stroke="rgb(var(--ink) / 0.7)" strokeWidth="2" />
              <circle cx={x(i)} cy={y(d.income)} r={on ? 5.5 : 3.5} fill={on ? 'rgb(var(--accent))' : 'rgb(var(--panel, var(--surface)))'} stroke="rgb(var(--accent))" strokeWidth="2.5" />
              {hover === i && <text x={x(i)} y={Math.min(y(d.income), y(d.costs)) - 12} textAnchor="middle" className="num fill-ink text-[11px] font-medium">{compact(d.income)} / {compact(d.costs)}</text>}
              <text x={x(i)} y={H - 28} textAnchor="middle" className={cx('text-[11px]', d.current ? 'fill-ink font-semibold' : 'fill-muted')}>{d.label}</text>
              <text x={x(i)} y={H - 10} textAnchor="middle" className={cx('num text-[11px] font-medium', d.result < 0 ? 'fill-loss-ink' : 'fill-ink')}>{format(d.result)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ───────────── Barras horizontais (ocupação por modalidade) ───────────── */

export function RateBars({ rows }: { rows: Array<{ key: string; label: string; color: string; rate: number; detail: string }> }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="group" title={r.detail}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden /><span className="truncate text-ink">{r.label}</span></span>
            <span className="num text-muted"><span className="text-ink">{Math.round(r.rate * 100)} %</span> · {r.detail}</span>
          </div>
          <div className="relative mt-1.5 h-1.5 rounded-full bg-raised" role="meter" aria-label={`${r.label}: ${Math.round(r.rate * 100)} % de ocupação`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r.rate * 100)}>
            <div className="progress-fill anim-grow absolute inset-y-0 left-0 rounded-full bg-chart/75 transition-colors group-hover:bg-chart" style={{ width: `${Math.min(1, r.rate) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ───────────── Presenças e faltas por semana (colunas empilhadas) ───────────── */

export function AttendanceColumns({ data, labelFor }: { data: Array<{ week: string; present: number; absent: number }>; labelFor: (week: string) => string }) {
  const [box, W] = useWidth(360);
  const H = 180, P = { l: 8, r: 8, t: 10, b: 24 };
  const max = niceMax(Math.max(1, ...data.map((d) => d.present + d.absent)));
  const band = (W - P.l - P.r) / data.length;
  const bw = Math.min(24, band * 0.55);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const [hover, setHover] = useState<number | null>(null);
  const hd = hover != null ? data[hover] : null;
  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="Presenças e faltas nas últimas 8 semanas">
        <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="rgb(var(--line))" />
        {data.map((d, i) => {
          const cx0 = P.l + band * i + band / 2;
          const inProgress = i === data.length - 1;
          const presentTop = y(d.present);
          const absentH = y(0) - y(d.absent);
          return (
            <g key={d.week} tabIndex={0} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              aria-label={`Semana de ${labelFor(d.week)}: ${d.present} presenças, ${d.absent} faltas`} role="img" opacity={hover === null || hover === i ? 1 : 0.5}>
              <rect x={cx0 - band / 2} y={P.t} width={band} height={H - P.t - P.b} fill="transparent" />
              {/* presenças em baixo, 2 px de intervalo, faltas por cima */}
              <path d={colPath(cx0 - bw / 2, presentTop, bw, y(0) - presentTop, d.absent ? 0 : 4)} fill={inProgress ? 'rgb(var(--chart) / 0.45)' : 'rgb(var(--chart))'} />
              {d.absent > 0 && <path d={colPath(cx0 - bw / 2, presentTop - 2 - absentH, bw, absentH)} fill="rgb(var(--danger) / 0.6)" />}
              <text x={cx0} y={H - 7} textAnchor="middle" className="num fill-muted text-[10.5px]">{labelFor(d.week)}</text>
            </g>
          );
        })}
      </svg>
      {hd && (
        <div role="status" className="pointer-events-none absolute right-0 top-0 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-pop">
          <p className="font-medium text-ink">Semana de {labelFor(hd.week)}{hover === data.length - 1 ? ' (em curso)' : ''}</p>
          <p className="num text-muted">{hd.present} presenças · {hd.absent} faltas</p>
        </div>
      )}
    </div>
  );
}

/* ───────────── Recebido por dia: faixa pequena com escala própria, por baixo do acumulado ───────────── */

export function DailyStrip({ daily, today }: { daily: number[]; today: number }) {
  const days = daily.length;
  const max = Math.max(1, ...daily.slice(0, today || days));
  const [hover, setHover] = useState<number | null>(null);
  const hv = hover != null ? daily[hover] : null;
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between text-xs text-muted">
        <span>Recebido por dia</span>
        <span className="num">{hover != null ? <>dia {hover + 1}: <span className="text-ink">{int(hv ?? 0)} €</span></> : <>máx. {int(max)} €</>}</span>
      </div>
      <div className="mt-1.5 flex h-10 items-end gap-[2px]" role="img" aria-label={`Recebido por dia: máximo de ${int(max)} euros num dia`} onPointerLeave={() => setHover(null)}>
        {daily.map((v, i) => {
          const future = today > 0 && i + 1 > today;
          return (
            <span key={i} onPointerEnter={() => setHover(i)} className="flex h-full flex-1 items-end">
              <span className={cx('w-full rounded-t-[2px]', i + 1 === today ? 'bg-ink' : v ? 'bg-chart/60' : future ? 'bg-transparent' : 'bg-line', hover === i && 'bg-accent')}
                style={{ height: v ? `${Math.max(6, (v / max) * 100)}%` : future ? 0 : 2 }} />
            </span>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── Anéis das metas (concêntricos, ao estilo dos anéis de atividade) ───────────── */

export interface Ring { key: string; label: string; value: number; target: number; color: string; display: string; targetDisplay: string }

/**
 * Um anel por meta, de fora para dentro. Cada anel enche até à meta (100 % = volta completa) e, se a meta
 * for ultrapassada, continua a dar a volta por cima, com uma pequena sombra a marcar a ponta.
 * As cores são variáveis CSS (ex.: `--goal-revenue`), para funcionarem nos dois temas.
 */
export function RingsChart({ rings, size = 220 }: { rings: Ring[]; size?: number }) {
  const stroke = Math.round(size * 0.125);
  const gap = Math.round(stroke * 0.18);
  const c = size / 2;
  const [hover, setHover] = useState<string | null>(null);
  const label = rings.map((r) => `${r.label}: ${r.display} de ${r.targetDisplay} (${Math.round((r.target ? r.value / r.target : 0) * 100)} %)`).join('; ');
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="block max-w-full shrink-0" role="img" aria-label={`Metas do mês. ${label}`}>
      <defs>
        <filter id="ring-tip" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#000" floodOpacity="0.35" /></filter>
      </defs>
      {rings.map((r, i) => {
        const radius = c - stroke / 2 - i * (stroke + gap);
        const len = 2 * Math.PI * radius;
        const p = r.target > 0 ? r.value / r.target : 0;
        const first = Math.min(1, p);
        const extra = p > 1 ? Math.min(1, p - 1) : 0;
        const col = `rgb(var(${r.color}))`;
        const dim = hover !== null && hover !== r.key;
        return (
          <g key={r.key} transform={`rotate(-90 ${c} ${c})`} opacity={dim ? 0.35 : 1} style={{ transition: 'opacity 150ms' }}
            onPointerEnter={() => setHover(r.key)} onPointerLeave={() => setHover(null)}>
            <title>{`${r.label}: ${r.display} de ${r.targetDisplay}`}</title>
            <circle cx={c} cy={c} r={radius} fill="none" stroke={col} strokeOpacity="0.18" strokeWidth={stroke} />
            {first > 0 && (
              <circle cx={c} cy={c} r={radius} fill="none" stroke={col} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={`${first * len} ${len}`} className="ring-grow" style={{ ['--ring-len' as string]: `${len}` }} />
            )}
            {extra > 0 && (
              <circle cx={c} cy={c} r={radius} fill="none" stroke={col} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={`${extra * len} ${len}`} filter="url(#ring-tip)" />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ───────────── Linha suave com área (tendência mensal) ───────────── */

/** Caminho suave que passa por todos os pontos sem «ultrapassar» os valores (curva monótona). */
function smoothPath(pts: Array<[number, number]>) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  const n = pts.length;
  const dx = (i: number) => pts[i + 1][0] - pts[i][0];
  const slope = (i: number) => (pts[i + 1][1] - pts[i][1]) / dx(i);
  const m: number[] = [slope(0)];
  for (let i = 1; i < n - 1; i++) {
    const a = slope(i - 1), b = slope(i);
    m.push(a * b <= 0 ? 0 : (a + b) / 2);
  }
  m.push(slope(n - 2));
  for (let i = 0; i < n - 1; i++) {
    const s = slope(i);
    if (s === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / s, b = m[i + 1] / s, h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * s; m[i + 1] = t * b * s; }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx(i) / 3;
    d += `C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + m[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - m[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/** Verde-lima da marca para a linha de tendência. */
const LIME = 'rgb(var(--lime, 208 255 113))';

export function TrendChart({ points, format, label }: { points: Array<{ key: string; label: string; value: number; note?: string }>; format: (v: number) => string; label: string }) {
  const [box, W] = useWidth(520);
  const H = 220, P = { l: 44, r: 18, t: 12, b: 30 };
  const max = niceMax(Math.max(1, ...points.map((p) => p.value)) * 1.08);
  const x = (i: number) => P.l + (points.length > 1 ? (i / (points.length - 1)) * (W - P.l - P.r) : 0);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const pts = points.map((p, i) => [x(i), y(p.value)] as [number, number]);
  const line = smoothPath(pts);
  const area = pts.length ? `${line}L${x(points.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : '';
  const gid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const last = points.length - 1;
  const h = hover ?? null;
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max].filter((t) => Number.isInteger(t) || t === max / 2);
  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full touch-none select-none" role="img" aria-label={label}
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(last, Math.round(((px - P.l) / (W - P.l - P.r)) * last))));
        }}
        onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={LIME} stopOpacity="0.55" />
            <stop offset="1" stopColor={LIME} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="rgb(var(--line))" strokeDasharray="3 5" />
            <text x={P.l - 10} y={y(t)} dy="0.32em" textAnchor="end" className="num fill-muted text-[11px]">{compact(t)}</text>
          </g>
        ))}
        {points.map((p, i) => <text key={p.key} x={x(i)} y={H - 8} textAnchor="middle" className={cx('text-[12px]', i === last ? 'fill-ink font-medium' : 'fill-muted')}>{p.label}</text>)}
        {area && <path d={area} fill={`url(#${gid})`} />}
        {line && <path d={line} fill="none" stroke={LIME} strokeWidth="3" strokeLinecap="round" />}
        {h != null && <line x1={x(h)} x2={x(h)} y1={P.t} y2={H - P.b} stroke="rgb(var(--muted))" strokeOpacity="0.4" />}
        {points.map((p, i) => (i === last || i === h) && (
          <circle key={p.key} cx={x(i)} cy={y(p.value)} r={i === last ? 5 : 4} fill={LIME} stroke="rgb(var(--dot-ring, var(--ink)))" strokeWidth={i === last ? 2.5 : 2} />
        ))}
      </svg>
      {h != null && (
        <div role="status" className="pointer-events-none absolute top-0 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-pop"
          style={{ left: `${Math.min(Math.max((x(h) / W) * 100, 12), 78)}%`, transform: 'translateX(-50%)' }}>
          <p className="font-medium text-ink">{points[h].label}{points[h].note ? ` · ${points[h].note}` : ''}</p>
          <p className="num text-muted">{format(points[h].value)}</p>
        </div>
      )}
    </div>
  );
}
