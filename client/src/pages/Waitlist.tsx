import { useState } from 'react';
import { ClientLink } from '@/components/ClientLink';
import { SummaryCards } from '@/components/SummaryCards';
import { Layers } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarPlus, Hourglass, Pencil, Phone, Plus, Trash2, UserCheck, UserMinus } from 'lucide-react';
import type { DayPart, WaitlistEntry, WaitlistStatus } from '@shared/types';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { WEEKDAYS, weekdayName, plural } from '@/lib/format';
import { cx, Badge, Button, Checkbox, Dot, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, Spinner } from '@/components/ui';
import { useToast } from '@/components/toast';
import type { OpOutput } from '@shared/services';
import { dayPartOf } from '@shared/services';
import { addDays, isoWeekday, todayISO } from '@shared/dates';

const DAY_PARTS: DayPart[] = ['manhã', 'almoço', 'tarde', 'noite'];

function AddModal({ onClose }: { onClose: () => void }) {
  const clients = useOp('clients.list', {});
  const L = useLookups();
  const { run, pending } = useMutation();
  const toast = useToast();
  const [d, setD] = useState({ clientId: '', modalityId: '', weekday: '', dayPart: '', note: '' });
  // Também dá para criar a ficha de uma pessoa nova sem sair deste diálogo.
  const [who, setWho] = useState<'existente' | 'novo'>('existente');
  const [nc, setNc] = useState({ name: '', phone: '', email: '', consentData: false });
  const [error, setError] = useState('');
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Modal open onClose={onClose} title="Adicionar à lista de espera" description="Agrupamos os pedidos pela procura para saberes quando vale a pena abrir uma turma."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={async () => {
        setError('');
        try {
          let clientId = d.clientId;
          if (who === 'novo') {
            if (!nc.name.trim()) { setError('Escreve o nome da pessoa.'); return; }
            if (!d.modalityId) { setError('Escolhe a modalidade.'); return; }
            if (!nc.consentData) { setError('Confirma o consentimento RGPD para criar a ficha.'); return; }
            const created = await run('clients.create', { name: nc.name.trim(), phone: nc.phone.trim(), email: nc.email.trim(), consentData: true });
            clientId = created.id;
            // Se o pedido falhar a seguir, não voltamos a criar a mesma ficha ao tentar outra vez.
            setD((x) => ({ ...x, clientId })); setWho('existente');
          }
          await run('waitlist.create', { clientId, modalityId: d.modalityId, weekday: d.weekday ? Number(d.weekday) : null, dayPart: (d.dayPart || null) as DayPart | null, note: d.note });
          toast(who === 'novo' ? `Ficha de ${nc.name.trim()} criada e pedido adicionado.` : 'Pedido adicionado à lista de espera.'); onClose();
        } catch (e) { setError((e as Error).message); }
      }}>Adicionar</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Segmented label="Cliente" value={who} onChange={(v) => { setWho(v); setError(''); }}
            options={[{ value: 'existente', label: 'Cliente da lista' }, { value: 'novo', label: 'Novo cliente' }]} />
        </div>
        {who === 'existente' ? (
          <div className="sm:col-span-2"><Field label="Cliente *">{(id) => <Select id={id} value={d.clientId} onChange={(e) => set('clientId', e.target.value)}><option value="">Escolhe…</option>{(clients.data ?? []).filter((c) => !c.anonymizedAt).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field></div>
        ) : (
          <>
            <div className="sm:col-span-2"><Field label="Nome *">{(id) => <Input id={id} value={nc.name} onChange={(e) => setNc((x) => ({ ...x, name: e.target.value }))} placeholder="Nome e apelido" autoComplete="off" />}</Field></div>
            <Field label="Telemóvel">{(id) => <Input id={id} type="tel" inputMode="tel" value={nc.phone} onChange={(e) => setNc((x) => ({ ...x, phone: e.target.value }))} placeholder="+351 912 345 678" />}</Field>
            <Field label="Email">{(id) => <Input id={id} type="email" value={nc.email} onChange={(e) => setNc((x) => ({ ...x, email: e.target.value }))} placeholder="nome@exemplo.pt" />}</Field>
            <div className="sm:col-span-2">
              <Checkbox checked={nc.consentData} onChange={(v) => setNc((x) => ({ ...x, consentData: v }))} label="Consentimento RGPD para guardar os dados *"
                description="A pessoa autorizou o estúdio a guardar o nome e os contactos. A ficha fica como experimental; completas o resto depois." />
            </div>
          </>
        )}
        <div className="sm:col-span-2"><Field label="Modalidade *">{(id) => <Select id={id} value={d.modalityId} onChange={(e) => set('modalityId', e.target.value)}><option value="">Escolhe…</option>{L.modalityList.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}</Field></div>
        <Field label="Dia preferido">{(id) => <Select id={id} value={d.weekday} onChange={(e) => set('weekday', e.target.value)}><option value="">Qualquer dia</option>{WEEKDAYS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}</Select>}</Field>
        <Field label="Período">{(id) => <Select id={id} value={d.dayPart} onChange={(e) => set('dayPart', e.target.value)}><option value="">Qualquer hora</option>{DAY_PARTS.map((p) => <option key={p}>{p}</option>)}</Select>}</Field>
        <div className="sm:col-span-2"><Field label="Nota">{(id) => <Input id={id} value={d.note} onChange={(e) => set('note', e.target.value)} placeholder="Ex.: só depois das 18h" />}</Field></div>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

type Group = OpOutput<'waitlist.list'>[number];

const PART_TIME: Record<DayPart, string> = { manhã: '09:00', almoço: '13:00', tarde: '17:30', noite: '19:30' };
const nextWeekday = (today: string, weekday: number) => addDays(today, (weekday - isoWeekday(today) + 7) % 7);

/** Abrir uma turma nova a partir de um grupo da lista de espera: cria a série na agenda e inscreve quem escolheres. */
function OpenClassModal({ group, onClose }: { group: Group; onClose: () => void }) {
  const L = useLookups();
  const nav = useNavigate();
  const { run, pending } = useMutation();
  const toast = useToast();
  const mod = L.modalities.get(group.modalityId);
  const today = todayISO(new Date());
  const teachers = L.teacherList.filter((t) => t.active && t.modalityIds.includes(group.modalityId));
  const teacherOptions = teachers.length ? teachers : L.teacherList.filter((t) => t.active);
  const capacity0 = mod?.capacity ?? 8;
  const [d, setD] = useState({
    weekday: group.weekday ? String(group.weekday) : '',
    startTime: group.dayPart ? PART_TIME[group.dayPart] : '18:00',
    durationMin: String(mod?.durationMin ?? 50),
    capacity: String(capacity0),
    teacherId: teacherOptions[0]?.id ?? '',
    room: 'Sala 1',
    startDate: group.weekday ? nextWeekday(today, group.weekday) : today,
  });
  const [dateTouched, setDateTouched] = useState(false);
  // Quem espera há mais tempo entra primeiro, até encher a turma.
  const [picked, setPicked] = useState<string[]>(() => group.entries.slice(0, capacity0).map((e) => e.clientId));
  const [error, setError] = useState('');
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  const cap = Number(d.capacity) || 0;
  // Os professores podem chegar depois de a janela abrir: sem escolha feita, usa o primeiro que dá esta modalidade.
  const teacherId = d.teacherId || teacherOptions[0]?.id || '';
  const partMismatch = group.dayPart && /^\d{2}:\d{2}$/.test(d.startTime) && dayPartOf(d.startTime) !== group.dayPart;

  return (
    <Modal open wide onClose={onClose} title={`Abrir turma de ${mod?.name ?? 'aula'}`}
      description={`${plural(group.demand, 'pessoa', 'pessoas')} à espera${group.weekday ? ` para ${weekdayName(group.weekday)}` : ''}${group.dayPart ? ` à ${group.dayPart === 'manhã' ? 'manhã' : group.dayPart === 'almoço' ? 'hora de almoço' : group.dayPart}` : ''}. A turma fica na agenda como série semanal.`}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} icon={<CalendarPlus className="size-4" />} onClick={async () => {
        setError('');
        try {
          const s = await run('waitlist.openClass', {
            modalityId: group.modalityId, teacherId, weekday: Number(d.weekday), startTime: d.startTime,
            durationMin: Number(d.durationMin), capacity: cap, room: d.room, startDate: d.startDate, clientIds: picked,
          });
          toast(`Turma criada: ${weekdayName(s.weekday)} às ${s.startTime}, com ${plural(picked.length, 'inscrição', 'inscrições')}.`);
          onClose();
          nav('/agenda');
        } catch (e) { setError((e as Error).message); }
      }}>Criar turma e inscrever</Button></>}>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[1.1fr_1fr]">
        <div className="grid grid-cols-2 gap-4 content-start">
          <Field label="Dia da semana *">{(id) => (
            <Select id={id} value={d.weekday} onChange={(e) => { set('weekday', e.target.value); if (!dateTouched && e.target.value) set('startDate', nextWeekday(today, Number(e.target.value))); }}>
              <option value="">Escolhe…</option>{WEEKDAYS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}
            </Select>
          )}</Field>
          <Field label="Hora *">{(id) => <Input id={id} type="time" value={d.startTime} onChange={(e) => set('startTime', e.target.value)} />}</Field>
          <Field label="Duração (min)">{(id) => <Input id={id} type="number" min={15} step={5} value={d.durationMin} onChange={(e) => set('durationMin', e.target.value)} />}</Field>
          <Field label="Lotação">{(id) => <Input id={id} type="number" min={1} value={d.capacity} onChange={(e) => set('capacity', e.target.value)} />}</Field>
          <div className="col-span-2"><Field label="Professor *" hint={teachers.length ? undefined : 'Ninguém da equipa tem esta modalidade na ficha; mostramos todos.'}>{(id) => (
            <Select id={id} value={teacherId} onChange={(e) => set('teacherId', e.target.value)}>
              <option value="">Escolhe…</option>{teacherOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          )}</Field></div>
          <Field label="Sala">{(id) => <Input id={id} value={d.room} onChange={(e) => set('room', e.target.value)} />}</Field>
          <Field label="Primeira aula">{(id) => <Input id={id} type="date" min={today} value={d.startDate} onChange={(e) => { setDateTouched(true); set('startDate', e.target.value); }} />}</Field>
          {partMismatch && <p className="col-span-2 text-sm text-warn">Estas pessoas pediram {group.dayPart}; às {d.startTime} já é {dayPartOf(d.startTime)}.</p>}
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium text-ink">Inscrever já</p>
            <p className={cx('num text-xs', picked.length > cap ? 'text-danger' : 'text-muted')}>{picked.length} de {cap} lugares</p>
          </div>
          <ul className="max-h-[300px] space-y-1 overflow-y-auto rounded-2xl bg-raised/60 p-1.5">
            {group.entries.map((e) => {
              const on = picked.includes(e.clientId);
              return (
                <li key={e.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-surface">
                    <input type="checkbox" className="size-4 accent-[rgb(var(--ink))]" checked={on}
                      onChange={() => setPicked((p) => on ? p.filter((x) => x !== e.clientId) : [...p, e.clientId])} />
                    <span className="min-w-0 flex-1">
                      <ClientLink id={e.clientId} name={e.clientName} className="block truncate text-sm text-ink" />
                      <span className="block text-xs text-muted">{e.waitingDays === 0 ? 'Desde hoje' : `À espera há ${plural(e.waitingDays, 'dia', 'dias')}`}{e.note && ` · ${e.note}`}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">Os pedidos de quem inscreveres passam a «inscrito» e saem da lista. Quem não escolheres continua à espera.</p>
        </div>
        {error && <p className="text-sm text-danger md:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

/** Editar um pedido: modalidade, dia, período, estado e nota. */
function EditModal({ entry, clientName, onClose }: { entry: WaitlistEntry; clientName: string; onClose: () => void }) {
  const L = useLookups();
  const { run, pending } = useMutation();
  const toast = useToast();
  const [d, setD] = useState({
    modalityId: entry.modalityId, weekday: entry.weekday ? String(entry.weekday) : '', dayPart: entry.dayPart ?? '',
    status: entry.status, note: entry.note,
  });
  const [error, setError] = useState('');
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Modal open onClose={onClose} title="Editar pedido" description={`Lista de espera de ${clientName}.`}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={async () => {
        setError('');
        try {
          await run('waitlist.update', {
            id: entry.id, modalityId: d.modalityId, weekday: d.weekday ? Number(d.weekday) : null,
            dayPart: (d.dayPart || null) as DayPart | null, status: d.status as WaitlistStatus, note: d.note,
          });
          toast('Pedido atualizado.'); onClose();
        } catch (e) { setError((e as Error).message); }
      }}>Guardar</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Modalidade *">{(id) => <Select id={id} value={d.modalityId} onChange={(e) => set('modalityId', e.target.value)}>{L.modalityList.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>}</Field></div>
        <Field label="Dia preferido">{(id) => <Select id={id} value={d.weekday} onChange={(e) => set('weekday', e.target.value)}><option value="">Qualquer dia</option>{WEEKDAYS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}</Select>}</Field>
        <Field label="Período">{(id) => <Select id={id} value={d.dayPart} onChange={(e) => set('dayPart', e.target.value)}><option value="">Qualquer hora</option>{DAY_PARTS.map((p) => <option key={p}>{p}</option>)}</Select>}</Field>
        <div className="sm:col-span-2"><Field label="Estado">{(id) => <Select id={id} value={d.status} onChange={(e) => set('status', e.target.value)}><option value="à espera">À espera</option><option value="contactado">Contactado</option><option value="desistiu">Desistiu (sai da lista)</option></Select>}</Field></div>
        <div className="sm:col-span-2"><Field label="Nota">{(id) => <Input id={id} value={d.note} onChange={(e) => set('note', e.target.value)} placeholder="Ex.: só depois das 18h" />}</Field></div>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function Waitlist() {
  const { isAdmin } = useApp();
  const { data, error, loading, reload } = useOp('waitlist.list');
  const L = useLookups();
  const { run } = useMutation();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ entry: WaitlistEntry; clientName: string } | null>(null);
  const [opening, setOpening] = useState<Group | null>(null);
  const maxDemand = Math.max(1, ...(data ?? []).map((g) => g.demand));
  const act = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); toast(msg); } catch (e) { toast((e as Error).message, 'error'); } };

  return (
    <div>
      <PageHeader title="Lista de espera" description="Pedidos agrupados por modalidade, dia e período."
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Adicionar pedido</Button>} />
      {data && (() => {
        const entries = data.flatMap((g) => g.entries);
        return (
          <SummaryCards items={[
            { label: 'Pessoas à espera', value: entries.filter((e) => e.status === 'à espera').length, icon: <Hourglass />, tone: 'highlight' },
            { label: 'Já contactadas', value: entries.filter((e) => e.status === 'contactado').length, icon: <Phone /> },
            { label: 'Grupos de procura', value: data.length, hint: 'modalidade, dia e período', icon: <Layers /> },
            { label: 'Grupos com vaga livre', value: data.filter((g) => g.openSeats > 0).length, hint: 'podes inscrever já', icon: <UserCheck /> },
          ]} />
        );
      })()}
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : data && data.length ? (
        <div className="space-y-4">
          {data.map((g) => (
            <section key={g.key} className="panel overflow-hidden">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line/60 p-5">
                <div className="min-w-[220px] flex-1">
                  <h2 className="flex items-center gap-2 font-semibold"><Dot color={L.modColor(g.modalityId)} />{L.modName(g.modalityId)}</h2>
                  <p className="mt-0.5 text-sm text-muted first-letter:uppercase">{g.weekday ? weekdayName(g.weekday) : 'qualquer dia'} · {g.dayPart ?? 'qualquer hora'}</p>
                  {g.unplaced > 0 && !g.readyToOpen && (
                    <p className="mt-0.5 text-xs text-muted">{plural(g.unplaced, 'pessoa', 'pessoas')} sem lugar · faltam {g.minToOpen - g.unplaced} para abrir turma (mínimo {g.minToOpen})</p>
                  )}
                </div>
                <div className="w-full max-w-[220px]">
                  <div className="flex justify-between text-xs text-muted"><span>Procura</span><span className="num">{plural(g.demand, 'pessoa', 'pessoas')}</span></div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised"><div className="progress-fill h-full rounded-full bg-accent" style={{ width: `${(g.demand / maxDemand) * 100}%` }} /></div>
                </div>
                {g.openSeats > 0 ? <Badge tone="ok">{plural(g.openSeats, 'vaga livre', 'vagas livres')}</Badge>
                  : g.matchingSeries.length ? <Badge tone="warn">Turmas completas</Badge> : <Badge>Sem turma neste horário</Badge>}
                {g.readyToOpen && (isAdmin
                  ? <Button size="sm" variant="primary" icon={<CalendarPlus className="size-3.5" />} onClick={() => setOpening(g)}>Criar turma</Button>
                  : <Badge tone="accent">Já dá para abrir turma</Badge>)}
              </div>
              <ul className="divide-y divide-line/50">
                {g.entries.map((e) => {
                  const free = g.matchingSeries.find((s) => s.free > 0);
                  return (
                    <li key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      <div className="min-w-[180px] flex-1">
                        <Link to={`/clientes/${e.clientId}`} className="text-sm font-medium hover:underline">{e.clientName}</Link>
                        <p className="text-xs text-muted"><span className="num">{e.waitingDays === 0 ? 'Desde hoje' : `À espera há ${plural(e.waitingDays, 'dia', 'dias')}`}</span>{e.note && ` · ${e.note}`}</p>
                      </div>
                      <Badge tone={e.status === 'contactado' ? 'accent' : 'neutral'}>{e.status}</Badge>
                      <div className="flex gap-1">
                        {free && <Button size="sm" variant="primary" icon={<UserCheck className="size-3.5" />} onClick={() => act(() => run('agenda.enroll', { seriesId: free.id, clientId: e.clientId }), `Inscrito/a: ${weekdayName(free.weekday)} às ${free.startTime}.`)}>Inscrever</Button>}
                        <IconButton label={`Editar pedido de ${e.clientName}`} onClick={() => setEditing({ entry: e, clientName: e.clientName })}><Pencil className="size-4" /></IconButton>
                        {e.status === 'à espera' && <IconButton label="Marcar como contactado" onClick={() => act(() => run('waitlist.update', { id: e.id, status: 'contactado' }), 'Marcado como contactado.')}><Phone className="size-4" /></IconButton>}
                        <IconButton label="Desistiu" onClick={() => act(() => run('waitlist.update', { id: e.id, status: 'desistiu' }), 'Pedido fechado.')}><UserMinus className="size-4" /></IconButton>
                        <IconButton label="Remover pedido" onClick={() => act(() => run('waitlist.remove', { id: e.id }), 'Pedido removido.')}><Trash2 className="size-4" /></IconButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : <div className="panel"><Empty icon={<Hourglass className="size-5" />} title="Ninguém à espera">Quando uma turma enche, adiciona aqui os pedidos para veres onde há procura.</Empty></div>}
      {adding && <AddModal onClose={() => setAdding(false)} />}
      {opening && <OpenClassModal group={opening} onClose={() => setOpening(null)} />}
      {editing && <EditModal entry={editing.entry} clientName={editing.clientName} onClose={() => setEditing(null)} />}
    </div>
  );
}
