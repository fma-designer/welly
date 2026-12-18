import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, Sparkles, TriangleAlert, X } from 'lucide-react';
import { cx } from './ui';

type Kind = 'ok' | 'error' | 'auto';
interface Toast { id: number; kind: Kind; text: string }

const Ctx = createContext<(text: string, kind?: Kind) => void>(() => {});
export const useToast = () => useContext(Ctx);

let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const dismiss = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  const push = useCallback((text: string, kind: Kind = 'ok') => {
    const id = ++seq;
    setItems((xs) => [...xs.slice(-3), { id, kind, text }]);
    setTimeout(() => dismiss(id), kind === 'error' ? 6500 : kind === 'auto' ? 6000 : 3200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="no-print pointer-events-none fixed bottom-24 right-4 z-[60] lg:bottom-4 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="anim-rise pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 text-sm text-ink shadow-pop">
            {t.kind === 'ok' && <CheckCircle2 className="check-lime mt-0.5 size-[18px] shrink-0" aria-hidden />}
            {t.kind === 'error' && <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />}
            {t.kind === 'auto' && <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />}
            <p className={cx('flex-1 leading-snug', t.kind === 'error' && 'text-danger')}>
              {t.kind === 'auto' && <span className="mb-0.5 block text-xs font-semibold text-accent">Automação</span>}
              {t.text}
            </p>
            <button onClick={() => dismiss(t.id)} aria-label="Fechar aviso" className="text-muted hover:text-ink"><X className="size-4" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
