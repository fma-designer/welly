import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicStaff } from '@shared/types';
import { auth, call, loadEngine, RequestError, session, type Mode } from './api';
import { DEFAULT_PLAN, hasFeature, type Feature, type PlanId } from '@shared/plans';

/** Última conta com sessão no servidor, para a app instalada abrir sem rede. */
const LAST_USER_KEY = 'welly-last-user';
import { asMember, resolveStudioId } from '@shared/access';
import { DEMO_KEY } from './demoKey';
import { invalidate, useDataVersion } from './hooks';

/** Temas: Lima (estilo estúdio de design, por omissão), Claro (lilás e pastel), Escuro (roxo-noite) e Azul-noite. */
export type Theme = 'lima' | 'lima-escuro';
/** Versões de design: «viva» (Lima Viva, verde-lima e tinta), «lilas» (a Lima Viva com as cores da Lavanda)
 * e «lavanda» (lavanda e roxo-tinta, cartões suaves e uma mascote). */
export type Version = 'viva' | 'lilas' | 'lavanda';
interface AppState {
  ready: boolean;
  user: PublicStaff | null;
  mode: Mode;
  isAdmin: boolean;
  theme: Theme;
  setTheme: (t: Theme) => void;
  signInServer: (email: string, password: string) => Promise<void>;
  signInDemo: (userId: string) => Promise<void>;
  switchDemoUser: (userId: string) => Promise<void>;
  resetDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Estúdio ativo e troca de estúdio (para quem tem acesso a mais do que um). */
  studioId: string | null;
  switchStudio: (id: string) => void;
  replaceUser: (u: PublicStaff) => void;
  changePassword: (current: string, next: string) => Promise<void>;
  version: Version;
  setVersion: (v: Version) => void;
  /** Plano de subscrição do estúdio ativo e se inclui uma funcionalidade. */
  plan: PlanId;
  can: (f: Feature) => boolean;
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

/** ?v=viva, ?v=lilas ou ?v=lavanda no endereço tem prioridade (e fica guardado); senão a última escolha neste browser. */
function readVersion(): Version {
  const ok = (v: string | null): v is Version => v === 'viva' || v === 'lilas' || v === 'lavanda';
  try {
    const q = new URLSearchParams(window.location.search).get('v');
    if (ok(q)) { localStorage.setItem('welly-version-v2', q); return q; }
    const stored = localStorage.getItem('welly-version-v2');
    if (ok(stored)) return stored;
  } catch { /* sem armazenamento */ }
  const d = import.meta.env.VITE_DEFAULT_VERSION;
  return d === 'viva' || d === 'lavanda' ? d : 'lilas';
}

/** Versão atual sem rebentar fora do AppProvider. */
export const useVersion = (): Version => useContext(Ctx)?.version ?? 'lilas';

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

  // Todas as versões partem da Lima Viva (.theme-lima .theme-viva); a Lilás e a Lavanda acrescentam a sua pele.
  useEffect(() => {
    const root = document.documentElement;
    const dark = theme === 'lima-escuro';
    root.classList.add('theme-lima', 'theme-viva');
    root.classList.toggle('theme-lilas', version === 'lilas');
    root.classList.toggle('theme-lavanda', version === 'lavanda');
    root.classList.toggle('dark', dark);
    const color = version === 'lilas' || version === 'lavanda' ? (dark ? '#17141F' : '#FFFDF8') : (dark ? '#0B0C0D' : '#FFFFFF');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    try { localStorage.setItem('welly-theme-v3', theme); localStorage.setItem('welly-version-v2', version); } catch { /* ignore */ }
  }, [theme, version]);

  // Arranque: sessão demo guardada > token do servidor > ecrã de entrada.
  useEffect(() => {
    (async () => {
      // O motor da demo só é carregado quando há (ou vai haver) uma sessão demo neste browser.
      const asked = new URLSearchParams(window.location.search).get('demo');
      let stored = false;
      try { stored = !!localStorage.getItem(DEMO_KEY); } catch { /* sem armazenamento */ }
      let demoUser: PublicStaff | null = null;
      if (asked || stored || import.meta.env.VITE_START_DEMO === '1') {
        const { demo } = await loadEngine();
        // Atalho de partilha: ?demo=<id do perfil> abre logo o Modo Demo com esse perfil (nunca toca no servidor).
        try {
          const wanted = asked ?? (import.meta.env.VITE_START_DEMO === '1' && !demo.currentUser() ? 'stf_marta' : null);
          if (wanted && demo.staff().some((s) => s.id === wanted)) demo.signIn(wanted);
        } catch { /* ignore */ }
        demoUser = demo.currentUser();
      }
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
            try { localStorage.setItem(LAST_USER_KEY, JSON.stringify(user)); } catch { /* sem armazenamento */ }
            setMode('server');
            adopt(user);
          } catch (e) {
            // Sem rede (app instalada no telemóvel): fica com a sessão e a última conta conhecida; os dados
            // voltam quando houver ligação. Só uma resposta do servidor a recusar a sessão a termina.
            const last = (() => { try { return JSON.parse(localStorage.getItem(LAST_USER_KEY) ?? 'null') as PublicStaff | null; } catch { return null; } })();
            if (e instanceof RequestError && e.status === 0 && last) { setMode('server'); adopt(last); }
            else session.clear();
          }
        }
      }
      setReady(true);
    })();
  }, [adopt]);

  const signInServer = useCallback(async (email: string, password: string) => {
    const { token, user } = await auth.login(email, password);
    try { localStorage.setItem(LAST_USER_KEY, JSON.stringify(user)); } catch { /* sem armazenamento */ }
    session.useServer(token);
    setMode('server');
    adopt(user);
    invalidate();
  }, [adopt]);

  const signInDemo = useCallback(async (userId: string) => {
    const { demo } = await loadEngine();
    demo.signIn(userId);
    const u = demo.currentUser() ?? demo.staff().find((s) => s.id === userId)!;
    session.useDemo(u);
    setMode('demo');
    adopt(u);
    invalidate();
  }, [adopt]);

  const resetDemo = useCallback(async () => {
    const { demo } = await loadEngine();
    demo.reset();
    const u = demo.currentUser();
    if (u) { session.useDemo(u); adopt(u); }
    invalidate();
  }, [adopt]);

  const signOut = useCallback(async () => {
    if (session.mode === 'demo') (await loadEngine()).demo.signOut();
    else await auth.logout();
    try { localStorage.removeItem(LAST_USER_KEY); } catch { /* sem armazenamento */ }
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

  // Plano do estúdio ativo: volta a ler quando muda o estúdio ou os dados (por exemplo, depois de mudar de plano).
  const [plan, setPlan] = useState<PlanId>(DEFAULT_PLAN);
  const dataVersion = useDataVersion();
  useEffect(() => {
    if (!user || !studioId) return;
    let live = true;
    call('studio.list').then((list) => {
      const p = list.find((x) => x.id === studioId)?.plan;
      if (live && p) setPlan(p);
    }).catch(() => { /* sem rede: fica com o último */ });
    return () => { live = false; };
  }, [user, studioId, dataVersion]);
  const can = useCallback((f: Feature) => hasFeature(plan, f), [plan]);

  // A pessoa tal como age no estúdio ativo: papel e função dependem do estúdio.
  let active: PublicStaff | null = user;
  if (user && studioId) { try { active = asMember(user, studioId); } catch { active = user; } }

  const value: AppState = {
    ready, user: active, mode, isAdmin: active?.role === 'admin', theme,
    setTheme, version, setVersion,
    signInServer, signInDemo, switchDemoUser: signInDemo, resetDemo, signOut,
    studioId, switchStudio, replaceUser, changePassword, plan, can,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
