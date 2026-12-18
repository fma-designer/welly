import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, ExternalLink, MessageCircle, RefreshCw } from 'lucide-react';
import type { ClientView } from '@shared/types';
import { PORTAL_CANCEL_HOURS, PORTAL_DAYS } from '@shared/services';
import { useMutation, useOp } from '@/lib/hooks';
import { STATIC } from '@/lib/env';
import { contactLink, openLink } from '@/lib/followup';
import { useToast } from './toast';
import { Button, Input, Modal } from './ui';

/** Link pessoal de marcações de um cliente: copiar, enviar por WhatsApp, abrir ou trocar por um novo. */
export function BookingLinkModal({ client, onClose }: { client: ClientView; onClose: () => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const nav = useNavigate();
  const studio = useOp('studio.get');
  const [token, setToken] = useState<string | null>(client.bookingToken ?? null);

  useEffect(() => {
    if (token) return;
    run('clients.bookingLink', { id: client.id }).then((r) => setToken(r.token)).catch((e) => toast((e as Error).message, 'error'));
  }, [token, client.id, run, toast]);

  const path = token ? `/marcar/${token}` : '';
  const url = token ? `${window.location.origin}${path}` : '';
  const first = client.name.split(' ')[0];
  const message = `Olá ${first}! Este é o teu link pessoal para marcar e desmarcar aulas no ${studio.data?.studio.name ?? 'estúdio'}: ${url}`;
  const wa = token ? contactLink('whatsapp', client, { subject: '', body: message }) : null;

  return (
    <Modal open onClose={onClose} title="Link de marcações"
      description={`${first} vê as suas aulas dos próximos ${PORTAL_DAYS} dias, desmarca até ${PORTAL_CANCEL_HOURS} horas antes (o lugar fica livre) e marca aulas com vaga. Não precisa de conta. Quem tiver o link consegue marcar por ${first}, por isso envia-o só para o telemóvel ou email da ficha.`}
      footer={<>
        <Button variant="ghost" icon={<RefreshCw className="size-4" />} loading={pending} disabled={!token} onClick={async () => {
          try { setToken((await run('clients.bookingLink', { id: client.id, renew: true })).token); toast('Link novo criado. O anterior deixou de funcionar.'); } catch (e) { toast((e as Error).message, 'error'); }
        }}>Trocar link</Button>
        <Button icon={<ExternalLink className="size-4" />} disabled={!token} onClick={() => { if (STATIC) nav(path); else window.open(path, '_blank', 'noopener'); }}>Ver como o cliente</Button>
        {wa && <Button variant="primary" icon={<MessageCircle className="size-4" />} onClick={() => openLink(wa)}>Enviar por WhatsApp</Button>}
      </>}>
      <div className="flex gap-2">
        <Input readOnly value={url || 'A criar o link…'} aria-label="Link de marcações" onFocus={(e) => e.currentTarget.select()} />
        <Button icon={<Copy className="size-4" />} disabled={!token} onClick={async () => {
          try { await navigator.clipboard.writeText(url); toast('Link copiado.'); } catch { toast('Não foi possível copiar. Seleciona o link e copia à mão.', 'error'); }
        }}>Copiar</Button>
      </div>
    </Modal>
  );
}
