import { BellRing, Mail, MessageSquareText } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateShort, plural, time } from '@/lib/format';
import { useToast } from './toast';
import { Badge, Checkbox, ErrorBox, Spinner } from './ui';

/** Lembretes automáticos por email: opções do estúdio, o que sairia agora e os últimos enviados. */
export function RemindersPanel() {
  const { isAdmin } = useApp();
  const toast = useToast();
  const { data, error, reload } = useOp('reminders.preview');
  const { run, pending } = useMutation();
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;

  const set = async (patch: { remindClasses?: boolean; remindPayments?: boolean }) => {
    try { await run('reminders.settings', patch); toast('Lembretes atualizados.'); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const aulas = data.planned.filter((r) => r.kind === 'aula').length;
  const pagamentos = data.planned.filter((r) => r.kind === 'pagamento').length;

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="lembretes">
      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span className="mt-0.5 shrink-0 text-ink [&>svg]:size-5" aria-hidden><BellRing /></span>
        <div className="min-w-0 flex-1">
          <h2 id="lembretes" className="font-semibold text-ink">Lembretes automáticos</h2>
          <p className="mt-0.5 text-sm text-muted">Emails enviados pelo Welly em nome do estúdio. As respostas vão para o email da ficha.</p>
        </div>
        <Badge tone={data.canSend ? 'ok' : 'warn'}><Mail className="size-3.5" aria-hidden />{data.canSend ? 'Envio por email ligado' : 'Envio por email por configurar'}</Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Checkbox checked={data.remindClasses} disabled={!isAdmin || pending} onChange={(v) => set({ remindClasses: v })}
          label="Aula de amanhã"
          description={`Às ${data.classHour}h, a quem tem lugar numa aula do dia seguinte. Leva o link de marcações para desmarcar, se o cliente tiver um.`} />
        <Checkbox checked={data.remindPayments} disabled={!isAdmin || pending} onChange={(v) => set({ remindPayments: v })}
          label="Pagamentos em atraso"
          description={`A partir das ${data.paymentHour}h, um lembrete por fatura vencida a cada 7 dias, até 3 vezes.`} />
      </div>

      <div className="mt-5 rounded-2xl bg-raised/60 p-4 text-sm">
        <p className="font-medium text-ink">Se saíssem agora: {plural(aulas, 'lembrete de aula', 'lembretes de aula')} e {plural(pagamentos, 'de pagamento', 'de pagamento')}</p>
        <p className="mt-1 text-muted">Só conta quem tem email na ficha. {data.sentThisWeek ? `Nos últimos 7 dias saíram ${data.sentThisWeek}.` : 'Ainda não saiu nenhum.'}</p>
        {data.sample.aula && (
          <details className="mt-3">
            <summary className="cursor-pointer text-ink">Ver exemplo: {data.sample.aula.subject}</summary>
            <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-surface p-3 font-sans text-[13px] leading-relaxed text-ink">{data.sample.aula.text}</pre>
          </details>
        )}
        {data.sample.pagamento && (
          <details className="mt-2">
            <summary className="cursor-pointer text-ink">Ver exemplo: {data.sample.pagamento.subject}</summary>
            <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-surface p-3 font-sans text-[13px] leading-relaxed text-ink">{data.sample.pagamento.text}</pre>
          </details>
        )}
      </div>

      {!data.canSend && (
        <p className="mt-4 text-xs text-muted">
          Para os emails saírem sozinhos, o servidor precisa de um email de envio (variáveis WELLY_SMTP_URL e WELLY_MAIL_FROM). Até lá, as opções ficam guardadas e quem precisa de contacto aparece em Acompanhamento.
        </p>
      )}
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><MessageSquareText className="size-3.5" aria-hidden />SMS e WhatsApp automáticos ficam para quando houver prestador escolhido.</p>

      {data.recent.length > 0 && (
        <ul className="mt-4 divide-y divide-line/50 border-t border-line/60 text-sm">
          {data.recent.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <Badge>{r.kind === 'aula' ? 'Aula' : 'Pagamento'}</Badge>
              <span className="min-w-0 flex-1 truncate">{r.clientName}</span>
              <span className="num text-xs text-muted">{dateShort(r.sentAt.slice(0, 10))} às {time(r.sentAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
