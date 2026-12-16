import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, ClipboardCheck, CornerDownLeft, LayoutDashboard, Menu, Moon, MoreHorizontal, Search, Sun, Users, X } from 'lucide-react';
import { useApp } from '@/lib/app';
import { IconButton, cx } from './ui';
import { NAV, StudioSwitcher, UserMenu, VERSIONS } from './Layout';

/**
 * Versão 2 («Cobalto») da moldura. Mesmas páginas e ferramentas da Lima, arrumação de produto moderno:
 * - sem barra lateral: a marca, os três grupos (Estúdio, Pessoas, Gestão) numa calha de pílulas e, por baixo,
 *   as páginas do grupo ativo; à direita «Procurar ⌘K», troca de versão, tema, estúdio e conta;
 * - paleta «Ir para…» (⌘K, Ctrl+K ou /) para saltar para qualquer ferramenta;
 * - no telemóvel, uma barra de separadores flutuante e o menu completo em «Mais».
 */

/** Marca: «welly» em Archivo condensado e pesado, com um ponto lima. */
export function WordmarkV2({ className }: { className?: string }) {
  return (
    <span className={cx('font-display flex items-baseline text-[30px] leading-none text-ink', className)}>
      welly<span className="ml-0.5 inline-block size-[9px] rounded-full bg-[#D6F36A] ring-[1.5px] ring-ink" aria-hidden />
    </span>
  );
}

function useNavGroups() {
  const { isAdmin } = useApp();
  return useMemo(() => NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.adminOnly || isAdmin) })), [isAdmin]);
}
const matches = (to: string, path: string) => (to === '/' ? path === '/' : path.startsWith(to));

function Keycap({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-raised px-1 font-sans text-[11px] font-semibold text-muted">{children}</kbd>;
}
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function CommandPalette({ onClose }: { onClose: () => void }) {
  const groups = useNavGroups();
  const { theme, setTheme, setVersion } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  type Cmd = { key: string; label: string; group: string; icon: ReactNode; run: () => void };
  const all: Cmd[] = useMemo(() => [
    ...groups.flatMap((g) => g.items.map((i) => ({ key: i.to, label: i.label, group: g.group, icon: i.icon, run: () => nav(i.to) }))),
    { key: 'theme', label: theme === 'lima' ? 'Mudar para o tema escuro' : 'Mudar para o tema claro', group: 'Preferências', icon: theme === 'lima' ? <Moon /> : <Sun />, run: () => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima') },
    { key: 'v1', label: 'Mudar para a versão Lima (original)', group: 'Preferências', icon: <span className="block size-3 rounded-full bg-[#D0FF71] ring-1 ring-ink/30" />, run: () => setVersion(1) },
  ], [groups, nav, theme, setTheme, setVersion]);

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
      <div className="anim-fade absolute inset-0 bg-[rgb(23_29_53/0.5)]" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Ir para" className="anim-rise relative w-full max-w-[580px] overflow-hidden rounded-3xl bg-surface shadow-pop">
        <div className="flex items-center gap-3 px-5 pt-2">
          <Search className="size-5 shrink-0 text-ink" aria-hidden />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ir para…" aria-label="Procurar ferramenta"
            role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={shown[at] ? `cmdk-${shown[at].key}` : undefined}
            className="h-14 flex-1 bg-transparent text-lg font-medium text-ink outline-none placeholder:text-muted/70 focus-visible:outline-none" />
          <Keycap>Esc</Keycap>
        </div>
        <ul ref={listRef} id="cmdk-list" role="listbox" className="max-h-[52vh] overflow-y-auto px-2 pb-2">
          {shown.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nada com «{q}».</li>}
          {shown.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
            return (
              <li key={c.key} role="presentation">
                {head && <p className="px-3 pb-1 pt-3 text-xs font-semibold text-muted">{head}</p>}
                <button id={`cmdk-${c.key}`} data-i={i} role="option" aria-selected={i === at} onMouseMove={() => setAt(i)} onClick={() => pick(c)}
                  className={cx('flex h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium', i === at ? 'bg-ink text-bg' : 'text-ink')}>
                  <span className={cx('flex w-4 justify-center [&>svg]:size-4', i === at ? 'text-[#D6F36A]' : 'text-muted')} aria-hidden>{c.icon}</span>
                  <span className="flex-1 truncate">{c.label}</span>
                  {i === at && <CornerDownLeft className="size-3.5 opacity-70" aria-hidden />}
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

function VersionSwitch({ className = 'hidden xl:inline-flex' }: { className?: string }) {
  const { version, setVersion } = useApp();
  return (
    <div role="radiogroup" aria-label="Versão do design" className={cx('items-center gap-0.5 rounded-full bg-surface p-1', className)}>
      {VERSIONS.map((v) => (
        <button key={v.value} role="radio" aria-checked={version === v.value} onClick={() => setVersion(v.value)} title={v.hint}
          className={cx('flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors',
            version === v.value ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}>
          <span className="size-2 rounded-full ring-1 ring-ink/20" style={{ background: v.value === 2 ? '#3157E8' : '#D0FF71' }} aria-hidden />
          {v.label}
        </button>
      ))}
    </div>
  );
}

/** Menu completo no telemóvel: grupos e páginas em blocos, troca de versão e estúdio. */
function MobileMenu({ onClose, onSearch }: { onClose: () => void; onSearch: () => void }) {
  const groups = useNavGroups();
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="anim-fade absolute inset-0 bg-[rgb(23_29_53/0.5)]" onClick={onClose} aria-hidden />
      <aside className="anim-rise absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[28px] bg-bg px-4 pb-8 pt-4">
        <div className="mb-4 flex items-center justify-between">
          <WordmarkV2 />
          <IconButton label="Fechar menu" onClick={onClose}><X className="size-5" /></IconButton>
        </div>
        <button onClick={onSearch} className="mb-3 flex h-11 w-full items-center gap-2.5 rounded-full bg-surface px-4 text-left text-sm text-muted"><Search className="size-4" aria-hidden />Ir para…</button>
        <div className="mb-5 space-y-2">
          <StudioSwitcher onNavigate={onClose} compact />
          <VersionSwitch className="inline-flex" />
        </div>
        {groups.map((g) => (
          <div key={g.group} className="mb-5">
            <p className="font-display mb-2 text-[26px] leading-none text-ink">{g.group}</p>
            <ul className="grid grid-cols-2 gap-2">
              {g.items.map((i) => (
                <li key={i.to}>
                  <NavLink to={i.to} end={i.to === '/'} onClick={onClose}
                    className={({ isActive }) => cx('flex h-12 items-center gap-2.5 rounded-2xl px-3 text-[13px] font-semibold [&>svg]:size-4 [&>svg]:shrink-0', isActive ? 'bg-[#3157E8] text-white [&>svg]:text-[#D6F36A]' : 'bg-surface text-ink [&>svg]:text-muted')}>
                    {i.icon}<span className="truncate">{i.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <UserMenu compact />
      </aside>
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
  const { mode, theme, setTheme } = useApp();
  const groups = useNavGroups();
  const nav = useNavigate();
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

  // O grupo ativo é o da página aberta (a ficha de um cliente fica em «Pessoas»).
  const active = groups.find((g) => g.items.some((i) => matches(i.to, loc.pathname))) ?? groups[0];

  return (
    <div className="min-h-dvh">
      <header className="no-print sticky top-0 z-20 bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-4 sm:px-6 lg:gap-3 lg:px-8">
          <WordmarkV2 />
          <nav aria-label="Secções" className="ml-4 hidden items-center gap-0.5 rounded-full bg-surface p-1 lg:flex">
            {groups.map((g) => (
              <button key={g.group} onClick={() => nav(g.items[0].to)} aria-current={g === active ? 'true' : undefined}
                className={cx('h-9 rounded-full px-4 text-[13.5px] font-semibold transition-colors', g === active ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}>
                {g.group}
              </button>
            ))}
          </nav>
          <div className="flex-1" />
          <button onClick={() => setPalette(true)} className="hidden h-10 w-52 items-center gap-2 rounded-full bg-surface pl-4 pr-2 text-left text-[13px] text-muted transition-colors hover:text-ink lg:flex">
            <Search className="size-4" aria-hidden /><span className="flex-1">Procurar</span>
            <span className="flex gap-0.5"><Keycap>{isMac ? '⌘' : 'Ctrl'}</Keycap><Keycap>K</Keycap></span>
          </button>
          <VersionSwitch />
          {mode === 'demo' && <span className="rounded-full bg-[#F07868] px-2.5 py-1 text-[11.5px] font-semibold text-[#171D35] lg:hidden">Demo</span>}
          <IconButton label="Procurar" className="bg-surface lg:hidden" onClick={() => setPalette(true)}><Search className="size-[18px]" /></IconButton>
          <IconButton label={theme === 'lima' ? 'Tema escuro' : 'Tema claro'} className="bg-surface" onClick={() => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima')}>
            {theme === 'lima' ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
          </IconButton>
          <div className="hidden w-52 lg:block"><StudioSwitcher compact /></div>
          <div className="hidden lg:block"><UserMenu avatarOnly /></div>
          <IconButton label="Abrir menu" className="bg-surface lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></IconButton>
        </div>
        <div className="mx-auto hidden max-w-[1440px] items-center gap-1 overflow-x-auto px-4 pb-3 sm:px-6 lg:flex lg:px-8">
          {active.items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/'}
              className={({ isActive }) => cx('flex h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold transition-colors [&>svg]:size-4',
                isActive ? 'bg-[#3157E8] text-white [&>svg]:text-[#D6F36A]' : 'text-ink/70 hover:bg-surface hover:text-ink [&>svg]:text-muted')}>
              {i.icon}{i.label}
            </NavLink>
          ))}
          <div className="flex-1" />
          {mode === 'demo' && <span className="flex shrink-0 items-center gap-2 text-[12.5px] font-medium text-muted"><span className="size-2 rounded-full bg-[#F07868]" aria-hidden />Modo Demo · dados só neste browser</span>}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-16">
        <Outlet />
      </main>

      <nav aria-label="Atalhos" className="no-print fixed inset-x-3 bottom-3 z-30 rounded-full bg-[#171D35] p-1.5 lg:hidden">
        <ul className="grid grid-cols-5">
          {TABS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'}
                className={({ isActive }) => cx('flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold transition-colors', isActive ? 'bg-[#D6F36A] text-[#171D35]' : 'text-[#F4F0E8]/70 hover:text-[#F4F0E8]')}>
                <Icon className="size-[18px]" aria-hidden />{label}
              </NavLink>
            </li>
          ))}
          <li>
            <button onClick={() => setMobileOpen(true)} className="flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold text-[#F4F0E8]/70 hover:text-[#F4F0E8]">
              <MoreHorizontal className="size-[18px]" aria-hidden />Mais
            </button>
          </li>
        </ul>
      </nav>

      {mobileOpen && <MobileMenu onClose={() => setMobileOpen(false)} onSearch={() => { setMobileOpen(false); setPalette(true); }} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
