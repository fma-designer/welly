import { Copy, Mail, MessageCircle, Smartphone } from 'lucide-react';
import type { OpOutput } from '@shared/services';
import { useOp } from '@/lib/hooks';
import { dateFull, eur } from '@/lib/format';
import { contactLink, openLink } from '@/lib/followup';
import { useToast } from './toast';
import { Button, ErrorBox, Modal, Spinner } from './ui';

type Pay = OpOutput<'billing.paymentInfo'>['info'];

/** Bloco com a referência Multibanco, o MB WAY e o IBAN de uma fatura (também usado na página do cliente). */
export function PaymentBlock({ pay, total, reference }: { pay: Pay; total: number; reference: string }) {
  return (
    <div className="space-y-3">
      {pay.multibanco ? (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="mb-2 text-xs font-medium text-muted">Multibanco ou homebanking · Pagamentos de serviços</p>
          <dl className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm">
            <div><dt className="text-xs text-muted">Entidade</dt><dd className="num whitespace-nowrap text-base font-semibold text-ink">{pay.multibanco.entity}</dd></div>
            <div><dt className="text-xs text-muted">Referência</dt><dd className="num whitespace-nowrap text-base font-semibold text-ink">{pay.multibanco.reference}</dd></div>
            <div><dt className="text-xs text-muted">Valor</dt><dd className="num whitespace-nowrap text-base font-semibold text-ink">{eur(pay.multibanco.amount)}</dd></div>
          </dl>
        </div>
      ) : null}
      {pay.mbway && (
        <p className="flex items-start gap-2 text-sm"><Smartphone className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
          <span>MB WAY de <span className="num font-medium">{eur(total)}</span> para o <span className="num font-medium">{pay.mbway}</span>, com a referência <span className="num">{reference}</span>.</span></p>
      )}
      {pay.transfer && (
        <p className="text-sm text-muted">Transferência para o IBAN <span className="num text-ink">{pay.transfer.iban}</span>{pay.transfer.holder ? ` (${pay.transfer.holder})` : ''}, com a referência <span className="num">{reference}</span>.</p>
      )}
    </div>
  );
}

/** Dados de pagamento de uma fatura em aberto, prontos a enviar ao cliente. */
export function PaymentDetailsModal({ invoiceId, onClose }: { invoiceId: string; onClose: () => void }) {
  const { data, error, reload } = useOp('billing.paymentInfo', { id: invoiceId });
  const toast = useToast();
  const wa = data ? contactLink('whatsapp', data.client, { subject: '', body: data.message }) : null;
  const mail = data ? contactLink('email', data.client, { subject: `Pagamento da fatura ${data.number}`, body: data.message }) : null;
  return (
    <Modal open onClose={onClose} title={data ? `Dados de pagamento · ${data.number}` : 'Dados de pagamento'}
      description={data ? `${data.client.name} · ${eur(data.total)} · vence a ${dateFull(data.dueDate)}` : undefined}
      footer={data && <>
        <Button icon={<Copy className="size-4" />} onClick={async () => {
          try { await navigator.clipboard.writeText(data.message); toast('Mensagem copiada.'); } catch { toast('Não foi possível copiar.', 'error'); }
        }}>Copiar mensagem</Button>
        {mail && <Button icon={<Mail className="size-4" />} onClick={() => openLink(mail)}>Email</Button>}
        {wa && <Button variant="primary" icon={<MessageCircle className="size-4" />} onClick={() => openLink(wa)}>Enviar por WhatsApp</Button>}
      </>}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : !data ? <Spinner /> : (
        <>
          <PaymentBlock pay={data.info} total={data.total} reference={data.number} />
          {!data.info.multibanco && <p className="mt-3 text-xs text-muted">Para gerar referências Multibanco, preenche a entidade e a subentidade da ifthenpay na ficha do estúdio.</p>}
          <p className="mt-3 text-xs text-muted">Quando o pagamento chegar, regista-o em «Pagamento» para emitir o recibo.</p>
        </>
      )}
    </Modal>
  );
}
