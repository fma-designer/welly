import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck2, CalendarDays, ChevronDown, ClipboardCheck, CornerDownLeft, LayoutDashboard, Menu, Moon, Search, Sun, Users, X } from 'lucide-react';
import { useApp } from '@/lib/app';
import { IconButton, cx } from './ui';
import { NAV, StudioSwitcher, UserMenu, VERSIONS } from './Layout';

/**
 * Versão 2 («Aveia») da moldura, inspirada na Mem. Mesmas páginas e ferramentas da Lima:
 * - navegação no topo, como num site calmo: a marca, três menus (Estúdio, Pessoas, Gestão) que abrem um cartão
 *   com as páginas e uma linha sobre cada uma, e à direita procurar, versão, tema, estúdio, conta e a ação do dia
 *   («Registar presenças», pílula de contorno);
 * - paleta «Ir para…» (⌘K, Ctrl+K ou /);
 * - no telemóvel, uma barra de atalhos e o menu completo numa folha de aveia.
 */

/** Uma linha sobre cada página, para os menus. */
const BLURB: Record<string, string> = {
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

/** Marca: a seta da Welly num círculo tomate e o nome. */
export function WordmarkV2({ className }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2', className)}>
      <span className="grid size-7 place-items-center rounded-full bg-[rgb(var(--tomato))] text-white" aria-hidden><ArrowUpRight className="size-4" strokeWidth={2.75} /></span>
      <span className="font-display text-[22px] leading-none text-ink">welly</span>
    </span>
  );
}

function useNavGroups() {
  const { isAdmin } = useApp();
  return useMemo(() => NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.adminOnly || isAdmin) })), [isAdmin]);
}
const matches = (to: string, path: string) => (to === '/' ? path === '/' : path.startsWith(to));
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function CommandPalette({ onClose }: { onClose: () => void }) {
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
      <div className="anim-fade absolute inset-0 bg-[rgb(17_19_46/0.4)]" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Ir para" className="anim-rise relative w-full max-w-[600px] overflow-hidden rounded-[28px] bg-bg shadow-pop">
        <div className="flex items-center gap-3 px-6 pt-3">
          <Search className="size-5 shrink-0 text-ink" aria-hidden />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Para onde vamos?" aria-label="Procurar ferramenta"
            role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={shown[at] ? `cmdk-${shown[at].key}` : undefined}
            className="h-14 flex-1 bg-transparent text-xl tracking-tight text-ink outline-none placeholder:text-muted/70 focus-visible:outline-none" />
          <kbd className="rounded-full border-[1.5px] border-line px-2 py-0.5 font-sans text-[11px] font-medium text-muted">Esc</kbd>
        </div>
        <ul ref={listRef} id="cmdk-list" role="listbox" className="max-h-[52vh] overflow-y-auto px-3 pb-3">
          {shown.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nada com «{q}».</li>}
          {shown.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
            return (
              <li key={c.key} role="presentation">
                {head && <p className="px-3 pb-1 pt-3 text-xs font-medium text-muted">{head}</p>}
                <button id={`cmdk-${c.key}`} data-i={i} role="option" aria-selected={i === at} onMouseMove={() => setAt(i)} onClick={() => pick(c)}
                  className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left', i === at ? 'bg-surface shadow-soft' : '')}>
                  <span className={cx('grid size-8 shrink-0 place-items-center rounded-full [&>svg]:size-4', i === at ? 'bg-ink text-bg' : 'bg-raised text-ink')} aria-hidden>{c.icon}</span>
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

function VersionSwitch({ className = 'hidden xl:inline-flex' }: { className?: string }) {
  const { version, setVersion } = useApp();
  return (
    <div role="radiogroup" aria-label="Versão do design" className={cx('items-center gap-0.5 rounded-full border-[1.5px] border-line p-0.5', className)}>
      {VERSIONS.map((v) => (
        <button key={v.value} role="radio" aria-checked={version === v.value} onClick={() => setVersion(v.value)} title={v.hint}
          className={cx('flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors',
            version === v.value ? 'bg-ink text-bg' : 'text-muted hover:text-ink')}>
          <span className="size-2 rounded-full" style={{ background: v.value === 2 ? 'rgb(var(--periwinkle))' : '#D0FF71' }} aria-hidden />
          {v.label}
        </button>
      ))}
    </div>
  );
}

/** Menu de um grupo: abre um cartão com as páginas, cada uma com um círculo e uma linha de descrição. */
function GroupMenu({ group, items, active }: { group: string; items: Array<{ to: string; label: string; icon: ReactNode }>; active: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true"
        className={cx('flex h-10 items-center gap-1 rounded-full px-3.5 text-[15px] transition-colors', active ? 'text-ink' : 'text-ink/70 hover:text-ink', open && 'bg-surface')}>
        {group}
        {active && <span className="ml-0.5 size-1.5 rounded-full bg-[rgb(var(--tomato))]" aria-hidden />}
        <ChevronDown className={cx('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="anim-rise absolute left-0 top-full z-40 mt-2 w-[520px] rounded-[28px] bg-surface p-3 shadow-pop">
          <ul className="grid grid-cols-2 gap-1">
            {items.map((i) => (
              <li key={i.to}>
                <NavLink to={i.to} end={i.to === '/'}
                  className={({ isActive }) => cx('flex items-start gap-3 rounded-2xl p-3 transition-colors', isActive ? 'bg-raised' : 'hover:bg-bg')}>
                  {({ isActive }) => (
                    <>
                      <span className={cx('grid size-9 shrink-0 place-items-center rounded-full [&>svg]:size-4', isActive ? 'bg-ink text-bg' : 'bg-raised text-ink')} aria-hidden>{i.icon}</span>
                      <span className="min-w-0">
                        <span className="block text-[14.5px] font-medium text-ink">{i.label}</span>
                        <span className="block text-[12.5px] leading-snug text-muted">{BLURB[i.to]}</span>
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MobileMenu({ onClose, onSearch }: { onClose: () => void; onSearch: () => void }) {
  const groups = useNavGroups();
  return (
    <div className="anim-fade fixed inset-0 z-40 overflow-y-auto bg-bg px-5 pb-10 pt-4 lg:hidden">
      <div className="mb-6 flex items-center justify-between">
        <WordmarkV2 />
        <IconButton label="Fechar menu" className="border-[1.5px] border-line" onClick={onClose}><X className="size-5" /></IconButton>
      </div>
      <button onClick={onSearch} className="mb-4 flex h-12 w-full items-center gap-2.5 rounded-full border-[1.5px] border-line px-4 text-left text-[15px] text-muted"><Search className="size-4" aria-hidden />Para onde vamos?</button>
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
                  className={({ isActive }) => cx('font-display flex items-center justify-between py-1.5 text-[28px] leading-tight', isActive ? 'text-ink' : 'text-ink/55')}>
                  {({ isActive }) => <>{i.label}{isActive && <span className="size-2.5 rounded-full bg-[rgb(var(--tomato))]" aria-hidden />}</>}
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

  const activeGroup = groups.find((g) => g.items.some((i) => matches(i.to, loc.pathname)));

  return (
    <div className="min-h-dvh">
      {mode === 'demo' && (
        <div className="no-print bg-[rgb(var(--periwinkle))] px-4 py-2 text-center text-[13px] text-[#11132E]">
          Estás no Modo Demo. Os dados ficam só neste browser.
        </div>
      )}
      <header className="no-print sticky top-0 z-20 bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1320px] items-center gap-2 px-5 sm:px-8">
          <NavLink to="/" aria-label="Visão geral"><WordmarkV2 /></NavLink>
          <nav aria-label="Secções" className="ml-6 hidden items-center lg:flex">
            {groups.map((g) => <GroupMenu key={g.group} group={g.group} items={g.items} active={g === activeGroup} />)}
          </nav>
          <div className="flex-1" />
          <button onClick={() => setPalette(true)} className="hidden h-10 items-center gap-2 rounded-full px-3.5 text-[15px] text-ink/70 transition-colors hover:text-ink lg:flex">
            <Search className="size-4" aria-hidden />Procurar<span className="text-xs text-muted">{isMac ? '⌘K' : 'Ctrl K'}</span>
          </button>
          <VersionSwitch />
          <IconButton label={theme === 'lima' ? 'Tema escuro' : 'Tema claro'} onClick={() => setTheme(theme === 'lima' ? 'lima-escuro' : 'lima')}>
            {theme === 'lima' ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
          </IconButton>
          <div className="hidden w-48 lg:block"><StudioSwitcher compact /></div>
          <div className="hidden lg:block"><UserMenu avatarOnly /></div>
          <button onClick={() => nav('/presencas')} className="ml-1 hidden h-10 items-center gap-2 rounded-full border-[1.5px] border-ink px-4 text-[14px] font-medium text-ink transition-colors hover:bg-ink hover:text-bg md:flex">
            <CalendarCheck2 className="size-4" aria-hidden />Registar presenças
          </button>
          <IconButton label="Procurar" className="lg:hidden" onClick={() => setPalette(true)}><Search className="size-[18px]" /></IconButton>
          <IconButton label="Abrir menu" className="border-[1.5px] border-line lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></IconButton>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1320px] px-5 pb-28 pt-6 sm:px-8 lg:pb-20">
        <Outlet />
      </main>

      <nav aria-label="Atalhos" className="no-print fixed inset-x-4 bottom-4 z-30 rounded-full bg-surface p-1.5 shadow-pop lg:hidden">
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
