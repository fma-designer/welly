/*
 * Planos de subscrição e o que cada um inclui. É o único sítio onde se decide o que fica em que plano:
 * o servidor bloqueia as operações e os envios automáticos, e a app mostra o cadeado e o ecrã de mudar de plano.
 */

export type PlanId = 'essencial' | 'estudio' | 'multi';

export const PLANS: Record<PlanId, { id: PlanId; name: string; price: number; rank: number; pitch: string }> = {
  essencial: { id: 'essencial', name: 'Essencial', price: 29, rank: 0, pitch: 'Agenda, presenças e clientes, para espaços a começar.' },
  estudio: { id: 'estudio', name: 'Estúdio', price: 59, rank: 1, pitch: 'Faturação, vagas, acompanhamento e automações para crescer.' },
  multi: { id: 'multi', name: 'Multi-espaço', price: 99, rank: 2, pitch: 'Tudo, com vários espaços na mesma conta e relatórios.' },
};
export const PLAN_ORDER: PlanId[] = ['essencial', 'estudio', 'multi'];
/** Estúdios sem plano gravado (anteriores aos planos) ficam com tudo, para nada deixar de funcionar. */
export const DEFAULT_PLAN: PlanId = 'multi';
/** Pessoas na equipa do plano Essencial. */
export const ESSENTIAL_TEAM_MAX = 3;

export type Feature =
  | 'vagas' | 'acompanhamento' | 'faturacao' | 'despesas' | 'campanhas' | 'tarefas' | 'chat'
  | 'portal' | 'calendario' | 'lembretes' | 'metas' | 'equipaIlimitada'
  | 'multiEstudio' | 'relatorio' | 'pagamentosAuto';

/** Plano mínimo de cada funcionalidade. O que não está aqui (agenda, presenças, clientes, professores, modalidades) é de todos. */
export const FEATURE_PLAN: Record<Feature, PlanId> = {
  vagas: 'estudio',
  acompanhamento: 'estudio',
  faturacao: 'estudio',
  despesas: 'estudio',
  campanhas: 'estudio',
  tarefas: 'estudio',
  chat: 'estudio',
  portal: 'estudio',
  calendario: 'estudio',
  lembretes: 'estudio',
  metas: 'estudio',
  equipaIlimitada: 'estudio',
  multiEstudio: 'multi',
  relatorio: 'multi',
  pagamentosAuto: 'multi',
};

export const FEATURE_LABEL: Record<Feature, string> = {
  vagas: 'Vagas e lista de espera',
  acompanhamento: 'Acompanhamento de clientes',
  faturacao: 'Faturação',
  despesas: 'Despesas e lucro',
  campanhas: 'Campanhas de email',
  tarefas: 'Tarefas',
  chat: 'Chat da equipa',
  portal: 'Link de marcações para os clientes',
  calendario: 'Calendário no telemóvel',
  lembretes: 'Lembretes e parabéns automáticos',
  metas: 'Metas do mês',
  equipaIlimitada: 'Equipa sem limite',
  multiEstudio: 'Vários estúdios',
  relatorio: 'Relatório mensal por email',
  pagamentosAuto: 'Pagamentos confirmados sozinhos (ifthenpay)',
};

export const isPlan = (v: unknown): v is PlanId => v === 'essencial' || v === 'estudio' || v === 'multi';
export const planOf = (v: unknown): PlanId => (isPlan(v) ? v : DEFAULT_PLAN);
export const hasFeature = (plan: unknown, f: Feature) => PLANS[planOf(plan)].rank >= PLANS[FEATURE_PLAN[f]].rank;
/** O que um plano acrescenta ao anterior (para os ecrãs de mudar de plano). */
export const featuresAddedIn = (plan: PlanId) => (Object.keys(FEATURE_PLAN) as Feature[]).filter((f) => FEATURE_PLAN[f] === plan);

/** Operação → funcionalidade de que depende. As leituras que a visão geral usa (dashboard, goals.month) são de todos. */
export function featureOfOp(op: string): Feature | null {
  const [area, name] = op.split('.');
  switch (area) {
    case 'waitlist': return 'vagas';
    case 'followup': return 'acompanhamento';
    case 'billing': return 'faturacao';
    case 'expenses': return 'despesas';
    case 'campaigns': return 'campanhas';
    case 'tasks': return 'tarefas';
    case 'chat': return 'chat';
    case 'report': return 'relatorio';
    case 'payments': return 'faturacao';
    case 'studios': return 'multiEstudio';
    case 'reminders': return name === 'preview' ? null : 'lembretes';
    default: break;
  }
  switch (op) {
    case 'agenda.openings': return 'vagas';
    case 'clients.bookingLink': return 'portal';
    case 'teachers.calendarLink': return 'calendario';
    case 'goals.set': return 'metas';
    case 'studio.create': return 'multiEstudio';
    default: return null;
  }
}

/** Página → funcionalidade (para o cadeado no menu e o ecrã de mudar de plano). */
export const ROUTE_FEATURE: Record<string, Feature> = {
  '/vagas': 'vagas',
  '/lista-de-espera': 'vagas',
  '/acompanhamento': 'acompanhamento',
  '/faturacao': 'faturacao',
  '/despesas': 'despesas',
  '/campanhas': 'campanhas',
  '/tarefas': 'tarefas',
  '/chat': 'chat',
  '/estudios': 'multiEstudio',
};

/** Mensagem do servidor quando o plano não inclui a funcionalidade. */
export const lockedMessage = (f: Feature) => `${FEATURE_LABEL[f]} faz parte do plano ${PLANS[FEATURE_PLAN[f]].name}. Muda de plano na ficha do estúdio.`;
