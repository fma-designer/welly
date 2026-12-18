import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Check, Lock, Sparkles } from 'lucide-react';
import { FEATURE_LABEL, FEATURE_PLAN, ESSENTIAL_TEAM_MAX, PLANS, PLAN_ORDER, featuresAddedIn, type Feature, type PlanId } from '@shared/plans';
import { useApp } from '@/lib/app';
import { useMutation } from '@/lib/hooks';
import { useToast } from './toast';
import { Badge, Button, cx } from './ui';

/** O que vem em todos os planos (não está no mapa de funcionalidades porque nunca fica fechado). */
const BASE = ['Agenda e presenças', 'Clientes e fichas', 'Professores e modalidades', 'Visão geral do dia', `Equipa até ${ESSENTIAL_TEAM_MAX} pessoas`];

/** Lista do que cada plano inclui: o Essencial mostra a base, os outros o que acrescentam ao anterior. */
function planLines(p: PlanId): string[] {
  if (p === 'essencial') return BASE;
  const prev = PLANS[PLAN_ORDER[PLANS[p].rank - 1]].name;
  return [`Tudo do ${prev}`, ...featuresAddedIn(p).map((f) => FEATURE_LABEL[f])];
}

function usePlanChange() {
  const { run, pending } = useMutation();
  const toast = useToast();
  const change = async (plan: PlanId) => {
    try { await run('studio.setPlan', { plan }); toast(`O estúdio está agora no plano ${PLANS[plan].name}.`); } catch (e) { toast((e as Error).message, 'error'); }
  };
  return { change, pending };
}

/** Os três planos lado a lado, com o atual marcado e (para administradores) o botão de mudar. */
export function PlanCards({ highlight }: { highlight?: PlanId }) {
  const { plan, isAdmin, mode } = useApp();
  const { change, pending } = usePlanChange();
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {PLAN_ORDER.map((id) => {
        const p = PLANS[id];
        const current = id === plan;
        const up = p.rank > PLANS[plan].rank;
        return (
          <div key={id} className={cx('flex flex-col rounded-3xl border-[1.5px] p-5', current ? 'border-ink bg-surface' : highlight === id ? 'border-accent bg-accent/10' : 'border-line bg-surface')}>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-ink">{p.name}</h3>
              {current && <Badge tone="accent">O teu plano</Badge>}
            </div>
            <p className="mt-1 text-sm text-muted">{p.pitch}</p>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-ink">{p.price} €<span className="text-sm font-normal text-muted"> / mês</span></p>
            <ul className="mt-3 flex-1 space-y-1.5 text-sm">
              {planLines(id).map((l) => (
                <li key={l} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /><span className="text-ink">{l}</span></li>
              ))}
            </ul>
            {!current && isAdmin && (
              <Button className="mt-4" variant={up ? 'primary' : 'secondary'} disabled={pending} onClick={() => change(id)}>
                {up ? `Mudar para ${p.name}` : `Descer para ${p.name}`}
              </Button>
            )}
          </div>
        );
      })}
      {mode === 'demo' && <p className="text-xs text-muted md:col-span-3">Na demonstração podes trocar de plano à vontade para ver o que muda. Nada é cobrado.</p>}
    </div>
  );
}

/** Secção «Plano» da ficha do estúdio. */
export function PlanPanel() {
  const { plan } = useApp();
  const { hash } = useLocation();
  const ref = useRef<HTMLElement>(null);
  // «Ver planos» leva à ficha do estúdio já nesta secção.
  useEffect(() => { if (hash === '#plano') ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [hash]);
  return (
    <section ref={ref} className="panel scroll-mt-20 p-5 sm:p-6" aria-labelledby="plano-titulo" id="plano">
      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span className="mt-0.5 shrink-0 text-ink [&>svg]:size-5" aria-hidden><Sparkles /></span>
        <div className="min-w-0 flex-1 basis-[calc(100%-2.75rem)] sm:basis-0">
          <h2 id="plano-titulo" className="font-semibold text-ink">Plano</h2>
          <p className="mt-0.5 text-sm text-muted">Este estúdio está no plano {PLANS[plan].name}. Mudar de plano abre ou fecha as ferramentas logo, sem perder dados.</p>
        </div>
      </div>
      <PlanCards />
    </section>
  );
}

/** Ecrã de uma página que o plano não inclui: o que é, em que plano está e como lá chegar. */
export function LockedPage({ feature }: { feature: Feature }) {
  const { isAdmin } = useApp();
  const need = FEATURE_PLAN[feature];
  return (
    <div className="mx-auto max-w-5xl space-y-6 py-4">
      <div className="panel flex flex-col items-start gap-3 p-6 sm:p-8">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Lock className="size-5" aria-hidden /></span>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{FEATURE_LABEL[feature]} faz parte do plano {PLANS[need].name}</h1>
        <p className="max-w-xl text-muted">
          {isAdmin ? 'Muda de plano aqui e a página abre logo. Os dados que já tens ficam como estão.' : 'Pede a um administrador do estúdio para mudar de plano.'}
        </p>
      </div>
      <PlanCards highlight={need} />
    </div>
  );
}

/** Cadeado pequeno ao lado de uma opção fechada no menu. */
export const LockMark = ({ className }: { className?: string }) => <Lock className={cx('ml-auto size-3.5 shrink-0 text-muted/70', className)} aria-label="Fora do plano" />;
