import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { initials } from '@/lib/format';
import { useVersion } from '@/lib/app';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
/** Versão 2 (Sálvia): pílulas; a principal é verde-floresta cheio, a secundária tem um contorno fino de tinta. */
const VARIANTS_V2: Record<Variant, string> = {
  primary: 'bg-ink text-bg hover:bg-ink/85',
  secondary: 'border border-ink/35 text-ink hover:border-ink hover:bg-ink/[0.06]',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger: 'border border-danger/60 text-danger hover:bg-danger hover:text-white',
};
/** Versão 3 (Mola): botões de controlo (raio de 8 px); a principal é bordeaux, a secundária branca com fio. */
const VARIANTS_V3: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent/90',
  secondary: 'border border-line bg-surface text-ink hover:border-ink/30',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger: 'border border-danger/40 bg-surface text-danger hover:bg-danger hover:text-white',
};
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:bg-accent/90 shadow-[0_8px_20px_-8px_rgb(var(--accent)/0.6)]',
  secondary: 'border border-line bg-surface text-ink hover:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger: 'bg-danger-soft text-danger hover:brightness-110',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean; icon?: ReactNode }>(
  function Button({ variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref) {
    const ver = useVersion();
    if (ver >= 2) return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cx(
          'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&>svg]:size-4',
          size === 'sm' ? 'h-9 px-4 text-[13.5px]' : 'h-11 px-5 text-[15px]',
          ver === 3 ? VARIANTS_V3[variant] : VARIANTS_V2[variant],
          className,
        )}
        {...rest}
      >
        {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
        {children}
      </button>
    );
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cx(
          'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,color,transform,filter] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
          size === 'sm' ? 'h-8 px-3.5 text-[13px]' : 'h-11 px-5 text-sm',
          VARIANTS[variant],
          className,
        )}
        {...rest}
      >
        {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
        {children}
      </button>
    );
  },
);

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  const v2 = useVersion() >= 2;
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(v2 ? 'inline-flex size-10 items-center justify-center rounded-full text-ink/80 transition-colors hover:bg-raised hover:text-ink active:scale-95' : 'inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink active:scale-95', className)}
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
  return <select className={cx('field cursor-pointer pr-8', className)} {...p}>{children}</select>;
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
const TONES: Record<Tone, string> = {
  neutral: 'bg-raised text-muted',
  accent: 'bg-accent/15 text-accent',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
};
/** Versão 2: pílulas suaves; o acento é dourado-oliva. */
const TONES_V2: Record<Tone, string> = {
  neutral: 'bg-raised text-ink/80',
  accent: 'bg-[rgb(var(--periwinkle)/0.18)] text-ink',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  if (useVersion() >= 2) return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium [&>svg]:size-3', TONES_V2[tone], className)}>{children}</span>;
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', TONES[tone], className)}>{children}</span>;
}

/** Iniciais num círculo: fundo preto e letras verde-lima em toda a app (clientes, equipa, presenças, utilizadores). */
export function Avatar({ name, size = 'md' }: { name: string; color?: string; size?: 'sm' | 'md' | 'lg'; tone?: 'ink' }) {
  const s = size === 'sm' ? 'size-7 text-[11px]' : size === 'lg' ? 'size-12 text-base' : 'size-9 text-xs';
  // Versão 2: iniciais a tinta sobre a sálvia da parede.
  if (useVersion() >= 2) return (
    <span className={cx('inline-flex shrink-0 items-center justify-center rounded-full bg-[rgb(var(--sand))] font-semibold text-ink', s)} aria-hidden>
      {initials(name)}
    </span>
  );
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-medium', s)} style={{ background: '#0E0F11', color: '#D0FF71' }} aria-hidden>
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
      <div className="mb-3 text-ink [&>svg]:size-7 [.theme-v2_&]:text-muted [.theme-v2_&>svg]:size-6" aria-hidden>{icon}</div>
      <p className="font-medium text-ink [.theme-v2_&]:font-display [.theme-v2_&]:text-xl">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  // Versão 2: título grande de peso médio, descrição em texto corrido e ações em pílula.
  if (useVersion() >= 2) return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-5 pt-2">
      <div className="min-w-0">
        <h1 className="text-[44px] text-ink sm:text-[60px]">{title}<span className="text-[rgb(var(--periwinkle))]">.</span></h1>
        {description && <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: ReactNode }>; label: string }) {
  // Versão 2: um só controlo segmentado; a opção escolhida é uma superfície branca elevada dentro da calha.
  if (useVersion() >= 2) return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full gap-1 overflow-x-auto p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-4 py-1.5 text-[13.5px] font-medium transition-colors',
            value === o.value ? 'border-ink bg-ink text-bg' : 'border-transparent bg-raised/70 text-ink/75 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full gap-1.5 overflow-x-auto p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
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
  const v2 = useVersion() >= 2;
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
      <div className={cx('anim-fade absolute inset-0', v2 ? 'bg-[rgb(20_34_26/0.38)] backdrop-blur-[2px]' : 'bg-[rgb(20_16_40/0.35)] backdrop-blur-sm')} onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('anim-rise relative flex max-h-[92vh] w-full flex-col rounded-t-3xl border border-line bg-surface shadow-pop sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
      >
        <div className={cx('flex items-start justify-between gap-4 px-6 pt-6', v2 ? 'pb-2' : 'pb-2')}>
          <div>
            <h2 className={v2 ? 'font-display text-[26px] leading-tight text-ink' : 'text-lg font-semibold text-ink'}>{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          <IconButton label="Fechar" onClick={onClose} className="-mr-2 -mt-1"><X className="size-4" /></IconButton>
        </div>
        {children ? <div className="overflow-y-auto px-6 py-4">{children}</div> : <div className="pb-3" />}
        {footer && <div className={cx('flex flex-wrap justify-end gap-2 px-6', v2 ? 'pb-6 pt-3' : 'pb-6 pt-3')}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'ok' | 'warn' | 'danger' }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[13px] text-muted">{label}</p>
      <p className={cx('num mt-1 text-xl font-semibold tracking-tight [.theme-v2_&]:font-display [.theme-v2_&]:text-[26px]', tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-warn' : tone === 'danger' ? 'text-danger' : 'text-ink')}>{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
    </div>
  );
}
