import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck2, CalendarDays, ClipboardCheck, LayoutDashboard, Menu, Moon, Search, Sun, Users, X } from 'lucide-react';
import { useApp } from '@/lib/app';
import { IconButton, cx } from './ui';
import { StudioSwitcher, UserMenu } from './Layout';
import { BLURB, CommandPalette, VersionSwitch, useNavGroups } from './LayoutV2';

/**
 * Versão 3 («Mola») da moldura. Modo Operate do Impeccable: uma ferramenta que se usa o dia todo, por isso
 * padrões conhecidos e densidade calma.
 * - barra lateral de 232 px numa segunda camada neutra (o alumínio das calhas), com o estúdio, procurar,
 *   as páginas por grupo (a ativa em branco com o ícone bordeaux), a ação do dia e, em baixo, versão, tema e conta;
 * - paleta «Ir para…» (⌘K, Ctrl+K ou /), a mesma das outras versões;
 * - no telemóvel, barra de topo curta, atalhos em baixo e o menu completo numa folha.
 */

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Marca: duas espiras de mola num quadrado arredondado e o nome. */
export function WordmarkV3({ className }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2 text-ink', className)}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="rgb(var(--ink))" />
        <path d="M5 15.5c1.6-4.6 3.4-4.6 4.7 0s3.1 4.6 4.6 0 3.1-4.6 4.7 0" fill="none" stroke="rgb(var(--bg))" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="19" cy="7" r="1.6" fill="rgb(var(--accent))" />
      </svg>
      <span className="text-[17px] font-semibold tracking-[-0.02em]">Welly</span>
    </span>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const groups = useNavGroups();
  return (
    <nav aria-label="Secções" className="space-y-4">
      {groups.map((g) => (
        <div key={g.group}>
          <p className="px-2.5 pb-1 text-[12px] font-medium text-muted">{g.group}</p>
          <ul>
            {g.items.map((i) => (
              <li key={i.to}>
                <NavLink to={i.to} end={i.to === '/'} title={BLURB[i.to]} onClick={onNavigate}
                  className={({ isActive }) => cx('flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition-colors',
                    isActive ? 'bg-surface font-medium text-ink shadow-[0_1px_0_rgb(var(--line)),0_0_0_1px_rgb(var(--line))]' : 'text-ink/75 hover:bg-ink/[0.05] hover:text-ink')}>
                  {({ isActive }) => <><span className={cx('[&>svg]:size-4', isActive ? 'text-accent' : 'text-muted')} aria-hidden>{i.icon}</span>{i.label}</>}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function ThemeButton() {
  const { theme, setTheme } = useApp();
  return (
    <IconButton label={theme === 'lima' ? 'Tema escuro' : 'Tema claro'} className="size-8" onClick={() => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima')}>
      {theme === 'lima' ? <Moon className="size-4" /> : <Sun className="size-4" />}
    </IconButton>
  );
}

function Sidebar({ onSearch }: { onSearch: () => void }) {
  const nav = useNavigate();
  return (
    <aside aria-label="Menu" className="no-print fixed inset-y-0 left-0 z-20 hidden w-[232px] flex-col border-r border-line bg-[rgb(var(--side))] px-3 pb-3 pt-4 lg:flex">
      <div className="flex items-center justify-between px-1.5">
        <NavLink to="/" aria-label="Visão geral"><WordmarkV3 /></NavLink>
        <ThemeButton />
      </div>
      <div className="mt-4"><StudioSwitcher compact /></div>
      <button onClick={onSearch} className="mt-2 flex h-8 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-[13.5px] text-muted transition-colors hover:text-ink">
        <Search className="size-4" aria-hidden />Procurar<kbd className="ml-auto font-sans text-[11.5px] text-muted">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <div className="-mx-1 mt-5 flex-1 overflow-y-auto px-1"><NavList /></div>
      <div className="space-y-2 border-t border-line pt-3">
        <button onClick={() => nav('/presencas')} className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[14px] font-medium text-accent-ink transition-[background-color,transform] duration-150 hover:bg-accent/90 active:scale-[0.98]">
          <CalendarCheck2 className="size-4" aria-hidden />Registar presenças
        </button>
        <VersionSwitch className="flex w-full [&>button]:h-7 [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1 [&>button]:text-[12px]" />
        <UserMenu compact />
      </div>
    </aside>
  );
}

function MobileSheet({ onClose, onSearch }: { onClose: () => void; onSearch: () => void }) {
  return (
    <div className="anim-fade fixed inset-0 z-40 overflow-y-auto bg-[rgb(var(--side))] px-4 pb-10 pt-3 lg:hidden">
      <div className="mb-4 flex items-center justify-between">
        <WordmarkV3 />
        <IconButton label="Fechar menu" onClick={onClose}><X className="size-5" /></IconButton>
      </div>
      <button onClick={onSearch} className="mb-3 flex h-10 w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-left text-[15px] text-muted"><Search className="size-4" aria-hidden />Procurar</button>
      <div className="mb-4 space-y-2">
        <StudioSwitcher onNavigate={onClose} compact />
        <VersionSwitch className="flex w-full [&>button]:flex-1 [&>button]:justify-center" />
      </div>
      <NavList onNavigate={onClose} />
      <div className="mt-6"><UserMenu compact /></div>
    </div>
  );
}

const TABS = [
  { to: '/', label: 'Início', icon: LayoutDashboard },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/presencas', label: 'Presenças', icon: ClipboardCheck },
  { to: '/clientes', label: 'Clientes', icon: Users },
];

export function LayoutV3() {
  const { mode } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobileOpen(false), [loc.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = /INPUT|TEXTAREA|SELECT/.test(t?.tagName) || t?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setPalette((p) => !p); }
      else if (e.key === '/' && !typing && !palette) { e.preventDefault(); setPalette(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [palette]);

  return (
    <div className="min-h-dvh">
      <Sidebar onSearch={() => setPalette(true)} />
      <div className="lg:pl-[232px]">
        {mode === 'demo' && (
          <div className="no-print border-b border-line bg-accent-soft px-4 py-1.5 text-center text-[12.5px] text-ink">
            Estás no Modo Demo. Os dados ficam só neste browser.
          </div>
        )}
        <header className="no-print sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center gap-1 px-4 sm:px-6">
            <NavLink to="/" aria-label="Visão geral"><WordmarkV3 /></NavLink>
            <div className="flex-1" />
            <ThemeButton />
            <IconButton label="Procurar" className="size-8" onClick={() => setPalette(true)}><Search className="size-4" /></IconButton>
            <IconButton label="Abrir menu" className="size-8" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></IconButton>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1280px] px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7">
          <Outlet />
        </main>
      </div>

      <nav aria-label="Atalhos" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-2 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 backdrop-blur lg:hidden">
        <ul className="grid grid-cols-4">
          {TABS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'}
                className={({ isActive }) => cx('flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11.5px] transition-colors', isActive ? 'text-accent' : 'text-muted hover:text-ink')}>
                <Icon className="size-5" aria-hidden />{label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {mobileOpen && <MobileSheet onClose={() => setMobileOpen(false)} onSearch={() => { setMobileOpen(false); setPalette(true); }} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
