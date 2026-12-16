import { useState } from 'react';
import { SummaryCards } from '@/components/SummaryCards';
import { Building2, UserRound } from 'lucide-react';
import { Copy, KeyRound, Pencil, ShieldCheck, UserMinus, UserPlus, UsersRound } from 'lucide-react';
import type { Role } from '@shared/types';
import type { OpOutput } from '@shared/services';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { Avatar, Badge, Button, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Segmented, Spinner } from '@/components/ui';
import { useToast } from '@/components/toast';
import { useConfirm } from '@/components/confirm';

type Member = OpOutput<'team.list'>[number];
const ROLE_OPTIONS: Array<{ value: Role; label: string }> = [{ value: 'member', label: 'Equipa' }, { value: 'admin', label: 'Admin' }];
const first = (n: string) => n.split(' ')[0];

function AddModal({ studioName, onClose, onPassword }: { studioName: string; onClose: () => void; onPassword: (p: { name: string; email: string; password: string }) => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const [d, setD] = useState({ email: '', name: '', title: '', role: 'member' as Role });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Modal open onClose={onClose} title="Adicionar pessoa à equipa" description={`Dá acesso a ${studioName}. O papel escolhido vale só para este estúdio.`}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} icon={<UserPlus className="size-4" />} onClick={async () => {
        setError('');
        try {
          const out = await run('team.add', d);
          onClose();
          if (out.linked) toast(`${first(out.member.name)} já tinha conta noutro estúdio e passou a ter acesso a este.`);
          else if (out.tempPassword) onPassword({ name: out.member.name, email: out.member.email, password: out.tempPassword });
          else toast(`${first(out.member.name)} entrou na equipa. Na demo, o perfil aparece logo na lista de entrada.`);
        } catch (e) { setError((e as Error).message); }
      }}>Adicionar</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Email *" hint="Se este email já tiver conta noutro estúdio, ligamos essa conta em vez de criar outra.">{(id) => <Input id={id} type="email" autoComplete="off" value={d.email} onChange={(e) => set('email', e.target.value)} placeholder="nome@estudio.pt" />}</Field></div>
        <Field label="Nome">{(id) => <Input id={id} value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <Field label="Função">{(id) => <Input id={id} value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Receção, Professora" />}</Field>
        <div className="sm:col-span-2">
          <p className="label">Papel neste estúdio</p>
          <Segmented label="Papel neste estúdio" value={d.role} onChange={(v) => set('role', v)} options={ROLE_OPTIONS} />
          <p className="mt-1.5 text-xs text-muted">{d.role === 'admin' ? 'Vê notas de saúde e remunerações, gere a equipa, a ficha do estúdio e anula faturas.' : 'Agenda, presenças, clientes, lista de espera, faturação do dia a dia, tarefas e chat.'}</p>
        </div>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function PasswordModal({ info, onClose }: { info: { name: string; email: string; password: string }; onClose: () => void }) {
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title={`${first(info.name)} já pode entrar`} description="Partilha estes dados por um canal seguro. Na primeira entrada vai ter de escolher uma palavra-passe nova. Não voltamos a mostrar esta."
      footer={<Button variant="primary" onClick={onClose}>Feito</Button>}>
      <dl className="space-y-3 rounded-2xl border border-line bg-raised/40 p-4 text-sm">
        <div className="flex justify-between gap-4"><dt className="text-muted">Email</dt><dd className="truncate">{info.email}</dd></div>
        <div className="flex items-center justify-between gap-4">
          <dt className="flex items-center gap-1.5 text-muted"><KeyRound className="size-4" aria-hidden />Palavra-passe temporária</dt>
          <dd className="flex items-center gap-1">
            <code className="num rounded-lg bg-surface px-2 py-1 text-ink">{info.password}</code>
            <IconButton label="Copiar palavra-passe" onClick={async () => {
              try { await navigator.clipboard.writeText(info.password); toast('Palavra-passe copiada.'); } catch { toast('Não foi possível copiar. Seleciona o texto.', 'error'); }
            }}><Copy className="size-4" /></IconButton>
          </dd>
        </div>
      </dl>
    </Modal>
  );
}

function TitleModal({ member, onClose }: { member: Member; onClose: () => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const [title, setTitle] = useState(member.title);
  const [error, setError] = useState('');
  return (
    <Modal open onClose={onClose} title={`Função de ${first(member.name)}`} description="Aparece na equipa e no menu da pessoa, só neste estúdio."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={async () => {
        try { await run('team.update', { id: member.id, title }); toast('Função atualizada.'); onClose(); } catch (e) { setError((e as Error).message); }
      }}>Guardar</Button></>}>
      <Field label="Função" error={error}>{(id) => <Input id={id} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />}</Field>
    </Modal>
  );
}

export function Team() {
  const { isAdmin, replaceUser, mode } = useApp();
  const toast = useToast();
  const ask = useConfirm();
  const { run } = useMutation();
  const { data, error, loading, reload } = useOp('team.list');
  const studio = useOp('studio.get');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [password, setPassword] = useState<{ name: string; email: string; password: string } | null>(null);
  const studioName = studio.data?.studio.name ?? 'este estúdio';
  const admins = (data ?? []).filter((m) => m.role === 'admin').length;

  async function changeRole(m: Member, role: Role) {
    if (role === m.role) return;
    if (m.you && role !== 'admin') {
      const ok = (await ask({ title: 'Deixar de ser admin?', message: `Perdes o acesso de administração em ${studioName}. Só outro administrador o pode devolver.`, confirmLabel: 'Deixar de ser admin', danger: true })).ok;
      if (!ok) return;
    }
    try {
      await run('team.update', { id: m.id, role });
      if (m.you) replaceUser(await run('team.me', {}));
      toast(`${m.you ? 'Passaste a' : `${first(m.name)} é agora`} ${role === 'admin' ? 'admin' : 'equipa'} em ${studioName}.`);
    }
    catch (e) { toast((e as Error).message, 'error'); }
  }

  async function resetPassword(m: Member) {
    const ok = (await ask({
      title: `Repor a palavra-passe de ${first(m.name)}?`,
      message: 'Geramos uma palavra-passe temporária nova e terminamos as sessões abertas desta pessoa. Na próxima entrada terá de escolher uma nova.',
      confirmLabel: 'Repor palavra-passe',
    })).ok;
    if (!ok) return;
    try { const out = await run('team.resetPassword', { id: m.id }); setPassword({ name: out.name, email: out.email, password: out.tempPassword }); }
    catch (e) { toast((e as Error).message, 'error'); }
  }

  async function remove(m: Member) {
    const ok = (await ask({
      title: `Retirar ${first(m.name)} da equipa?`,
      message: m.otherStudios > 0 ? `Deixa de ter acesso a ${studioName}. Mantém o acesso aos outros estúdios.` : `Deixa de ter acesso a ${studioName} e, como não pertence a mais nenhum estúdio, deixa de conseguir entrar.`,
      confirmLabel: 'Retirar acesso', danger: true,
    })).ok;
    if (!ok) return;
    try { await run('team.remove', { id: m.id }); toast(`${first(m.name)} deixou de ter acesso a ${studioName}.`); }
    catch (e) { toast((e as Error).message, 'error'); }
  }

  return (
    <div>
      <PageHeader title="Equipa" description={`Quem tem acesso a ${studioName} e o que pode fazer. O papel vale só para este estúdio: a mesma pessoa pode ser admin num e equipa noutro.`}
        actions={isAdmin && <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>Adicionar pessoa</Button>} />

      {data && (
        <SummaryCards items={[
          { label: 'Pessoas na equipa', value: data.length, icon: <UsersRound />, tone: 'highlight' },
          { label: 'Administradores', value: data.filter((m) => m.role === 'admin').length, icon: <ShieldCheck /> },
          { label: 'Equipa', value: data.filter((m) => m.role !== 'admin').length, icon: <UserRound /> },
          { label: 'Também noutros estúdios', value: data.filter((m) => m.otherStudios > 0).length, icon: <Building2 /> },
        ]} />
      )}
      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="panel p-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-ink"><ShieldCheck className="size-4 text-accent" aria-hidden />Admin</p>
          <p className="mt-1 text-muted">Tudo o que a equipa faz, mais notas de saúde, remunerações, ficha do estúdio, gestão da equipa, anulação de faturas e edição de turmas.</p>
        </div>
        <div className="panel p-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-ink"><UsersRound className="size-4 text-muted" aria-hidden />Equipa</p>
          <p className="mt-1 text-muted">Agenda, presenças, vagas, clientes (sem notas de saúde), lista de espera, faturação do dia a dia, tarefas e chat.</p>
        </div>
      </div>

      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : data && data.length ? (
        <ul className="panel divide-y divide-line/50">
          {data.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
              <Avatar name={m.name} color={m.color} />
              <div className="min-w-[180px] flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                  {m.name}{m.you && <Badge tone="accent">Tu</Badge>}
                </p>
                <p className="truncate text-xs text-muted">{m.title} · {m.email}</p>
                {m.otherStudios > 0 && <p className="mt-0.5 text-xs text-muted">Também tem acesso a {m.otherStudios === 1 ? 'outro estúdio' : `${m.otherStudios} outros estúdios`}</p>}
              </div>
              {isAdmin ? (
                <div className="flex items-center gap-1">
                  <Segmented label={`Papel de ${m.name}`} value={m.role} onChange={(v) => changeRole(m, v)} options={ROLE_OPTIONS} />
                  <IconButton label={`Editar função de ${m.name}`} onClick={() => setEditing(m)}><Pencil className="size-4" /></IconButton>
                  {mode === 'server' && !m.you && <IconButton label={`Repor palavra-passe de ${m.name}`} onClick={() => resetPassword(m)}><KeyRound className="size-4" /></IconButton>}
                  <IconButton label={`Retirar ${m.name} da equipa`} disabled={m.you || (m.role === 'admin' && admins <= 1)}
                    className="hover:text-danger disabled:pointer-events-none disabled:opacity-40" onClick={() => remove(m)}>
                    <UserMinus className="size-4" />
                  </IconButton>
                </div>
              ) : (
                m.role === 'admin' ? <Badge tone="accent"><ShieldCheck className="size-3" aria-hidden />Admin</Badge> : <Badge>Equipa</Badge>
              )}
            </li>
          ))}
        </ul>
      ) : <div className="panel"><Empty icon={<UsersRound className="size-5" />} title="Ainda sem equipa">Adiciona as pessoas que trabalham neste estúdio.</Empty></div>}

      {isAdmin && admins === 1 && data && data.length > 0 && (
        <p className="mt-3 text-xs text-muted">Há só um administrador neste estúdio. Para o retirares ou mudares de papel, dá primeiro esse papel a outra pessoa.</p>
      )}

      {adding && <AddModal studioName={studioName} onClose={() => setAdding(false)} onPassword={setPassword} />}
      {password && <PasswordModal info={password} onClose={() => setPassword(null)} />}
      {editing && <TitleModal member={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
