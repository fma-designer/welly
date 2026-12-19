import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Building2, CalendarDays, Euro, Users } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useOp } from '@/lib/hooks';
import { eur0, int, pct, plural } from '@/lib/format';
import { SummaryCards } from '@/components/SummaryCards';
import { useToast } from '@/components/toast';
import { Badge, Button, ErrorBox, PageHeader, Spinner } from '@/components/ui';

/** O mês passado inteiro, para comparar (o mês corrente ainda vai a meio). */
const lastMonth = (n: number) => `mês passado: ${eur0(n)}`;

function Metric({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'alert' }) {
  return (
    <div className="min-w-0 rounded-2xl bg-raised/60 px-4 py-3">
      <dt className="truncate text-xs text-muted">{label}</dt>
      <dd className={`num mt-1 truncate text-lg font-semibold ${tone === 'alert' ? 'text-danger' : 'text-ink'}`}>{value}</dd>
      {hint && <dd className="mt-0.5 truncate text-xs text-muted">{hint}</dd>}
    </div>
  );
}

/** Todos os estúdios lado a lado: clientes, aulas, ocupação, dinheiro e o que precisa de atenção em cada um. */
export function AllStudios() {
  const { switchStudio } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useOp('studios.overview');

  const open = (id: string, name: string, current: boolean) => {
    if (!current) { switchStudio(id); toast(`Estás agora em ${name}.`); }
    nav('/');
  };

  return (
    <div>
      <PageHeader title="Todos os estúdios" description="Os números de cada estúdio, lado a lado." />
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : data && (
        <>
          <SummaryCards label="Total dos estúdios" items={[
            { label: 'Clientes ativos', value: int(data.totals.activeClients), hint: plural(data.totals.trialClients, 'em aula experimental', 'em aula experimental'), icon: <Users />, tone: 'highlight' },
            { label: 'Aulas hoje', value: data.totals.sessionsToday, hint: plural(data.studios.length, 'estúdio', 'estúdios'), icon: <CalendarDays /> },
            data.totals.money
              ? { label: 'Recebido este mês', value: eur0(data.totals.money.collected), hint: data.totals.money.partial ? 'onde és admin' : lastMonth(data.totals.money.collectedLastMonth), icon: <Euro /> }
              : { label: 'Recebido este mês', value: '—', hint: 'visível só para administradores', icon: <Euro /> },
            { label: 'Precisa de atenção', value: data.totals.alerts, hint: 'faltas, packs e atrasos', icon: <AlertTriangle />, tone: data.totals.alerts ? 'alert' : undefined },
          ]} />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {data.studios.map((s) => {
              const alerts = [
                s.alerts.overdue && plural(s.alerts.overdue, 'fatura em atraso', 'faturas em atraso'),
                s.alerts.atRisk && plural(s.alerts.atRisk, 'cliente a faltar', 'clientes a faltar'),
                s.alerts.packsLow && plural(s.alerts.packsLow, 'pack a acabar', 'packs a acabar'),
              ].filter(Boolean) as string[];
              return (
                <section key={s.id} className="panel flex flex-col p-5 sm:p-6" aria-labelledby={`st-${s.id}`}>
                  <div className="mb-4 flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-ink" aria-hidden><Building2 className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <h2 id={`st-${s.id}`} className="truncate font-semibold text-ink">{s.name}</h2>
                      <p className="text-sm text-muted">{[s.city, s.role === 'admin' ? 'Administração' : 'Equipa'].filter(Boolean).join(' · ')}</p>
                    </div>
                    {s.current && <Badge tone="ok">Estás aqui</Badge>}
                  </div>

                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Metric label="Clientes ativos" value={int(s.activeClients)} hint={s.trialClients ? `+${s.trialClients} em experimental` : undefined} />
                    <Metric label="Ocupação semanal" value={pct(s.occupancy)} hint={plural(s.sessionsToday, 'aula hoje', 'aulas hoje')} />
                    <Metric label="Assiduidade 30 dias" value={pct(s.attendanceRate)} hint={s.waiting ? `${s.waiting} à espera de vaga` : 'ninguém à espera'} />
                    {s.money ? (
                      <>
                        <Metric label="Recebido este mês" value={eur0(s.money.collected)} hint={lastMonth(s.money.collectedLastMonth)} />
                        <Metric label="Por receber" value={eur0(s.money.pending)} hint={s.money.overdue ? `${eur0(s.money.overdue)} em atraso` : 'nada em atraso'} tone={s.money.overdue ? 'alert' : undefined} />
                      </>
                    ) : (
                      <Metric label="Faturação" value="—" hint="só para admins" />
                    )}
                    <Metric label="Tarefas abertas" value={s.openTasks} />
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line/60 pt-4">
                    <p className="min-w-[14rem] flex-1 text-sm">
                      {alerts.length
                        ? <span className="flex items-start gap-2 text-ink"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />{alerts.join(', ')}</span>
                        : <span className="text-muted">Nada a precisar de atenção.</span>}
                    </p>
                    <Button size="sm" icon={<ArrowRight className="size-4" />} onClick={() => open(s.id, s.name, s.current)}>
                      {s.current ? 'Ir para a visão geral' : 'Abrir este estúdio'}
                    </Button>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
