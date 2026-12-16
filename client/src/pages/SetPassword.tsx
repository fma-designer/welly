import { KeyRound } from 'lucide-react';
import { useApp } from '@/lib/app';
import { Logo, ThemeToggle } from '@/components/Layout';
import { PasswordForm } from '@/components/PasswordForm';
import { useToast } from '@/components/toast';

/** Primeira entrada com palavra-passe temporária: a pessoa escolhe a sua antes de ver qualquer dado. */
export function SetPassword() {
  const { user, signOut } = useApp();
  const toast = useToast();
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-10">
      <div className="flex w-full max-w-md items-center justify-between"><Logo /><ThemeToggle /></div>
      <section className="panel mt-10 w-full max-w-md p-6 sm:p-8">
        <KeyRound className="size-7 text-ink" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold text-ink">Olá, {user?.name.split(' ')[0]}. Escolhe a tua palavra-passe</h1>
        <p className="mt-1 text-sm text-muted">Entraste com uma palavra-passe temporária. Para continuar, define uma que só tu saibas.</p>
        <div className="mt-6">
          <PasswordForm currentLabel="Palavra-passe temporária" submitLabel="Guardar e entrar" onDone={() => toast('Palavra-passe definida. Bem-vindo/a ao Welly!')} />
        </div>
      </section>
      <button onClick={() => signOut()} className="mt-4 text-sm text-muted hover:text-ink">Sair</button>
    </div>
  );
}
