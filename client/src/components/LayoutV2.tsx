import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, ClipboardCheck, CornerDownLeft, LayoutDashboard, Menu, Moon, MoreHorizontal, Search, Sun, Users, X } from 'lucide-react';
import { useApp } from '@/lib/app';
import { IconButton, cx } from './ui';
import { NAV, StudioSwitcher, UserMenu, VERSIONS } from './Layout';

/**
 * Versão 2 («Pinho») da moldura da app. Mesmas páginas e ferramentas da versão Lima, outra arrumação:
 * - barra lateral branca e densa (linhas de 34 px, marcador de pinho no item ativo), separada da pedra por uma linha fina;
 * - barra de topo com o caminho (grupo / página), o estado demo em texto calmo e a troca de versão sempre à vista;
 * - paleta de comandos (⌘K ou /) para saltar para qualquer ferramenta sem procurar no menu;
 * - no telemóvel, uma barra de separadores colada ao fundo com «Mais» para o resto do menu.
 */

/** Marca: três barras de alturas diferentes, como as molas de um reformer, e o nome em serifa. */
export function WordmarkV2({ className }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2', className)}>
      <svg viewBox="0 0 24 24" className="size-6 text-accent" aria-hidden>
        <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="currentColor" />
        <path d="M7 16.5V10M12 16.5V7M17 16.5V12" stroke="rgb(var(--accent-ink))" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[22px] leading-none tracking-[-0.01em] text-ink">Welly</span>
    </span>
  );
}

function useNavItems() {
  const { isAdmin } = useApp();
  return useMemo(
    () => NAV.flatMap((g) => g.items.filter((i) => !i.adminOnly || isAdmin).map((i) => ({ ...i, group: g.group }))),
    [isAdmin],
  );
}

function Keycap({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-line bg-surface px-1 font-sans text-[11px] font-medium text-muted">{children}</kbd>;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Paleta de comandos: escreve para filtrar, setas para escolher, Enter para abrir. */
function CommandPalette({ onClose }: { onClose: () => void }) {
  const items = useNavItems();
  const { theme, setTheme, setVersion } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  type Cmd = { key: string; label: string; group: string; icon: ReactNode; run: () => void };
  const all: Cmd[] = useMemo(() => [
    ...items.map((i) => ({ key: i.to, label: i.label, group: i.group, icon: i.icon, run: () => nav(i.to) })),
    { key: 'theme', label: theme === 'lima' ? 'Mudar para o tema escuro' : 'Mudar para o tema claro', group: 'Preferências', icon: theme === 'lima' ? <Moon /> : <Sun />, run: () => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima') },
    { key: 'v1', label: 'Voltar à versão Lima (original)', group: 'Preferências', icon: <span className="block size-3 rounded-full bg-[#D0FF71] ring-1 ring-ink/30" />, run: () => setVersion(1) },
  ], [items, nav, theme, setTheme, setVersion]);

  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shown = q ? all.filter((c) => norm(`${c.label} ${c.group}`).includes(norm(q))) : all;
  useEffect(() => setAt(0), [q]);
  useEffect(() => { inputRef.current?.focus(); document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
  useEffect(() => { listRef.current?.querySelector<HTMLElement>(`[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest' }); }, [at]);

  const pick = (c?: Cmd) => { if (!c) return; onClose(); c.run(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(shown.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(shown[at]); }
  };

  let lastGroup = '';
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" onKeyDown={onKey}>
      <div className="anim-fade absolute inset-0 bg-[rgb(16_20_18/0.42)]" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Ir para" className="anim-rise relative w-full max-w-[560px] overflow-hidden rounded-[14px] border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-muted" aria-hidden />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ir para…" aria-label="Procurar ferramenta"
            role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={shown[at] ? `cmdk-${shown[at].key}` : undefined}
            className="h-12 flex-1 bg-transparent text-[15px] text-ink outline-none focus-visible:outline-none placeholder:text-muted/80" />
          <Keycap>Esc</Keycap>
        </div>
        <ul ref={listRef} id="cmdk-list" role="listbox" className="max-h-[52vh] overflow-y-auto p-1.5">
          {shown.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nada com «{q}».</li>}
          {shown.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
            return (
              <li key={c.key} role="presentation">
                {head && <p className="px-2.5 pb-1 pt-2.5 text-xs text-muted">{head}</p>}
                <button id={`cmdk-${c.key}`} data-i={i} role="option" aria-selected={i === at} onMouseMove={() => setAt(i)} onClick={() => pick(c)}
                  className={cx('flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm [&>svg]:size-4', i === at ? 'bg-raised text-ink' : 'text-ink/85')}>
                  <span className="flex w-4 justify-center text-muted [&>svg]:size-4" aria-hidden>{c.icon}</span>
                  <span className="flex-1 truncate">{c.label}</span>
                  {i === at && <CornerDownLeft className="size-3.5 text-muted" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

function SidebarV2({ onNavigate, onSearch }: { onNavigate?: () => void; onSearch: () => void }) {
  const { isAdmin } = useApp();
  return (
    <nav aria-label="Navegação principal" className="flex h-full flex-col">
      <div className="space-y-3 px-3 pb-3 pt-5">
        <WordmarkV2 className="px-1.5" />
        <StudioSwitcher onNavigate={onNavigate} compact />
        <button onClick={onSearch} className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-line bg-bg/60 px-2.5 text-left text-[13px] text-muted transition-colors hover:border-ink/20 hover:text-ink">
          <Search className="size-4" aria-hidden />
          <span className="flex-1">Ir para…</span>
          <span className="flex gap-0.5"><Keycap>{isMac ? '⌘' : 'Ctrl'}</Keycap><Keycap>K</Keycap></span>
        </button>
        {/* No telemóvel a troca de versão vive no menu */}
        <div className="flex items-center justify-between gap-2 px-1 sm:hidden">
          <span className="text-xs text-muted">Versão</span>
          <VersionSwitch className="inline-flex" />
        </div>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto px-3 pb-4 pt-3">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="px-2.5 pb-2 text-xs text-muted">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.filter((item) => !item.adminOnly || isAdmin).map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) => cx(
                      'relative flex h-[34px] items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors [&>svg]:size-4 [&>svg]:shrink-0',
                      isActive
                        ? 'bg-raised font-medium text-ink before:absolute before:-left-3 before:top-2 before:h-[18px] before:w-[3px] before:rounded-r-full before:bg-accent [&>svg]:text-accent'
                        : 'text-ink/70 hover:bg-raised/60 hover:text-ink [&>svg]:text-muted',
                    )}
                  >
                    {item.icon}
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line p-2">
        <UserMenu compact />
      </div>
    </nav>
  );
}

/** Troca de versão sempre visível no topo: Lima (original) ou Pinho (nova). */
function VersionSwitch({ className = 'hidden sm:inline-flex' }: { className?: string }) {
  const { version, setVersion } = useApp();
  return (
    <div role="radiogroup" aria-label="Versão do design" className={cx('items-center gap-0.5 rounded-lg border border-line bg-raised/60 p-0.5', className)}>
      {VERSIONS.map((v) => (
        <button key={v.value} role="radio" aria-checked={version === v.value} onClick={() => setVersion(v.value)} title={v.hint}
          className={cx('flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition-colors',
            version === v.value ? 'bg-surface text-ink shadow-[0_0_0_1px_rgb(var(--line))]' : 'text-muted hover:text-ink')}>
          <span className="size-2 rounded-full ring-1 ring-ink/20" style={{ background: v.swatch[2] }} aria-hidden />
          {v.label}
        </button>
      ))}
    </div>
  );
}

const TABS = [
  { to: '/', label: 'Início', icon: LayoutDashboard },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/presencas', label: 'Presenças', icon: ClipboardCheck },
  { to: '/clientes', label: 'Clientes', icon: Users },
];

export function LayoutV2() {
  const { mode, user, theme, setTheme } = useApp();
  const items = useNavItems();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobileOpen(false), [loc.pathname]);

  // ⌘K / Ctrl+K em qualquer sítio; «/» fora de campos de texto.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setPalette((p) => !p); }
      else if (e.key === '/' && !typing && !palette) { e.preventDefault(); setPalette(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [palette]);

  const here = items.find((i) => (i.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(i.to)));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="no-print sticky top-0 hidden h-dvh border-r border-line bg-surface lg:block">
        <SidebarV2 onSearch={() => setPalette(true)} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="anim-fade absolute inset-0 bg-[rgb(16_20_18/0.42)]" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="anim-rise absolute inset-y-0 left-0 w-[280px] max-w-[85vw] border-r border-line bg-surface">
            <IconButton label="Fechar menu" className="absolute right-2 top-4" onClick={() => setMobileOpen(false)}><X className="size-5" /></IconButton>
            <SidebarV2 onNavigate={() => setMobileOpen(false)} onSearch={() => { setMobileOpen(false); setPalette(true); }} />
          </aside>
        </div>
      )}

      <div className="min-w-0">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-6 lg:px-10">
          <IconButton label="Abrir menu" className="-ml-1.5 lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></IconButton>
          <WordmarkV2 className="lg:hidden" />
          <p className="hidden min-w-0 items-center gap-2 truncate text-[13px] lg:flex">
            <span className="text-muted">{here?.group ?? 'Estúdio'}</span>
            <span className="text-line" aria-hidden>/</span>
            <span className="truncate text-ink">{here?.label ?? 'Ficha do cliente'}</span>
          </p>
          <div className="flex-1" />
          <span className="hidden items-center gap-2 text-[12.5px] text-muted md:flex">
            <span className={cx('size-1.5 rounded-full', mode === 'demo' ? 'bg-warn' : 'bg-ok')} aria-hidden />
            {mode === 'demo' ? 'Modo Demo · dados só neste browser' : 'Ligado ao servidor'}
            <span className="text-line" aria-hidden>·</span>
            {user?.role === 'admin' ? 'Admin' : 'Equipa'}
          </span>
          {mode === 'demo' && <span className="rounded-[5px] border border-warn/30 px-1.5 py-px text-[11.5px] font-medium text-warn md:hidden">Demo</span>}
          <VersionSwitch />
          <IconButton label="Procurar" className="lg:hidden" onClick={() => setPalette(true)}><Search className="size-[18px]" /></IconButton>
          <IconButton label={theme === 'lima' ? 'Tema escuro' : 'Tema claro'} onClick={() => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima')}>
            {theme === 'lima' ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
          </IconButton>
        </header>
        <main className="mx-auto w-full max-w-[1360px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8">
          <Outlet />
        </main>

        <nav aria-label="Atalhos" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <ul className="grid grid-cols-5">
            {TABS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} end={to === '/'}
                  className={({ isActive }) => cx('relative flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors', isActive ? 'text-accent before:absolute before:inset-x-6 before:top-0 before:h-[2px] before:bg-accent' : 'text-muted hover:text-ink')}>
                  <Icon className="size-5" aria-hidden />{label}
                </NavLink>
              </li>
            ))}
            <li>
              <button onClick={() => setMobileOpen(true)} className="flex h-14 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted hover:text-ink">
                <MoreHorizontal className="size-5" aria-hidden />Mais
              </button>
            </li>
          </ul>
        </nav>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
