import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { passwordProblem } from '@shared/services';
import { useApp } from '@/lib/app';
import { Button, Field, cx } from './ui';

/** Indicador simples: comprimento e variedade de caracteres. Serve de orientação, as regras estão em passwordProblem. */
function strength(p: string): { score: number; label: string } {
  if (!p) return { score: 0, label: '' };
  let score = p.length >= 10 ? 1 : 0;
  if (p.length >= 14) score++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
  if (/\d/.test(p) && /[^\w]/.test(p)) score++;
  return { score, label: ['Curta', 'Razoável', 'Boa', 'Forte', 'Muito forte'][score] };
}

/** Formulário de mudança da palavra-passe (atual, nova, confirmação), com as mesmas regras do servidor. */
export function PasswordForm({ onDone, onCancel, submitLabel = 'Mudar palavra-passe', currentLabel = 'Palavra-passe atual' }: {
  onDone: () => void; onCancel?: () => void; submitLabel?: string; currentLabel?: string;
}) {
  const { user, changePassword } = useApp();
  const [d, setD] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const problem = d.next ? passwordProblem(d.next, { email: user?.email, current: d.current }) : null;
  const mismatch = d.confirm.length > 0 && d.confirm !== d.next;
  const s = strength(d.next);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!d.current) return setError('Escreve a palavra-passe atual.');
    if (problem) return setError(problem);
    if (d.next !== d.confirm) return setError('As duas palavras-passe novas não são iguais.');
    setPending(true);
    try { await changePassword(d.current, d.next); onDone(); }
    catch (err) { setError((err as Error).message); }
    finally { setPending(false); }
  }

  const type = show ? 'text' : 'password';
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {/* Campo de utilizador escondido para os gestores de palavras-passe associarem a conta certa. */}
      <input type="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
      <Field label={currentLabel}>{(id) => <input id={id} className="field" type={type} autoComplete="current-password" value={d.current} onChange={(e) => setD({ ...d, current: e.target.value })} />}</Field>
      <div>
        <Field label="Nova palavra-passe" error={d.next && problem ? problem : undefined} hint="Pelo menos 10 caracteres. Uma frase curta funciona bem.">
          {(id) => (
            <div className="relative">
              <input id={id} className="field pr-11" type={type} autoComplete="new-password" value={d.next} onChange={(e) => setD({ ...d, next: e.target.value })} />
              <button type="button" onClick={() => setShow((x) => !x)} aria-label={show ? 'Esconder palavras-passe' : 'Mostrar palavras-passe'}
                className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-raised hover:text-ink">
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          )}
        </Field>
        {d.next && (
          <div className="mt-2 flex items-center gap-2" aria-live="polite">
            <div className="flex flex-1 gap-1" aria-hidden>
              {[0, 1, 2, 3].map((i) => <span key={i} className={cx('h-1 flex-1 rounded-full', i < s.score && 'progress-fill', i < s.score ? (s.score >= 3 ? 'bg-ok' : 'bg-accent') : 'bg-raised')} />)}
            </div>
            <span className="text-xs text-muted">{s.label}</span>
          </div>
        )}
      </div>
      <Field label="Confirmar nova palavra-passe" error={mismatch ? 'Não é igual à nova palavra-passe.' : undefined}>
        {(id) => <input id={id} className="field" type={type} autoComplete="new-password" value={d.confirm} onChange={(e) => setD({ ...d, confirm: e.target.value })} />}
      </Field>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {onCancel && <Button type="button" onClick={onCancel}>Cancelar</Button>}
        <Button type="submit" variant="primary" loading={pending}>{submitLabel}</Button>
      </div>
    </form>
  );
}
