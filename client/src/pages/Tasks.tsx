import { useState } from 'react';
import { TextWithClients } from '@/components/ClientLink';
import { SummaryCards } from '@/components/SummaryCards';
import { AlertTriangle, CheckCircle2, Loader } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, ListTodo, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { Task, TaskPriority, TaskStatus } from '@shared/types';
import { todayISO } from '@shared/dates';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateShort } from '@/lib/format';
import { Avatar, Badge, Button, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, Spinner, Textarea, cx } from '@/components/ui';
import { useToast } from '@/components/toast';
import { useConfirm } from '@/components/confirm';

const COLUMNS: Array<{ status: TaskStatus; label: string }> = [
  { status: 'por fazer', label: 'Por fazer' }, { status: 'em curso', label: 'Em curso' }, { status: 'feito', label: 'Feito' },
];
const PRIORITY_TONE: Record<TaskPriority, 'danger' | 'neutral' | 'accent'> = { alta: 'danger', normal: 'neutral', baixa: 'neutral' };

function TaskForm({ task, onClose }: { task?: Task; onClose: () => void }) {
  const staff = useOp('staff.list');
  const clients = useOp('clients.list', {});
  const { user } = useApp();
  const { run, pending } = useMutation();
  const toast = useToast();
  const [d, setD] = useState({ title: task?.title ?? '', description: task?.description ?? '', priority: task?.priority ?? ('normal' as TaskPriority), assigneeId: task?.assigneeId ?? user?.id ?? '', clientId: task?.clientId ?? '', dueDate: task?.dueDate ?? '' });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  return (
    <Modal open onClose={onClose} title={task ? 'Editar tarefa' : 'Nova tarefa'}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={async () => {
        setError('');
        const payload = { ...d, clientId: d.clientId || null, dueDate: d.dueDate || null, assigneeId: d.assigneeId || null };
        try { if (task) await run('tasks.update', { id: task.id, ...payload }); else await run('tasks.create', payload); toast('Tarefa guardada.'); onClose(); } catch (e) { setError((e as Error).message); }
      }}>Guardar</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Título *">{(id) => <Input id={id} value={d.title} onChange={(e) => set('title', e.target.value)} />}</Field></div>
        <div className="sm:col-span-2"><Field label="Descrição">{(id) => <Textarea id={id} value={d.description} onChange={(e) => set('description', e.target.value)} />}</Field></div>
        <Field label="Responsável">{(id) => <Select id={id} value={d.assigneeId} onChange={(e) => set('assigneeId', e.target.value)}><option value="">Sem responsável</option>{(staff.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
        <Field label="Prazo">{(id) => <Input id={id} type="date" value={d.dueDate} onChange={(e) => set('dueDate', e.target.value)} />}</Field>
        <Field label="Prioridade">{(id) => <Select id={id} value={d.priority} onChange={(e) => set('priority', e.target.value as TaskPriority)}><option value="alta">Alta</option><option value="normal">Normal</option><option value="baixa">Baixa</option></Select>}</Field>
        <Field label="Cliente (opcional)">{(id) => <Select id={id} value={d.clientId} onChange={(e) => set('clientId', e.target.value)}><option value="">Nenhum</option>{(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function Tasks() {
  const { user } = useApp();
  const [filter, setFilter] = useState<'todas' | 'minhas' | 'automacoes'>('todas');
  const { data, error, loading, reload } = useOp('tasks.list', {});
  const staff = useOp('staff.list');
  const staffById = new Map((staff.data ?? []).map((s) => [s.id, s]));
  const { run } = useMutation();
  const toast = useToast();
  const ask = useConfirm();
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const today = todayISO();
  const tasks = (data ?? []).filter((t) => filter === 'todas' || (filter === 'minhas' ? t.assigneeId === user?.id : t.source !== 'manual'));
  const move = async (t: Task, status: TaskStatus) => { try { await run('tasks.update', { id: t.id, status }); if (status === 'feito') toast('Tarefa concluída.'); } catch (e) { toast((e as Error).message, 'error'); } };

  return (
    <div>
      <PageHeader title="Tarefas" description="O que a equipa tem em mãos esta semana."
        actions={<><Segmented label="Filtro" value={filter} onChange={setFilter} options={[{ value: 'todas', label: 'Todas' }, { value: 'minhas', label: 'Minhas' }, { value: 'automacoes', label: 'Automações' }]} /><Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Nova tarefa</Button></>} />
      {data && (() => {
        const late = data.filter((t) => t.status !== 'feito' && t.dueDate && t.dueDate < today).length;
        return (
          <SummaryCards items={[
            { label: 'Por fazer', value: data.filter((t) => t.status === 'por fazer').length, icon: <ListTodo />, tone: 'highlight' },
            { label: 'Em curso', value: data.filter((t) => t.status === 'em curso').length, icon: <Loader /> },
            { label: 'Feitas', value: data.filter((t) => t.status === 'feito').length, icon: <CheckCircle2 /> },
            { label: 'Em atraso', value: late, hint: 'prazo já passou', icon: <AlertTriangle />, tone: late ? 'alert' : undefined },
          ]} />
        );
      })()}
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {COLUMNS.map((col, ci) => {
            const list = tasks.filter((t) => t.status === col.status);
            return (
              <section key={col.status} aria-label={col.label} className="rounded-2xl border border-line/60 bg-surface/50 p-3">
                <h2 className="flex items-center justify-between px-1.5 pb-3 pt-1 text-sm font-semibold">{col.label}<span className="num text-xs font-normal text-muted">{list.length}</span></h2>
                <ul className="space-y-2.5">
                  {list.map((t) => {
                    const assignee = t.assigneeId ? staffById.get(t.assigneeId) : undefined;
                    const overdue = t.dueDate && t.dueDate < today && t.status !== 'feito';
                    return (
                      <li key={t.id} className="group rounded-xl border border-line/70 bg-surface p-3.5 shadow-soft">
                        <div className="flex items-start gap-2">
                          {t.source !== 'manual' && <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" aria-label="Criada por automação" />}
                          <p className={cx('flex-1 text-sm font-medium leading-snug', t.status === 'feito' && 'text-muted line-through')}>{t.clientId && t.clientName ? <TextWithClients text={t.title} clients={[{ id: t.clientId, name: t.clientName }]} /> : t.title}</p>
                        </div>
                        {t.description && t.status !== 'feito' && <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-muted">{t.description}</p>}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          {t.priority !== 'normal' && <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>}
                          {t.source === 'follow-up' && <Badge tone="accent">Follow-up</Badge>}
                          {t.source === 'faltas' && <Badge tone="warn">3 faltas</Badge>}
                          {t.dueDate && <Badge tone={overdue ? 'danger' : 'neutral'}><span className="num">{dateShort(t.dueDate)}</span></Badge>}
                          {t.clientName && t.clientId && <Link to={`/clientes/${t.clientId}`} className="truncate text-xs text-accent hover:underline">{t.clientName}</Link>}
                        </div>
                        <div className="mt-3 flex items-center gap-1 border-t border-line/50 pt-2.5">
                          {assignee ? <Avatar name={assignee.name} color={assignee.color} size="sm" /> : <span className="text-xs text-muted">Sem responsável</span>}
                          <div className="flex-1" />
                          {ci > 0 && <IconButton label="Mover para trás" className="size-8" onClick={() => move(t, COLUMNS[ci - 1].status)}><ArrowLeft className="size-4" /></IconButton>}
                          <IconButton label="Editar tarefa" className="size-8" onClick={() => setEditing(t)}><Pencil className="size-4" /></IconButton>
                          <IconButton label="Apagar tarefa" className="size-8" onClick={async () => { if ((await ask({ title: 'Apagar esta tarefa?', message: t.title, confirmLabel: 'Apagar', danger: true })).ok) { await run('tasks.remove', { id: t.id }); toast('Tarefa apagada.'); } }}><Trash2 className="size-4" /></IconButton>
                          {ci < COLUMNS.length - 1 && (ci === 1
                            ? <IconButton label="Marcar como feita" className="size-8 text-ok" onClick={() => move(t, 'feito')}><Check className="size-4" /></IconButton>
                            : <IconButton label="Começar" className="size-8" onClick={() => move(t, COLUMNS[ci + 1].status)}><ArrowRight className="size-4" /></IconButton>)}
                        </div>
                      </li>
                    );
                  })}
                  {!list.length && <li><Empty icon={<ListTodo className="size-5" />} title={col.status === 'feito' ? 'Nada concluído ainda' : 'Vazio'} /></li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {editing && <TaskForm task={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
