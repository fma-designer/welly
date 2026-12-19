import { useEffect, useState } from 'react';
import { CalendarPlus, Copy, RefreshCw } from 'lucide-react';
import { useMutation } from '@/lib/hooks';
import { STATIC } from '@/lib/env';
import { useToast } from './toast';
import { Button, Input, Modal } from './ui';

/** Endereço webcal:// do mesmo calendário: abre logo a subscrição no iPhone, no Mac e no Outlook. */
export const webcal = (url: string) => url.replace(/^https?:/, 'webcal:');

/** Calendário de um professor para subscrever no telemóvel: as aulas dele, com substituições e cancelamentos. */
export function CalendarLinkModal({ teacher, onClose }: { teacher: { id: string; name: string; calendarToken?: string | null }; onClose: () => void }) {
  const { run, pending } = useMutation();
  const toast = useToast();
  const [token, setToken] = useState<string | null>(teacher.calendarToken ?? null);
  useEffect(() => {
    if (token) return;
    run('teachers.calendarLink', { id: teacher.id }).then((r) => setToken(r.token)).catch((e) => toast((e as Error).message, 'error'));
  }, [token, teacher.id, run, toast]);
  const url = token ? `${window.location.origin}/api/calendario/${token}.ics` : '';
  const first = teacher.name.split(' ')[0];
  return (
    <Modal open onClose={onClose} title={`Calendário de ${first}`}
      description={`As aulas de ${first} dos próximos três meses, no Google Calendar, no iPhone ou no Outlook. Atualiza sozinho: substituições e aulas canceladas aparecem lá. Quem tiver o endereço vê as aulas, por isso envia-o só a ${first}.`}
      footer={<>
        <Button variant="ghost" icon={<RefreshCw className="size-4" />} loading={pending} disabled={!token} onClick={async () => {
          try { setToken((await run('teachers.calendarLink', { id: teacher.id, renew: true })).token); toast('Endereço novo criado. O anterior deixou de funcionar.'); } catch (e) { toast((e as Error).message, 'error'); }
        }}>Trocar endereço</Button>
        {!STATIC && token && <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => { window.location.href = webcal(url); }}>Subscrever neste aparelho</Button>}
      </>}>
      <div className="flex gap-2">
        <Input readOnly value={url || 'A criar o endereço…'} aria-label="Endereço do calendário" onFocus={(e) => e.currentTarget.select()} />
        <Button icon={<Copy className="size-4" />} disabled={!token} onClick={async () => {
          try { await navigator.clipboard.writeText(url); toast('Endereço copiado.'); } catch { toast('Não foi possível copiar. Seleciona o endereço e copia à mão.', 'error'); }
        }}>Copiar</Button>
      </div>
      <p className="mt-3 text-xs text-muted">No Google Calendar: Outros calendários › Adicionar por URL e cola o endereço.{STATIC ? ' Na versão de demonstração o endereço só funciona com o servidor ligado.' : ''}</p>
    </Modal>
  );
}
