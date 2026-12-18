import { lazy, Suspense } from 'react';
import { BrowserRouter, MemoryRouter, useLocation } from 'react-router-dom';
import { STATIC } from '@/lib/env';
import { ConfirmProvider } from '@/components/confirm';
import { AppProvider, useApp } from '@/lib/app';
import { ToastProvider } from '@/components/toast';
import { Spinner } from '@/components/ui';
import { PuffyDefs } from '@/components/PuffyDefs';

// Cada entrada carrega só o que usa: a landing page, o link de marcações dos clientes e a app da equipa
// são ficheiros separados (no build estático ficam todos no mesmo HTML).
const AppShell = lazy(() => import('./AppShell'));
const Landing = lazy(() => import('@/pages/Landing').then((m) => ({ default: m.Landing })));
const LandingLavanda = lazy(() => import('@/pages/LandingLavanda').then((m) => ({ default: m.LandingLavanda })));
const Portal = lazy(() => import('@/pages/Portal').then((m) => ({ default: m.Portal })));

function Routed() {
  const { version } = useApp();
  const { pathname } = useLocation();
  // A landing page e o link de marcações são públicos: não dependem de sessão.
  const page = pathname.startsWith('/site') ? (version === 'lavanda' ? <LandingLavanda /> : <Landing />)
    : pathname.startsWith('/marcar/') ? <Portal token={decodeURIComponent(pathname.slice('/marcar/'.length))} />
    : <AppShell />;
  return <Suspense fallback={<Spinner label="A abrir…" />}>{page}</Suspense>;
}

// Na versão online não há servidor para reescrever rotas: a navegação fica em memória e abre na landing page
// (a não ser que o link peça a demo com ?demo=…).
const staticStart = typeof window !== 'undefined' && (new URLSearchParams(window.location.search).has('demo') || import.meta.env.VITE_START_DEMO === '1') ? '/' : '/site';
function Router({ children }: { children: React.ReactNode }) {
  return STATIC ? <MemoryRouter initialEntries={[staticStart]}>{children}</MemoryRouter> : <BrowserRouter>{children}</BrowserRouter>;
}

export function App() {
  return (
    <AppProvider>
      <PuffyDefs />
      <ToastProvider>
        <ConfirmProvider>
          <Router>
            <Routed />
          </Router>
        </ConfirmProvider>
      </ToastProvider>
    </AppProvider>
  );
}
