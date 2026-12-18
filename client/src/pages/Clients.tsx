import { todayISO } from '@shared/dates';
import { discountText } from '@/components/DiscountFields';
import { useMemo, useState } from 'react';
import { SummaryCards } from '@/components/SummaryCards';
import { PauseCircle, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowDown, ArrowUp, Download, Plus, Search, ShieldAlert, Users } from 'lucide-react';
import { STATIC } from '@/lib/env';
import { downloadCsv, toTsv, type Cell } from '@/lib/csv';
import { useToast } from '@/components/toast';
import type { ClientStatus } from '@shared/types';
import { useOp } from '@/lib/hooks';
import { dateShort } from '@/lib/format';
import { Avatar, Badge, Button, Empty, ErrorBox, Input, Modal, PageHeader, Segmented, Spinner, cx } from '@/components/ui';
import { ClientForm, STATUS_LABEL } from '@/components/ClientForm';
import { PackBadge } from '@/components/Pack';

export const STATUS_TONE: Record<ClientStatus, 'ok' | 'accent' | 'warn' | 'neutral'> = { ativo: 'ok', experimental: 'accent', pausado: 'warn', inativo: 'neutral' };

type SortKey = 'name' | 'phone' | 'plan' | 'status' | 'lastVisit' | 'visits';
const STATUS_ORDER: Record<ClientStatus, number> = { ativo: 0, experimental: 1, pausado: 2, inativo: 3 };

/** Cabeçalho que ordena a tabela: um clique ordena, outro inverte. */
function SortTh({ k, sort, onSort, children, right }: { k: SortKey; sort: { key: SortKey; dir: 1 | -1 } | null; onSort: (k: SortKey) => void; children: React.ReactNode; right?: boolean }) {
  const on = sort?.key === k;
  const Icon = on && sort!.dir === -1 ? ArrowDown : ArrowUp;
  return (
    <th className={cx('px-4 py-3 font-medium', right && 'text-right')} aria-sort={on ? (sort!.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(k)} className={cx('inline-flex items-center gap-1 rounded hover:text-ink', on && 'text-ink', right && 'flex-row-reverse')}>
        {children}
        <Icon className={cx('size-3.5', !on && 'opacity-0')} aria-hidden />
      </button>
    </th>
  );
}

export function Clients() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'todos' | ClientStatus>('todos');
  const [creating, setCreating] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);
  const [copied, setCopied] = useState('');
  const nav = useNavigate();
  const toast = useToast();
  const { data: raw, error, loading, reload } = useOp('clients.list', { search, status });
  const all = useOp('clients.list', {}).data;

  const data = useMemo(() => {
    if (!raw || !sort) return raw;
    const val = (c: NonNullable<typeof raw>[number]): string | number => {
      switch (sort.key) {
        case 'name': return c.name;
        case 'phone': return c.phone || '';
        case 'plan': return c.plan || '';
        case 'status': return STATUS_ORDER[c.status];
        case 'lastVisit': return c.lastVisit || '';
        case 'visits': return c.visits;
      }
    };
    return [...raw].sort((a, b) => {
      const x = val(a), y = val(b);
      // Vazios ficam sempre no fim.
      if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt', { numeric: true });
      return d * sort.dir || a.name.localeCompare(b.name, 'pt');
    });
  }, [raw, sort]);
  const onSort = (key: SortKey) => setSort((s) => s?.key === key ? (s.dir === 1 ? { key, dir: -1 } : null) : { key, dir: key === 'visits' || key === 'lastVisit' ? -1 : 1 });

  function exportRows(): Cell[][] {
    return [
      ['Nome', 'Email', 'Telemóvel', 'NIF', 'Plano', 'Estado', 'Última visita', 'Visitas', 'Faltas seguidas', 'Consentimento RGPD'],
      ...(data ?? []).map((c) => [c.name, c.email, c.phone, c.nif, c.plan, STATUS_LABEL[c.status], c.lastVisit ?? '', c.visits, c.absenceStreak, c.consentData]),
    ];
  }
  async function exportList() {
    if (!data?.length) return;
    if (STATIC) {
      // A versão online não descarrega ficheiros: copia a tabela para colar no Excel.
      const text = toTsv(exportRows());
      try { await navigator.clipboard.writeText(text); toast(`Lista copiada (${data.length} clientes). Cola numa folha de Excel.`); } catch { setCopied(text); }
      return;
    }
    downloadCsv(`welly-clientes-${todayISO()}.csv`, exportRows());
    toast(`Lista exportada: ${data.length} ${data.length === 1 ? 'cliente' : 'clientes'}.`);
  }

  return (
    <div>
      <PageHeader
        title="Clientes"
        description="Fichas, consentimentos e histórico de cada pessoa."
        actions={<>
          <Button icon={<Download className="size-4" />} onClick={exportList} disabled={!data?.length}>{STATIC ? 'Copiar para Excel' : 'Exportar para Excel'}</Button>
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Nova ficha</Button>
        </>}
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
                    <SortTh k="name" sort={sort} onSort={onSort}>Nome</SortTh>
                    <SortTh k="phone" sort={sort} onSort={onSort}>Telemóvel</SortTh>
                    <SortTh k="plan" sort={sort} onSort={onSort}>Plano</SortTh>
                    <SortTh k="status" sort={sort} onSort={onSort}>Estado</SortTh>
                    <SortTh k="lastVisit" sort={sort} onSort={onSort}>Última visita</SortTh>
                    <SortTh k="visits" sort={sort} onSort={onSort} right>Visitas</SortTh>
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
      {copied && (
        <Modal open onClose={() => setCopied('')} title="Copiar a lista" description="Seleciona tudo, copia e cola numa folha de Excel.">
          <textarea readOnly className="field num h-64 w-full font-mono text-xs" value={copied} onFocus={(e) => e.currentTarget.select()} />
        </Modal>
      )}
      {creating && <ClientForm open onClose={() => setCreating(false)} onSaved={(c) => nav(`/clientes/${c.id}`)} />}
    </div>
  );
}
