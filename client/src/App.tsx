import { useEffect } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { STATIC } from '@/lib/env';
import { ConfirmProvider } from '@/components/confirm';
import { AppProvider, useApp } from '@/lib/app';
import { ToastProvider } from '@/components/toast';
import { Layout } from '@/components/Layout';
import { LayoutV2 } from '@/components/LayoutV2';
import { LayoutV3 } from '@/components/LayoutV3';
import { MotionV4 } from '@/components/MotionV4';
import { Spinner } from '@/components/ui';
import { Login } from '@/pages/Login';
import { Dashboard } from '@/pages/Dashboard';
import { DashboardV2 } from '@/pages/DashboardV2';
import { DashboardV3 } from '@/pages/DashboardV3';
import { Clients } from '@/pages/Clients';
import { ClientDetail } from '@/pages/ClientDetail';
import { Teachers } from '@/pages/Teachers';
import { Modalities } from '@/pages/Modalities';
import { Agenda } from '@/pages/Agenda';
import { Attendance } from '@/pages/Attendance';
import { Waitlist } from '@/pages/Waitlist';
import { FollowUp } from './pages/FollowUp';
import { Openings } from '@/pages/Openings';
import { Studio } from '@/pages/Studio';
import { Team } from '@/pages/Team';
import { SetPassword } from '@/pages/SetPassword';
import { Billing } from '@/pages/Billing';
import { Expenses } from '@/pages/Expenses';
import { Campaigns } from '@/pages/Campaigns';
import { Tasks } from '@/pages/Tasks';
import { Chat } from '@/pages/Chat';
import { Landing } from '@/pages/Landing';
import { LandingV4 } from '@/pages/LandingV4';

/** /demo: entra no Modo Demo com o perfil da diretora e abre a app (usado pela landing page). */
function DemoEntry() {
  const { signInDemo } = useApp();
  const nav = useNavigate();
  useEffect(() => { signInDemo('stf_marta'); nav('/', { replace: true }); }, [signInDemo, nav]);
  return <Spinner label="A abrir a demonstração…" />;
}

function Routed() {
  const { ready, user, mode, version } = useApp();
  const { pathname } = useLocation();
  // A landing page e a entrada na demo são públicas: não dependem de sessão.
  if (pathname.startsWith('/site')) return version === 4 ? <LandingV4 /> : <Landing />;
  if (!ready) return <Spinner label="A preparar o estúdio…" />;
  if (pathname.startsWith('/demo')) return <DemoEntry />;
  if (!user) return <Login />;
  if (mode === 'server' && user.mustChangePassword) return <SetPassword />;
  return (
    <>
    {version === 4 && <MotionV4 />}
    <Routes>
      {/* Duas versões de design com as mesmas páginas: a moldura e a visão geral mudam; o resto adapta-se aos tokens. */}
      <Route element={version === 3 ? <LayoutV3 /> : version === 2 ? <LayoutV2 /> : <Layout />}>
        <Route index element={version === 3 ? <DashboardV3 /> : version === 2 ? <DashboardV2 /> : <Dashboard />} />
        <Route path="clientes" element={<Clients />} />
        <Route path="clientes/:id" element={<ClientDetail />} />
        <Route path="acompanhamento" element={<FollowUp />} />
        <Route path="professores" element={<Teachers />} />
        <Route path="modalidades" element={<Modalities />} />
        <Route path="agenda" element={<Agenda />} />
        <Route path="presencas" element={<Attendance />} />
        <Route path="vagas" element={<Openings />} />
        <Route path="lista-de-espera" element={<Waitlist />} />
        <Route path="faturacao" element={<Billing />} />
        <Route path="despesas" element={<Expenses />} />
        <Route path="campanhas" element={<Campaigns />} />
        <Route path="tarefas" element={<Tasks />} />
        <Route path="chat" element={<Chat />} />
        <Route path="estudio" element={<Studio />} />
        <Route path="equipa" element={<Team />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </>
  );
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
