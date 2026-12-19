import { useMemo, useState } from 'react';
import { ClientLink } from '@/components/ClientLink';
import { Check, Copy, Info, Lock, Mail, Megaphone, Plus, Send, Trash2, Users } from 'lucide-react';
import type { Campaign, CampaignKind, ClientStatus } from '@shared/types';
import { personalize, type OpOutput } from '@shared/services';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateShort, plural, time } from '@/lib/format';
import { Badge, Button, Empty, ErrorBox, Field, Input, Modal, PageHeader, Segmented, Spinner, Textarea, cx } from '@/components/ui';
import { SummaryCards } from '@/components/SummaryCards';
import { useToast } from '@/components/toast';
import { useConfirm } from '@/components/confirm';

/*
 * Campanhas de email: a mesma mensagem para vários clientes de uma vez. Promoções e novidades só vão para quem
 * deu consentimento de marketing (RGPD); avisos do estúdio (horários, fecho) vão para todos os do grupo com email.
 * Com SMTP no servidor, o Welly envia um email personalizado a cada cliente. Sem SMTP (e no Modo Demo), a campanha
 * fica preparada e a equipa envia-a pelo email do estúdio, com os clientes em Bcc.
 */

const KIND_LABEL: Record<CampaignKind, string> = { marketing: 'Promoção ou novidade', aviso: 'Aviso do estúdio' };
const GROUPS: Array<{ value: ClientStatus; label: string }> = [
  { value: 'ativo', label: 'Ativos' }, { value: 'experimental', label: 'Experimentais' }, { value: 'pausado', label: 'Pausados' }, { value: 'inativo', label: 'Inativos' },
];
const STATUS_TONE: Record<Campaign['status'], { label: string; tone: 'ok' | 'warn' | 'danger' | 'neutral' }> = {
  enviada: { label: 'Enviada', tone: 'ok' }, preparada: { label: 'Por enviar', tone: 'warn' }, 'a enviar': { label: 'A enviar…', tone: 'neutral' }, falhou: { label: 'Falhou', tone: 'danger' },
};
const TEMPLATES: Array<{ label: string; kind: CampaignKind; subject: string; body: string }> = [
  { label: 'Promoção do mês', kind: 'marketing', subject: 'Este mês, a tua mensalidade tem desconto',
    body: 'Olá {nome},\n\nDurante este mês, quem trouxer uma amiga para uma aula experimental ganha 10 % de desconto na próxima mensalidade.\n\nFala connosco na receção ou responde a este email.\n\nAté já!' },
  { label: 'Nova turma', kind: 'marketing', subject: 'Abrimos uma turma nova',
    body: 'Olá {nome},\n\nA pedido de muitos de vocês, abrimos uma turma nova de Reformer. Os lugares são limitados.\n\nResponde a este email para reservares o teu.\n\nAté já!' },
  { label: 'Horário especial', kind: 'aviso', subject: 'Horário especial de festas',
    body: 'Olá {nome},\n\nNas próximas semanas o estúdio tem um horário especial:\n\n· 24 e 31 de dezembro: aulas só da parte da manhã\n· 25 de dezembro e 1 de janeiro: fechado\n\nBoas festas!' },
  { label: 'Sentimos a tua falta', kind: 'marketing', subject: 'Sentimos a tua falta no estúdio',
    body: 'Olá {nome},\n\nHá algum tempo que não te vemos por cá. Se quiseres voltar, a primeira aula de regresso é por nossa conta.\n\nUm abraço!' },
];

function Composer({ canSend, onClose, onCreated }: { canSend: boolean; onClose: () => void; onCreated: (c: Campaign) => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const confirm = useConfirm();
  const [kind, setKind] = useState<CampaignKind>('marketing');
  const [statuses, setStatuses] = useState<ClientStatus[]>(['ativo', 'experimental']);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('Olá {nome},\n\n');
  const [error, setError] = useState('');
  const audience = useOp('campaigns.audience', { kind, statuses }, { enabled: statuses.length > 0 });
  const a = statuses.length ? audience.data : undefined;
  const sampleName = a?.sample[0] ?? 'Ana Silva';
  const toggle = (v: ClientStatus) => setStatuses((xs) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]));

  async function send() {
    setError('');
    if (!a?.count) { setError(kind === 'marketing' ? 'Ninguém neste grupo aceitou receber novidades.' : 'Ninguém neste grupo tem email.'); return; }
    const ok = await confirm({
      title: canSend ? `Enviar a ${plural(a.count, 'cliente', 'clientes')}?` : `Preparar o envio para ${plural(a.count, 'cliente', 'clientes')}?`,
      message: canSend ? `«${subject.trim() || 'Sem assunto'}» sai já, um email para cada cliente. Depois de enviado não dá para desfazer.` : 'A seguir mostramos os endereços e o texto para enviares pelo email do estúdio.',
      confirmLabel: canSend ? 'Enviar agora' : 'Preparar',
    });
    if (!ok.ok) return;
    try {
      const c = await run('campaigns.send', { kind, statuses, subject, body });
      toast(canSend ? 'Campanha a ser enviada.' : 'Campanha preparada.');
      onCreated(c);
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <Modal open wide onClose={onClose} title="Nova campanha" description="Uma mensagem para vários clientes de uma vez. Usa {nome} para o primeiro nome de cada um."
      footer={<>
        <span className="mr-auto self-center text-sm text-muted">{a ? <>Vai para <span className="num font-medium text-ink">{plural(a.count, 'cliente', 'clientes')}</span></> : statuses.length ? 'A contar…' : 'Escolhe pelo menos um grupo'}</span>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="primary" loading={pending} disabled={!a?.count} icon={<Send className="size-4" />} onClick={send}>{canSend ? 'Enviar' : 'Preparar envio'}</Button>
      </>}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_minmax(0,0.9fr)]">
        <div className="space-y-4">
          <div>
            <p className="label">Tipo de mensagem</p>
            <Segmented label="Tipo de mensagem" value={kind} onChange={setKind} options={[{ value: 'marketing', label: 'Promoção ou novidade' }, { value: 'aviso', label: 'Aviso do estúdio' }]} />
            <p className="mt-2 text-xs leading-relaxed text-muted">{kind === 'marketing'
              ? 'Só vai para quem aceitou receber comunicações de marketing (RGPD). O email leva uma linha para deixar de receber.'
              : 'Para informação de serviço: horários, fecho, mudanças de sala. Vai para todos os clientes do grupo com email. Não uses para promoções.'}</p>
          </div>
          <div>
            <p className="label">Para quem</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Grupos de clientes">
              {GROUPS.map((g) => {
                const on = statuses.includes(g.value);
                return (
                  <button key={g.value} type="button" aria-pressed={on} onClick={() => toggle(g.value)}
                    className={cx('inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors', on ? 'border-ink bg-ink text-surface' : 'border-line text-muted hover:text-ink')}>
                    {on && <Check className="size-3.5" aria-hidden />}{g.label}
                  </button>
                );
              })}
            </div>
            {a && (
              <p className="mt-2 text-xs text-muted">
                {a.total} no grupo{a.noConsent > 0 && ` · ${a.noConsent} sem consentimento de marketing`}{a.noEmail > 0 && ` · ${a.noEmail} sem email`}
              </p>
            )}
          </div>
          <div>
            <p className="label">Começar de um modelo</p>
            <div className="flex flex-wrap gap-2">
              {TEMPLATES.map((t) => (
                <button key={t.label} type="button" onClick={() => { setKind(t.kind); setSubject(t.subject); setBody(t.body); }}
                  className="rounded-full border border-line px-3 py-1 text-xs text-muted transition-colors hover:border-accent/60 hover:text-ink">{t.label}</button>
              ))}
            </div>
          </div>
          <Field label="Assunto *">{(id) => <Input id={id} value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} placeholder="Ex.: Nova turma de Reformer ao sábado" />}</Field>
          <Field label="Mensagem *" hint="{nome} é trocado pelo primeiro nome de cada cliente.">{(id) => <Textarea id={id} rows={9} value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} />}</Field>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        </div>

        <div className="lg:sticky lg:top-0 lg:self-start">
          <p className="label">Pré-visualização</p>
          <div className="rounded-2xl border border-line bg-raised/50 p-4 text-sm">
            <dl className="space-y-1 border-b border-line pb-3 text-xs">
              <div className="flex gap-2"><dt className="w-14 shrink-0 text-muted">Para</dt><dd className="truncate text-ink">{sampleName}{a && a.count > 1 && <span className="text-muted"> e mais {a.count - 1}</span>}</dd></div>
              <div className="flex gap-2"><dt className="w-14 shrink-0 text-muted">Assunto</dt><dd className="font-medium text-ink">{subject.trim() || <span className="text-muted">Sem assunto</span>}</dd></div>
            </dl>
            <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-ink">{personalize(body, sampleName)}</p>
            {a?.footer && <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-muted">{a.footer.trim()}</p>}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** Endereços em grupos: alguns programas de email não abrem links mailto muito longos. */
const BATCH = 40;

function CampaignDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error } = useOp('campaigns.get', { id });
  const { run, pending } = useMutation();
  const toast = useToast();
  const confirm = useConfirm();
  const c = data?.campaign;
  const emails = useMemo(() => (data?.recipients ?? []).map((r) => r.email), [data]);
  const batches = useMemo(() => Array.from({ length: Math.ceil(emails.length / BATCH) }, (_, i) => emails.slice(i * BATCH, i * BATCH + BATCH)), [emails]);

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); toast(`${what} copiados.`); } catch { toast('Não foi possível copiar: seleciona o texto e copia à mão.', 'error'); }
  }
  const mailto = (list: string[]) => `mailto:${encodeURIComponent(data?.replyTo ?? '')}?bcc=${encodeURIComponent(list.join(','))}&subject=${encodeURIComponent(c?.subject ?? '')}&body=${encodeURIComponent(data?.manualText ?? '')}`;

  return (
    <Modal open wide onClose={onClose} title={c?.subject ?? 'Campanha'}
      description={c ? `${KIND_LABEL[c.kind]} · ${plural(c.recipients, 'cliente', 'clientes')} · criada a ${dateShort(c.createdAt)} às ${time(c.createdAt)} por ${c.createdBy}` : undefined}
      footer={<>
        {c && c.status !== 'enviada' && c.status !== 'a enviar' && (
          <Button variant="ghost" className="mr-auto text-danger" icon={<Trash2 className="size-4" />} onClick={async () => {
            if (!(await confirm({ title: 'Apagar esta campanha?', message: 'Ainda não foi enviada. Podes criar outra quando quiseres.', confirmLabel: 'Apagar', danger: true })).ok) return;
            try { await run('campaigns.remove', { id }); toast('Campanha apagada.'); onClose(); } catch (e) { toast((e as Error).message, 'error'); }
          }}>Apagar</Button>
        )}
        <Button onClick={onClose}>Fechar</Button>
        {c?.status === 'preparada' && <Button variant="primary" loading={pending} icon={<Check className="size-4" />} onClick={async () => {
          try { await run('campaigns.markSent', { id }); toast('Campanha marcada como enviada.'); onClose(); } catch (e) { toast((e as Error).message, 'error'); }
        }}>Já enviei</Button>}
      </>}>
      {error ? <ErrorBox message={error} /> : !data || !c ? <Spinner /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={STATUS_TONE[c.status].tone}>{STATUS_TONE[c.status].label}</Badge>
            {c.status === 'enviada' && <span className="text-muted">{c.sentAt && `a ${dateShort(c.sentAt)} às ${time(c.sentAt)}`}{c.delivery === 'email' ? ` · ${plural(c.delivered, 'email entregue', 'emails entregues')} ao servidor${c.failed ? `, ${c.failed} falharam` : ''}` : ' · pelo email do estúdio'}</span>}
            {c.status === 'falhou' && <span className="text-danger">{c.error || 'O servidor de email recusou o envio.'}</span>}
          </div>

          {c.status === 'preparada' && (
            <section className="rounded-2xl bg-raised p-4">
              <h3 className="text-sm font-semibold text-ink">Enviar pelo email do estúdio</h3>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
                <li>Abre o email com os clientes já em <b className="font-medium text-ink">Bcc</b> (ninguém vê os endereços dos outros).</li>
                <li>Confirma o texto e envia.</li>
                <li>Volta aqui e carrega em <b className="font-medium text-ink">Já enviei</b>.</li>
              </ol>
              <div className="mt-3 flex flex-wrap gap-2">
                {batches.map((b, i) => (
                  <a key={i} href={mailto(b)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent/90">
                    <Mail className="size-4" aria-hidden />{batches.length > 1 ? `Abrir email ${i + 1} de ${batches.length} (${b.length})` : 'Abrir no email'}
                  </a>
                ))}
                <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => copy(emails.join(', '), 'Endereços')}>Copiar endereços</Button>
                <Button size="sm" icon={<Copy className="size-3.5" />} onClick={() => copy(data.manualText, 'Texto e assinatura')}>Copiar texto</Button>
              </div>
              <p className="mt-3 text-xs text-muted">No envio manual, «{'{nome}'}» sai do texto (fica «Olá,»). Com o envio automático ligado no servidor, cada cliente recebe o seu nome.</p>
            </section>
          )}

          <section>
            <p className="label">Mensagem</p>
            <p className="whitespace-pre-wrap rounded-2xl border border-line p-4 text-sm leading-relaxed text-ink">{c.body}</p>
          </section>
          <section>
            <p className="label">{plural(data.recipients.length, 'destinatário', 'destinatários')}</p>
            <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-2xl border border-line text-sm">
              {data.recipients.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2"><ClientLink id={r.id} name={r.name} className="truncate text-ink" /><span className="truncate text-xs text-muted">{r.email}</span></li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Modal>
  );
}

export function Campaigns() {
  const { isAdmin, mode } = useApp();
  const { data, error, loading, reload } = useOp('campaigns.list', undefined, { enabled: isAdmin, poll: 5000 });
  const [composing, setComposing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="Campanhas" />
        <div className="panel"><Empty icon={<Lock className="size-5" />} title="Só para administradores">O envio de emails a todos os clientes está reservado a quem gere o estúdio.</Empty></div>
      </div>
    );
  }
  const s: OpOutput<'campaigns.list'>['stats'] | undefined = data?.stats;
  return (
    <div>
      <PageHeader title="Campanhas" description="Uma mensagem para vários clientes de uma vez."
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setComposing(true)}>Nova campanha</Button>} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : data && s ? (
        <>
          <SummaryCards items={[
            { label: 'Aceitam novidades', value: s.marketingConsent, icon: <Users />, tone: 'highlight', hint: `de ${plural(s.activeClients, 'cliente ativo', 'clientes ativos')}` },
            { label: 'Campanhas este mês', value: s.sentThisMonth, icon: <Megaphone /> },
            { label: 'Emails este mês', value: s.emailsThisMonth, icon: <Mail /> },
          ]} />
          {!data.canSend && (
            <p className="mb-5 flex items-start gap-3 rounded-2xl bg-raised px-4 py-3 text-sm text-muted">
              <Info className="mt-0.5 size-4 shrink-0 text-ink" aria-hidden />
              <span>{mode === 'demo'
                ? 'No Modo Demo nenhum email sai do browser. As campanhas ficam preparadas e mostramos como enviá-las pelo email do estúdio.'
                : 'O envio automático ainda não está ligado. As campanhas ficam preparadas e envias pelo email do estúdio, com os clientes em Bcc. Para o Welly enviar sozinho, configura o SMTP no servidor (WELLY_SMTP_URL).'}</span>
            </p>
          )}
          <section className="panel">
            {data.items.length ? (
              <ul className="divide-y divide-line">
                {data.items.map((c) => (
                  <li key={c.id}>
                    <button className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-raised" onClick={() => setOpen(c.id)}>
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-raised text-ink">{c.kind === 'aviso' ? <Info className="size-4" aria-hidden /> : <Megaphone className="size-4" aria-hidden />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{c.subject}</span>
                        <span className="block truncate text-xs text-muted">{KIND_LABEL[c.kind]} · {plural(c.recipients, 'cliente', 'clientes')} · {dateShort(c.sentAt ?? c.createdAt)} · {c.createdBy}</span>
                      </span>
                      <Badge tone={STATUS_TONE[c.status].tone}>{STATUS_TONE[c.status].label}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={<Megaphone className="size-5" />} title="Ainda não há campanhas"
                action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setComposing(true)}>Nova campanha</Button>}>
                Anuncia uma turma nova, uma promoção ou um horário especial a todos os clientes de uma vez.
              </Empty>
            )}
          </section>
        </>
      ) : null}
      {composing && <Composer canSend={!!data?.canSend} onClose={() => setComposing(false)} onCreated={(c) => { setComposing(false); setOpen(c.id); }} />}
      {open && <CampaignDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
