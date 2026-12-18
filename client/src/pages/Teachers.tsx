import { useState } from 'react';
import { SummaryCards } from '@/components/SummaryCards';
import { CalendarCheck2, CalendarPlus, ClipboardList, Download, Repeat2, TrendingUp, Wallet } from 'lucide-react';
import { ChevronLeft, ChevronRight, Lock, Pencil, Plus, UserRound } from 'lucide-react';
import type { PayType, Teacher } from '@shared/types';
import { addDays, monthBounds, todayISO } from '@shared/dates';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { eur, monthLabel } from '@/lib/format';
import { CalendarLinkModal } from '@/components/CalendarLinkModal';
import { exportTable, hoursLabel, TeacherMonthModal } from '@/components/TeacherMonthModal';
import { STATIC } from '@/lib/env';
import { Avatar, Badge, Button, Checkbox, Dot, Empty, ErrorBox, Field, IconButton, Input, Modal, PageHeader, Segmented, Spinner, Textarea } from '@/components/ui';
import { useToast } from '@/components/toast';

export const shiftMonth = (month: string, delta: number) => {
  const { from, to } = monthBounds(month);
  return (delta < 0 ? addDays(from, -1) : addDays(to, 1)).slice(0, 7);
};

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
      <IconButton label="Mês anterior" className="size-8" onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></IconButton>
      <span className="min-w-[130px] text-center text-sm font-medium first-letter:uppercase">{monthLabel(month)}</span>
      <IconButton label="Mês seguinte" className="size-8" onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight className="size-4" /></IconButton>
    </div>
  );
}

function TeacherForm({ teacher, onClose }: { teacher?: Teacher; onClose: () => void }) {
  const L = useLookups();
  const { run, pending } = useMutation();
  const toast = useToast();
  const [d, setD] = useState({
    name: teacher?.name ?? '', email: teacher?.email ?? '', phone: teacher?.phone ?? '', bio: teacher?.bio ?? '',
    color: teacher?.color ?? '#6980FD', payType: teacher?.payType ?? ('per_session' as PayType),
    fixedMonthly: String(teacher?.fixedMonthly ?? 0), perSessionRate: String(teacher?.perSessionRate ?? 20),
    modalityIds: teacher?.modalityIds ?? [], active: teacher?.active ?? true,
  });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  async function save() {
    setError('');
    const payload = { ...d, fixedMonthly: Number(d.fixedMonthly.replace(',', '.')), perSessionRate: Number(d.perSessionRate.replace(',', '.')) };
    try {
      if (teacher) await run('teachers.update', { id: teacher.id, ...payload });
      else await run('teachers.create', payload);
      toast('Professor guardado.');
      onClose();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Modal open onClose={onClose} title={teacher ? `Editar ${teacher.name}` : 'Novo professor'} wide
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={save}>Guardar</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Nome *">{(id) => <Input id={id} value={d.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <Field label="Cor na agenda">{(id) => <Input id={id} type="color" className="h-10 p-1" value={d.color} onChange={(e) => set('color', e.target.value)} />}</Field>
        <Field label="Email">{(id) => <Input id={id} type="email" value={d.email} onChange={(e) => set('email', e.target.value)} />}</Field>
        <Field label="Telemóvel">{(id) => <Input id={id} value={d.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
        <div className="sm:col-span-2"><Field label="Biografia curta">{(id) => <Textarea id={id} value={d.bio} onChange={(e) => set('bio', e.target.value)} />}</Field></div>
        <div className="sm:col-span-2">
          <p className="label">Remuneração</p>
          <Segmented label="Tipo de remuneração" value={d.payType} onChange={(v) => set('payType', v)} options={[{ value: 'per_session', label: 'Por sessão' }, { value: 'fixed', label: 'Fixa mensal' }]} />
        </div>
        {d.payType === 'fixed' ? (
          <Field label="Valor mensal (€)" hint="Pago por inteiro, independentemente do número de aulas.">{(id) => <Input id={id} inputMode="decimal" value={d.fixedMonthly} onChange={(e) => set('fixedMonthly', e.target.value)} />}</Field>
        ) : (
          <Field label="Valor por sessão (€)" hint="Multiplicado pelas aulas efetivamente dadas no mês.">{(id) => <Input id={id} inputMode="decimal" value={d.perSessionRate} onChange={(e) => set('perSessionRate', e.target.value)} />}</Field>
        )}
        <div className="sm:col-span-2">
          <p className="label">Modalidades que ensina</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {L.modalityList.map((m) => (
              <Checkbox key={m.id} label={m.name} checked={d.modalityIds.includes(m.id)}
                onChange={(v) => set('modalityIds', v ? [...d.modalityIds, m.id] : d.modalityIds.filter((x) => x !== m.id))} />
            ))}
          </div>
        </div>
        <div className="sm:col-span-2"><Checkbox label="Ativo" description="Professores inativos não aparecem para novas séries." checked={d.active} onChange={(v) => set('active', v)} /></div>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

export function Teachers() {
  const { isAdmin, can } = useApp();
  const [month, setMonth] = useState(() => todayISO().slice(0, 7));
  const { data, error, loading, reload } = useOp('teachers.list', { month });
  const L = useLookups();
  const [editing, setEditing] = useState<Teacher | 'new' | null>(null);
  const [calendar, setCalendar] = useState<Teacher | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const toast = useToast();
  const exportMonth = () => data && exportTable(`welly-professores-${month}.csv`, [
    ['Professor', 'Remuneração', 'Aulas dadas', 'Aulas previstas', 'Canceladas', 'Horas dadas', 'Substituições cobertas', 'Aulas entregues', ...(isAdmin ? ['A pagar até hoje (€)', 'Previsão do mês (€)'] : [])],
    ...data.filter((t) => t.active || t.payroll.sessionsPlanned > 0).map((t) => [
      t.name, t.payType === 'fixed' ? 'Fixa mensal' : 'Por sessão', t.payroll.sessionsDone, t.payroll.sessionsPlanned, t.payroll.cancelled,
      hoursLabel(t.payroll.minutesDone), t.payroll.covered, t.payroll.handedOver, ...(isAdmin ? [t.payroll.amountDue, t.payroll.amountProjected] : []),
    ]),
  ], toast, 'Mês dos professores');
  const totalDue = (data ?? []).reduce((n, t) => n + t.payroll.amountDue, 0);
  const totalProjected = (data ?? []).reduce((n, t) => n + t.payroll.amountProjected, 0);
  const sessions = (data ?? []).reduce((n, t) => n + t.payroll.sessionsDone, 0);

  return (
    <div>
      <PageHeader title="Professores" description="Quem dá as aulas e quanto recebe."
        actions={<><MonthPicker month={month} onChange={setMonth} /><Button icon={<Download className="size-4" />} onClick={exportMonth} disabled={!data?.length}>{STATIC ? 'Copiar para Excel' : 'Exportar mês'}</Button>{isAdmin && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Novo professor</Button>}</>} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : (
        <>
          <SummaryCards items={isAdmin ? [
            { label: 'Professores ativos', value: (data ?? []).filter((t) => t.active).length, icon: <UserRound />, tone: 'highlight' },
            { label: 'Sessões dadas no mês', value: sessions, icon: <CalendarCheck2 /> },
            { label: 'A pagar até hoje', value: eur(totalDue), icon: <Wallet /> },
            { label: 'Previsão para o mês', value: eur(totalProjected), hint: 'se todas as aulas previstas acontecerem', icon: <TrendingUp /> },
          ] : [
            { label: 'Professores ativos', value: (data ?? []).filter((t) => t.active).length, icon: <UserRound />, tone: 'highlight' },
            { label: 'Sessões dadas no mês', value: sessions, icon: <CalendarCheck2 /> },
            { label: 'Remuneração', value: '—', hint: 'visível só para administradores', icon: <Lock /> },
          ]} />
          <div className="panel overflow-x-auto">
            {data && data.length ? (
              <table className="w-full min-w-[900px] text-sm">
                <thead><tr className="whitespace-nowrap border-b border-line/70 text-left text-xs text-muted">
                  <th className="px-4 py-3 font-medium">Professor</th>
                  <th className="px-4 py-3 font-medium">Modalidades</th>
                  <th className="px-4 py-3 font-medium">Remuneração</th>
                  <th className="px-4 py-3 text-right font-medium">Dadas / previstas</th>
                  <th className="px-4 py-3 text-right font-medium">A pagar</th>
                  <th className="px-4 py-3 text-right font-medium">Previsão</th>
                  <th className="w-12 px-2 py-3"><span className="sr-only">Ações</span></th>
                </tr></thead>
                <tbody className="divide-y divide-line/50">
                  {data.map((t) => (
                    <tr key={t.id} className={t.active ? '' : 'opacity-60'}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={t.name} color={t.color} size="sm" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 font-medium">
                              <button type="button" className="rounded text-left hover:underline hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setDetail(t.id)}>{t.name}</button>
                              {!t.active && <Badge>Inativo</Badge>}
                            </p>
                            <p className="max-w-[220px] truncate text-xs text-muted">{t.bio}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex max-w-[280px] flex-wrap gap-x-3 gap-y-1">
                          {t.modalityIds.map((m) => <span key={m} className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted"><Dot color={L.modColor(m)} />{L.modName(m)}</span>)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="whitespace-nowrap">{t.payType === 'fixed' ? 'Fixa mensal' : 'Por sessão'}</p>
                        {!t.payHidden && <p className="num whitespace-nowrap text-xs text-muted">{t.payType === 'fixed' ? `${eur(t.fixedMonthly)} / mês` : `${eur(t.perSessionRate)} / aula`}</p>}
                      </td>
                      <td className="num whitespace-nowrap px-4 py-3 text-right">
                        {t.payroll.sessionsDone} / {t.payroll.sessionsPlanned}
                        <span className="block text-xs text-muted">{[hoursLabel(t.payroll.minutesDone), t.payroll.cancelled > 0 && `${t.payroll.cancelled} cancelada${t.payroll.cancelled > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</span>
                        {(t.payroll.covered > 0 || t.payroll.handedOver > 0) && (
                          <button type="button" onClick={() => setDetail(t.id)} className="ml-auto mt-0.5 flex items-center gap-1 text-xs text-muted hover:text-ink hover:underline">
                            <Repeat2 className="size-3" aria-hidden />{[t.payroll.covered && `${t.payroll.covered} coberta${t.payroll.covered > 1 ? 's' : ''}`, t.payroll.handedOver && `${t.payroll.handedOver} entregue${t.payroll.handedOver > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}
                          </button>
                        )}
                      </td>
                      <td className="num whitespace-nowrap px-4 py-3 text-right font-medium">{t.payHidden ? <Lock className="ml-auto size-4 text-muted" aria-label="Protegido" /> : eur(t.payroll.amountDue)}</td>
                      <td className="num whitespace-nowrap px-4 py-3 text-right text-muted">{t.payHidden ? '—' : eur(t.payroll.amountProjected)}</td>
                      <td className="px-2 py-3"><div className="flex justify-end gap-1">
                        <IconButton label={`Mês de ${t.name}, aula a aula`} onClick={() => setDetail(t.id)}><ClipboardList className="size-4" /></IconButton>
                        {can('calendario') && <IconButton label={`Calendário de ${t.name} no telemóvel`} onClick={() => setCalendar(t)}><CalendarPlus className="size-4" /></IconButton>}
                        {isAdmin && <IconButton label={`Editar ${t.name}`} onClick={() => setEditing(t)}><Pencil className="size-4" /></IconButton>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty icon={<UserRound className="size-5" />} title="Sem professores">Adiciona quem dá aulas para poderes criar séries na agenda.</Empty>}
          </div>
        </>
      )}
      {detail && <TeacherMonthModal teacherId={detail} month={month} onClose={() => setDetail(null)} />}
      {calendar && <CalendarLinkModal teacher={calendar} onClose={() => setCalendar(null)} />}
      {editing && <TeacherForm teacher={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
