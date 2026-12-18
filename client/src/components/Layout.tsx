import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays, ClipboardCheck, Hourglass, LayoutDashboard, ListTodo, LogOut, Menu, MessagesSquare, Moon, Receipt,
  RotateCcw, HeartHandshake, Shapes, Armchair, UsersRound, KeyRound, Building2, Check, Plus, Sun, UserRound, Users, X, FlaskConical, ShieldCheck, ChevronsUpDown, PiggyBank, Megaphone, Download, LayoutGrid } from 'lucide-react';
import { useApp, type Theme, type Version } from '@/lib/app';
import { demo } from '@/lib/demo';
import { canPromptInstall, isInstalled, isIos, onInstallChange, promptInstall } from '@/lib/pwa';
import { STATIC } from '@/lib/env';
import { useMutation, useOp } from '@/lib/hooks';
import { Avatar, Badge, Button, Field, IconButton, Input, Modal, cx } from './ui';
import { useToast } from './toast';
import { useConfirm } from './confirm';
import { PasswordForm } from './PasswordForm';
import { LockedPage, LockMark } from './Plans';
import { ROUTE_FEATURE } from '@shared/plans';

export const NAV: Array<{ group: string; items: Array<{ to: string; label: string; icon: ReactNode; adminOnly?: boolean }> }> = [
  {
    group: 'Estúdio',
    items: [
      { to: '/', label: 'Visão geral', icon: <LayoutDashboard /> },
      { to: '/agenda', label: 'Agenda', icon: <CalendarDays /> },
      { to: '/vagas', label: 'Vagas disponíveis', icon: <Armchair /> },
      { to: '/presencas', label: 'Presenças', icon: <ClipboardCheck /> },
      { to: '/lista-de-espera', label: 'Lista de espera', icon: <Hourglass /> },
    ],
  },
  {
    group: 'Pessoas',
    items: [
      { to: '/clientes', label: 'Clientes', icon: <Users /> },
      { to: '/acompanhamento', label: 'Acompanhamento', icon: <HeartHandshake /> },
      { to: '/campanhas', label: 'Campanhas', icon: <Megaphone />, adminOnly: true },
      { to: '/professores', label: 'Professores', icon: <UserRound /> },
      { to: '/modalidades', label: 'Modalidades', icon: <Shapes /> },
      { to: '/equipa', label: 'Equipa', icon: <UsersRound /> },
    ],
  },
  {
    group: 'Gestão',
    items: [
      { to: '/faturacao', label: 'Faturação', icon: <Receipt /> },
      { to: '/despesas', label: 'Despesas e lucro', icon: <PiggyBank />, adminOnly: true },
      { to: '/tarefas', label: 'Tarefas', icon: <ListTodo /> },
      { to: '/chat', label: 'Chat da equipa', icon: <MessagesSquare /> },
      { to: '/estudio', label: 'Ficha do estúdio', icon: <Building2 /> },
    ],
  },
];

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 64 64" className="size-8" aria-hidden>
        <rect width="64" height="64" rx="22" fill="rgb(var(--accent))" />
        <path d="M14 22c3 12 6 20 9 20s5-12 9-12 6 12 9 12 6-8 9-20" fill="none" stroke="rgb(var(--accent-ink))" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-[19px] font-semibold tracking-tight text-ink">Welly</span>
    </span>
  );
}

/** `avatarOnly`: só a bola de iniciais, com o menu a abrir para baixo (barra de topo da versão 2). */
export function UserMenu({ compact, avatarOnly }: { compact?: boolean; avatarOnly?: boolean } = {}) {
  const { user, mode, signOut, switchDemoUser, resetDemo } = useApp();
  const toast = useToast();
  const ask = useConfirm();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);
  const [, rerender] = useState(0);
  useEffect(() => onInstallChange(() => rerender((n) => n + 1)), []);
  const showInstall = !STATIC && !isInstalled() && (canPromptInstall() || isIos());
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!user) return null;
  return (
    <div ref={ref} className="relative">
      {avatarOnly ? (
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label={`Conta de ${user.name}`} className="flex rounded-full transition-transform active:scale-95">
          <Avatar name={user.name} color={user.color} />
        </button>
      ) : (
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={compact ? 'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-raised' : 'flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-raised'}
      >
        <Avatar name={user.name} color={user.color} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{user.name}</span>
          <span className="block truncate text-xs text-muted">{user.role === 'admin' ? 'Administração' : 'Equipa'} · {user.title}</span>
        </span>
        <ChevronsUpDown className="size-4 text-muted" aria-hidden />
      </button>
      )}
      {open && (
        <div role="menu" className={avatarOnly ? 'anim-rise absolute right-0 top-full z-40 mt-2 w-[260px] rounded-2xl border border-line bg-surface p-1.5 shadow-pop' : 'anim-rise absolute bottom-full left-0 z-30 mb-2 w-full min-w-[240px] rounded-2xl border border-line bg-surface p-1.5 shadow-pop'}>
          {avatarOnly && <div className="px-3 pb-2 pt-2"><p className="text-sm font-semibold text-ink">{user.name}</p><p className="text-xs text-muted">{user.role === 'admin' ? 'Administração' : 'Equipa'} · {user.title}</p></div>}
          {mode === 'demo' && (
            <>
              <p className="px-3 pb-1 pt-2 text-xs text-muted">Experimenta outro perfil</p>
              {demo.staff().map((s) => (
                <button
                  key={s.id}
                  role="menuitem"
                  onClick={() => { switchDemoUser(s.id); setOpen(false); toast(`Agora estás a ver como ${s.name.split(' ')[0]}.`); }}
                  className={cx('flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised', s.id === user.id && 'text-accent')}
                >
                  <Avatar name={s.name} color={s.color} size="sm" />
                  <span className="flex-1 truncate">{s.name}</span>
                  {s.memberships.some((m) => m.role === 'admin') && <ShieldCheck className="size-4 text-muted" aria-label="Administrador em pelo menos um estúdio" />}
                </button>
              ))}
              <div className="my-1 h-px bg-line/70" />
              <button
                role="menuitem"
                onClick={async () => { setOpen(false); if ((await ask({ title: 'Repor os dados demo?', message: 'Perdes as alterações feitas nesta demo.', confirmLabel: 'Repor dados', danger: true })).ok) { resetDemo(); toast('Dados de demonstração repostos.'); } }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised"
              >
                <RotateCcw className="size-4 text-muted" aria-hidden /> Repor dados demo
              </button>
            </>
          )}
          {mode === 'server' && (
            <button role="menuitem" onClick={() => { setOpen(false); setChanging(true); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
              <KeyRound className="size-4 text-muted" aria-hidden /> Mudar palavra-passe
            </button>
          )}
          {showInstall && (
            <button role="menuitem" onClick={async () => { setOpen(false); if (canPromptInstall()) { if (await promptInstall()) toast('Welly instalado. Abre-o pelo ícone no ecrã principal.'); } else setIosHelp(true); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
              <Download className="size-4 text-muted" aria-hidden /> Instalar no telemóvel
            </button>
          )}
          <button role="menuitem" onClick={() => signOut()} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
            <LogOut className="size-4 text-muted" aria-hidden /> {mode === 'demo' ? 'Sair da demo' : 'Terminar sessão'}
          </button>
        </div>
      )}
      {iosHelp && (
        <Modal open onClose={() => setIosHelp(false)} title="Instalar no iPhone" description="No Safari, toca no botão Partilhar (o quadrado com a seta) e escolhe «Adicionar ao ecrã principal». O Welly passa a abrir como uma app.">
          <div className="flex justify-end"><Button onClick={() => setIosHelp(false)}>Percebi</Button></div>
        </Modal>
      )}
      {changing && (
        <Modal open onClose={() => setChanging(false)} title="Mudar palavra-passe" description="Por segurança, terminamos as tuas sessões noutros dispositivos.">
          <PasswordForm onCancel={() => setChanging(false)} onDone={() => { setChanging(false); toast('Palavra-passe mudada. As outras sessões foram terminadas.'); }} />
        </Modal>
      )}
    </div>
  );
}

function NewStudioModal({ onClose }: { onClose: () => void }) {
  const { replaceUser, switchStudio } = useApp();
  const { run, pending } = useMutation();
  const toast = useToast();
  const nav = useNavigate();
  const [d, setD] = useState({ name: '', legalName: '', nif: '', city: '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Modal open onClose={onClose} title="Novo estúdio" description="Começa vazio: modalidades, equipa, clientes e faturação ficam separados dos outros estúdios."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={async () => {
        setError('');
        try {
          const out = await run('studio.create', d);
          replaceUser(out.user);
          switchStudio(out.studio.id);
          toast(`${out.studio.name} criado. Completa agora a ficha.`);
          onClose();
          nav('/estudio');
        } catch (e) { setError((e as Error).message); }
      }}>Criar estúdio</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Nome do estúdio *">{(id) => <Input id={id} value={d.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Welly Studio Braga" />}</Field></div>
        <div className="sm:col-span-2"><Field label="Denominação social">{(id) => <Input id={id} value={d.legalName} onChange={(e) => set('legalName', e.target.value)} />}</Field></div>
        <Field label="NIF / NIPC">{(id) => <Input id={id} inputMode="numeric" value={d.nif} onChange={(e) => set('nif', e.target.value)} />}</Field>
        <Field label="Localidade">{(id) => <Input id={id} value={d.city} onChange={(e) => set('city', e.target.value)} />}</Field>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function StudioSwitcher({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  const { studioId, switchStudio, isAdmin, can } = useApp();
  const studios = useOp('studio.list');
  const toast = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const list = studios.data ?? [];
  const current = list.find((s) => s.id === studioId);
  if (!current) return null;
  const canSwitch = list.length > 1 || isAdmin;
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => (canSwitch ? setOpen((o) => !o) : (nav('/estudio'), onNavigate?.()))}
        aria-expanded={canSwitch ? open : undefined}
        aria-haspopup={canSwitch ? 'menu' : undefined}
        className={compact ? 'flex h-10 w-full items-center gap-2.5 rounded-full border-[1.5px] border-line px-3.5 text-left transition-colors hover:border-ink/40' : 'flex w-full items-center gap-2.5 rounded-2xl bg-surface px-3.5 py-2.5 text-left shadow-soft transition-colors hover:bg-raised'}
      >
        <Building2 className="size-4 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{current.name}</span>
          {list.length > 1 && <span className="block text-[11px] text-muted">{list.length} estúdios</span>}
        </span>
        {canSwitch && <ChevronsUpDown className="size-3.5 shrink-0 text-muted" aria-hidden />}
      </button>
      {open && (
        <div role="menu" className="anim-rise absolute left-0 top-full z-30 mt-1.5 w-full min-w-[240px] rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          <p className="px-3 pb-1 pt-2 text-xs text-muted">Os teus estúdios</p>
          {list.map((s) => (
            <button key={s.id} role="menuitemradio" aria-checked={s.id === studioId}
              onClick={() => {
                setOpen(false);
                if (s.id === studioId) return;
                switchStudio(s.id);
                nav('/');
                onNavigate?.();
                toast(`Estás agora em ${s.name}.`);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
              <span className="min-w-0 flex-1"><span className="block truncate text-ink">{s.name}</span><span className="block text-xs text-muted">{[s.city, s.role === 'admin' ? 'Admin' : 'Equipa'].filter(Boolean).join(' · ')}</span></span>
              {s.id === studioId && <Check className="size-4 text-accent" aria-hidden />}
            </button>
          ))}
          <div className="my-1 h-px bg-line/70" />
          {list.length > 1 && (
            <button role="menuitem" onClick={() => { setOpen(false); nav('/estudios'); onNavigate?.(); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
              <LayoutGrid className="size-4 text-muted" aria-hidden />Ver todos os estúdios
            </button>
          )}
          <button role="menuitem" onClick={() => { setOpen(false); nav('/estudio'); onNavigate?.(); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
            <Building2 className="size-4 text-muted" aria-hidden />Ficha deste estúdio
          </button>
          {isAdmin && (
            <button role="menuitem" onClick={() => { setOpen(false); if (can('multiEstudio')) setCreating(true); else { nav('/estudios'); onNavigate?.(); } }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-accent hover:bg-raised">
              <Plus className="size-4" aria-hidden />Novo estúdio{!can('multiEstudio') && <LockMark />}
            </button>
          )}
        </div>
      )}
      {creating && <NewStudioModal onClose={() => setCreating(false)} />}
    </div>
  );
}

/** Se a página está fora do plano do estúdio (para o cadeado no menu). */
function useLocked() {
  const { can } = useApp();
  return (to: string) => { const f = ROUTE_FEATURE[to]; return !!f && !can(f); };
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { isAdmin } = useApp();
  const locked = useLocked();
  return (
    <nav aria-label="Navegação principal" className="flex h-full flex-col gap-5 px-3 py-5">
      <div className="space-y-4">
        <Logo className="px-3" />
        <StudioSwitcher onNavigate={onNavigate} />
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="px-3 pb-1.5 text-xs font-medium text-muted/80">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.filter((item) => !item.adminOnly || isAdmin).map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cx(
                        'flex items-center gap-3 rounded-full px-4 py-2.5 text-sm transition-colors [&>svg]:size-[18px]',
                        isActive ? 'bg-surface font-medium text-ink shadow-soft [&>svg]:text-accent' : 'text-muted hover:bg-surface/70 hover:text-ink',
                      )
                    }
                  >
                    {item.icon}
                    {item.label}
                    {locked(item.to) && <LockMark />}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <UserMenu />
    </nav>
  );
}

/** Navegação inferior em pílula, só no telemóvel: os quatro sítios mais usados ao balcão. */
const BOTTOM = [
  { to: '/', label: 'Início', icon: LayoutDashboard },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/presencas', label: 'Presenças', icon: ClipboardCheck },
  { to: '/clientes', label: 'Clientes', icon: Users },
];
function BottomNav() {
  return (
    <nav aria-label="Atalhos" className="no-print fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:hidden">
      <ul className="flex items-center gap-1 rounded-full bg-surface/95 p-1.5 shadow-pop backdrop-blur-md">
        {BOTTOM.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} end={to === '/'} aria-label={label}
              className={({ isActive }) => cx('flex h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors', isActive ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink')}>
              {({ isActive }) => <><Icon className="size-[18px]" aria-hidden />{isActive && <span>{label}</span>}</>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const THEMES: Array<{ value: Theme; label: string; swatch: string[] }> = [
  { value: 'lima', label: 'Claro', swatch: ['#FFFFFF', '#0E0F11', '#C6F35E'] },
  { value: 'lima-escuro', label: 'Escuro', swatch: ['#0B0C0D', '#F2F3EE', '#C6F35E'] },
];

/** As duas versões de design, lado a lado: a pessoa experimenta as duas e escolhe a preferida. */
export const VERSIONS: Array<{ value: Version; label: string; hint: string; swatch: string[] }> = [
  { value: 'lilas', label: 'Lilás', hint: 'Lima Viva em lavanda', swatch: ['#FFFDF8', '#3C315B', '#AB9FF2'] },
  { value: 'viva', label: 'Lima Viva', hint: 'Verde-lima e tinta', swatch: ['#FFFFFF', '#0E0F11', '#C6F35E'] },
  { value: 'lavanda', label: 'Lavanda', hint: 'Lavanda suave e mascote', swatch: ['#FFFDF8', '#3C315B', '#AB9FF2'] },
];
function VersionOptions({ onPick }: { onPick?: () => void }) {
  const { version, setVersion } = useApp();
  return (
    <>
      <div className="my-1 h-px bg-line/70" />
      <p className="px-3 pb-1 pt-2 text-xs text-muted">Versão do design</p>
      {VERSIONS.map((v) => (
        <button key={v.value} role="menuitemradio" aria-checked={version === v.value} onClick={() => { setVersion(v.value); onPick?.(); }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
          <span className="flex shrink-0 overflow-hidden rounded-full border border-line" aria-hidden>
            {v.swatch.map((c) => <span key={c} className="h-4 w-2.5" style={{ background: c }} />)}
          </span>
          <span className="flex-1"><span className="block text-ink">{v.label}</span><span className="block text-xs text-muted">{v.hint}</span></span>
          {version === v.value && <Check className="size-4 text-accent" aria-hidden />}
        </button>
      ))}
    </>
  );
}

/** Escolha do tema: Lima (claro) ou Lima escuro. */
export function ThemeToggle() {
  const { theme, setTheme } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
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
      <IconButton label="Escolher tema" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {theme === 'lima' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
      </IconButton>
      {open && (
        <div role="menu" className="anim-rise absolute right-0 top-full z-40 mt-2 w-52 rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          <p className="px-3 pb-1 pt-2 text-xs text-muted">Tema</p>
          {THEMES.map((t) => (
            <button key={t.value} role="menuitemradio" aria-checked={theme === t.value} onClick={() => { setTheme(t.value); setOpen(false); }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-raised">
              <span className="flex shrink-0 overflow-hidden rounded-full border border-line" aria-hidden>
                {t.swatch.map((c) => <span key={c} className="h-4 w-2.5" style={{ background: c }} />)}
              </span>
              <span className="flex-1 text-ink">{t.label}</span>
              {theme === t.value && <Check className="size-4 text-accent" aria-hidden />}
            </button>
          ))}
          <VersionOptions onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

/**
 * Menu do telemóvel em ecrã inteiro: o logótipo e o botão de fechar em cima, o estúdio, as secções em listas
 * grandes e fáceis de tocar, e a conta no fundo. Fecha com o X, com Esc ou ao escolher uma página, e prende
 * o scroll da página por trás enquanto está aberto.
 */
function MobileMenu({ onClose }: { onClose: () => void }) {
  const { isAdmin } = useApp();
  const locked = useLocked();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [onClose]);
  let n = 0;
  return (
    <div role="dialog" aria-modal="true" aria-label="Menu" className="anim-fade fixed inset-0 z-50 flex flex-col bg-bg lg:hidden">
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        <Logo />
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Fechar menu"
          className="flex size-11 items-center justify-center rounded-full bg-raised text-ink transition-transform active:scale-95">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <nav aria-label="Menu" className="flex min-h-0 flex-1 flex-col">
        <div className="px-4 pb-2"><StudioSwitcher onNavigate={onClose} /></div>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 pb-6 pt-3">
          {NAV.map((g) => (
            <div key={g.group}>
              <p className="px-1 pb-2 text-xs font-medium text-muted">{g.group}</p>
              <ul className="space-y-1">
                {g.items.filter((item) => !item.adminOnly || isAdmin).map((item) => (
                  <li key={item.to} className="anim-rise" style={{ animationDelay: `${Math.min(n++, 12) * 18}ms` }}>
                    <NavLink to={item.to} end={item.to === '/'} onClick={onClose}
                      className={({ isActive }) => cx(
                        'flex min-h-12 items-center gap-3.5 rounded-2xl px-4 text-[17px] transition-colors [&>svg]:size-5',
                        isActive ? 'bg-ink text-bg [&>svg]:text-lime dark:[&>svg]:text-bg' : 'text-ink active:bg-raised',
                      )}>
                      {item.icon}
                      {item.label}
                      {locked(item.to) && <LockMark className="size-4" />}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="shrink-0 border-t border-line px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"><UserMenu /></div>
      </nav>
    </div>
  );
}

export function Layout() {
  const { mode, user, can } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const loc = useLocation();
  // Página fora do plano: em vez dela aparece o ecrã de mudar de plano.
  const routeFeature = ROUTE_FEATURE[loc.pathname.replace(/\/$/, '') || '/'];
  const lockedFeature = routeFeature && !can(routeFeature) ? routeFeature : null;
  useEffect(() => setMobileOpen(false), [loc.pathname]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="no-print sticky top-0 hidden h-dvh lg:block">
        <Sidebar />
      </aside>

      {mobileOpen && <MobileMenu onClose={() => setMobileOpen(false)} />}

      <div className="min-w-0">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 bg-bg/80 px-4 backdrop-blur-md sm:px-6 lg:px-10">
          <IconButton label="Abrir menu" className="lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="size-5" /></IconButton>
          <Logo className="lg:hidden" />
          <div className="flex-1" />
          {mode === 'demo' ? (
            <Badge tone="warn" className="py-1">
              <FlaskConical className="size-3.5" aria-hidden /> Modo Demo<span className="hidden sm:inline"> · dados só neste browser</span>
            </Badge>
          ) : (
            <Badge tone="ok" className="hidden py-1 sm:inline-flex">Ligado ao servidor</Badge>
          )}
          {user?.role === 'admin' ? (
            <Badge tone="accent" className="hidden py-1 md:inline-flex"><ShieldCheck className="size-3.5" aria-hidden /> Admin</Badge>
          ) : (
            <Badge className="hidden py-1 md:inline-flex">Equipa</Badge>
          )}
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-none px-4 pb-32 pt-4 sm:px-6 lg:px-10 lg:pb-16 lg:pt-6">
          {lockedFeature ? <LockedPage feature={lockedFeature} /> : <Outlet />}
        </main>
        <BottomNav />
      </div>
    </div>
  );
}
