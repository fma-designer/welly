import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck2, CalendarDays, ClipboardCheck, CornerDownLeft, LayoutDashboard, Menu, Moon, Search, Sun, Users, X } from 'lucide-react';
import { useApp } from '@/lib/app';
import { IconButton, cx } from './ui';
import { NAV, StudioSwitcher, UserMenu, VERSIONS } from './Layout';

/**
 * Versão 2 («Sálvia») da moldura, traduzida do design «Halora» do MotionSites. Mesmas páginas e ferramentas da Lima:
 * - barra lateral fixa à esquerda, num painel de vidro sálvia: a marca (um círculo tracejado de seis pétalas),
 *   o estúdio, a pílula de musgo translúcida «Procurar», os grupos Estúdio, Pessoas e Gestão com as suas páginas
 *   (a ativa numa pílula verde-floresta) e, em baixo, «Registar presenças», versão, tema e conta; os itens descem
 *   um a um ao abrir;
 * - paleta «Ir para…» (⌘K, Ctrl+K ou /);
 * - no telemóvel, uma barra de atalhos e o menu completo num painel de vidro sálvia.
 */

/** Uma linha sobre cada página, para os menus. */
export const BLURB: Record<string, string> = {
  '/': 'O mês e o dia num olhar',
  '/agenda': 'Aulas da semana e séries semanais',
  '/vagas': 'Lugares livres por aula',
  '/presencas': 'Quem veio a cada aula',
  '/lista-de-espera': 'Pedidos agrupados por procura',
  '/clientes': 'Fichas, planos e histórico',
  '/acompanhamento': 'Quem contactar hoje',
  '/campanhas': 'Mensagens para grupos de clientes',
  '/professores': 'Equipa da sala e modalidades',
  '/modalidades': 'Tipos de aula, cores e lotação',
  '/equipa': 'Pessoas, papéis e acessos',
  '/faturacao': 'Recibos, pagamentos e atrasos',
  '/despesas': 'Custos e lucro do estúdio',
  '/tarefas': 'O que há para fazer',
  '/chat': 'Conversa da equipa',
  '/estudio': 'Dados da empresa e do espaço',
};

/** Marca: um círculo tracejado com seis pétalas, como o do Halora, e o nome. */
export function PetalMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" aria-hidden>
      <circle cx="16" cy="16" r="14.5" strokeWidth="1.1" strokeDasharray="2.2 2.4" />
      {[0, 60, 120].map((a) => <ellipse key={a} cx="16" cy="16" rx="3.6" ry="10" strokeWidth="1.2" transform={`rotate(${a} 16 16)`} />)}
    </svg>
  );
}
export function WordmarkV2({ className }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2.5 text-ink', className)}>
      <PetalMark />
      <span className="text-[24px] font-medium leading-none tracking-[-0.03em]">welly</span>
    </span>
  );
}

export function useNavGroups() {
  const { isAdmin } = useApp();
  return useMemo(() => NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.adminOnly || isAdmin) })), [isAdmin]);
}
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const groups = useNavGroups();
  const { theme, setTheme, setVersion } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  type Cmd = { key: string; label: string; hint?: string; group: string; icon: ReactNode; run: () => void };
  const all: Cmd[] = useMemo(() => [
    ...groups.flatMap((g) => g.items.map((i) => ({ key: i.to, label: i.label, hint: BLURB[i.to], group: g.group, icon: i.icon, run: () => nav(i.to) }))),
    { key: 'theme', label: theme === 'lima' ? 'Mudar para o tema escuro' : 'Mudar para o tema claro', group: 'Preferências', icon: theme === 'lima' ? <Moon /> : <Sun />, run: () => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima') },
    { key: 'v1', label: 'Mudar para a versão Lima (original)', group: 'Preferências', icon: <span className="block size-3 rounded-full bg-[#D0FF71] ring-1 ring-ink/30" />, run: () => setVersion(1) },
  ], [groups, nav, theme, setTheme, setVersion]);

  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shown = q ? all.filter((c) => norm(`${c.label} ${c.group} ${c.hint ?? ''}`).includes(norm(q))) : all;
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
      <div className="anim-fade absolute inset-0 bg-[rgb(20_34_26/0.38)] backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Ir para" className="glass-panel anim-rise relative w-full max-w-[600px] overflow-hidden rounded-[24px] shadow-pop">
        <div className="flex items-center gap-3 px-6 pt-3">
          <Search className="size-5 shrink-0 text-ink" aria-hidden />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Para onde vamos?" aria-label="Procurar ferramenta"
            role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={shown[at] ? `cmdk-${shown[at].key}` : undefined}
            className="h-14 flex-1 bg-transparent text-xl tracking-tight text-ink outline-none placeholder:text-muted/70 focus-visible:outline-none" />
          <kbd className="rounded-full border border-ink/15 px-2 py-0.5 font-sans text-[11px] font-medium text-muted">Esc</kbd>
        </div>
        <ul ref={listRef} id="cmdk-list" role="listbox" className="max-h-[52vh] overflow-y-auto px-3 pb-3">
          {shown.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nada com «{q}».</li>}
          {shown.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
            return (
              <li key={c.key} role="presentation">
                {head && <p className="px-3 pb-1 pt-3 text-xs font-medium text-muted">{head}</p>}
                <button id={`cmdk-${c.key}`} data-i={i} role="option" aria-selected={i === at} onMouseMove={() => setAt(i)} onClick={() => pick(c)}
                  className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left', i === at ? 'bg-ink/[0.07]' : '')}>
                  <span className={cx('grid size-8 shrink-0 place-items-center rounded-full [&>svg]:size-4', i === at ? 'bg-ink text-bg' : 'border border-ink/15 text-ink')} aria-hidden>{c.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink">{c.label}</span>
                    {c.hint && <span className="block truncate text-xs text-muted">{c.hint}</span>}
                  </span>
                  {i === at && <CornerDownLeft className="size-4 text-muted" aria-hidden />}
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

export function VersionSwitch({ className = 'hidden xl:inline-flex' }: { className?: string }) {
  const { version, setVersion } = useApp();
  return (
    <div role="radiogroup" aria-label="Versão do design" className={cx('items-center gap-0.5 rounded-full border border-ink/15 p-0.5', className)}>
      {VERSIONS.map((v) => (
        <button key={v.value} role="radio" aria-checked={version === v.value} onClick={() => setVersion(v.value)} title={v.hint}
          className={cx('flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors',
            version === v.value ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}>
          <span className="size-2 shrink-0 rounded-full" style={{ background: v.swatch[2] }} aria-hidden />
          {v.short ?? v.label}
        </button>
      ))}
    </div>
  );
}

function MobileMenu({ onClose, onSearch }: { onClose: () => void; onSearch: () => void }) {
  const groups = useNavGroups();
  return (
    <div className="glass-panel anim-fade fixed inset-0 z-40 overflow-y-auto px-5 pb-10 pt-4 lg:hidden">
      <div className="mb-6 flex items-center justify-between">
        <WordmarkV2 />
        <IconButton label="Fechar menu" className="border border-ink/15" onClick={onClose}><X className="size-5" /></IconButton>
      </div>
      <button onClick={onSearch} className="mb-4 flex h-12 w-full items-center gap-2.5 rounded-full border border-ink/15 px-4 text-left text-[15px] text-muted"><Search className="size-4" aria-hidden />Para onde vamos?</button>
      <div className="mb-6 space-y-2">
        <StudioSwitcher onNavigate={onClose} compact />
        <VersionSwitch className="inline-flex" />
      </div>
      {groups.map((g) => (
        <div key={g.group} className="mb-7">
          <p className="mb-2 text-sm text-muted">{g.group}</p>
          <ul>
            {g.items.map((i) => (
              <li key={i.to}>
                <NavLink to={i.to} end={i.to === '/'} onClick={onClose}
                  className={({ isActive }) => cx('flex items-center justify-between py-1.5 text-[28px] font-medium leading-tight tracking-[-0.03em]', isActive ? 'text-ink' : 'text-ink/50')}>
                  {({ isActive }) => <>{i.label}{isActive && <span className="size-2.5 rounded-full bg-[rgb(var(--periwinkle))]" aria-hidden />}</>}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <UserMenu compact />
    </div>
  );
}

const TABS = [
  { to: '/', label: 'Início', icon: LayoutDashboard },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/presencas', label: 'Presenças', icon: ClipboardCheck },
  { to: '/clientes', label: 'Clientes', icon: Users },
];

/** Barra lateral: a marca, o estúdio, procurar, os três grupos com as suas páginas, a ação do dia e, em baixo,
 *  versão, tema e conta. É um painel de vidro sálvia fixo à esquerda, como os cartões do Halora. */
function Sidebar({ onSearch }: { onSearch: () => void }) {
  const groups = useNavGroups();
  const { theme, setTheme } = useApp();
  const nav = useNavigate();
  let n = 0;
  return (
    <aside aria-label="Menu" className="no-print fixed inset-y-0 left-0 z-20 hidden w-[264px] flex-col border-r border-line bg-[rgb(var(--surface)/0.55)] px-4 pb-4 pt-6 backdrop-blur-md lg:flex">
      <NavLink to="/" aria-label="Visão geral" className="v2-drop px-2"><WordmarkV2 /></NavLink>
      <div className="v2-drop mt-6" style={{ '--d': '60ms' } as CSSProperties}><StudioSwitcher compact /></div>
      <button onClick={onSearch} style={{ '--d': '120ms' } as CSSProperties}
        className="v2-drop pill-moss mt-3 flex h-10 items-center gap-2 rounded-full px-4 text-[14px] transition-opacity hover:opacity-90">
        <Search className="size-4" aria-hidden />Procurar<span className="ml-auto text-[11.5px] opacity-70">{isMac ? '⌘K' : 'Ctrl K'}</span>
      </button>
      <nav aria-label="Secções" className="-mx-1 mt-5 flex-1 overflow-y-auto px-1">
        {groups.map((g) => (
          <div key={g.group} className="mb-3">
            <p className="v2-drop px-3 pb-1.5 text-[12px] text-muted" style={{ '--d': `${160 + n++ * 25}ms` } as CSSProperties}>{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map((i) => (
                <li key={i.to} className="v2-drop" style={{ '--d': `${160 + n++ * 25}ms` } as CSSProperties}>
                  <NavLink to={i.to} end={i.to === '/'} title={BLURB[i.to]}
                    className={({ isActive }) => cx('flex h-[34px] items-center gap-3 rounded-full px-3 text-[14px] transition-colors [&>svg]:size-[17px]',
                      isActive ? 'bg-ink text-bg' : 'text-ink/75 hover:bg-ink/[0.06] hover:text-ink')}>
                    {({ isActive }) => <><span className={cx('[&>svg]:size-[17px]', isActive ? 'text-[#C4B262]' : 'text-ink/60')} aria-hidden>{i.icon}</span>{i.label}</>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-2 border-t border-line pt-3">
        <button onClick={() => nav('/presencas')} className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-ink text-[14px] font-medium text-bg transition-colors hover:bg-ink/85">
          <CalendarCheck2 className="size-4" aria-hidden />Registar presenças
        </button>
        <div className="flex items-center gap-1">
          <VersionSwitch className="flex min-w-0 flex-1 [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1.5" />
          <IconButton label={theme === 'lima' ? 'Tema escuro' : 'Tema claro'} onClick={() => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima')}>
            {theme === 'lima' ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
          </IconButton>
        </div>
        <UserMenu compact />
      </div>
    </aside>
  );
}

export function LayoutV2() {
  const { mode, theme, setTheme } = useApp();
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
      <div className="lg:pl-[264px]">
        {mode === 'demo' && (
          <div className="no-print bg-ink px-4 py-2 text-center text-[13px] text-bg">
            Estás no Modo Demo. Os dados ficam só neste browser.
          </div>
        )}
        {/* No telemóvel e no tablet: barra de topo curta com a marca, o tema, procurar e o menu. */}
        <header className="no-print sticky top-0 z-20 bg-bg/80 backdrop-blur-md lg:hidden">
          <div className="flex h-[64px] items-center gap-1 px-5 sm:px-8">
            <NavLink to="/" aria-label="Visão geral"><WordmarkV2 /></NavLink>
            <div className="flex-1" />
            <IconButton label={theme === 'lima' ? 'Tema escuro' : 'Tema claro'} onClick={() => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima')}>
              {theme === 'lima' ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
            </IconButton>
            <IconButton label="Procurar" onClick={() => setPalette(true)}><Search className="size-[18px]" /></IconButton>
            <IconButton label="Abrir menu" className="border border-ink/15" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></IconButton>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] px-5 pb-28 pt-6 sm:px-8 lg:px-10 lg:pb-16 lg:pt-8">
          <Outlet />
        </main>
      </div>

      <nav aria-label="Atalhos" className="glass-panel no-print fixed inset-x-4 bottom-4 z-30 rounded-full p-1.5 shadow-pop lg:hidden">
        <ul className="grid grid-cols-4">
          {TABS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={to === '/'}
                className={({ isActive }) => cx('flex h-11 items-center justify-center gap-1.5 rounded-full text-[12.5px] font-medium transition-colors', isActive ? 'bg-ink text-bg' : 'text-ink/60 hover:text-ink')}>
                {({ isActive }) => <><Icon className="size-[18px]" aria-hidden />{isActive && label}</>}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {mobileOpen && <MobileMenu onClose={() => setMobileOpen(false)} onSearch={() => { setMobileOpen(false); setPalette(true); }} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
