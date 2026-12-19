import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '@/lib/app';
import { Layout } from '@/components/Layout';
import { Motion } from '@/components/Motion';
import { Spinner } from '@/components/ui';
import { Login } from '@/pages/Login';
import { Dashboard } from '@/pages/Dashboard';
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
import { AllStudios } from '@/pages/AllStudios';

/** /demo: entra no Modo Demo com o perfil da diretora e abre a app (usado pela landing page). */
function DemoEntry() {
  const { signInDemo } = useApp();
  const nav = useNavigate();
  useEffect(() => { void signInDemo('stf_marta').then(() => nav('/', { replace: true })); }, [signInDemo, nav]);
  return <Spinner label="A abrir a demonstração…" />;
}

/**
 * A app da equipa (entrada, demo e todas as páginas). Vem num ficheiro à parte, carregado só quando é preciso:
 * quem abre a landing page ou o link de marcações não a descarrega.
 */
export default function AppShell() {
  const { ready, user, mode } = useApp();
  const { pathname } = useLocation();
  if (!ready) return <Spinner label="A preparar o estúdio…" />;
  if (pathname.startsWith('/demo')) return <DemoEntry />;
  if (!user) return <Login />;
  if (mode === 'server' && user.mustChangePassword) return <SetPassword />;
  return (
    <>
    <Motion />
    <Routes>
            <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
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
        <Route path="estudios" element={<AllStudios />} />
        <Route path="equipa" element={<Team />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </>
  );
}

