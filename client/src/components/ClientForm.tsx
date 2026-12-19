import { useState } from 'react';
import { Lock } from 'lucide-react';
import type { ClientView, ClientStatus } from '@shared/types';
import { useApp } from '@/lib/app';
import { useMutation } from '@/lib/hooks';
import { Button, Checkbox, Field, Input, Modal, Select, Textarea } from './ui';
import { useToast } from './toast';
import { DiscountFields, parseValue, type DiscountDraft } from './DiscountFields';

export const PLANS = ['Aula experimental', 'Mensal 1x/semana', 'Mensal 2x/semana', 'Ilimitado', 'Pack 10 aulas', 'Aula avulsa'];
/** Planos pagos ao mês (com preço na ficha do estúdio). */
export const MONTHLY_PLANS = ['Mensal 1x/semana', 'Mensal 2x/semana', 'Ilimitado'];
export const STATUS_LABEL: Record<ClientStatus, string> = { ativo: 'Ativo', experimental: 'Experimental', pausado: 'Pausado', inativo: 'Inativo' };

type Draft = {
  name: string; email: string; phone: string; nif: string; birthDate: string; address: string; plan: string;
  status: ClientStatus; emergencyContact: string; notes: string; healthNotes: string; tags: string;
  consentData: boolean; consentHealth: boolean; consentMarketing: boolean;
  discount: DiscountDraft;
  leavingOn: string; leavingReason: string;
};

const fromClient = (c?: ClientView): Draft => ({
  name: c?.name ?? '', email: c?.email ?? '', phone: c?.phone ?? '', nif: c?.nif ?? '', birthDate: c?.birthDate ?? '',
  address: c?.address ?? '', plan: c?.plan ?? 'Aula experimental', status: c?.status ?? 'experimental',
  emergencyContact: c?.emergencyContact ?? '', notes: c?.notes ?? '', healthNotes: c?.healthNotes ?? '',
  tags: (c?.tags ?? []).join(', '), consentData: c?.consentData ?? false, consentHealth: c?.consentHealth ?? false,
  consentMarketing: c?.consentMarketing ?? false,
  leavingOn: c?.leavingOn ?? '', leavingReason: c?.leavingReason ?? '',
  discount: { type: c?.discountType ?? '', value: c?.discountType ? String(c.discountValue).replace('.', ',') : '', reason: c?.discountReason ?? '', until: c?.discountUntil ?? '' },
});

export function ClientForm({ open, onClose, client, onSaved }: { open: boolean; onClose: () => void; client?: ClientView; onSaved?: (c: ClientView) => void }) {
  const { isAdmin } = useApp();
  const toast = useToast();
  const { run, pending } = useMutation();
  const [d, setD] = useState<Draft>(() => fromClient(client));
  const [error, setError] = useState('');
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  async function save() {
    setError('');
    const { discount, ...rest } = d;
    const payload = {
      ...rest,
      discountType: discount.type || null,
      discountValue: discount.type ? parseValue(discount.value) : 0,
      discountReason: discount.type ? discount.reason : '',
      discountUntil: discount.type && discount.until ? discount.until : null,
      birthDate: d.birthDate || null,
      leavingOn: d.leavingOn || null,
      leavingReason: d.leavingOn ? d.leavingReason : '',
      tags: d.tags.split(',').map((t) => t.trim()).filter(Boolean),
      healthNotes: isAdmin ? (d.consentHealth ? d.healthNotes : '') : undefined,
    };
    try {
      const saved = client ? await run('clients.update', { id: client.id, ...payload }) : await run('clients.create', payload);
      toast(client ? 'Ficha atualizada.' : `Ficha de ${saved.name.split(' ')[0]} criada.`);
      onSaved?.(saved);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={client ? `Editar ficha de ${client.name.split(' ')[0]}` : 'Nova ficha de cliente'}
      description="Os campos com * são obrigatórios."
      footer={<>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="primary" loading={pending} onClick={save}>{client ? 'Guardar alterações' : 'Criar ficha'}</Button>
      </>}
    >
      <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="sm:col-span-2"><Field label="Nome completo *">{(id) => <Input id={id} value={d.name} onChange={(e) => set('name', e.target.value)} autoComplete="off" />}</Field></div>
        <Field label="Email">{(id) => <Input id={id} type="email" value={d.email} onChange={(e) => set('email', e.target.value)} />}</Field>
        <Field label="Telemóvel">{(id) => <Input id={id} type="tel" value={d.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+351 912 345 678" />}</Field>
        <Field label="NIF" hint="9 dígitos, para os recibos">{(id) => <Input id={id} inputMode="numeric" maxLength={9} value={d.nif} onChange={(e) => set('nif', e.target.value.replace(/\D/g, ''))} />}</Field>
        <Field label="Data de nascimento">{(id) => <Input id={id} type="date" value={d.birthDate} onChange={(e) => set('birthDate', e.target.value)} />}</Field>
        <div className="sm:col-span-2"><Field label="Morada">{(id) => <Input id={id} value={d.address} onChange={(e) => set('address', e.target.value)} />}</Field></div>
        <Field label="Plano">{(id) => <Select id={id} value={d.plan} onChange={(e) => set('plan', e.target.value)}>{PLANS.map((p) => <option key={p}>{p}</option>)}</Select>}</Field>
        <Field label="Estado">{(id) => <Select id={id} value={d.status} onChange={(e) => set('status', e.target.value as ClientStatus)}>{Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}</Field>
        <Field label="Contacto de emergência">{(id) => <Input id={id} value={d.emergencyContact} onChange={(e) => set('emergencyContact', e.target.value)} placeholder="Nome · telemóvel" />}</Field>
        <Field label="Etiquetas" hint="Separadas por vírgulas">{(id) => <Input id={id} value={d.tags} onChange={(e) => set('tags', e.target.value)} />}</Field>
        <div className="sm:col-span-2"><Field label="Notas gerais">{(id) => <Textarea id={id} value={d.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Preferências de horário, objetivos…" />}</Field></div>

        <fieldset className="space-y-3 rounded-2xl border border-line p-4 sm:col-span-2">
          <legend className="px-1 text-sm font-medium">Saída do estúdio</legend>
          <p className="text-xs text-muted">Se a cliente avisou que vai sair, indica o último dia. A partir do dia seguinte o lugar dela nas turmas aparece como livre nas Vagas disponíveis.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[170px_1fr]">
            <Field label="Último dia" hint="Vazio = não vai sair">{(id) => <Input id={id} type="date" value={d.leavingOn} onChange={(e) => set('leavingOn', e.target.value)} />}</Field>
            <Field label="Motivo">{(id) => <Input id={id} value={d.leavingReason} disabled={!d.leavingOn} maxLength={120} placeholder="Ex.: muda de cidade, novo horário de trabalho" onChange={(e) => set('leavingReason', e.target.value)} />}</Field>
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-2xl border border-line p-4 sm:col-span-2">
          <legend className="px-1 text-sm font-medium">Mensalidade: desconto ou preço especial</legend>
          <p className="text-xs text-muted">{isAdmin ? 'Aplicado automaticamente às faturas deste cliente enquanto for válido. O preço especial substitui a mensalidade do plano, por exemplo numa promoção.' : 'Só administradores podem dar ou alterar descontos.'}</p>
          <DiscountFields value={d.discount} onChange={(v) => set('discount', v)} disabled={!isAdmin} withUntil />
        </fieldset>

        <fieldset className="space-y-3 rounded-2xl border border-line p-4 sm:col-span-2">
          <legend className="px-1 text-sm font-medium">Consentimentos RGPD</legend>
          <Checkbox checked={d.consentData} onChange={(v) => set('consentData', v)} label="Tratamento de dados pessoais *" description="Necessário para gerir inscrições, presenças e pagamentos." />
          <Checkbox checked={d.consentHealth} onChange={(v) => set('consentHealth', v)} label="Tratamento de dados de saúde" description="Categoria especial (art. 9.º): permite guardar notas de saúde." />
          <Checkbox checked={d.consentMarketing} onChange={(v) => set('consentMarketing', v)} label="Comunicações de marketing" description="Novidades, horários especiais e eventos do estúdio." />
        </fieldset>

        <div className="sm:col-span-2">
          {isAdmin ? (
            <Field label="Notas de saúde" hint={d.consentHealth ? 'Visíveis apenas para administradores.' : 'Ativa o consentimento de dados de saúde para preencher.'}>
              {(id) => <Textarea id={id} value={d.healthNotes} disabled={!d.consentHealth} onChange={(e) => set('healthNotes', e.target.value)} placeholder="Lesões, gravidez, contraindicações…" />}
            </Field>
          ) : (
            <p className="flex items-center gap-2 rounded-xl bg-raised px-3 py-2.5 text-sm text-muted"><Lock className="size-4" aria-hidden />As notas de saúde só podem ser vistas e editadas por administradores.</p>
          )}
        </div>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
