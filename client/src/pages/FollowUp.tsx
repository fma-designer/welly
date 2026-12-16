import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, HeartHandshake, MessageCircleHeart, Send, Sparkles, UserMinus } from 'lucide-react';
import type { ContactChannel, FollowUpReason } from '@shared/types';
import { useOp } from '@/lib/hooks';
import { dateShort, plural, relative } from '@/lib/format';
import { CHANNEL_NAME, REASON_LABEL } from '@/lib/followup';
import { Avatar, Badge, Empty, ErrorBox, PageHeader, Segmented, Spinner, cx } from '@/components/ui';
import { SummaryCards } from '@/components/SummaryCards';
import { CHANNEL_ICON, ContactModal } from '@/components/ContactModal';
import type { OpOutput } from '@shared/services';

type Item = OpOutput<'followup.list'>['queue'][number];
type Filter = 'todos' | FollowUpReason;

const REASON_TONE: Record<FollowUpReason, 'danger' | 'warn' | 'accent' | 'neutral' | 'ok'> = {
  agendado: 'accent', pagamento: 'danger', faltas: 'danger', experimental: 'ok', ausente: 'warn', aniversario: 'neutral',
};

/** Botões diretos para cada canal. Abrem o diálogo já no canal escolhido. */
function QuickActions({ item, onContact }: { item: Item; onContact: (channel: ContactChannel) => void }) {
  const opts: Array<{ ch: ContactChannel; ok: boolean }> = [
    { ch: 'whatsapp', ok: !!item.client.phone },
    { ch: 'sms', ok: !!item.client.phone },
    { ch: 'email', ok: !!item.client.email },
  ];
  return (
    <div className="flex items-center gap-1.5 pl-12 sm:pl-0">
      {opts.map(({ ch, ok }) => {
        const Icon = CHANNEL_ICON[ch];
        return (
          <button key={ch} disabled={!ok} onClick={() => onContact(ch)}
            aria-label={`${CHANNEL_NAME[ch]} para ${item.client.name}`} title={ok ? CHANNEL_NAME[ch] : `Sem ${ch === 'email' ? 'email' : 'telemóvel'} na ficha`}
            className="grid size-10 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-accent hover:text-accent-ink disabled:pointer-events-none disabled:opacity-35">
            <Icon className="size-[18px]" aria-hidden />
          </button>
        );
      })}
      <button onClick={() => onContact('telefone')}
        className="ml-1 inline-flex h-10 items-center rounded-full px-3.5 text-[13px] font-medium text-muted hover:bg-raised hover:text-ink">
        Registar
      </button>
    </div>
  );
}

function LastContact({ item }: { item: Item }) {
  if (!item.lastContact) return <span>Nunca contactado</span>;
  const Icon = CHANNEL_ICON[item.lastContact.channel];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="size-3.5" aria-hidden />
      {CHANNEL_NAME[item.lastContact.channel]} {relative(item.lastContact.createdAt)} · {item.lastContact.staffName.split(' ')[0]}
    </span>
  );
}

export function FollowUp() {
  const { data, error, loading, reload } = useOp('followup.list');
  const [filter, setFilter] = useState<Filter>('todos');
  const [contact, setContact] = useState<{ item: Item; channel: ContactChannel } | null>(null);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Spinner />;
  if (!data) return null;
  const { counts } = data;
  const list = filter === 'todos' ? data.queue : data.queue.filter((q) => q.reasons.some((r) => r.key === filter));
  const filters: Array<{ value: Filter; label: string; n: number }> = ([
    { value: 'todos' as Filter, label: 'Todos', n: counts.queue },
    { value: 'agendado' as Filter, label: 'Marcados', n: counts.agendado },
    { value: 'faltas' as Filter, label: 'Faltas', n: counts.faltas },
    { value: 'experimental' as Filter, label: 'Experimentais', n: counts.experimental },
    { value: 'ausente' as Filter, label: 'Deixaram de vir', n: counts.ausente },
    { value: 'pagamento' as Filter, label: 'Pagamentos', n: counts.pagamento },
    { value: 'aniversario' as Filter, label: 'Aniversários', n: counts.aniversario },
  ]).filter((f) => f.value === 'todos' || f.n > 0);

  return (
    <div>
      <PageHeader title="Acompanhamento"
        description="Quem precisa de uma palavra tua: experimentais por converter, faltas seguidas, quem deixou de vir e pagamentos em atraso. Envia por WhatsApp, SMS ou email com a mensagem já escrita." />

      <SummaryCards label="Resumo do acompanhamento" items={[
        { label: 'Para contactar', value: counts.queue, hint: counts.agendado ? `${plural(counts.agendado, 'marcado', 'marcados')} para hoje` : 'por ordem de prioridade', icon: <HeartHandshake />, tone: 'highlight' },
        { label: 'Experimentais por converter', value: counts.experimental, icon: <Sparkles /> },
        { label: 'Faltas ou deixaram de vir', value: counts.faltas + counts.ausente, hint: `${counts.faltas} com faltas seguidas`, icon: <UserMinus />, tone: counts.faltas ? 'alert' : undefined },
        { label: 'Contactos esta semana', value: counts.thisWeek, hint: `${plural(counts.scheduled, 'acompanhamento marcado', 'acompanhamentos marcados')}`, icon: <Send /> },
      ]} />

      <div className="mb-4">
        <Segmented label="Filtrar por motivo" value={filter} onChange={setFilter}
          options={filters.map((f) => ({ value: f.value, label: <span className="num">{f.label} · {f.n}</span> }))} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.6fr_1fr]">
        <section className="panel overflow-hidden" aria-label="Clientes a contactar">
          {list.length ? (
            <ul className="divide-y divide-line">
              {list.map((item) => (
                <li key={item.client.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Avatar name={item.client.name} />
                    <div className="min-w-0 flex-1">
                      <Link to={`/clientes/${item.client.id}`} className="font-medium text-ink hover:underline">{item.client.name}</Link>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {item.reasons.map((r) => (
                          <Badge key={r.key} tone={REASON_TONE[r.key]}>{r.label} <span className="font-normal opacity-80">· {r.detail}</span></Badge>
                        ))}
                      </div>
                      <p className="mt-1.5 text-xs text-muted"><LastContact item={item} /></p>
                    </div>
                  </div>
                  <QuickActions item={item} onContact={(channel) => setContact({ item, channel })} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6">
              <Empty icon={<MessageCircleHeart />} title={filter === 'todos' ? 'Ninguém à espera de contacto' : 'Ninguém com este motivo'}>
                {filter === 'todos' ? 'Está tudo em dia. Quem precisar de acompanhamento aparece aqui automaticamente.' : 'Experimenta outro filtro.'}
              </Empty>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section className="panel p-5" aria-label="Acompanhamentos marcados">
            <h2 className="font-semibold">Marcados para os próximos dias</h2>
            <p className="mt-0.5 text-sm text-muted">Aparecem na lista no dia marcado.</p>
            {data.scheduled.length ? (
              <ul className="mt-3 divide-y divide-line">
                {data.scheduled.slice(0, 8).map((s) => (
                  <li key={s.client.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <CalendarClock className="size-4 shrink-0 text-muted" aria-hidden />
                    <Link to={`/clientes/${s.client.id}`} className="min-w-0 flex-1 truncate hover:underline">{s.client.name}</Link>
                    <span className="num shrink-0 text-muted">{dateShort(s.nextDate!)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-muted">Nada marcado. Ao registar um contacto podes escolher quando voltar a falar.</p>}
          </section>

          <section className="panel p-5" aria-label="Contactos recentes">
            <h2 className="font-semibold">Contactos recentes</h2>
            {data.recent.length ? (
              <ul className="mt-3 space-y-3">
                {data.recent.slice(0, 6).map((c) => {
                  const Icon = CHANNEL_ICON[c.channel];
                  return (
                    <li key={c.id} className="flex gap-3 text-sm">
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p><Link to={`/clientes/${c.clientId}`} className="font-medium hover:underline">{c.clientName}</Link> <span className="text-muted">· {REASON_LABEL[c.reason]}</span></p>
                        {(c.note || c.body) && <p className={cx('mt-0.5 line-clamp-2 text-muted')}>{c.note || c.body}</p>}
                        <p className="mt-0.5 text-xs text-muted">{CHANNEL_NAME[c.channel]} · {c.staffName.split(' ')[0]} · {relative(c.createdAt)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mt-3 text-sm text-muted">Ainda sem contactos registados.</p>}
          </section>
        </div>
      </div>

      {contact && (
        <ContactModal client={contact.item.client} channel={contact.channel} reasons={contact.item.reasons}
          openTasks={contact.item.openTasks} onClose={() => setContact(null)} />
      )}
    </div>
  );
}
