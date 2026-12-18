import { useMemo, useState } from 'react';
import { Mail, MessageCircle, MessageSquareText, Phone, Store, ShieldAlert } from 'lucide-react';
import type { ContactChannel, FollowUpReason } from '@shared/types';
import { addDays, todayISO } from '@shared/dates';
import { useMutation, useOp } from '@/lib/hooks';
import { CHANNELS, TEMPLATES, WRITES, contactLink, fillTemplate, openLink } from '@/lib/followup';
import { Button, Checkbox, Field, Input, Modal, Select, Textarea, cx } from './ui';
import { useToast } from './toast';

export const CHANNEL_ICON: Record<ContactChannel, typeof Mail> = {
  whatsapp: MessageCircle, sms: MessageSquareText, email: Mail, telefone: Phone, presencial: Store,
};

export interface ContactTarget {
  id: string;
  name: string;
  email: string;
  phone: string;
  consentMarketing: boolean;
}

const NEXT_OPTIONS = [
  { label: 'Sem data', days: null },
  { label: 'Daqui a 3 dias', days: 3 },
  { label: 'Daqui a 1 semana', days: 7 },
  { label: 'Daqui a 2 semanas', days: 14 },
] as const;

/**
 * Contactar um cliente: escolhe o canal, parte de um modelo, ajusta o texto e abre a app certa
 * (WhatsApp, SMS ou email) com a mensagem pronta. O contacto fica registado no histórico.
 */
export function ContactModal({ client, channel: initialChannel = 'whatsapp', reasons = [], openTasks = 0, onClose }: {
  client: ContactTarget;
  channel?: ContactChannel;
  reasons?: Array<{ key: FollowUpReason; detail: string }>;
  openTasks?: number;
  onClose: () => void;
}) {
  const studio = useOp('studio.get');
  const studioName = studio.data?.studio.name ?? 'estúdio';
  const { run, pending } = useMutation();
  const toast = useToast();
  const first = reasons[0];
  const [channel, setChannel] = useState<ContactChannel>(initialChannel);
  const [templateKey, setTemplateKey] = useState<string>(first?.key ?? 'outro');
  const template = TEMPLATES.find((t) => t.key === templateKey) ?? TEMPLATES[TEMPLATES.length - 1];
  const vars = useMemo(() => ({
    nome: client.name.split(' ')[0],
    estudio: studioName,
    detalhe: reasons.find((r) => r.key === (templateKey === 'pack' ? 'pack' : 'pagamento'))?.detail,
  }), [client.name, studioName, reasons, templateKey]);
  const [edited, setEdited] = useState<{ subject?: string; body?: string }>({});
  const subject = edited.subject ?? fillTemplate(template.subject, vars);
  const body = edited.body ?? fillTemplate(template.body, vars);
  const [note, setNote] = useState('');
  const [nextDays, setNextDays] = useState<number | null>(first ? 7 : null);
  const [customNext, setCustomNext] = useState('');
  const [closeTasks, setCloseTasks] = useState(openTasks > 0);
  const [error, setError] = useState('');

  const today = todayISO(new Date());
  const nextDate = customNext || (nextDays === null ? null : addDays(today, nextDays));
  const writes = WRITES.has(channel);
  const missing = (channel === 'email' && !client.email) || (channel !== 'email' && channel !== 'presencial' && !client.phone);
  const action = CHANNELS.find((c) => c.value === channel)!.action;
  // Modelos por ordem: os motivos deste cliente primeiro.
  const ordered = [...TEMPLATES].sort((a, b) => Number(reasons.some((r) => r.key === b.key)) - Number(reasons.some((r) => r.key === a.key)));

  async function submit(open = true) {
    setError('');
    if (writes && !body.trim()) { setError('Escreve a mensagem antes de enviar.'); return; }
    const href = contactLink(channel, client, { subject, body });
    // Abre a app primeiro, ainda dentro do clique, para o browser não bloquear.
    if (href && open) openLink(href);
    try {
      await run('followup.log', {
        clientId: client.id, channel, reason: (templateKey as FollowUpReason | 'outro'),
        subject: channel === 'email' ? subject : '', body: writes ? body : '', note, nextDate, closeTasks,
      });
      toast(writes && open ? 'Mensagem preparada e contacto registado.' : 'Contacto registado.');
      onClose();
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <Modal open onClose={onClose} wide title={`Contactar ${client.name}`}
      description={writes ? 'Abrimos a app do teu dispositivo com a mensagem pronta a enviar. O contacto fica no histórico do cliente.' : 'Regista a conversa para a equipa saber o que ficou combinado.'}
      footer={<><Button onClick={onClose}>Cancelar</Button>{channel === 'telefone' && <Button loading={pending} disabled={missing} onClick={() => submit(false)}>Já liguei, só registar</Button>}<Button variant="primary" loading={pending} disabled={missing} onClick={() => submit()}>{action}</Button></>}>
      <div className="space-y-5">
        <div role="radiogroup" aria-label="Canal" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {CHANNELS.map((c) => {
            const Icon = CHANNEL_ICON[c.value];
            const on = channel === c.value;
            return (
              <button key={c.value} role="radio" aria-checked={on} onClick={() => setChannel(c.value)}
                className={cx('flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[13px] font-medium transition-colors',
                  on ? 'border-transparent bg-accent text-accent-ink' : 'border-line bg-surface text-muted hover:text-ink')}>
                <Icon className="size-5" aria-hidden />{c.label}
              </button>
            );
          })}
        </div>

        <p className="text-sm text-muted">
          {channel === 'email' ? <>Para <span className="text-ink">{client.email || 'sem email na ficha'}</span></>
            : channel === 'presencial' ? 'Conversa ao balcão ou depois da aula.'
            : <>Para <span className="num text-ink">{client.phone || 'sem telemóvel na ficha'}</span></>}
        </p>

        {writes && (
          <>
            <Field label="Modelo">{(id) => (
              <Select id={id} value={templateKey} onChange={(e) => { setTemplateKey(e.target.value); setEdited({}); }}>
                {ordered.map((t) => <option key={t.key} value={t.key}>{t.label}{reasons.some((r) => r.key === t.key) ? ' · sugerido' : ''}</option>)}
              </Select>
            )}</Field>
            {channel === 'email' && <Field label="Assunto">{(id) => <Input id={id} value={subject} onChange={(e) => setEdited((x) => ({ ...x, subject: e.target.value }))} />}</Field>}
            <Field label="Mensagem" hint={channel === 'sms' ? `${body.length} caracteres${body.length > 160 ? ' · vai em mais de uma SMS' : ''}` : undefined}>{(id) => (
              <Textarea id={id} rows={5} value={body} onChange={(e) => setEdited((x) => ({ ...x, body: e.target.value }))} />
            )}</Field>
            {!client.consentMarketing && (
              <p className="flex items-start gap-2 rounded-2xl bg-raised p-3 text-sm text-muted">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-ink" aria-hidden />
                Sem consentimento de marketing: usa este contacto só para assuntos do serviço (aulas, faltas, pagamentos), não para promoções.
              </p>
            )}
          </>
        )}

        <Field label={writes ? 'Nota interna (opcional)' : 'O que ficou combinado'}>{(id) => (
          <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} placeholder={writes ? 'Ex.: pediu para ligar depois das 18h' : 'Ex.: volta na próxima semana, prefere a turma de quinta'} />
        )}</Field>

        <div>
          <p className="mb-2 text-sm font-medium text-ink">Próximo acompanhamento</p>
          <div className="flex flex-wrap items-center gap-2">
            {NEXT_OPTIONS.map((o) => {
              const on = !customNext && nextDays === o.days;
              return (
                <button key={o.label} onClick={() => { setCustomNext(''); setNextDays(o.days); }} aria-pressed={on}
                  className={cx('rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors', on ? 'border-transparent bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink')}>
                  {o.label}
                </button>
              );
            })}
            <Input type="date" aria-label="Escolher outra data" min={today} value={customNext} onChange={(e) => setCustomNext(e.target.value)} className="h-9 w-auto" />
          </div>
        </div>

        {openTasks > 0 && (
          <Checkbox checked={closeTasks} onChange={setCloseTasks} label="Marcar as tarefas de acompanhamento como feitas"
            description={`${client.name.split(' ')[0]} tem ${openTasks === 1 ? '1 tarefa aberta' : `${openTasks} tarefas abertas`} criadas pelas automações (faltas ou pós-visita).`} />
        )}

        {missing && <p className="text-sm text-danger" role="alert">{channel === 'email' ? 'Este cliente não tem email na ficha.' : 'Este cliente não tem telemóvel na ficha.'} Atualiza a ficha ou escolhe outro canal.</p>}
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}
