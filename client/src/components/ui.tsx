import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Loader2, X } from 'lucide-react';
import { initials } from '@/lib/format';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent/90 shadow-[0_8px_20px_-8px_rgb(var(--accent)/0.6)]',
  secondary: 'border border-line bg-surface text-ink hover:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger: 'bg-danger-soft text-danger hover:brightness-110',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean; icon?: ReactNode; arrow?: boolean }>(
  function Button({ variant = 'secondary', size = 'md', loading, icon, arrow, className, children, disabled, ...rest }, ref) {
    // Como na landing: as ações principais sem ícone levam a seta num círculo, que roda ao passar o rato.
    const withArrow = arrow ?? (variant === 'primary' && size === 'md' && !icon);
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cx(
          'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,color,transform,filter] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
          size === 'sm' ? 'h-8 px-3.5 text-[13px]' : withArrow ? 'h-11 pl-5 pr-1.5 text-sm' : 'h-11 px-5 text-sm',
          withArrow && 'group',
          VARIANTS[variant],
          className,
        )}
        {...rest}
      >
        {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
        {children}
        {withArrow && <ArrowBadge />}
      </button>
    );
  },
);

/** A seta das pílulas da landing: círculo escuro com a seta na cor de destaque, que roda 45° quando o botão está sob o rato. */
export function ArrowBadge({ className }: { className?: string }) {
  return (
    <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--accent-ink))] text-[rgb(var(--accent))] transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:rotate-45', className)} aria-hidden>
      <ArrowUpRight className="size-4" />
    </span>
  );
}

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx('inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink active:scale-95', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children(id)}
      {error ? <p className="mt-1 text-xs text-danger">{error}</p> : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cx('field', className)} {...p} />;
});
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx('field min-h-[84px] resize-y leading-relaxed', className)} {...p} />;
}
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx('field cursor-pointer', className)} {...p}>{children}</select>;
}

export function Checkbox({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex cursor-pointer items-start gap-3 rounded-xl p-2 -m-2 hover:bg-raised/60', disabled && 'pointer-events-none opacity-60')}>
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 cursor-pointer accent-[rgb(var(--accent))]" />
      <span>
        <span className="block text-sm text-ink">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
    </label>
  );
}

type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger';
/**
 * Etiquetas de estado na paleta da Lima Viva: o verde-lima para o que está bem (ativo, paga), a tinta para o que
 * é novo (experimental), um neutro quente com um ponto âmbar para o que espera por alguém (pendente), e o vermelho
 * só para problemas. O texto é sempre tinta ou lima, por isso o contraste fica bom nos dois modos.
 */
const TONES: Record<Tone, string> = {
  neutral: 'bg-raised text-muted',
  accent: 'bg-[#0E0F11] text-lime dark:bg-raised dark:ring-1 dark:ring-inset dark:ring-lime/45',
  ok: 'bg-lime text-[#0E0F11]',
  warn: 'bg-raised text-ink before:size-1.5 before:shrink-0 before:rounded-full before:bg-[#E08A1E] before:content-[\'\']',
  danger: 'bg-danger-soft text-danger',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', TONES[tone], className)}>{children}</span>;
}

/** Iniciais num círculo: fundo preto e letras verde-lima em toda a app (clientes, equipa, presenças, utilizadores). */
export function Avatar({ name, size = 'md' }: { name: string; color?: string; size?: 'sm' | 'md' | 'lg'; tone?: 'ink' }) {
  const s = size === 'sm' ? 'size-7 text-[11px]' : size === 'lg' ? 'size-12 text-base' : 'size-9 text-xs';
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-medium', s)} style={{ background: 'rgb(var(--avatar-bg, 14 15 17))', color: 'rgb(var(--lime))' }} aria-hidden>
      {initials(name)}
    </span>
  );
}

export function Dot({ color }: { color: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />;
}

export function Spinner({ label = 'A carregar…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden /> {label}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm" role="alert">
      <span className="text-danger">{message}</span>
      {onRetry && <Button size="sm" onClick={onRetry}>Tentar outra vez</Button>}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 text-ink [&>svg]:size-7" aria-hidden>{icon}</div>
      <p className="font-medium text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 truncate text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, wrap }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: ReactNode }>; label: string; wrap?: boolean }) {
  return (
    // O deslizamento horizontal corta tudo o que sai da caixa: a folga em baixo (desfeita com margem negativa)
    // deixa caber a sombra da opção escolhida.
    <div role="radiogroup" aria-label={label} className={wrap ? 'flex flex-wrap gap-1.5' : '-mx-2.5 -mb-4 -mt-1 inline-flex max-w-[calc(100%+1.25rem)] gap-1.5 overflow-x-auto px-2.5 pb-4 pt-1'}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-[13px] font-medium transition-colors',
            value === o.value ? 'border-transparent bg-accent text-accent-ink shadow-[0_6px_16px_-8px_rgb(var(--accent)/0.7)]' : 'border-line bg-surface text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Diálogo modal acessível: foco preso, Esc fecha, devolve o foco ao fechar. */
export function Modal({ open, onClose, title, description, children, footer, wide }: { open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // Fios no cabeçalho e no rodapé só quando há conteúdo escondido por cima ou por baixo.
  const [edge, setEdge] = useState({ top: false, bottom: false });
  const measure = () => {
    const el = body.current;
    if (!el) return;
    const top = el.scrollTop > 1, bottom = el.scrollHeight - el.clientHeight - el.scrollTop > 1;
    setEdge((e) => (e.top === top && e.bottom === bottom ? e : { top, bottom }));
  };
  useEffect(() => {
    if (!open || !body.current) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(body.current);
    Array.from(body.current.children).forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const focusables = () => Array.from(node?.querySelectorAll<HTMLElement>('input,select,textarea,button,[href],[tabindex]:not([tabindex="-1"])') ?? []).filter((el) => !el.hasAttribute('disabled'));
    (focusables().find((el) => el.tagName !== 'BUTTON') ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="anim-fade absolute inset-0 bg-[rgb(14_15_17/0.42)] backdrop-blur-[3px]" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('modal-panel anim-rise relative flex max-h-[calc(100dvh-0.75rem)] w-full flex-col rounded-t-[28px] bg-surface shadow-pop sm:max-h-[min(880px,calc(100dvh-3rem))] sm:rounded-[28px]', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
      >
        <span className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />
        <div className={cx('flex shrink-0 items-start justify-between gap-4 px-6 pb-4 pt-4 transition-shadow sm:pt-6', edge.top && 'shadow-[0_1px_0_rgb(var(--line))]')}>
          <div className="min-w-0">
            <h2 className="text-[21px] font-medium leading-tight tracking-[-0.02em] text-ink">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <IconButton label="Fechar" onClick={onClose} className="-mr-2 -mt-1 shrink-0 bg-raised text-ink"><X className="size-4" /></IconButton>
        </div>
        {children ? <div ref={body} onScroll={measure} className="min-h-0 overflow-y-auto overscroll-contain px-6 pb-5 pt-1">{children}</div> : <div className="pb-3" />}
        {footer && <div className={cx('flex shrink-0 flex-wrap items-center justify-end gap-2 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 transition-shadow', edge.bottom && 'shadow-[0_-1px_0_rgb(var(--line))]')}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'ok' | 'warn' | 'danger' }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[13px] text-muted">{label}</p>
      <p className={cx('num mt-1 text-xl font-semibold tracking-tight', tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-warn' : tone === 'danger' ? 'text-danger' : 'text-ink')}>{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
    </div>
  );
}
