import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicStaff } from '@shared/types';
import { auth, session, type Mode } from './api';
import { asMember, resolveStudioId } from '@shared/services';
import { demo } from './demo';
import { invalidate } from './hooks';

/** Temas: Lima (estilo estúdio de design, por omissão), Claro (lilás e pastel), Escuro (roxo-noite) e Azul-noite. */
export type Theme = 'lima' | 'lima-escuro';
interface AppState {
  ready: boolean;
  user: PublicStaff | null;
  mode: Mode;
  isAdmin: boolean;
  theme: Theme;
  setTheme: (t: Theme) => void;
  signInServer: (email: string, password: string) => Promise<void>;
  signInDemo: (userId: string) => void;
  switchDemoUser: (userId: string) => void;
  resetDemo: () => void;
  signOut: () => Promise<void>;
  /** Estúdio ativo e troca de estúdio (para quem tem acesso a mais do que um). */
  studioId: string | null;
  switchStudio: (id: string) => void;
  replaceUser: (u: PublicStaff) => void;
  changePassword: (current: string, next: string) => Promise<void>;
}

/** Usa o estúdio lembrado neste browser se a pessoa lhe tiver acesso; senão o primeiro dela. */
function pickStudio(u: PublicStaff): string | null {
  try { return resolveStudioId(u, session.storedStudio()); } catch {
    try { return resolveStudioId(u); } catch { return null; }
  }
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp fora do AppProvider');
  return v;
};

function readTheme(): Theme {
  // Só há dois temas: Lima e Lima escuro. Quem tinha escolhido Escuro ou Azul-noite passa para o Lima escuro.
  try {
    const v = localStorage.getItem('welly-theme-v3');
    return v === 'lima-escuro' || v === 'dark' || v === 'azul' ? 'lima-escuro' : 'lima';
  } catch { return 'lima'; }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<PublicStaff | null>(null);
  const [mode, setMode] = useState<Mode>('server');
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [studioId, setStudioId] = useState<string | null>(null);

  // Sempre que muda a pessoa, confirma o estúdio ativo antes de qualquer pedido.
  const adopt = useCallback((u: PublicStaff | null) => {
    if (u) {
      const sid = pickStudio(u);
      if (sid) session.setStudio(sid);
      setStudioId(sid);
    } else setStudioId(null);
    setUser(u);
  }, []);

  // Uma só versão de design, a Lima Viva: a base da Lima (.theme-lima) com a sua pele por cima (.theme-viva).
  useEffect(() => {
    const root = document.documentElement;
    const dark = theme === 'lima-escuro';
    root.classList.add('theme-lima', 'theme-viva');
    root.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0B0C0D' : '#FFFFFF');
    try { localStorage.setItem('welly-theme-v3', theme); localStorage.removeItem('welly-version'); } catch { /* ignore */ }
  }, [theme]);

  // Arranque: sessão demo guardada > token do servidor > ecrã de entrada.
  useEffect(() => {
    (async () => {
      // Atalho de partilha: ?demo=<id do perfil> abre logo o Modo Demo com esse perfil (nunca toca no servidor).
      try {
        const wanted = new URLSearchParams(window.location.search).get('demo') ?? (import.meta.env.VITE_START_DEMO === '1' && !demo.currentUser() ? 'stf_marta' : null);
        if (wanted && demo.staff().some((s) => s.id === wanted)) demo.signIn(wanted);
      } catch { /* ignore */ }
      const demoUser = demo.currentUser();
      if (demoUser) {
        session.useDemo(demoUser);
        setMode('demo');
        adopt(demoUser);
      } else {
        const token = session.storedToken();
        if (token) {
          session.useServer(token);
          try {
            const { user } = await auth.me();
            setMode('server');
            adopt(user);
          } catch {
            session.clear();
          }
        }
      }
      setReady(true);
    })();
  }, [adopt]);

  const signInServer = useCallback(async (email: string, password: string) => {
    const { token, user } = await auth.login(email, password);
    session.useServer(token);
    setMode('server');
    adopt(user);
    invalidate();
  }, [adopt]);

  const signInDemo = useCallback((userId: string) => {
    demo.signIn(userId);
    const u = demo.currentUser() ?? demo.staff().find((s) => s.id === userId)!;
    session.useDemo(u);
    setMode('demo');
    adopt(u);
    invalidate();
  }, [adopt]);

  const resetDemo = useCallback(() => {
    demo.reset();
    const u = demo.currentUser();
    if (u) { session.useDemo(u); adopt(u); }
    invalidate();
  }, [adopt]);

  const signOut = useCallback(async () => {
    if (session.mode === 'demo') demo.signOut();
    else await auth.logout();
    session.clear();
    adopt(null);
  }, [adopt]);

  const switchStudio = useCallback((id: string) => {
    session.setStudio(id);
    setStudioId(id);
    invalidate();
  }, []);

  const changePassword = useCallback(async (current: string, next: string) => {
    const { user } = await auth.changePassword(current, next);
    setUser(user);
    invalidate();
  }, []);

  const replaceUser = useCallback((u: PublicStaff) => {
    if (session.mode === 'demo') session.useDemo(u);
    setUser(u);
  }, []);

  // A pessoa tal como age no estúdio ativo: papel e função dependem do estúdio.
  let active: PublicStaff | null = user;
  if (user && studioId) { try { active = asMember(user, studioId); } catch { active = user; } }

  const value: AppState = {
    ready, user: active, mode, isAdmin: active?.role === 'admin', theme,
    setTheme,
    signInServer, signInDemo, switchDemoUser: signInDemo, resetDemo, signOut,
    studioId, switchStudio, replaceUser, changePassword,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
