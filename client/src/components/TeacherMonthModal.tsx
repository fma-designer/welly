import { Download, Repeat2 } from 'lucide-react';
import { useOp } from '@/lib/hooks';
import { STATIC } from '@/lib/env';
import { dateShort, eur, monthLabel } from '@/lib/format';
import { downloadCsv, toTsv, type Cell } from '@/lib/csv';
import { useToast } from './toast';
import { Badge, Button, ErrorBox, Modal, Spinner } from './ui';

/** Horas em texto: 90 → «1h30», 60 → «1h». */
export const hoursLabel = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;

const STATUS: Record<string, { label: string; tone?: 'ok' | 'warn' }> = {
  dada: { label: 'Dada', tone: 'ok' },
  prevista: { label: 'Prevista' },
  cancelada: { label: 'Cancelada', tone: 'warn' },
  entregue: { label: 'Entregue' },
};

/** Copia (na versão online) ou descarrega uma tabela para o Excel. */
export async function exportTable(name: string, rows: Cell[][], toast: ReturnType<typeof useToast>, what: string) {
  if (STATIC) {
    try { await navigator.clipboard.writeText(toTsv(rows)); toast(`${what} copiado. Cola numa folha de Excel.`); } catch { toast('Não foi possível copiar. Tenta noutro navegador.', 'error'); }
    return;
  }
  downloadCsv(name, rows);
  toast(`${what} exportado.`);
}

/** O mês de um professor aula a aula, com substituições e o que há a pagar. */
export function TeacherMonthModal({ teacherId, month, onClose }: { teacherId: string; month: string; onClose: () => void }) {
  const toast = useToast();
  const { data, error, reload } = useOp('teachers.month', { id: teacherId, month });
  const p = data?.payroll;

  const exportRows = (): Cell[][] => !data ? [] : [
    ['Data', 'Início', 'Fim', 'Modalidade', 'Sala', 'Estado', 'Substituição', 'Presentes', 'Inscritos', ...(data.payHidden ? [] : ['Valor (€)'])],
    ...data.rows.map((r) => [r.date, r.startTime, r.endTime, r.modality, r.room, STATUS[r.status].label,
      r.swapWith ? (r.status === 'entregue' ? `Dada por ${r.swapWith}` : `No lugar de ${r.swapWith}`) : '', r.present, r.booked, ...(data.payHidden ? [] : [r.amount])]),
  ];

  return (
    <Modal open wide onClose={onClose} title={data ? data.teacher.name : 'Professor'}
      description={monthLabel(month).replace(/^./, (c) => c.toUpperCase())}
      footer={<>
        <Button onClick={onClose}>Fechar</Button>
        <Button variant="primary" icon={<Download className="size-4" />} disabled={!data?.rows.length}
          onClick={() => data && exportTable(`welly-${data.teacher.name.toLowerCase().replace(/\s+/g, '-')}-${month}.csv`, exportRows(), toast, 'Mês do professor')}>
          {STATIC ? 'Copiar para Excel' : 'Exportar para Excel'}
        </Button>
      </>}>
      {error ? <ErrorBox message={error} onRetry={reload} /> : !data || !p ? <Spinner /> : (
        <>
          <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Aulas dadas', `${p.sessionsDone} de ${p.sessionsPlanned}`],
              ['Horas dadas', hoursLabel(p.minutesDone)],
              ['Substituições', [p.covered && `${p.covered} coberta${p.covered > 1 ? 's' : ''}`, p.handedOver && `${p.handedOver} entregue${p.handedOver > 1 ? 's' : ''}`].filter(Boolean).join(' · ') || 'Nenhuma'],
              ['A pagar até hoje', data.payHidden ? '—' : eur(p.amountDue)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-raised/60 px-4 py-3">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="num mt-1 font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          {!data.payHidden && (
            <p className="mb-4 text-sm text-muted">
              {data.teacher.payType === 'fixed'
                ? `Remuneração fixa de ${eur(data.teacher.fixedMonthly)} por mês, independentemente das aulas dadas.`
                : `${eur(data.teacher.perSessionRate)} por aula dada. As substituições contam para quem deu a aula. Se todas as previstas acontecerem: ${eur(p.amountProjected)}.`}
            </p>
          )}
          {data.rows.length ? (
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="border-b border-line/70 text-left text-xs text-muted">
                  <th className="px-2 py-2 font-medium">Dia</th>
                  <th className="px-2 py-2 font-medium">Aula</th>
                  <th className="px-2 py-2 font-medium">Estado</th>
                  <th className="px-2 py-2 text-right font-medium">Presentes</th>
                  {!data.payHidden && <th className="px-2 py-2 text-right font-medium">Valor</th>}
                </tr></thead>
                <tbody className="divide-y divide-line/50">
                  {data.rows.map((r) => (
                    <tr key={r.key} className={r.status === 'cancelada' || r.status === 'entregue' ? 'text-muted' : ''}>
                      <td className="num whitespace-nowrap px-2 py-2">{dateShort(r.date)} · {r.startTime}</td>
                      <td className="px-2 py-2">
                        <span className="block">{r.modality}</span>
                        {r.swapWith && <span className="flex items-center gap-1 text-xs text-muted"><Repeat2 className="size-3.5" aria-hidden />{r.status === 'entregue' ? `Dada por ${r.swapWith}` : `No lugar de ${r.swapWith}`}</span>}
                      </td>
                      <td className="px-2 py-2"><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></td>
                      <td className="num px-2 py-2 text-right">{r.status === 'dada' ? `${r.present} / ${r.booked}` : '—'}</td>
                      {!data.payHidden && <td className="num whitespace-nowrap px-2 py-2 text-right">{r.amount ? eur(r.amount) : '—'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-muted">Sem aulas neste mês.</p>}
        </>
      )}
    </Modal>
  );
}
