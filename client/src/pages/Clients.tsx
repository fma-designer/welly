import { todayISO } from '@shared/dates';
import { discountText } from '@/components/DiscountFields';
import { useState } from 'react';
import { SummaryCards } from '@/components/SummaryCards';
import { PauseCircle, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Plus, Search, ShieldAlert, Users } from 'lucide-react';
import type { ClientStatus } from '@shared/types';
import { useOp } from '@/lib/hooks';
import { dateShort } from '@/lib/format';
import { Avatar, Badge, Button, Empty, ErrorBox, Input, PageHeader, Segmented, Spinner } from '@/components/ui';
import { ClientForm, STATUS_LABEL } from '@/components/ClientForm';
import { PackBadge } from '@/components/Pack';

export const STATUS_TONE: Record<ClientStatus, 'ok' | 'accent' | 'warn' | 'neutral'> = { ativo: 'ok', experimental: 'accent', pausado: 'warn', inativo: 'neutral' };

export function Clients() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'todos' | ClientStatus>('todos');
  const [creating, setCreating] = useState(false);
  const nav = useNavigate();
  const { data, error, loading, reload } = useOp('clients.list', { search, status });
  const all = useOp('clients.list', {}).data;

  return (
    <div>
      <PageHeader
        title="Clientes"
        description="Fichas, consentimentos e histórico de cada pessoa."
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nova ficha</Button>}
      />
      {all && (() => {
        const atRisk = all.filter((c) => c.status === 'ativo' && c.absenceStreak >= 2).length;
        return (
          <SummaryCards items={[
            { label: 'Clientes ativos', value: all.filter((c) => c.status === 'ativo').length, hint: `${all.filter((c) => !c.anonymizedAt).length} fichas no total`, icon: <Users />, tone: 'highlight' },
            { label: 'Em aula experimental', value: all.filter((c) => c.status === 'experimental').length, icon: <Sparkles /> },
            { label: 'Pausados ou inativos', value: all.filter((c) => c.status === 'pausado' || c.status === 'inativo').length, icon: <PauseCircle /> },
            { label: 'Com faltas seguidas', value: atRisk, hint: 'duas ou mais faltas', icon: <AlertTriangle />, tone: atRisk ? 'alert' : undefined },
          ]} />
        );
      })()}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input aria-label="Procurar clientes" placeholder="Procurar por nome, email, telemóvel ou NIF" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Segmented label="Filtrar por estado" value={status} onChange={setStatus} options={[
          { value: 'todos', label: 'Todos' }, { value: 'ativo', label: 'Ativos' }, { value: 'experimental', label: 'Experimentais' },
          { value: 'pausado', label: 'Pausados' }, { value: 'inativo', label: 'Inativos' },
        ]} />
      </div>

      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : (
        <div className="panel overflow-hidden">
          {data && data.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-line/70 text-left text-xs text-muted">
                    <th className="px-4 py-3 font-medium">Nome</th>
                    <th className="px-4 py-3 font-medium">Telemóvel</th>
                    <th className="px-4 py-3 font-medium">Plano</th>
                    <th className="px-4 py-3 font-medium">Estado</th>
                    <th className="px-4 py-3 font-medium">Última visita</th>
                    <th className="px-4 py-3 text-right font-medium">Visitas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/50">
                  {data.map((c) => (
                    <tr key={c.id} onClick={() => nav(`/clientes/${c.id}`)} className="cursor-pointer transition-colors hover:bg-raised/60">
                      <td className="px-4 py-3">
                        <a href={`/clientes/${c.id}`} onClick={(e) => { e.preventDefault(); nav(`/clientes/${c.id}`); }} className="flex items-center gap-3 focus-visible:outline-offset-4">
                          <Avatar name={c.name} size="sm" tone="ink" />
                          <span className="min-w-0">
                            <span className="flex items-center gap-2 font-medium text-ink">
                              <span className="truncate">{c.name}</span>
                              {c.absenceStreak >= 2 && <span title={`${c.absenceStreak} faltas seguidas`}><AlertTriangle className={c.absenceStreak >= 3 ? 'size-3.5 text-danger' : 'size-3.5 text-warn'} aria-label={`${c.absenceStreak} faltas seguidas`} /></span>}
                              {!c.consentData && <span title="Sem consentimento RGPD"><ShieldAlert className="size-3.5 text-danger" aria-label="Sem consentimento RGPD" /></span>}
                            </span>
                            <span className="block truncate text-xs text-muted">{c.email || '—'}</span>
                          </span>
                        </a>
                      </td>
                      <td className="num whitespace-nowrap px-4 py-3 text-muted">{c.phone || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3">{c.plan}{c.pack && <PackBadge pack={c.pack} className="ml-2" />}{c.discountType && <span className="num ml-2 text-xs text-muted" title={c.discountReason}>{discountText(c.discountType, c.discountValue)}</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3"><Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>{c.leavingOn && <span className="num ml-2 text-xs text-warn" title={c.leavingReason}>{c.leavingOn >= todayISO() ? 'sai' : 'saiu'} a {dateShort(c.leavingOn)}</span>}</td>
                      <td className="num whitespace-nowrap px-4 py-3 text-muted">{c.lastVisit ? dateShort(c.lastVisit) : 'Ainda não veio'}</td>
                      <td className="num px-4 py-3 text-right">{c.visits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon={<Users className="size-5" />} title={search ? 'Ninguém com esse nome' : 'Ainda não há clientes'} action={!search && <Button variant="primary" onClick={() => setCreating(true)}>Criar a primeira ficha</Button>}>
              {search ? 'Experimenta procurar pelo telemóvel ou pelo NIF.' : 'Começa por criar a ficha de quem vem à primeira aula.'}
            </Empty>
          )}
        </div>
      )}
      {data && <p className="mt-3 text-xs text-muted">{data.length} {data.length === 1 ? 'cliente' : 'clientes'}</p>}
      {creating && <ClientForm open onClose={() => setCreating(false)} onSaved={(c) => nav(`/clientes/${c.id}`)} />}
    </div>
  );
}
