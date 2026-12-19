import { useState } from 'react';
import { FileBarChart2, Mail, Send } from 'lucide-react';
import { todayISO } from '@shared/dates';
import { useMutation, useOp } from '@/lib/hooks';
import { monthLabel } from '@/lib/format';
import { MonthPicker, shiftMonth } from '@/pages/Teachers';
import { useToast } from './toast';
import { Badge, Button, Checkbox, ErrorBox, Spinner } from './ui';

/** Relatório mensal por email aos administradores: opção, quem recebe, pré-visualização e envio manual. */
export function ReportPanel() {
  const toast = useToast();
  const [month, setMonth] = useState(() => shiftMonth(todayISO().slice(0, 7), -1));
  const { data, error, reload } = useOp('report.preview', { month });
  const { run, pending } = useMutation();
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;

  const toggle = async (v: boolean) => {
    try { await run('report.settings', { monthlyReport: v }); toast(v ? 'Relatório mensal ligado.' : 'Relatório mensal desligado.'); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const sendNow = async () => {
    try { const r = await run('report.send', { month }); toast(`Relatório enviado a ${r.sent} ${r.sent === 1 ? 'administrador' : 'administradores'}.`); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const current = month >= todayISO().slice(0, 7);

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="relatorio">
      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span className="mt-0.5 shrink-0 text-ink [&>svg]:size-5" aria-hidden><FileBarChart2 /></span>
        <div className="min-w-0 flex-1 basis-[calc(100%-2.75rem)] sm:basis-0">
          <h2 id="relatorio" className="font-semibold text-ink">Relatório mensal</h2>
          <p className="mt-0.5 text-sm text-muted">Um email com os números do mês: dinheiro, clientes, aulas, metas e o que pede atenção.</p>
        </div>
        <Badge tone={data.canSend ? 'ok' : 'warn'} className="ml-8 sm:ml-0"><Mail className="size-3.5" aria-hidden />{data.canSend ? 'Envio por email ligado' : 'Envio por email por configurar'}</Badge>
      </div>

      <Checkbox checked={data.monthlyReport} disabled={pending} onChange={toggle}
        label={`Enviar no dia ${data.day}, às ${data.hour}h, o relatório do mês anterior`}
        description={data.recipients.length
          ? `Vai para ${data.recipients.length === 1 ? 'o administrador' : `os ${data.recipients.length} administradores`} do estúdio: ${data.recipients.map((r) => r.name).join(', ')}.${data.lastReportMonth ? ` Último enviado: ${monthLabel(data.lastReportMonth)}.` : ''}`
          : 'Nenhum administrador deste estúdio tem email na conta.'} />

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <MonthPicker month={month} onChange={setMonth} />
        <span className="min-w-0 flex-1 text-sm text-muted">{current ? 'O mês ainda não acabou: os números são até hoje.' : 'Assim fica o email deste mês.'}</span>
        <Button icon={<Send className="size-4" />} disabled={!data.canSend || !data.recipients.length || pending} loading={pending} onClick={sendNow}
          title={data.canSend ? undefined : 'O servidor precisa de um email de envio (WELLY_SMTP_URL e WELLY_MAIL_FROM).'}>
          Enviar agora
        </Button>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-[#FFFDF8]">
        <div className="border-b border-line/70 bg-surface px-4 py-2.5 text-xs text-muted">
          <span className="text-ink">{data.subject}</span>
        </div>
        <iframe title={`Pré-visualização: ${data.subject}`} srcDoc={data.html} sandbox="" className="block h-[560px] w-full" />
      </div>
      {!data.canSend && (
        <p className="mt-3 text-xs text-muted">Para os emails saírem, o servidor precisa de um email de envio (variáveis WELLY_SMTP_URL e WELLY_MAIL_FROM). A opção fica guardada até lá.</p>
      )}
    </section>
  );
}
