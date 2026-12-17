import { useEffect, useState, type FormEvent } from 'react';
import { FlaskConical, Server, ShieldCheck, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '@/lib/app';
import { auth } from '@/lib/api';
import { demo } from '@/lib/demo';
import { Logo, ThemeToggle } from '@/components/Layout';
import { Avatar, Button, Field, Input, cx } from '@/components/ui';
import { Photo } from '@/components/Luz';
import { Mascot } from '@/components/Lavanda';
import { STATIC } from '@/lib/env';
import type { PublicStaff } from '@shared/types';

export function Login() {
  const { signInServer, signInDemo, version } = useApp();
  const luz = version === 'luz';
  const [online, setOnline] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const staff = demo.staff();
  // Cada perfil pode ter papéis diferentes em estúdios diferentes, ex.: "Professora (Porto) · Coordenadora (Lisboa)".
  const studios = new Map(demo.db().all('studios').map((x) => [x.id, x.city || x.name]));
  const accessLabel = (s: PublicStaff) =>
    s.memberships.map((m) => (s.memberships.length > 1 ? `${m.title} (${studios.get(m.studioId) ?? '—'})` : m.title)).join(' · ');

  useEffect(() => { if (!STATIC) auth.health().then(setOnline); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signInServer(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cx('relative min-h-dvh', luz && 'lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]')}>
      {luz && (
        <aside className="relative hidden overflow-hidden lg:block">
          <Photo k="meditacao" eager className="absolute inset-0" position="50% 40%" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(38_30_25/0)_45%,rgb(38_30_25/0.75)_100%)]" aria-hidden />
          <p className="luz-serif absolute inset-x-10 bottom-10 max-w-[18ch] text-[40px] font-normal leading-[1.05] tracking-[-0.02em] text-[#F4ECE2]">Cuida de quem cuida do corpo</p>
        </aside>
      )}
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      {!luz && <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-accent/15 blur-3xl" />}
      <div className="absolute right-4 top-4"><ThemeToggle /></div>
      <div className={cx('relative w-full', STATIC ? 'max-w-[460px]' : 'max-w-[880px]')}>
        {version === 'lavanda' && <div className="mb-4 flex justify-center"><Mascot className="h-20 w-24" title="Mascote do Welly" /></div>}
        <Logo className="mb-3 justify-center" />
        <p className="mb-8 text-center text-sm"><Link to="/site" className="text-muted underline underline-offset-4 hover:text-ink">Conhecer o Welly e os planos</Link></p>
        <div className={cx('grid grid-cols-1 gap-4', !STATIC && 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]')}>
          {!STATIC && <section className="panel p-6 sm:p-8">
            <h1 className="text-2xl font-semibold tracking-tight">Olá de novo</h1>
            <p className="mt-1 text-sm text-muted">Entra com a tua conta da equipa para gerir o estúdio.</p>
            <div className={cx('mt-5 flex items-center gap-2 rounded-xl px-3 py-2 text-xs', online === false ? 'bg-warn-soft text-warn' : online ? 'bg-ok-soft text-ok' : 'bg-raised text-muted')} role="status">
              {online === false ? <WifiOff className="size-4" aria-hidden /> : <Server className="size-4" aria-hidden />}
              {online === null ? 'A procurar o servidor…' : online ? 'Servidor disponível' : 'O servidor não está a correr. Podes explorar tudo no Modo Demo.'}
            </div>
            <form onSubmit={submit} className="mt-5 space-y-4">
              <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@estudio.pt" required disabled={online === false} />}</Field>
              <Field label="Palavra-passe">{(id) => <Input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={online === false} />}</Field>
              {error && <p className="text-sm text-danger" role="alert">{error}</p>}
              <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={online === false}>Entrar</Button>
              <p className="text-xs text-muted">Contas de exemplo no README (base de dados local).</p>
            </form>
          </section>}

          <section className="panel flex flex-col p-6 sm:p-8">
            <div className="flex items-center gap-2 text-accent"><FlaskConical className="size-5" aria-hidden /><h2 className="text-lg font-semibold text-ink">Modo Demo</h2></div>
            {STATIC && <h1 className="sr-only">Welly</h1>}
            <p className="mt-1 text-sm text-muted">{STATIC ? 'Versão de demonstração online. ' : ''}Funciona sem servidor. Os dados ficam só neste browser e podes repô-los quando quiseres. Escolhe um perfil:</p>
            <ul className="mt-5 space-y-2">
              {staff.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => signInDemo(s.id)}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-bg/40 p-3 text-left transition-[border-color,background-color,transform] hover:border-accent/60 hover:bg-raised active:scale-[0.99]"
                  >
                    <Avatar name={s.name} color={s.color} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{s.name}</span>
                      <span className="block truncate text-xs text-muted">{accessLabel(s)}</span>
                    </span>
                    {s.memberships.some((m) => m.role === 'admin') ? (
                      <span className="flex items-center gap-1 text-xs text-accent"><ShieldCheck className="size-3.5" aria-hidden />Admin</span>
                    ) : (
                      <span className="text-xs text-muted">Equipa</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-5 text-xs text-muted">O papel é definido por estúdio: como admin vês notas de saúde e remunerações e geres a equipa. Como equipa, essas áreas ficam protegidas.</p>
          </section>
        </div>
      </div>
    </div>
    </div>
  );
}
