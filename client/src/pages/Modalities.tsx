import { useState } from 'react';
import { SummaryCards } from '@/components/SummaryCards';
import { Armchair, CalendarDays, Hourglass } from 'lucide-react';
import { Pencil, Plus, Shapes, Trash2 } from 'lucide-react';
import type { Modality } from '@shared/types';
import { useApp } from '@/lib/app';
import { Photo, modalityPhoto } from '@/components/Luz';
import { useMutation, useOp } from '@/lib/hooks';
import { eur, pct } from '@/lib/format';
import { Badge, Button, Dot, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import { useToast } from '@/components/toast';
import { useConfirm } from '@/components/confirm';

const LEVELS: Modality['level'][] = ['Todos os níveis', 'Iniciação', 'Intermédio', 'Avançado'];

function ModalityForm({ m, onClose }: { m?: Modality; onClose: () => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const [d, setD] = useState({ name: m?.name ?? '', description: m?.description ?? '', color: m?.color ?? '#6980FD', durationMin: String(m?.durationMin ?? 50), capacity: String(m?.capacity ?? 8), dropInPrice: String(m?.dropInPrice ?? 15), level: m?.level ?? LEVELS[0], waitlistMin: String(m?.waitlistMin ?? 3) });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  async function save() {
    setError('');
    const payload = { ...d, durationMin: Number(d.durationMin), capacity: Number(d.capacity), dropInPrice: Number(d.dropInPrice.replace(',', '.')), waitlistMin: Number(d.waitlistMin) };
    try {
      if (m) await run('modalities.update', { id: m.id, ...payload }); else await run('modalities.create', payload);
      toast('Modalidade guardada.'); onClose();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Modal open onClose={onClose} title={m ? `Editar ${m.name}` : 'Nova modalidade'}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={save}>Guardar</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Nome *">{(id) => <Input id={id} value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field></div>
        <div className="sm:col-span-2"><Field label="Descrição">{(id) => <Textarea id={id} value={d.description} onChange={(e) => set('description', e.target.value)} />}</Field></div>
        <Field label="Duração (min)">{(id) => <Input id={id} type="number" min={15} step={5} value={d.durationMin} onChange={(e) => set('durationMin', e.target.value)} />}</Field>
        <Field label="Lotação por aula">{(id) => <Input id={id} type="number" min={1} value={d.capacity} onChange={(e) => set('capacity', e.target.value)} />}</Field>
        <Field label="Aula avulsa (€)">{(id) => <Input id={id} inputMode="decimal" value={d.dropInPrice} onChange={(e) => set('dropInPrice', e.target.value)} />}</Field>
        <Field label="Nível">{(id) => <Select id={id} value={d.level} onChange={(e) => set('level', e.target.value as Modality['level'])}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</Select>}</Field>
        <Field label="Mínimo para abrir turma" hint="Pessoas na lista de espera, sem lugar, a partir das quais o Welly sugere uma turma nova.">{(id) => <Input id={id} type="number" min={1} max={30} value={d.waitlistMin} onChange={(e) => set('waitlistMin', e.target.value)} />}</Field>
        <Field label="Cor">{(id) => <Input id={id} type="color" className="h-10 p-1" value={d.color} onChange={(e) => set('color', e.target.value)} />}</Field>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function Modalities() {
  const { isAdmin, version } = useApp();
  const { data, error, loading, reload } = useOp('modalities.list');
  const { run } = useMutation();
  const toast = useToast();
  const ask = useConfirm();
  const [editing, setEditing] = useState<Modality | 'new' | null>(null);
  return (
    <div>
      <PageHeader title="Modalidades" description="O que o estúdio oferece, com lotação e preço."
        actions={isAdmin && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Nova modalidade</Button>} />
      {data && (() => {
        const withClasses = data.filter((m) => m.weeklySessions > 0);
        const avg = withClasses.length ? withClasses.reduce((n, m) => n + m.occupancy, 0) / withClasses.length : 0;
        return (
          <SummaryCards items={[
            { label: 'Modalidades', value: data.length, icon: <Shapes />, tone: 'highlight' },
            { label: 'Aulas por semana', value: data.reduce((n, m) => n + m.weeklySessions, 0), icon: <CalendarDays /> },
            { label: 'Ocupação média', value: `${Math.round(avg * 100)} %`, hint: 'das turmas ativas', icon: <Armchair /> },
            { label: 'Pessoas à espera', value: data.reduce((n, m) => n + m.waiting, 0), icon: <Hourglass /> },
          ]} />
        );
      })()}
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : data && data.length ? (
        <ul className="panel divide-y divide-line/50">
          {data.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <div className="flex min-w-[240px] flex-1 items-start gap-3">
                {version === 'luz'
                  ? <Photo k={modalityPhoto(m.name)} decorative className="size-16 shrink-0 rounded-2xl" />
                  : <span className="mt-1.5"><Dot color={m.color} /></span>}
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">{m.name}<Badge>{m.level}</Badge></p>
                  <p className="mt-0.5 max-w-prose text-sm text-muted">{m.description}</p>
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-x-6 gap-y-1 text-sm sm:grid-cols-7 sm:gap-x-8">
                <div><dt className="text-xs text-muted">Duração</dt><dd className="num">{m.durationMin} min</dd></div>
                <div><dt className="text-xs text-muted">Lotação</dt><dd className="num">{m.capacity}</dd></div>
                <div><dt className="text-xs text-muted">Avulsa</dt><dd className="num">{eur(m.dropInPrice)}</dd></div>
                <div><dt className="text-xs text-muted">Por semana</dt><dd className="num">{m.weeklySessions} aulas</dd></div>
                <div><dt className="text-xs text-muted">Ocupação</dt><dd className={m.occupancy >= 0.95 ? 'num text-warn' : 'num'}>{pct(m.occupancy)}</dd></div>
                <div><dt className="text-xs text-muted">Em espera</dt><dd className="num">{m.waiting}</dd></div>
                <div><dt className="text-xs text-muted">Abrir turma</dt><dd className="num">a partir de {m.waitlistMin ?? 3}</dd></div>
              </dl>
              {isAdmin && (
                <div className="flex gap-1">
                  <IconButton label={`Editar ${m.name}`} onClick={() => setEditing(m)}><Pencil className="size-4" /></IconButton>
                  <IconButton label={`Apagar ${m.name}`} onClick={async () => {
                    if (!(await ask({ title: `Apagar ${m.name}?`, confirmLabel: 'Apagar', danger: true })).ok) return;
                    try { await run('modalities.remove', { id: m.id }); toast('Modalidade apagada.'); } catch (e) { toast((e as Error).message, 'error'); }
                  }}><Trash2 className="size-4" /></IconButton>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : <div className="panel"><Empty icon={<Shapes className="size-5" />} title="Sem modalidades">Cria a primeira, por exemplo Pilates Reformer.</Empty></div>}
      {editing && <ModalityForm m={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
