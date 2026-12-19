// Ajudas dos testes: uma base de dados de demonstração em memória, numa data fixa, e um contexto por perfil.
import { MemoryDb } from '../shared/db';
import { buildSeed, DEMO_STUDIO_ID } from '../shared/seed';
import { runOp, type OpInput, type OpName, type OpOutput } from '../shared/services';
import type { Ctx, OutgoingEmail } from '../shared/types';

/** Sexta-feira, 18 de dezembro de 2026, 10:00 (hora local). */
export const NOW = new Date(2026, 11, 18, 10, 0, 0);

export function setup(now = NOW) {
  const db = new MemoryDb(buildSeed(now));
  const sent: OutgoingEmail[] = [];
  const ctxFor = (staffId = 'stf_marta', extra: Partial<Ctx> = {}): Ctx => ({
    user: db.get('staff', staffId)!, now, studioId: DEMO_STUDIO_ID, ...extra,
  });
  const op = <K extends OpName>(name: K, input: OpInput<K>, ctx: Ctx = ctxFor()) => runOp(db, ctx, name, input) as OpOutput<K>;
  return { db, sent, ctxFor, op, now };
}
