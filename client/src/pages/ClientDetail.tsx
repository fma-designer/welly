import { todayISO } from '@shared/dates';
import { discountText } from '@/components/DiscountFields';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, Download, HeartPulse, Lock, Pencil, Plus, ShieldCheck, ShieldOff, Trash2, UserX, X } from 'lucide-react';
import type { AttendanceStatus, ContactChannel } from '@shared/types';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateFull, dateShort, eur, relative, weekdayName } from '@/lib/format';
import { Avatar, Badge, Button, ErrorBox, Modal, Spinner, cx } from '@/components/ui';
import { ClientForm, STATUS_LABEL } from '@/components/ClientForm';
import { useToast } from '@/components/toast';
import { STATUS_TONE } from './Clients';
import { STATIC } from '@/lib/env';
import { PackMeter } from '@/components/Pack';
import { BookingLinkModal } from '@/components/BookingLinkModal';
import { CHANNEL_ICON, ContactModal } from '@/components/ContactModal';
import { CHANNEL_NAME, REASON_LABEL } from '@/lib/followup';

const ATT_TONE: Record<AttendanceStatus, 'ok' | 'danger' | 'neutral'> = { presente: 'ok', falta: 'danger', justificada: 'neutral' };

function Section({ title, children, action, className }: { title: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={cx('panel p-5', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="num text-right text-ink">{value || '—'}</dd>
    </div>
  );
}

export function ClientDetail() {
  const { id = '' } = useParams();
  const { isAdmin, can } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useOp('clients.get', { id });
  const { run } = useMutation();
  const [editing, setEditing] = useState(false);
  const [confirmAnon, setConfirmAnon] = useState(false);
  const [exported, setExported] = useState<string | null>(null);
  const [contacting, setContacting] = useState<ContactChannel | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Spinner />;
  if (!data) return null;
  const { client: c } = data;
  const anonymized = !!c.anonymizedAt;

  async function exportData() {
    try {
      const out = await run('clients.export', { id });
      if (STATIC) { setExported(JSON.stringify(out, null, 2)); return; }
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `welly-dados-${c.name.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Exportação RGPD descarregada.');
    } catch (e) { toast((e as Error).message, 'error'); }
  }

  return (
    <div className="space-y-6">
      <Link to="/clientes" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Clientes</Link>

      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={c.name} size="lg" tone="ink" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
            <span>{c.plan}</span>{c.discountType && <><span>·</span><span className="num">{c.discountType === 'price' ? 'mensalidade especial de ' : 'desconto '}{discountText(c.discountType, c.discountValue, c.discountReason).replace(/^−/, '')}{c.discountUntil ? ` até ${dateShort(c.discountUntil)}` : ''}</span></>}·<span>cliente desde {dateShort(c.joinedAt)}</span>
            {c.leavingOn && <Badge tone="warn" className="num">{c.leavingOn >= todayISO() ? 'Sai' : 'Saiu'} a {dateShort(c.leavingOn)}{c.leavingReason ? ` · ${c.leavingReason}` : ''}</Badge>}
            {c.tags.map((t) => <Badge key={t}>{t}</Badge>)}
          </div>
        </div>
        {!anonymized && (
          <div className="flex flex-wrap gap-2">
            {can('acompanhamento') && <div className="flex items-center gap-1.5" role="group" aria-label="Contactar">
              {(['whatsapp', 'sms', 'email'] as const).map((ch) => {
                const Icon = CHANNEL_ICON[ch];
                const ok = ch === 'email' ? !!c.email : !!c.phone;
                return (
                  <button key={ch} disabled={!ok} onClick={() => setContacting(ch)} aria-label={`Enviar ${CHANNEL_NAME[ch]}`} title={ok ? CHANNEL_NAME[ch] : `Sem ${ch === 'email' ? 'email' : 'telemóvel'} na ficha`}
                    className="grid size-11 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-accent hover:text-accent-ink disabled:pointer-events-none disabled:opacity-35">
                    <Icon className="size-[18px]" aria-hidden />
                  </button>
                );
              })}
            </div>}
            {c.status !== 'inativo' && can('portal') && <Button icon={<CalendarClock className="size-4" />} onClick={() => setLinkOpen(true)}>Link de marcações</Button>}
            <Button icon={<Download className="size-4" />} onClick={exportData}>Exportar dados</Button>
            {isAdmin && <Button variant="danger" icon={<UserX className="size-4" />} onClick={() => setConfirmAnon(true)}>Anonimizar</Button>}
            <Button variant="primary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>Editar ficha</Button>
          </div>
        )}
      </div>

      {anonymized && <p className="rounded-2xl bg-raised p-4 text-sm text-muted">Ficha anonimizada a {dateFull(c.anonymizedAt!)} a pedido do titular. Os registos de faturação mantêm-se por obrigação legal.</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          {c.pack && <Section title="Pack de aulas"><PackMeter pack={c.pack} /></Section>}
          <Section title="Dados pessoais">
            <dl className="divide-y divide-line/50">
              <Row label="Email" value={c.email} />
              <Row label="Telemóvel" value={c.phone} />
              <Row label="NIF" value={c.nif} />
              <Row label="Nascimento" value={c.birthDate ? dateFull(c.birthDate) : ''} />
              <Row label="Morada" value={c.address} />
              <Row label="Emergência" value={c.emergencyContact} />
            </dl>
            {c.notes && <p className="mt-3 rounded-xl bg-raised/70 p-3 text-sm leading-relaxed">{c.notes}</p>}
          </Section>

          <Section title={<><HeartPulse className="size-4 text-danger" aria-hidden />Notas de saúde</>} action={<Badge tone={isAdmin ? 'accent' : 'neutral'}>{isAdmin ? 'Só admin' : 'Protegido'}</Badge>}>
            {c.healthLocked ? (
              <div className="flex items-start gap-3 rounded-xl bg-raised p-3 text-sm text-muted">
                <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>Estas notas estão protegidas. Pede a um administrador se precisares de adaptar a aula.</p>
              </div>
            ) : !c.consentHealth ? (
              <p className="text-sm text-muted">Sem consentimento para dados de saúde. Não podes guardar notas clínicas desta pessoa.</p>
            ) : c.healthNotes ? (
              <p className="text-sm leading-relaxed">{c.healthNotes}</p>
            ) : (
              <p className="text-sm text-muted">Sem notas de saúde registadas.</p>
            )}
          </Section>

          <Section title="Consentimentos RGPD">
            <ul className="space-y-2 text-sm">
              {[
                ['Dados pessoais', c.consentData],
                ['Dados de saúde', c.consentHealth],
                ['Marketing', c.consentMarketing],
              ].map(([label, ok]) => (
                <li key={String(label)} className="flex items-center justify-between">
                  <span>{label}</span>
                  {ok ? <Badge tone="ok"><ShieldCheck className="size-3" aria-hidden />Dado</Badge> : <Badge><ShieldOff className="size-3" aria-hidden />Não dado</Badge>}
                </li>
              ))}
            </ul>
            {c.consentAt && <p className="mt-3 text-xs text-muted">Última alteração a {dateFull(c.consentAt)}.</p>}
          </Section>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Section title="Séries semanais" action={!anonymized && <Link to={`/vagas?cliente=${c.id}`} className="inline-flex h-8 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium text-ink hover:bg-raised"><Plus className="size-3.5" aria-hidden />Inscrever numa turma</Link>}>
            {data.enrolments.length ? (
              <ul className="divide-y divide-line/50">
                {data.enrolments.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="flex-1"><span className="font-medium">{e.modality}</span> <span className="text-muted">· {weekdayName(e.weekday)} às {e.startTime}</span>{e.startsOn && <Badge tone="accent" className="num ml-2">começa a {dateShort(e.startsOn)}</Badge>}</span>
                    <button className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-danger" aria-label={`Remover inscrição em ${e.modality}`}
                      onClick={async () => { await run('agenda.unenroll', { seriesId: e.id, clientId: c.id }); toast('Inscrição removida.'); }}>
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Sem inscrições fixas. Pode vir a aulas avulsas ou ficar na lista de espera.</p>}
            {data.waitlist.filter((w) => w.status === 'à espera' || w.status === 'contactado').length > 0 && (
              <p className="mt-3 text-sm text-muted">Também está na <Link className="text-accent underline" to="/lista-de-espera">lista de espera</Link>.</p>
            )}
          </Section>

          {can('acompanhamento') && <Section title="Acompanhamento" action={!anonymized && <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setContacting('telefone')}>Registar contacto</Button>}>
            {(() => {
              const next = data.contacts[0]?.nextDate;
              return next ? <p className="mb-3 rounded-xl bg-raised/70 px-3 py-2 text-sm">Próximo acompanhamento: <span className="font-medium">{dateFull(next)}</span></p> : null;
            })()}
            {data.contacts.length ? (
              <ul className="max-h-[320px] space-y-3 overflow-y-auto pr-1">
                {data.contacts.map((x) => {
                  const Icon = CHANNEL_ICON[x.channel];
                  return (
                    <li key={x.id} className="flex gap-3 text-sm">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-raised text-ink"><Icon className="size-4" aria-hidden /></span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{CHANNEL_NAME[x.channel]} <span className="font-normal text-muted">· {REASON_LABEL[x.reason]}</span></p>
                        {x.body && <p className="mt-0.5 line-clamp-2 text-muted">«{x.body}»</p>}
                        {x.note && <p className="mt-0.5">{x.note}</p>}
                        <p className="mt-0.5 text-xs text-muted">{x.staffName} · {relative(x.createdAt)}{x.nextDate ? ` · voltar a falar a ${dateShort(x.nextDate)}` : ''}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">Ainda sem contactos registados. Usa os botões de WhatsApp, SMS ou email no topo da ficha.</p>}
          </Section>}

          <div className={can('faturacao') ? 'grid grid-cols-1 gap-6 md:grid-cols-2' : 'grid grid-cols-1 gap-6'}>
            <Section title="Presenças recentes" action={<span className="num text-xs text-muted">{c.visits} visitas</span>}>
              {data.history.length ? (
                <ul className="max-h-[320px] divide-y divide-line/50 overflow-y-auto pr-1">
                  {data.history.map((h) => (
                    <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="num w-14 shrink-0 text-muted">{dateShort(h.date)}</span>
                      <span className="flex-1 truncate">{h.modality}</span>
                      <Badge tone={ATT_TONE[h.status]}>{h.status}</Badge>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Ainda sem presenças registadas.</p>}
            </Section>

            {can('faturacao') && <Section title="Faturação">
              {data.invoices.length ? (
                <ul className="divide-y divide-line/50">
                  {data.invoices.slice(0, 8).map((i) => (
                    <li key={i.id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="num w-28 shrink-0 text-muted">{i.number}</span>
                      <span className="num flex-1 text-right">{eur(i.total)}</span>
                      <Badge tone={i.status === 'pago' ? 'ok' : i.status === 'anulado' ? 'neutral' : 'warn'}>{i.status}</Badge>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Sem faturas emitidas.</p>}
            </Section>}
          </div>

          {data.tasks.length > 0 && can('tarefas') && (
            <Section title="Tarefas abertas">
              <ul className="space-y-2 text-sm">
                {data.tasks.map((t) => <li key={t.id} className="flex items-center gap-2"><Badge tone={t.priority === 'alta' ? 'danger' : 'neutral'}>{t.priority}</Badge>{t.title}</li>)}
              </ul>
            </Section>
          )}
        </div>
      </div>

      {exported !== null && (
        <Modal open wide onClose={() => setExported(null)} title="Exportação RGPD" description="Dados de acesso e portabilidade (art. 15.º e 20.º). Copia e guarda num ficheiro .json."
          footer={<><Button onClick={() => setExported(null)}>Fechar</Button><Button variant="primary" icon={<Download className="size-4" />} onClick={async (e) => {
            const area = (e.currentTarget.closest('[role=dialog]')?.querySelector('textarea')) as HTMLTextAreaElement | null;
            try { await navigator.clipboard.writeText(exported); toast('Dados copiados.'); } catch { area?.select(); toast('Seleciona e copia o texto (Cmd+C).'); }
          }}>Copiar JSON</Button></>}>
          <textarea readOnly value={exported} aria-label="Dados exportados" className="field num h-80 font-mono text-xs" />
        </Modal>
      )}
      {editing && <ClientForm open client={c} onClose={() => setEditing(false)} />}
      {linkOpen && <BookingLinkModal client={c} onClose={() => setLinkOpen(false)} />}
      {contacting && (
        <ContactModal client={c} channel={contacting} openTasks={data.tasks.filter((t) => t.source !== 'manual').length} onClose={() => setContacting(null)} />
      )}
      <Modal open={confirmAnon} onClose={() => setConfirmAnon(false)} title="Anonimizar esta ficha?"
        description="Direito ao apagamento (art. 17.º RGPD). Não pode ser desfeito."
        footer={<><Button onClick={() => setConfirmAnon(false)}>Cancelar</Button><Button variant="danger" icon={<Trash2 className="size-4" />} onClick={async () => {
          try { await run('clients.anonymize', { id: c.id }); toast('Ficha anonimizada.'); setConfirmAnon(false); nav('/clientes'); } catch (e) { toast((e as Error).message, 'error'); }
        }}>Anonimizar definitivamente</Button></>}>
        <p className="text-sm leading-relaxed text-muted">Vamos apagar nome, contactos, morada, notas e dados de saúde de {c.name}, e remover as inscrições e pedidos na lista de espera. As faturas e recibos ficam guardados, sem dados pessoais visíveis, porque a lei obriga a mantê-los.</p>
      </Modal>
    </div>
  );
}
