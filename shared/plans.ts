/**
 * Planos e preços mensais da demo, tirados da tabela de preços real de um estúdio de Pilates (dezembro de 2026).
 * Só planos e preços: nenhum dado de clientes. Os preços estão isentos de IVA, como na faturação original.
 */
export interface Plan {
  name: string;
  price: number;
  /** Aulas por semana. */
  weekly: number;
}

export const PLANS: Plan[] = [
  { name: 'Pilates Mat 1x/semana', price: 54, weekly: 1 },
  { name: 'Pilates Mat 2x/semana', price: 66, weekly: 2 },
  { name: 'Pilates Máquinas 1x/semana', price: 96, weekly: 1 },
  { name: 'Pilates Máquinas 2x/semana', price: 142, weekly: 2 },
  { name: 'Pilates Combinado 2x/semana', price: 128, weekly: 2 },
  { name: 'Pilates Combinado 3x/semana', price: 186, weekly: 3 },
  { name: 'Pilates Fusion 1x/semana', price: 80, weekly: 1 },
  { name: 'Personal Training Mat 1x/semana', price: 150, weekly: 1 },
  { name: 'Personal Training Máquinas 1x/semana', price: 186, weekly: 1 },
  { name: 'Personal Training 2x/semana', price: 400, weekly: 2 },
];

/** Outros itens que aparecem nas faturas. */
export const EXTRA_ITEMS = [
  { name: 'Taxa de suspensão', price: 25 },
  { name: 'Aula avulsa Máquinas', price: 28 },
  { name: 'Aula avulsa Mat', price: 16 },
];

export const planByName = (name: string) => PLANS.find((p) => p.name === name);
