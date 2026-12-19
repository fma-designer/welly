import nodemailer, { type Transporter } from 'nodemailer';
import type { OutgoingEmail } from '../shared/types';
import type { SqliteDb } from './sqlite';

/*
 * Envio de emails das campanhas. Só fica ativo com SMTP configurado:
 *   WELLY_SMTP_URL   ex.: smtps://utilizador:palavra-passe@smtp.exemplo.pt:465
 *   WELLY_MAIL_FROM  ex.: no-reply@exemplo.pt (o nome do estúdio vai como nome do remetente)
 * Sem estas variáveis, as campanhas ficam "preparadas" e a equipa envia-as pelo email do estúdio.
 */
const SMTP_URL = process.env.WELLY_SMTP_URL;
const FROM = process.env.WELLY_MAIL_FROM ?? 'no-reply@localhost';
const transport: Transporter | null = SMTP_URL ? nodemailer.createTransport(SMTP_URL) : null;

export const mailEnabled = !!transport;

/** Devolve a função que os serviços usam para pôr emails em fila (ou undefined sem SMTP). */
export function emailQueue(db: SqliteDb, t: Transporter | null = transport) {
  if (!t) return undefined;
  return (campaignId: string, messages: OutgoingEmail[]) => {
    void (async () => {
      let delivered = 0;
      let failed = 0;
      let error = '';
      // Um email por cliente (personalizado), em série para não ultrapassar limites do servidor SMTP.
      for (const m of messages) {
        try {
          await t.sendMail({ from: { name: m.fromName ?? 'Welly', address: FROM }, to: m.to, replyTo: m.replyTo, subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}) });
          delivered++;
        } catch (e) {
          failed++;
          error = (e as Error).message.slice(0, 300);
        }
      }
      db.update('campaigns', campaignId, {
        delivered, failed, error, sentAt: new Date().toISOString(), status: delivered === 0 ? 'falhou' : 'enviada',
      });
      console.log(`[welly] Campanha ${campaignId}: ${delivered} enviados, ${failed} falhados.`);
    })();
  };
}

/** Envio de emails avulsos (lembretes automáticos), em série. Sem SMTP devolve undefined. */
export function emailSender(t: Transporter | null = transport) {
  if (!t) return undefined;
  return (messages: OutgoingEmail[]) => {
    void (async () => {
      let failed = 0;
      for (const m of messages) {
        try {
          await t.sendMail({ from: { name: m.fromName ?? 'Welly', address: FROM }, to: m.to, replyTo: m.replyTo, subject: m.subject, text: m.text });
        } catch (e) {
          failed++;
          console.error(`[welly] Lembrete para ${m.to} falhou: ${(e as Error).message.slice(0, 200)}`);
        }
      }
      console.log(`[welly] Lembretes: ${messages.length - failed} enviados, ${failed} falhados.`);
    })();
  };
}
