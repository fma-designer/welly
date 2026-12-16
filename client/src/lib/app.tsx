import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicStaff } from '@shared/types';
import { auth, session, type Mode } from './api';
import { asMember, resolveStudioId } from '@shared/services';
import { demo } from './demo';
import { invalidate } from './hooks';

/** Temas: Lima (estilo estúdio de design, por omissão), Claro (lilás e pastel), Escuro (roxo-noite) e Azul-noite. */
export type Theme = 'lima' | 'lima-escuro';
/** Versões de design que convivem na app: 1 = Lima (original), 2 = Pinho (nova). As funcionalidades são as mesmas. */
export type Version = 1 | 2 | 3 | 4;
interface AppState {
  ready: boolean;
  user: PublicStaff | null;
  mode: Mode;
  isAdmin: boolean;
  theme: Theme;
  setTheme: (t: Theme) => void;
  version: Version;
  setVersion: (v: Version) => void;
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

/** Versão de design: ?v=1 ou ?v=2 no endereço tem prioridade (e fica guardada); senão a última escolhida neste browser. */
function readVersion(): Version {
  try {
    const q = new URLSearchParams(window.location.search).get('v');
    if (q === '1' || q === '2' || q === '3' || q === '4') { localStorage.setItem('welly-version', q); return Number(q) as Version; }
    const stored = localStorage.getItem('welly-version');
    if (stored === '1' || stored === '2' || stored === '3' || stored === '4') return Number(stored) as Version;
  } catch { /* sem armazenamento: usa a versão por omissão */ }
  const d = import.meta.env.VITE_DEFAULT_VERSION;
  return d === '4' ? 4 : d === '3' ? 3 : d === '2' ? 2 : 1;
}

/** Versão atual sem rebentar fora do AppProvider (os componentes base também a usam). */
export const useVersion = (): Version => useContext(Ctx)?.version ?? 1;
/** Sálvia e Mola partilham os componentes base de montra; a Lima e a Lima Viva usam os originais. */
export const useAltBase = (): boolean => { const v = useVersion(); return v === 2 || v === 3; };

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<PublicStaff | null>(null);
  const [mode, setMode] = useState<Mode>('server');
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [version, setVersion] = useState<Version>(readVersion);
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

  // O tema (claro/escuro) vale para as duas versões; cada versão tem a sua classe no <html>.
  useEffect(() => {
    const root = document.documentElement;
    const dark = theme === 'lima-escuro';
    root.classList.toggle('dark', dark);
    // A versão 4 é a Lima com outra pele e movimento: leva a classe da Lima e a sua.
    root.classList.toggle('theme-lima', version === 1 || version === 4);
    root.classList.toggle('theme-v4', version === 4);
    root.classList.toggle('theme-v2', version === 2);
    root.classList.toggle('theme-v3', version === 3);
    const color = version === 4 ? (dark ? '#0B0C0D' : '#FFFFFF') : version === 3 ? (dark ? '#121419' : '#F4F5F7') : version === 2 ? (dark ? '#121A15' : '#DFE2D3') : (dark ? '#0A0B0C' : '#FFFFFF');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    try { localStorage.setItem('welly-theme-v3', theme); localStorage.setItem('welly-version', String(version)); } catch { /* ignore */ }
  }, [theme, version]);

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
    setTheme, version, setVersion,
    signInServer, signInDemo, switchDemoUser: signInDemo, resetDemo, signOut,
    studioId, switchStudio, replaceUser, changePassword,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
