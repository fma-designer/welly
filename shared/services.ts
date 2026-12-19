// Camada de serviços partilhada. Corre no servidor (sobre SQLite) e no browser em Modo Demo
// (sobre localStorage). Toda a regra de negócio vive aqui, para que os dois modos se comportem igual.

import { scopedDb, type Db } from './db';
import type {
  Activity, Attendance, AttendanceStatus, ChatMessage, Client, ClientContact, ClientView, ContactChannel, Ctx, FollowUpReason, DayPart, Invoice,
  InvoiceItem, MbwayRequest, Modality, PackBalance, Booking, Reminder, PaymentMethod, PublicStaff, Receipt, Series, Session, Staff, Task, TaskPriority,
  Campaign, CampaignKind, ClientStatus, DiscountType, Expense, ExpenseCategory, Membership, OutgoingEmail, MonthlyGoal, Role, Studio, TaskStatus, Teacher, WaitlistEntry, WaitlistStatus,
} from './types';
import { addDays, addMinutes, diffDays, isoWeekday, monthBounds, nowTime, startOfWeek, todayISO } from './dates';
import { leavingMap, parseSessionKey, peakFrom, projectOne, projectSessions, seatedOn, sessionKey } from './projection';
import { buildIcs, type IcsEvent } from './ics';
import { formatMbReference, isMbEntity, isMbSubEntity, mbReference } from './multibanco';
import { isValidBic, isValidCae, isValidCreditorId, isValidIban, isValidNif, isValidPostalCodePT } from './validation';

import { ApiError, asMember, resolveStudioId } from './access';
import { ESSENTIAL_TEAM_MAX, PLANS as SUB_PLANS, featureOfOp, hasFeature, isPlan, lockedMessage, planOf, type Feature, type PlanId } from './plans';
export { ApiError, asMember, resolveStudioId };

export const uid = (prefix: string) =>
  `${prefix}_${(globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 12)}`;

const iso = (ctx: Ctx) => ctx.now.toISOString();
const today = (ctx: Ctx) => todayISO(ctx.now);
const round2 = (n: number) => Math.round(n * 100) / 100;
const eurS = (n: number) => n.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
const ptDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function requireAdmin(ctx: Ctx, what = 'esta ação') {
  if (ctx.user.role !== 'admin') throw new ApiError(403, `Só administradores podem fazer ${what}.`);
}

function must<T>(v: T | undefined | null, what: string): T {
  if (v === undefined || v === null) throw new ApiError(404, `${what} não encontrado.`);
  return v;
}

function required(value: unknown, label: string): string {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) throw new ApiError(400, `Falta preencher: ${label}.`);
  return s;
}

function log(db: Db, ctx: Ctx, kind: Activity['kind'], message: string) {
  db.insert('activity', { id: uid('act'), kind, message, createdAt: iso(ctx) });
}

export const publicStaff = (s: Staff): PublicStaff => {
  const { passwordHash: _omit, ...rest } = s;
  void _omit;
  return rest;
};

/* ───────────────────────────── Equipa ───────────────────────────── */

/** Regras da palavra-passe, iguais no servidor e na interface. Devolve o problema ou null. */
export function passwordProblem(next: string, ctx: { email?: string; current?: string } = {}): string | null {
  if (next.length < 10) return 'Usa pelo menos 10 caracteres.';
  if (next.length > 200) return 'Demasiado longa (máx. 200 caracteres).';
  if (ctx.current && next === ctx.current) return 'Tem de ser diferente da atual.';
  if (/^welly-\w{4}-\w{4}$/.test(next)) return 'Escolhe uma palavra-passe tua, não a temporária.';
  const lower = next.toLowerCase();
  const local = (ctx.email ?? '').split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) return 'Não uses o teu email na palavra-passe.';
  if (['welly2026', 'password12', '1234567890', 'qwertyuiop', 'palavrapasse'].includes(lower) || /^(.)\1+$/.test(next)) return 'É demasiado fácil de adivinhar.';
  return null;
}

const STAFF_COLORS = ['#6980FD', '#38bdf8', '#f59e8b', '#34d399', '#f472b6', '#fbbf24', '#c084fc', '#2dd4bf'];

/** Palavra-passe temporária legível (sem caracteres ambíguos), gerada com o gerador criptográfico. */
function tempPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  const s = [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
  return `welly-${s.slice(0, 4)}-${s.slice(4)}`;
}

const membershipIn = (s: Staff, studioId: string) => (s.memberships ?? []).find((m) => m.studioId === studioId);
const adminCount = (db: Db, studioId: string) => db.all('staff').filter((s) => membershipIn(s, studioId)?.role === 'admin').length;
const roleLabel = (r: Role) => (r === 'admin' ? 'administrador/a' : 'equipa');

function teamMember(s: Staff, studioId: string, meId: string) {
  const m = membershipIn(s, studioId)!;
  return {
    id: s.id, name: s.name, email: s.email, color: s.color, role: m.role, title: m.title,
    you: s.id === meId, otherStudios: (s.memberships ?? []).length - 1,
  };
}

const team = {
  /** A conta autenticada com todos os acessos (para a interface se atualizar depois de mudanças de papel). */
  me(db: Db, ctx: Ctx) {
    return publicStaff(must(db.get('staff', ctx.user.id), 'Utilizador'));
  },
  list(db: Db, ctx: Ctx) {
    return db.all('staff')
      .filter((s) => membershipIn(s, ctx.studioId))
      .map((s) => teamMember(s, ctx.studioId, ctx.user.id))
      .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name, 'pt') : a.role === 'admin' ? -1 : 1));
  },
  /** Dá acesso a este estúdio. Se o email já tiver conta (noutro estúdio), liga essa conta em vez de criar outra. */
  add(db: Db, ctx: Ctx, input: { name?: string; email: string; role?: Role; title?: string }) {
    requireAdmin(ctx, 'a gestão da equipa');
    const email = required(input.email, 'email').toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new ApiError(400, 'O email não parece válido.');
    const role: Role = input.role === 'admin' ? 'admin' : 'member';
    const title = (input.title ?? '').trim().slice(0, 60) || (role === 'admin' ? 'Administração' : 'Equipa');
    const membership: Membership = { studioId: ctx.studioId, role, title };
    const st = currentStudio(db, ctx);
    if (!hasFeature(st.subscription, 'equipaIlimitada') && db.all('staff').filter((x) => membershipIn(x, ctx.studioId)).length >= ESSENTIAL_TEAM_MAX) {
      throw new ApiError(402, `O plano Essencial tem até ${ESSENTIAL_TEAM_MAX} pessoas na equipa. Para juntar mais, muda para o plano Estúdio.`);
    }
    const existing = db.all('staff').find((s) => s.email.toLowerCase() === email);
    if (existing) {
      if (membershipIn(existing, ctx.studioId)) throw new ApiError(409, `${existing.name.split(' ')[0]} já faz parte desta equipa.`);
      const updated = db.update('staff', existing.id, { memberships: [...(existing.memberships ?? []), membership] });
      log(db, ctx, 'cliente', `${existing.name} passou a ter acesso a este estúdio (${roleLabel(role)}).`);
      return { member: teamMember(updated, ctx.studioId, ctx.user.id), tempPassword: null as string | null, linked: true };
    }
    const name = required(input.name, 'nome');
    const password = ctx.hashPassword ? tempPassword() : null;
    const row: Staff = {
      id: uid('stf'), name, email, role, title, color: STAFF_COLORS[db.all('staff').length % STAFF_COLORS.length],
      memberships: [membership], passwordHash: password && ctx.hashPassword ? ctx.hashPassword(password) : null,
      mustChangePassword: !!password,
    };
    db.insert('staff', row);
    log(db, ctx, 'cliente', `${name} entrou na equipa (${roleLabel(role)}).`);
    return { member: teamMember(row, ctx.studioId, ctx.user.id), tempPassword: password, linked: false };
  },
  update(db: Db, ctx: Ctx, input: { id: string; role?: Role; title?: string }) {
    requireAdmin(ctx, 'a gestão da equipa');
    const s = must(db.get('staff', input.id), 'Pessoa');
    const m = membershipIn(s, ctx.studioId);
    if (!m) throw new ApiError(404, 'Essa pessoa não faz parte desta equipa.');
    const role: Role = input.role === undefined ? m.role : input.role === 'admin' ? 'admin' : 'member';
    if (m.role === 'admin' && role !== 'admin' && adminCount(db, ctx.studioId) <= 1)
      throw new ApiError(409, 'Tem de ficar pelo menos um administrador neste estúdio.');
    const title = input.title === undefined ? m.title : input.title.trim().slice(0, 60) || m.title;
    const updated = db.update('staff', s.id, {
      memberships: s.memberships.map((x) => (x.studioId === ctx.studioId ? { ...x, role, title } : x)),
    });
    if (role !== m.role) log(db, ctx, 'cliente', `${s.name} passou a ${roleLabel(role)} neste estúdio.`);
    return teamMember(updated, ctx.studioId, ctx.user.id);
  },
  /** Gera uma palavra-passe temporária nova (para quem se esqueceu) e termina as sessões abertas dessa pessoa. */
  resetPassword(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'a gestão da equipa');
    if (!ctx.hashPassword) throw new ApiError(400, 'No Modo Demo não há palavras-passe: entra-se escolhendo o perfil.');
    if (input.id === ctx.user.id) throw new ApiError(409, 'Para a tua própria conta usa "Mudar palavra-passe" no teu menu.');
    const s = must(db.get('staff', input.id), 'Pessoa');
    if (!membershipIn(s, ctx.studioId)) throw new ApiError(404, 'Essa pessoa não faz parte desta equipa.');
    const password = tempPassword();
    db.update('staff', s.id, { passwordHash: ctx.hashPassword(password), mustChangePassword: true });
    ctx.revokeSessions?.(s.id);
    log(db, ctx, 'cliente', `${ctx.user.name} repôs a palavra-passe de ${s.name}.`);
    return { name: s.name, email: s.email, tempPassword: password };
  },
  /** Retira o acesso a este estúdio. A conta mantém-se nos outros estúdios a que pertence. */
  remove(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'a gestão da equipa');
    if (input.id === ctx.user.id) throw new ApiError(409, 'Não podes retirar o teu próprio acesso. Pede a outro administrador.');
    const s = must(db.get('staff', input.id), 'Pessoa');
    const m = membershipIn(s, ctx.studioId);
    if (!m) throw new ApiError(404, 'Essa pessoa não faz parte desta equipa.');
    if (m.role === 'admin' && adminCount(db, ctx.studioId) <= 1) throw new ApiError(409, 'Tem de ficar pelo menos um administrador neste estúdio.');
    db.update('staff', s.id, { memberships: s.memberships.filter((x) => x.studioId !== ctx.studioId) });
    log(db, ctx, 'cliente', `${s.name} deixou de ter acesso a este estúdio.`);
    return { ok: true };
  },
};

/* ───────────────────────────── Estúdio ───────────────────────────── */

/** Estúdio ativo do pedido. */
export function currentStudio(db: Db, ctx: Ctx): Studio {
  return must(db.get('studios', ctx.studioId), 'Estúdio');
}

export const VAT_EXEMPTIONS: Record<string, string> = {
  M10: 'Regime de isenção (art. 53.º do CIVA)',
  M07: 'Isento nos termos do art. 9.º do CIVA',
};

function studioReadiness(s: Studio) {
  const company = [
    { key: 'legalName', label: 'Denominação social', ok: !!s.legalName.trim() },
    { key: 'nif', label: 'NIF válido', ok: isValidNif(s.nif) },
    { key: 'address', label: 'Morada fiscal completa', ok: !!s.address.trim() && !!s.city.trim() && (s.country !== 'PT' || isValidPostalCodePT(s.postalCode)) },
  ];
  return {
    accounting: [
      ...company,
      { key: 'vatRegime', label: 'Regime de IVA', ok: s.vatRegime === 'normal' ? s.defaultVatRate > 0 : !!s.vatExemptionCode },
      { key: 'accountingProvider', label: 'Programa de faturação', ok: s.accountingProvider !== 'nenhum' },
      { key: 'accountingCompanyId', label: 'ID da empresa no programa', ok: !!s.accountingCompanyId.trim() },
    ],
    sepa: [
      ...company,
      { key: 'accountHolder', label: 'Titular da conta', ok: !!s.accountHolder.trim() },
      { key: 'iban', label: 'IBAN válido', ok: isValidIban(s.iban) },
      { key: 'bic', label: 'BIC/SWIFT válido', ok: isValidBic(s.bic) },
      { key: 'sepaCreditorId', label: 'Identificador de credor SEPA', ok: isValidCreditorId(s.sepaCreditorId) },
      { key: 'paymentProvider', label: 'Prestador de pagamentos', ok: s.paymentProvider !== 'nenhum' },
    ],
  };
}

type StudioInput = Partial<Omit<Studio, 'id' | 'updatedAt' | 'updatedBy'>>;
const STUDIO_FIELDS: Array<keyof StudioInput> = [
  'name', 'legalName', 'legalForm', 'nif', 'cae', 'email', 'phone', 'website', 'address', 'postalCode', 'city', 'country',
  'vatRegime', 'defaultVatRate', 'vatExemptionCode', 'accountHolder', 'iban', 'bic', 'bankName', 'sepaCreditorId',
  'accountingProvider', 'accountingCompanyId', 'accountingDocumentSeries', 'paymentProvider', 'mbEntity', 'mbSubEntity', 'mbwayPhone', 'packValidityDays', 'planPrices',
];

function cleanStudio(input: StudioInput): StudioInput {
  const p: Record<string, unknown> = {};
  for (const k of STUDIO_FIELDS) {
    const v = input[k];
    if (v === undefined) continue;
    p[k] = typeof v === 'string' ? v.trim() : v;
  }
  const out = p as StudioInput;
  if (out.nif !== undefined) out.nif = out.nif.replace(/\D/g, '');
  if (out.iban !== undefined) out.iban = out.iban.replace(/\s+/g, '').toUpperCase();
  if (out.bic !== undefined) out.bic = out.bic.replace(/\s+/g, '').toUpperCase();
  if (out.sepaCreditorId !== undefined) out.sepaCreditorId = out.sepaCreditorId.replace(/\s+/g, '').toUpperCase();
  if (out.country !== undefined) out.country = out.country.toUpperCase() || 'PT';
  if (out.defaultVatRate !== undefined) out.defaultVatRate = Number(out.defaultVatRate);
  if (out.planPrices !== undefined) {
    const raw = (out.planPrices && typeof out.planPrices === 'object' ? out.planPrices : {}) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      const name = String(k).trim().slice(0, 60), n = Number(String(v ?? '').replace(',', '.'));
      if (name && n > 0) clean[name] = round2(n);
    }
    out.planPrices = clean;
  }
  if (out.packValidityDays !== undefined) out.packValidityDays = Math.max(0, Math.round(Number(String(out.packValidityDays).replace(',', '.')) || 0));
  return out;
}

/** Como pagar uma fatura: referência Multibanco (se houver entidade), MB WAY e transferência. */
export function paymentInfo(st: Studio, inv: Pick<Invoice, 'number' | 'total'>) {
  let multibanco: { entity: string; reference: string; amount: number } | null = null;
  if (st.mbEntity && st.mbSubEntity && inv.total > 0) {
    try { multibanco = { entity: st.mbEntity, reference: formatMbReference(mbReference(st.mbEntity, st.mbSubEntity, inv.number, inv.total)), amount: inv.total }; } catch { multibanco = null; }
  }
  return {
    multibanco,
    mbway: st.mbwayPhone || null,
    transfer: st.iban ? { iban: st.iban, holder: st.accountHolder } : null,
  };
}

/** As mesmas instruções em texto, para emails e mensagens. */
export function paymentText(st: Studio, inv: Pick<Invoice, 'number' | 'total'>): string {
  const p = paymentInfo(st, inv);
  const lines: string[] = [];
  if (p.multibanco) lines.push(`- Multibanco: Entidade ${p.multibanco.entity} · Referência ${p.multibanco.reference} · Valor ${eurS(p.multibanco.amount)}`);
  if (p.mbway) lines.push(`- MB WAY para o ${p.mbway}, com a referência ${inv.number}`);
  if (p.transfer) lines.push(`- Transferência para o IBAN ${p.transfer.iban}${p.transfer.holder ? ` (${p.transfer.holder})` : ''}, com a referência ${inv.number}`);
  lines.push('- Ou ao balcão, na próxima aula');
  return lines.join('\n');
}

function checkStudio(s: Studio) {
  const fail = (m: string) => { throw new ApiError(400, m); };
  if (!s.name) fail('Falta preencher: nome do estúdio.');
  if (!s.legalName) fail('Falta preencher: denominação social.');
  if (!isValidNif(s.nif)) fail('O NIF da empresa não é válido.');
  if (s.cae && !isValidCae(s.cae)) fail('O CAE tem 5 dígitos.');
  if (s.email && !/^\S+@\S+\.\S+$/.test(s.email)) fail('O email não parece válido.');
  if (s.country === 'PT' && s.postalCode && !isValidPostalCodePT(s.postalCode)) fail('O código postal tem o formato 0000-000.');
  if (!['normal', 'isento_art53', 'isento_art9'].includes(s.vatRegime)) fail('Regime de IVA inválido.');
  if (s.mbEntity && !isMbEntity(s.mbEntity)) fail('A entidade Multibanco tem 5 dígitos.');
  if (s.mbSubEntity && !isMbSubEntity(s.mbSubEntity)) fail('A subentidade Multibanco tem 3 dígitos.');
  if (!!s.mbEntity !== !!s.mbSubEntity) fail('Para gerar referências Multibanco preenche a entidade e a subentidade.');
  if (!(s.defaultVatRate >= 0 && s.defaultVatRate <= 25)) fail('Taxa de IVA inválida.');
  if (s.vatRegime !== 'normal' && !VAT_EXEMPTIONS[s.vatExemptionCode]) fail('Escolhe o motivo de isenção de IVA.');
  if (s.iban && !isValidIban(s.iban)) fail('O IBAN não é válido. Confirma os dígitos.');
  if (s.bic && !isValidBic(s.bic)) fail('O BIC/SWIFT tem 8 ou 11 caracteres.');
  if (s.sepaCreditorId && !isValidCreditorId(s.sepaCreditorId)) fail('O identificador de credor SEPA não é válido (ex.: PT00ZZZ000000).');
}

/** A ficha do estúdio sem os segredos de pagamento (as chaves ficam só no servidor). */
export function publicStudio(s: Studio): Studio {
  const { ifthenpayMbwayKey: _k, ifthenpayAntiPhishingKey: _a, ...rest } = s;
  void _k; void _a;
  return rest;
}

const studio = {
  /** Estúdios a que a pessoa tem acesso, para o seletor. */
  list(db: Db, ctx: Ctx) {
    return db.all('studios')
      .flatMap((s) => {
        const m = ctx.user.memberships.find((x) => x.studioId === s.id);
        return m ? [{ id: s.id, name: s.name, city: s.city, role: m.role, plan: planOf(s.subscription) }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  },
  /** Novo estúdio, vazio. Quem o cria fica com acesso a ele. */
  create(db: Db, ctx: Ctx, input: { name: string; legalName?: string; nif?: string; city?: string }) {
    requireAdmin(ctx, 'a criação de estúdios');
    const name = required(input.name, 'nome do estúdio');
    const nif = (input.nif ?? '').replace(/\D/g, '');
    if (nif && !isValidNif(nif)) throw new ApiError(400, 'O NIF da empresa não é válido.');
    if (db.all('studios').some((s) => s.name.toLowerCase() === name.toLowerCase())) throw new ApiError(409, 'Já existe um estúdio com esse nome.');
    const s: Studio = {
      id: uid('std'), name, legalName: (input.legalName ?? '').trim(), legalForm: 'Sociedade por quotas (Lda.)', nif, cae: '93130',
      email: '', phone: '', website: '', address: '', postalCode: '', city: (input.city ?? '').trim(), country: 'PT',
      vatRegime: 'normal', defaultVatRate: 23, vatExemptionCode: '', accountHolder: '', iban: '', bic: '', bankName: '',
      sepaCreditorId: '', accountingProvider: 'nenhum', accountingCompanyId: '', accountingDocumentSeries: '', paymentProvider: 'nenhum',
      // O estúdio novo fica no mesmo plano de quem o cria (só o Multi-espaço chega aqui).
      subscription: planOf(currentStudio(db, ctx).subscription),
      updatedAt: iso(ctx), updatedBy: ctx.user.name,
    };
    db.insert('studios', s);
    const me = must(db.get('staff', ctx.user.id), 'Utilizador');
    const updated = db.update('staff', me.id, { memberships: [...(me.memberships ?? []), { studioId: s.id, role: 'admin', title: 'Administração' }] });
    return { studio: { id: s.id, name: s.name, city: s.city, role: 'admin' as Role, plan: planOf(s.subscription) }, user: publicStaff(updated) };
  },
  get(db: Db, ctx: Ctx) {
    const s = currentStudio(db, ctx);
    return { studio: publicStudio(s), readiness: studioReadiness(s), plan: planOf(s.subscription) };
  },
  /**
   * Muda o plano de subscrição do estúdio. Sem cobrança ligada ainda: o administrador escolhe e fica.
   */
  setPlan(db: Db, ctx: Ctx, input: { plan: PlanId }) {
    requireAdmin(ctx, 'a mudança de plano');
    if (!isPlan(input.plan)) throw new ApiError(400, 'Plano inválido.');
    const s = currentStudio(db, ctx);
    // Descer para o Essencial com mais pessoas do que o limite não tira acessos: só deixa de dar para juntar mais.
    db.update('studios', s.id, { subscription: input.plan });
    log(db, ctx, 'automacao', `${ctx.user.name} mudou o plano do estúdio para ${SUB_PLANS[input.plan].name}.`);
    return { plan: input.plan };
  },
  update(db: Db, ctx: Ctx, input: StudioInput) {
    requireAdmin(ctx, 'alterações à ficha do estúdio');
    const current = currentStudio(db, ctx);
    const patch = cleanStudio(input);
    if (patch.vatRegime && patch.vatRegime !== 'normal') patch.defaultVatRate = 0;
    if (patch.vatRegime === 'normal') patch.vatExemptionCode = '';
    const next: Studio = { ...current, ...patch };
    checkStudio(next);
    const saved = db.update('studios', current.id, { ...patch, updatedAt: iso(ctx), updatedBy: ctx.user.name });
    log(db, ctx, 'cliente', `Ficha do estúdio atualizada por ${ctx.user.name}.`);
    return { studio: publicStudio(saved), readiness: studioReadiness(saved) };
  },
};

/* ───────────────────────────── Clientes ───────────────────────────── */

interface ClientStats {
  lastVisit: string | null;
  visits: number;
  absenceStreak: number;
  pack: PackBalance | null;
}


/** Dias antes de caducar a partir dos quais um pack com aulas por gastar pede atenção. */
export const PACK_EXPIRY_WARN = 14;

/**
 * Estado de um pack num dia: se pede atenção (a acabar, gasto, a caducar ou caducado), o texto curto e o tom.
 * Partilhado pelo servidor e pela interface, para dizerem sempre o mesmo.
 */
export function packState(p: PackBalance, today: string) {
  const over = p.used - p.size;
  const expired = !!p.expiresOn && p.expiresOn < today;
  const daysLeft = p.expiresOn ? diffDays(today, p.expiresOn) : null;
  const aulas = (n: number) => (n === 1 ? '1 aula' : `${n} aulas`);
  if (expired) {
    return { attention: p.left > 0, tone: 'danger' as const, short: 'Pack caducado',
      label: p.left > 0 ? `pack caducou a ${ptDate(p.expiresOn!)} com ${aulas(p.left)} por gastar` : `pack de ${p.size} aulas gasto` };
  }
  if (over > 0) return { attention: true, tone: 'danger' as const, short: 'Pack gasto', label: `pack de ${p.size} aulas gasto, mais ${aulas(over)} sem pack` };
  if (p.left === 0) return { attention: true, tone: 'danger' as const, short: 'Pack gasto', label: `pack de ${p.size} aulas gasto` };
  if (daysLeft !== null && daysLeft <= PACK_EXPIRY_WARN) {
    return { attention: true, tone: 'warn' as const, short: `Caduca a ${ptDate(p.expiresOn!)}`,
      label: `${aulas(p.left)} por gastar até ${ptDate(p.expiresOn!)}` };
  }
  const low = p.left <= PACK_LOW;
  return { attention: low, tone: low ? 'warn' as const : 'neutral' as const, short: `Pack: ${p.left === 1 ? 'resta 1' : `restam ${p.left}`}`,
    label: `${p.left === 1 ? 'resta 1 aula' : `restam ${p.left} aulas`} de ${p.size}` };
}

/** «resta 1 aula de 10», «pack de 10 aulas gasto», «pack caducou a 12/01 com 3 aulas por gastar». */
export function packLabel(p: PackBalance, today: string): string {
  return packState(p, today).label;
}

/** A partir de quantas aulas por gastar o pack aparece como «a acabar». */
export const PACK_LOW = 2;
const PACK_RE = /pack\s*(?:de\s*)?(\d+)\s*aulas?/i;

/** Número de aulas de pack numa fatura (0 se não tiver nenhuma linha de pack). */
export function packSize(inv: Pick<Invoice, 'items'>): number {
  return inv.items.reduce((n, it) => {
    const m = PACK_RE.exec(it.description);
    return m ? n + Number(m[1]) * Math.max(1, it.quantity) : n;
  }, 0);
}

/**
 * Saldo de packs por cliente. Conta a partir da fatura de pack mais recente (não anulada): as aulas do pack
 * menos as presenças e faltas sem aviso registadas desde o dia da fatura. Um pack novo substitui o anterior.
 */
function packBalances(db: Db, groups: Map<string, Attendance[]>): Map<string, PackBalance> {
  const latest = new Map<string, { inv: Invoice; size: number }>();
  for (const inv of db.all('invoices')) {
    if (inv.status === 'anulado') continue;
    const size = packSize(inv);
    if (!size) continue;
    const cur = latest.get(inv.clientId);
    if (!cur || inv.issueDate > cur.inv.issueDate || (inv.issueDate === cur.inv.issueDate && inv.number > cur.inv.number)) latest.set(inv.clientId, { inv, size });
  }
  // A validade é a do estúdio dono da fatura (a vista do estúdio vê todos os estúdios na tabela studios).
  const validityOf = new Map(db.all('studios').map((st) => [st.id, Number(st.packValidityDays ?? 0)]));
  const out = new Map<string, PackBalance>();
  for (const [clientId, { inv, size }] of latest) {
    const validity = validityOf.get(inv.studioId ?? '') ?? 0;
    const expiresOn = validity > 0 ? addDays(inv.issueDate, validity - 1) : null;
    // Depois de caducar, as aulas já não contam contra o pack.
    const used = (groups.get(clientId) ?? []).filter((a) => a.date >= inv.issueDate && (!expiresOn || a.date <= expiresOn) && a.status !== 'justificada').length;
    out.set(clientId, { size, used, left: Math.max(0, size - used), since: inv.issueDate, invoiceNumber: inv.number, paid: inv.status === 'pago', expiresOn });
  }
  return out;
}

function sortAttendance(rows: Attendance[]) {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.sessionKey.localeCompare(a.sessionKey));
}

/** Faltas consecutivas mais recentes. Faltas justificadas não contam nem quebram a sequência. */
export function absenceStreak(rows: Attendance[]): number {
  let streak = 0;
  for (const r of sortAttendance(rows)) {
    if (r.status === 'justificada') continue;
    if (r.status === 'presente') break;
    streak++;
  }
  return streak;
}

function statsByClient(db: Db): Map<string, ClientStats> {
  const groups = new Map<string, Attendance[]>();
  for (const a of db.all('attendance')) {
    const g = groups.get(a.clientId) ?? [];
    g.push(a);
    groups.set(a.clientId, g);
  }
  const packs = packBalances(db, groups);
  const out = new Map<string, ClientStats>();
  for (const [clientId, rows] of groups) {
    const present = rows.filter((r) => r.status === 'presente');
    out.set(clientId, {
      visits: present.length,
      lastVisit: present.reduce<string | null>((m, r) => (m === null || r.date > m ? r.date : m), null),
      absenceStreak: absenceStreak(rows),
      pack: packs.get(clientId) ?? null,
    });
  }
  // Quem comprou um pack e ainda não veio também tem saldo.
  for (const [clientId, pack] of packs) if (!out.has(clientId)) out.set(clientId, { visits: 0, lastVisit: null, absenceStreak: 0, pack });
  return out;
}

function viewClient(ctx: Ctx, c: Client, stats?: ClientStats): ClientView {
  const isAdmin = ctx.user.role === 'admin';
  return {
    ...c,
    healthNotes: isAdmin ? c.healthNotes : null,
    healthLocked: !isAdmin,
    lastVisit: stats?.lastVisit ?? null,
    visits: stats?.visits ?? 0,
    absenceStreak: stats?.absenceStreak ?? 0,
    pack: stats?.pack ?? null,
  };
}

type ClientInput = Partial<Omit<Client, 'id' | 'anonymizedAt'>> & { healthNotes?: string | null };

/* ───────────────────────────── Descontos ───────────────────────────── */

export interface DiscountRule { type: DiscountType; value: number; reason: string }

/** Desconto do cliente válido num dia (`discountUntil` inclusive). */
export function activeDiscount(c: Pick<Client, 'discountType' | 'discountValue' | 'discountReason' | 'discountUntil'>, on: string): DiscountRule | null {
  if (!c.discountType || !(Number(c.discountValue) > 0)) return null;
  if (c.discountUntil && c.discountUntil < on) return null;
  return { type: c.discountType, value: Number(c.discountValue), reason: c.discountReason ?? '' };
}

/** Euros a abater a um subtotal. Nunca passa do subtotal. */
export function discountAmount(subtotal: number, d: Pick<DiscountRule, 'type' | 'value'> | null): number {
  if (!d || !(d.value > 0) || subtotal <= 0) return 0;
  // Preço especial: abate a diferença para esse valor (nunca aumenta o que se paga).
  if (d.type === 'price') return round2(Math.max(0, subtotal - d.value));
  return round2(Math.min(subtotal, d.type === 'percent' ? (subtotal * d.value) / 100 : d.value));
}

export const discountLabel = (d: Pick<DiscountRule, 'type' | 'value' | 'reason'>) =>
  d.type === 'price' ? `preço especial de ${d.value.toFixed(2).replace('.', ',')} €${d.reason ? ` · ${d.reason}` : ''}` :
  `${d.type === 'percent' ? `${String(d.value).replace('.', ',')} %` : `${d.value.toFixed(2).replace('.', ',')} €`}${d.reason ? ` · ${d.reason}` : ''}`;

function checkDiscount(type: unknown, value: unknown) {
  if (type === null || type === undefined || type === '') return;
  if (type !== 'percent' && type !== 'amount' && type !== 'price') throw new ApiError(400, 'Tipo de desconto inválido.');
  const v = Number(value);
  if (type === 'percent' && !(v > 0 && v <= 100)) throw new ApiError(400, 'A percentagem de desconto fica entre 1 e 100.');
  if (type === 'amount' && !(v > 0 && v <= 10_000)) throw new ApiError(400, 'Indica um valor de desconto maior do que zero.');
  if (type === 'price' && !(v > 0 && v <= 10_000)) throw new ApiError(400, 'Indica o preço especial da mensalidade, maior do que zero.');
}

const DISCOUNT_FIELDS = ['discountType', 'discountValue', 'discountReason', 'discountUntil'] as const;

function cleanClientInput(ctx: Ctx, input: ClientInput): Partial<Client> {
  const patch: Partial<Client> = {};
  const fields = [
    'name', 'email', 'phone', 'birthDate', 'nif', 'address', 'plan', 'status', 'joinedAt', 'notes',
    'emergencyContact', 'consentData', 'consentHealth', 'consentMarketing', 'tags',
  ] as const;
  for (const f of fields) if (input[f] !== undefined) (patch as Record<string, unknown>)[f] = input[f];
  if (input.healthNotes !== undefined && input.healthNotes !== null) {
    requireAdmin(ctx, 'alterações às notas de saúde');
    patch.healthNotes = input.healthNotes;
  }
  for (const f of DISCOUNT_FIELDS) if (input[f] !== undefined) (patch as Record<string, unknown>)[f] = input[f];
  if (patch.discountType !== undefined || patch.discountValue !== undefined) {
    if (!patch.discountType) { patch.discountType = null; patch.discountValue = 0; patch.discountReason = ''; patch.discountUntil = null; }
    else {
      checkDiscount(patch.discountType, patch.discountValue);
      patch.discountValue = round2(Number(patch.discountValue));
    }
  }
  if (patch.discountReason !== undefined) patch.discountReason = String(patch.discountReason ?? '').trim().slice(0, 80);
  if (patch.discountUntil !== undefined) {
    patch.discountUntil = patch.discountUntil || null;
    if (patch.discountUntil && !/^\d{4}-\d{2}-\d{2}$/.test(patch.discountUntil)) throw new ApiError(400, 'Data de fim do desconto inválida.');
  }
  if (input.leavingOn !== undefined) {
    patch.leavingOn = input.leavingOn || null;
    if (patch.leavingOn && !/^\d{4}-\d{2}-\d{2}$/.test(patch.leavingOn)) throw new ApiError(400, 'Data de saída inválida.');
    if (!patch.leavingOn) patch.leavingReason = '';
  }
  if (input.leavingReason !== undefined && patch.leavingOn !== null) patch.leavingReason = String(input.leavingReason ?? '').trim().slice(0, 120);
  if (patch.nif && !/^\d{9}$/.test(patch.nif)) throw new ApiError(400, 'O NIF deve ter 9 dígitos.');
  if (patch.email && !/^\S+@\S+\.\S+$/.test(patch.email)) throw new ApiError(400, 'O email não parece válido.');
  return patch;
}

const clients = {
  list(db: Db, ctx: Ctx, input: { search?: string; status?: string } = {}) {
    const stats = statsByClient(db);
    const q = (input.search ?? '').trim().toLowerCase();
    return db
      .all('clients')
      .filter((c) => !input.status || input.status === 'todos' || c.status === input.status)
      .filter((c) => !q || [c.name, c.email, c.phone, c.nif].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'))
      .map((c) => viewClient(ctx, c, stats.get(c.id)));
  },

  get(db: Db, ctx: Ctx, input: { id: string }) {
    const c = must(db.get('clients', input.id), 'Cliente');
    const stats = statsByClient(db);
    const modalities = new Map(db.all('modalities').map((m) => [m.id, m]));
    const seriesById = new Map(db.all('series').map((s) => [s.id, s]));
    const history = sortAttendance(db.all('attendance').filter((a) => a.clientId === c.id))
      .slice(0, 30)
      .map((a) => {
        const s = seriesById.get(a.seriesId);
        return { ...a, modality: s ? modalities.get(s.modalityId)?.name ?? '—' : '—', startTime: s?.startTime ?? '' };
      });
    const enrolments = db
      .all('series')
      .filter((s) => s.clientIds.includes(c.id) && (s.endDate === null || s.endDate >= today(ctx)))
      .map((s) => ({ id: s.id, weekday: s.weekday, startTime: s.startTime, modality: modalities.get(s.modalityId)?.name ?? '—', startsOn: s.clientStarts?.[c.id] && s.clientStarts[c.id] > today(ctx) ? s.clientStarts[c.id] : null }));
    return {
      client: viewClient(ctx, c, stats.get(c.id)),
      history,
      enrolments,
      invoices: db.all('invoices').filter((i) => i.clientId === c.id).sort((a, b) => b.issueDate.localeCompare(a.issueDate)),
      waitlist: db.all('waitlist').filter((w) => w.clientId === c.id),
      tasks: db.all('tasks').filter((t) => t.clientId === c.id && t.status !== 'feito'),
      contacts: db.all('contacts').filter((x) => x.clientId === c.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  },

  create(db: Db, ctx: Ctx, input: ClientInput) {
    const patch = cleanClientInput(ctx, input);
    const name = required(patch.name, 'nome');
    if (!patch.consentData) throw new ApiError(400, 'Sem consentimento RGPD para tratamento de dados não é possível criar a ficha.');
    const c: Client = {
      id: uid('cli'),
      name,
      email: patch.email ?? '',
      phone: patch.phone ?? '',
      birthDate: patch.birthDate || null,
      nif: patch.nif ?? '',
      address: patch.address ?? '',
      plan: patch.plan ?? 'Aula experimental',
      status: patch.status ?? 'experimental',
      joinedAt: patch.joinedAt ?? today(ctx),
      notes: patch.notes ?? '',
      healthNotes: patch.healthNotes ?? '',
      emergencyContact: patch.emergencyContact ?? '',
      consentData: true,
      consentHealth: patch.consentHealth ?? false,
      consentMarketing: patch.consentMarketing ?? false,
      consentAt: iso(ctx),
      anonymizedAt: null,
      tags: patch.tags ?? [],
      discountType: patch.discountType ?? null,
      discountValue: patch.discountType ? patch.discountValue ?? 0 : 0,
      discountReason: patch.discountType ? patch.discountReason ?? '' : '',
      discountUntil: patch.discountType ? patch.discountUntil ?? null : null,
      leavingOn: patch.leavingOn ?? null,
      leavingReason: patch.leavingOn ? patch.leavingReason ?? '' : '',
    };
    // Descontos mexem no que o estúdio recebe: só administradores os dão.
    if (c.discountType) requireAdmin(ctx, 'a atribuição de descontos');
    db.insert('clients', c);
    log(db, ctx, 'cliente', `${ctx.user.name} criou a ficha de ${c.name}.`);
    return viewClient(ctx, c);
  },

  update(db: Db, ctx: Ctx, input: ClientInput & { id: string }) {
    const c = must(db.get('clients', input.id), 'Cliente');
    if (c.anonymizedAt) throw new ApiError(409, 'Esta ficha foi anonimizada e já não pode ser editada.');
    const patch = cleanClientInput(ctx, input);
    const consentChanged = (['consentData', 'consentHealth', 'consentMarketing'] as const).some(
      (k) => patch[k] !== undefined && patch[k] !== c[k],
    );
    if (consentChanged) patch.consentAt = iso(ctx);
    const discountChanged = DISCOUNT_FIELDS.some((k) => patch[k] !== undefined && (patch[k] ?? null) !== (c[k] ?? (k === 'discountValue' ? 0 : k === 'discountReason' ? '' : null)));
    if (discountChanged) requireAdmin(ctx, 'a alteração de descontos');
    if (patch.consentHealth === false && c.healthNotes) {
      requireAdmin(ctx, 'a retirada do consentimento de saúde');
      patch.healthNotes = '';
    }
    const updated = db.update('clients', c.id, patch);
    if (patch.leavingOn !== undefined && (patch.leavingOn ?? null) !== (c.leavingOn ?? null)) {
      log(db, ctx, 'cliente', patch.leavingOn
        ? `${ctx.user.name} registou que ${c.name} sai a ${patch.leavingOn.split('-').reverse().join('/')}.`
        : `${ctx.user.name} tirou a data de saída de ${c.name}.`);
    }
    return viewClient(ctx, updated, statsByClient(db).get(c.id));
  },

  /** Link pessoal de marcações: cria-o na primeira vez; `renew` troca o segredo e desativa o link antigo. */
  bookingLink(db: Db, ctx: Ctx, input: { id: string; renew?: boolean }) {
    const c = must(db.get('clients', input.id), 'Cliente');
    if (c.anonymizedAt) throw new ApiError(409, 'Esta ficha foi anonimizada.');
    if (c.bookingToken && !input.renew) return { token: c.bookingToken };
    const token = newToken();
    db.update('clients', c.id, { bookingToken: token });
    if (input.renew) log(db, ctx, 'cliente', `${ctx.user.name} renovou o link de marcações de ${c.name}.`);
    return { token };
  },

  /** Direito ao apagamento (art. 17.º RGPD): remove dados pessoais, mantém registos contabilísticos. */
  anonymize(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'a anonimização de fichas');
    const c = must(db.get('clients', input.id), 'Cliente');
    return db.transaction(() => {
      const ref = c.id.slice(-5).toUpperCase();
      db.update('clients', c.id, {
        name: `Cliente anonimizado ${ref}`, email: '', phone: '', birthDate: null, address: '', notes: '',
        healthNotes: '', emergencyContact: '', nif: c.nif ? c.nif : '', status: 'inativo', tags: [],
        consentData: false, consentHealth: false, consentMarketing: false, anonymizedAt: iso(ctx), bookingToken: null,
      });
      for (const s of db.all('series')) {
        if (s.clientIds.includes(c.id)) db.update('series', s.id, { clientIds: s.clientIds.filter((x) => x !== c.id) });
      }
      for (const w of db.all('waitlist')) if (w.clientId === c.id) db.remove('waitlist', w.id);
      for (const x of db.all('contacts')) if (x.clientId === c.id) db.remove('contacts', x.id);
      for (const b of db.all('bookings')) if (b.clientId === c.id) db.remove('bookings', b.id);
      log(db, ctx, 'cliente', `${ctx.user.name} anonimizou uma ficha de cliente (pedido RGPD).`);
      return { ok: true };
    });
  },

  /** Direito de acesso / portabilidade (art. 15.º e 20.º RGPD). */
  export(db: Db, ctx: Ctx, input: { id: string }) {
    const detail = clients.get(db, ctx, input);
    return {
      exportadoEm: iso(ctx),
      exportadoPor: ctx.user.name,
      aviso: ctx.user.role === 'admin' ? undefined : 'Notas de saúde omitidas: exportação feita sem permissão de administrador.',
      ficha: detail.client,
      presencas: detail.history,
      inscricoes: detail.enrolments,
      faturacao: detail.invoices,
      listaDeEspera: detail.waitlist,
      contactos: detail.contacts,
    };
  },
};

/* ───────────────────────────── Equipa ───────────────────────────── */

const staff = {
  list(db: Db, ctx: Ctx) {
    return db.all('staff').filter((s) => (s.memberships ?? []).some((m) => m.studioId === ctx.studioId)).map((s) => asMember(publicStaff(s), ctx.studioId));
  },
};

/* ───────────────────────────── Professores ───────────────────────────── */

export interface Payroll {
  month: string;
  sessionsDone: number;
  sessionsPlanned: number;
  cancelled: number;
  amountDue: number;
  amountProjected: number;
  /** Minutos das aulas já dadas. */
  minutesDone: number;
  /** Aulas que deu (ou vai dar) no lugar de outro professor, e aulas suas entregues a outro. */
  covered: number;
  handedOver: number;
}

function isPast(ctx: Ctx, s: Session) {
  const t = today(ctx);
  return s.date < t || (s.date === t && s.endTime <= nowTime(ctx.now));
}

/** Remuneração: fixa = valor mensal; por sessão = sessões dadas × tarifa (substituições contam para quem deu a aula). */
export function payrollFor(ctx: Ctx, teacher: Teacher, monthSessions: Session[], month: string): Payroll {
  const mine = monthSessions.filter((s) => s.teacherId === teacher.id);
  const active = mine.filter((s) => !s.cancelled);
  const done = active.filter((s) => isPast(ctx, s)).length;
  const fixed = teacher.payType === 'fixed';
  return {
    month,
    minutesDone: active.filter((s) => isPast(ctx, s)).reduce((n, s) => n + s.durationMin, 0),
    covered: active.filter((s) => s.originalTeacherId !== teacher.id).length,
    handedOver: monthSessions.filter((s) => !s.cancelled && s.originalTeacherId === teacher.id && s.teacherId !== teacher.id).length,
    sessionsDone: done,
    sessionsPlanned: active.length,
    cancelled: mine.length - active.length,
    amountDue: round2(fixed ? teacher.fixedMonthly : done * teacher.perSessionRate),
    amountProjected: round2(fixed ? teacher.fixedMonthly : active.length * teacher.perSessionRate),
  };
}

type TeacherInput = Partial<Omit<Teacher, 'id'>>;

const teachers = {
  list(db: Db, ctx: Ctx, input: { month?: string } = {}) {
    const month = input.month ?? today(ctx).slice(0, 7);
    const { from, to } = monthBounds(month);
    const sessions = projectSessions(db, from, to);
    return db
      .all('teachers')
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'pt'))
      .map((t) => {
        const payroll = payrollFor(ctx, t, sessions, month);
        // Valores de remuneração só para administradores.
        if (ctx.user.role === 'admin') return { ...t, payroll, payHidden: false };
        return { ...t, fixedMonthly: 0, perSessionRate: 0, payroll: { ...payroll, amountDue: 0, amountProjected: 0 }, payHidden: true };
      });
  },
  /**
   * O mês de um professor, aula a aula: dadas, previstas, canceladas e substituições (as que cobriu e as que entregou).
   * Os valores só aparecem a administradores.
   */
  month(db: Db, ctx: Ctx, input: { id: string; month?: string }) {
    const teacher = must(db.get('teachers', input.id), 'Professor');
    const month = input.month ?? today(ctx).slice(0, 7);
    const { from, to } = monthBounds(month);
    const sessions = decorate(db, projectSessions(db, from, to));
    const payroll = payrollFor(ctx, teacher, sessions, month);
    const admin = ctx.user.role === 'admin';
    const mods = new Map(db.all('modalities').map((m) => [m.id, m.name]));
    const names = new Map(db.all('teachers').map((x) => [x.id, x.name]));
    const rate = teacher.payType === 'per_session' ? teacher.perSessionRate : 0;
    const rows = sessions
      .filter((x) => x.teacherId === teacher.id || x.originalTeacherId === teacher.id)
      .map((x) => {
        const handed = x.teacherId !== teacher.id;
        const status: 'dada' | 'prevista' | 'cancelada' | 'entregue' = handed ? 'entregue' : x.cancelled ? 'cancelada' : isPast(ctx, x) ? 'dada' : 'prevista';
        return {
          key: x.key, date: x.date, startTime: x.startTime, endTime: x.endTime, durationMin: x.durationMin,
          modality: mods.get(x.modalityId) ?? 'Aula', room: x.room, status,
          /** Com quem trocou: quem cobriu a aula (se a entregou) ou de quem era (se a cobriu). */
          swapWith: handed ? names.get(x.teacherId) ?? '—' : x.originalTeacherId !== teacher.id ? names.get(x.originalTeacherId) ?? '—' : null,
          present: x.present, booked: x.booked,
          amount: admin && status === 'dada' ? rate : 0,
        };
      })
      .filter((r) => !(r.status === 'entregue' && sessions.find((x) => x.key === r.key)?.cancelled));
    return {
      teacher: { id: teacher.id, name: teacher.name, color: teacher.color, payType: teacher.payType, fixedMonthly: admin ? teacher.fixedMonthly : 0, perSessionRate: admin ? rate : 0 },
      month,
      rows,
      payroll: admin ? payroll : { ...payroll, amountDue: 0, amountProjected: 0 },
      payHidden: !admin,
    };
  },
  create(db: Db, ctx: Ctx, input: TeacherInput) {
    requireAdmin(ctx, 'a gestão de professores');
    const t: Teacher = {
      id: uid('tch'),
      name: required(input.name, 'nome'),
      email: input.email ?? '',
      phone: input.phone ?? '',
      bio: input.bio ?? '',
      color: input.color ?? '#6980FD',
      payType: input.payType ?? 'per_session',
      fixedMonthly: Number(input.fixedMonthly ?? 0),
      perSessionRate: Number(input.perSessionRate ?? 0),
      modalityIds: input.modalityIds ?? [],
      active: input.active ?? true,
    };
    return db.insert('teachers', t);
  },
  /** Endereço do calendário do professor (para subscrever no telemóvel). `renew` troca o segredo. */
  calendarLink(db: Db, ctx: Ctx, input: { id: string; renew?: boolean }) {
    const t = must(db.get('teachers', input.id), 'Professor');
    if (t.calendarToken && !input.renew) return { token: t.calendarToken };
    const token = newToken();
    db.update('teachers', t.id, { calendarToken: token });
    if (input.renew) log(db, ctx, 'agenda', `${ctx.user.name} renovou o link do calendário de ${t.name}.`);
    return { token };
  },
  update(db: Db, ctx: Ctx, input: TeacherInput & { id: string }) {
    requireAdmin(ctx, 'a gestão de professores');
    must(db.get('teachers', input.id), 'Professor');
    const { id, ...patch } = input;
    if (patch.fixedMonthly !== undefined) patch.fixedMonthly = Number(patch.fixedMonthly);
    if (patch.perSessionRate !== undefined) patch.perSessionRate = Number(patch.perSessionRate);
    return db.update('teachers', id, patch);
  },
};

/* ───────────────────────────── Modalidades ───────────────────────────── */

type ModalityInput = Partial<Omit<Modality, 'id'>>;

function checkWaitlistMin(v: unknown) {
  const n = Math.round(Number(v));
  if (!(n >= 1 && n <= 30)) throw new ApiError(400, 'O mínimo para abrir turma tem de estar entre 1 e 30 pessoas.');
  return n;
}

const modalities = {
  list(db: Db, ctx: Ctx) {
    const t = today(ctx);
    const series = db.all('series').filter((s) => s.endDate === null || s.endDate >= t);
    const leaving = leavingMap(db);
    const waiting = db.all('waitlist').filter((w) => w.status === 'à espera');
    return db
      .all('modalities')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'))
      .map((m) => {
        const mine = series.filter((s) => s.modalityId === m.id);
        const seats = mine.reduce((n, s) => n + s.capacity, 0);
        const enrolled = mine.reduce((n, s) => n + seatedOn(s.clientIds, leaving, t, s.clientStarts).length, 0);
        return {
          ...m,
          weeklySessions: mine.length,
          occupancy: seats ? enrolled / seats : 0,
          waiting: waiting.filter((w) => w.modalityId === m.id).length,
        };
      });
  },
  create(db: Db, ctx: Ctx, input: ModalityInput) {
    requireAdmin(ctx, 'a gestão de modalidades');
    const m: Modality = {
      id: uid('mod'),
      name: required(input.name, 'nome'),
      description: input.description ?? '',
      color: input.color ?? '#6980FD',
      durationMin: Number(input.durationMin ?? 50),
      capacity: Number(input.capacity ?? 8),
      dropInPrice: Number(input.dropInPrice ?? 15),
      level: input.level ?? 'Todos os níveis',
      waitlistMin: checkWaitlistMin(input.waitlistMin ?? WAITLIST_MIN_DEFAULT),
    };
    return db.insert('modalities', m);
  },
  update(db: Db, ctx: Ctx, input: ModalityInput & { id: string }) {
    requireAdmin(ctx, 'a gestão de modalidades');
    must(db.get('modalities', input.id), 'Modalidade');
    const { id, ...patch } = input;
    for (const k of ['durationMin', 'capacity', 'dropInPrice'] as const) if (patch[k] !== undefined) patch[k] = Number(patch[k]);
    if (patch.waitlistMin !== undefined) patch.waitlistMin = checkWaitlistMin(patch.waitlistMin);
    return db.update('modalities', id, patch);
  },
  remove(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'a gestão de modalidades');
    if (db.all('series').some((s) => s.modalityId === input.id))
      throw new ApiError(409, 'Esta modalidade tem séries na agenda. Termina-as primeiro.');
    db.remove('modalities', input.id);
    return { ok: true };
  },
};

/* ───────────────────────────── Agenda ───────────────────────────── */

function attendanceBySession(db: Db) {
  const map = new Map<string, Attendance[]>();
  for (const a of db.all('attendance')) {
    const g = map.get(a.sessionKey) ?? [];
    g.push(a);
    map.set(a.sessionKey, g);
  }
  return map;
}

function bookingsBySession(db: Db) {
  const map = new Map<string, Booking[]>();
  for (const b of db.all('bookings')) {
    const g = map.get(b.sessionKey) ?? [];
    g.push(b);
    map.set(b.sessionKey, g);
  }
  return map;
}

/**
 * Quem ocupa lugar numa aula: os inscritos da série que não avisaram que faltam, as marcações avulsas
 * e quem já tem presença registada (um aviso de ausência deixa de contar se a pessoa acabar por vir).
 */
function seatedIds(s: Session, rows: Attendance[], books: Booking[]): string[] {
  const away = new Set(books.filter((b) => b.kind === 'ausencia').map((b) => b.clientId));
  const recorded = rows.map((r) => r.clientId);
  return [...new Set([
    ...s.clientIds.filter((id) => !away.has(id) || recorded.includes(id)),
    ...books.filter((b) => b.kind === 'extra').map((b) => b.clientId),
    ...recorded,
  ])];
}

function decorate(db: Db, sessions: Session[]) {
  const att = attendanceBySession(db);
  const bk = bookingsBySession(db);
  return sessions.map((s) => {
    const rows = att.get(s.key) ?? [];
    const roster = new Set(seatedIds(s, rows, bk.get(s.key) ?? []));
    return {
      ...s,
      booked: roster.size,
      present: rows.filter((r) => r.status === 'presente').length,
      recorded: rows.length,
    };
  });
}

export type AgendaSession = ReturnType<typeof decorate>[number];

type SeriesInput = Partial<Omit<Series, 'id'>>;

function checkSeries(db: Db, s: Partial<Series>) {
  if (s.modalityId !== undefined) must(db.get('modalities', s.modalityId), 'Modalidade');
  if (s.teacherId !== undefined) must(db.get('teachers', s.teacherId), 'Professor');
  if (s.weekday !== undefined && (s.weekday < 1 || s.weekday > 7)) throw new ApiError(400, 'Dia da semana inválido.');
  if (s.startTime !== undefined && !/^\d{2}:\d{2}$/.test(s.startTime)) throw new ApiError(400, 'Hora inválida (HH:MM).');
}

const agenda = {
  range(db: Db, _ctx: Ctx, input: { from: string; to: string }) {
    if (input.from > input.to) throw new ApiError(400, 'Intervalo de datas inválido.');
    if (input.to > addDays(input.from, 62)) throw new ApiError(400, 'Intervalo demasiado longo (máx. 62 dias).');
    return decorate(db, projectSessions(db, input.from, input.to));
  },
  series(db: Db) {
    return db.all('series').sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));
  },
  createSeries(db: Db, ctx: Ctx, input: SeriesInput) {
    requireAdmin(ctx, 'a criação de séries');
    checkSeries(db, input);
    const mod = must(db.get('modalities', required(input.modalityId, 'modalidade')), 'Modalidade');
    const s: Series = {
      id: uid('ser'),
      modalityId: mod.id,
      teacherId: required(input.teacherId, 'professor'),
      weekday: Number(input.weekday ?? 1),
      startTime: input.startTime ?? '09:00',
      durationMin: Number(input.durationMin ?? mod.durationMin),
      capacity: Number(input.capacity ?? mod.capacity),
      room: input.room ?? 'Sala 1',
      startDate: input.startDate ?? today(ctx),
      endDate: input.endDate ?? null,
      clientIds: [],
      active: true,
    };
    checkSeries(db, s);
    db.insert('series', s);
    log(db, ctx, 'agenda', `Nova série semanal de ${mod.name} criada por ${ctx.user.name}.`);
    return s;
  },
  updateSeries(db: Db, ctx: Ctx, input: SeriesInput & { id: string }) {
    requireAdmin(ctx, 'a edição de séries');
    must(db.get('series', input.id), 'Série');
    const { id, clientIds: _ignored, ...patch } = input;
    void _ignored;
    checkSeries(db, patch);
    return db.update('series', id, patch);
  },
  /** Terminar uma série: as ocorrências passadas mantêm-se (histórico), as futuras deixam de ser projetadas. */
  endSeries(db: Db, ctx: Ctx, input: { id: string; endDate?: string }) {
    requireAdmin(ctx, 'o fim de séries');
    const s = must(db.get('series', input.id), 'Série');
    const endDate = input.endDate ?? addDays(today(ctx), -1);
    if (endDate < s.startDate) {
      if (db.all('attendance').some((a) => a.seriesId === s.id)) throw new ApiError(409, 'A série já tem presenças registadas.');
      db.remove('series', s.id);
      return { removed: true };
    }
    db.update('series', s.id, { endDate, active: false });
    return { removed: false };
  },
  /** Inscrever numa série. Com `from` (data futura), a inscrição só começa nesse dia: serve para ocupar um lugar que vai ficar livre. */
  enroll(db: Db, ctx: Ctx, input: { seriesId: string; clientId: string; from?: string | null }) {
    const s = must(db.get('series', input.seriesId), 'Série');
    const c = must(db.get('clients', input.clientId), 'Cliente');
    if (s.clientIds.includes(c.id)) return s;
    const t = today(ctx);
    if (input.from && !/^\d{4}-\d{2}-\d{2}$/.test(input.from)) throw new ApiError(400, 'Data de início inválida.');
    const from = input.from && input.from > t ? input.from : t;
    if (s.endDate && from > s.endDate) throw new ApiError(409, 'Esta turma termina antes dessa data.');
    if (c.leavingOn && from > c.leavingOn) throw new ApiError(409, `${c.name.split(' ')[0]} sai do estúdio antes dessa data.`);
    // Quem já saiu deixa de contar (e sai da série); quem ainda vai sair ocupa o lugar até ao último dia.
    const leaving = leavingMap(db);
    const gone = s.clientIds.filter((id) => { const last = leaving.get(id); return !!last && last < t; });
    const starts = { ...(s.clientStarts ?? {}) };
    for (const id of gone) delete starts[id];
    const kept = s.clientIds.filter((id) => !gone.includes(id));
    if (peakFrom({ clientIds: kept, clientStarts: starts }, leaving, from) >= s.capacity) {
      throw new ApiError(409, from === t
        ? `Turma completa (${s.capacity}/${s.capacity}). Adiciona ${c.name.split(' ')[0]} à lista de espera.`
        : `A turma ainda está completa a ${from.split('-').reverse().join('/')}. Escolhe uma data a partir da qual haja lugar.`);
    }
    if (from > t) starts[c.id] = from;
    const updated = db.update('series', s.id, { clientIds: [...kept, c.id], clientStarts: starts });
    for (const w of db.all('waitlist')) {
      if (w.clientId === c.id && w.modalityId === s.modalityId && w.status !== 'inscrito')
        db.update('waitlist', w.id, { status: 'inscrito' });
    }
    log(db, ctx, 'agenda', `${c.name} inscrito/a numa série de ${db.get('modalities', s.modalityId)?.name ?? 'aula'}${from > t ? `, a partir de ${from.split('-').reverse().join('/')}` : ''}.`);
    return updated;
  },
  unenroll(db: Db, _ctx: Ctx, input: { seriesId: string; clientId: string }) {
    const s = must(db.get('series', input.seriesId), 'Série');
    const starts = { ...(s.clientStarts ?? {}) };
    delete starts[input.clientId];
    return db.update('series', s.id, { clientIds: s.clientIds.filter((x) => x !== input.clientId), clientStarts: starts });
  },
  /**
   * Vagas nas séries ativas, com a próxima aula. Com um cliente, marca onde já está inscrito,
   * choques de horário com as suas outras séries e as turmas que batem com os pedidos dele na lista de espera.
   */
  openings(db: Db, ctx: Ctx, input: { clientId?: string } = {}) {
    const t = today(ctx);
    const client = input.clientId ? must(db.get('clients', input.clientId), 'Cliente') : null;
    const active = db.all('series').filter((s) => s.endDate === null || s.endDate >= t);
    const upcoming = projectSessions(db, t, addDays(t, 13));
    const leaving = leavingMap(db);
    const names = new Map(db.all('clients').map((c) => [c.id, c.name]));
    const mine = client ? active.filter((s) => s.clientIds.includes(client.id)) : [];
    const wants = client
      ? db.all('waitlist').filter((w) => w.clientId === client.id && (w.status === 'à espera' || w.status === 'contactado'))
      : [];
    const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
    const slots = active
      .map((s) => {
        const endTime = addMinutes(s.startTime, s.durationMin);
        const next = upcoming.find((x) => x.seriesId === s.id && !x.cancelled);
        const clash = mine.find(
          (m) => m.id !== s.id && m.weekday === s.weekday &&
            mins(m.startTime) < mins(endTime) && mins(s.startTime) < mins(m.startTime) + m.durationMin,
        );
        const dayPart = dayPartOf(s.startTime);
        const seated = seatedOn(s.clientIds, leaving, t, s.clientStarts);
        // Lugares que vão ficar livres: inscritas que avisaram que vão sair (o lugar fica livre no dia seguinte).
        const freeing = seated
          .filter((id) => leaving.has(id))
          .map((id) => ({ clientId: id, name: names.get(id) ?? '—', lastDay: leaving.get(id)!, freeFrom: addDays(leaving.get(id)!, 1) }))
          .sort((a, b) => a.lastDay.localeCompare(b.lastDay));
        // Quem já está inscrito para começar mais tarde (num lugar que vai ficar livre).
        const starting = Object.entries(s.clientStarts ?? {})
          .filter(([id, d]) => d > t && s.clientIds.includes(id))
          .map(([id, d]) => ({ clientId: id, name: names.get(id) ?? '—', from: d }))
          .sort((a, b) => a.from.localeCompare(b.from));
        const peakNow = peakFrom(s, leaving, t);
        // Primeira data em que a turma passa a ter mais lugares livres do que hoje (já descontando quem tem
        // inscrição marcada para começar). Numa turma completa, é a data a partir da qual se pode inscrever.
        const soonFrom = [...new Set(freeing.map((f) => f.freeFrom))].sort().find((d) => peakFrom(s, leaving, d) < peakNow) ?? null;
        const soon = soonFrom ? { from: soonFrom, seats: s.capacity - peakFrom(s, leaving, soonFrom) } : null;
        return {
          seriesId: s.id,
          modalityId: s.modalityId,
          teacherId: s.teacherId,
          weekday: s.weekday,
          startTime: s.startTime,
          endTime,
          dayPart,
          room: s.room,
          capacity: s.capacity,
          taken: seated.length,
          free: Math.max(0, s.capacity - peakNow),
          freeing,
          starting,
          soon,
          startsOn: client ? s.clientStarts?.[client.id] ?? null : null,
          nextDate: next?.date ?? (s.startDate > t ? s.startDate : null),
          enrolled: client ? s.clientIds.includes(client.id) : false,
          clash: clash ? { modalityId: clash.modalityId, startTime: clash.startTime } : null,
          wanted: wants.some(
            (w) => w.modalityId === s.modalityId && (w.weekday === null || w.weekday === s.weekday) && (w.dayPart === null || w.dayPart === dayPart),
          ),
        };
      })
      .sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime) || a.seriesId.localeCompare(b.seriesId));
    return {
      slots,
      client: client
        ? { id: client.id, name: client.name, plan: client.plan, status: client.status, enrolledCount: mine.length, waiting: wants.length }
        : null,
    };
  },
  /** Exceção a uma ocorrência: cancelar ou substituir o professor só naquele dia. */
  setException(db: Db, ctx: Ctx, input: { key: string; cancelled?: boolean; teacherId?: string | null; note?: string }) {
    const session = must(projectOne(db, input.key), 'Sessão');
    const existing = db.get('exceptions', input.key);
    const next = {
      id: input.key,
      seriesId: session.seriesId,
      date: session.date,
      cancelled: input.cancelled ?? existing?.cancelled ?? false,
      teacherId: input.teacherId !== undefined ? input.teacherId || null : existing?.teacherId ?? null,
      note: input.note ?? existing?.note ?? '',
    };
    if (next.teacherId) must(db.get('teachers', next.teacherId), 'Professor');
    if (existing) db.update('exceptions', input.key, next);
    else db.insert('exceptions', next);
    if (input.cancelled !== undefined && input.cancelled !== (existing?.cancelled ?? false)) {
      const m = db.get('modalities', session.modalityId)?.name ?? 'Aula';
      log(db, ctx, 'agenda', `${m} de ${ptDate(session.date)} às ${session.startTime} ${input.cancelled ? 'cancelada' : 'reativada'}.`);
    }
    return projectOne(db, input.key);
  },
};

/* ───────────────────────────── Presenças + automações ───────────────────────────── */

function rosterFor(db: Db, ctx: Ctx, session: Session) {
  const rows = db.all('attendance').filter((a) => a.sessionKey === session.key);
  const books = db.all('bookings').filter((b) => b.sessionKey === session.key);
  const away = new Set(books.filter((b) => b.kind === 'ausencia').map((b) => b.clientId));
  // Quem avisou que não vem continua na lista (com a falta justificada), para a equipa ver o aviso.
  const ids = [...new Set([...seatedIds(session, rows, books), ...session.clientIds])];
  const stats = statsByClient(db);
  return ids
    .map((id) => db.get('clients', id))
    .filter((c): c is Client => !!c)
    .map((c) => ({
      clientId: c.id,
      name: c.name,
      status: c.status,
      enrolled: session.clientIds.includes(c.id),
      attendance: rows.find((r) => r.clientId === c.id)?.status ?? (away.has(c.id) ? 'justificada' as const : null),
      notice: away.has(c.id) && !rows.some((r) => r.clientId === c.id) ? 'ausencia' as const : books.some((b) => b.kind === 'extra' && b.clientId === c.id) ? 'extra' as const : null,
      visits: stats.get(c.id)?.visits ?? 0,
      absenceStreak: stats.get(c.id)?.absenceStreak ?? 0,
      pack: stats.get(c.id)?.pack ?? null,
      hasHealthNotes: ctx.user.role === 'admin' && !!c.healthNotes,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}

function openTaskWithKey(db: Db, key: string) {
  return db.all('tasks').find((t) => t.automationKey === key && t.status !== 'feito');
}

function createTask(db: Db, ctx: Ctx, t: Omit<Task, 'id' | 'createdAt' | 'completedAt' | 'status'> & { status?: TaskStatus }) {
  const task: Task = { id: uid('tsk'), status: t.status ?? 'por fazer', createdAt: iso(ctx), completedAt: null, ...t };
  return db.insert('tasks', task);
}

/** Automações disparadas por cada registo de presença. Idempotentes (chave por cliente/sessão). */
function runAutomations(db: Db, ctx: Ctx, client: Client, session: Session, status: AttendanceStatus): string[] {
  const fired: string[] = [];
  const first = client.name.split(' ')[0];
  const modality = db.get('modalities', session.modalityId)?.name ?? 'aula';
  const rows = db.all('attendance').filter((a) => a.clientId === client.id);

  if (status === 'presente') {
    const presences = rows.filter((r) => r.status === 'presente');
    const isFirstVisit = presences.length === 1;
    if (isFirstVisit || client.status === 'experimental') {
      const key = `follow-up:${client.id}:${session.key}`;
      if (!db.all('tasks').some((t) => t.automationKey === key)) {
        createTask(db, ctx, {
          title: `Follow-up pós-visita: ${client.name}`,
          description: `${first} esteve na ${modality} de ${ptDate(session.date)} às ${session.startTime}${isFirstVisit ? ' (primeira visita)' : ' (aula experimental)'}. Liga ou envia mensagem para saber como se sentiu e apresentar os planos.`,
          priority: 'normal',
          assigneeId: ctx.user.id,
          clientId: client.id,
          dueDate: addDays(session.date, 1),
          source: 'follow-up',
          automationKey: key,
        });
        fired.push(`Tarefa de follow-up criada para ${first}.`);
        log(db, ctx, 'automacao', `Follow-up pós-visita agendado para ${client.name}.`);
      }
    }
    // Voltou a aparecer: fecha automaticamente o alerta de faltas que estivesse aberto.
    const alert = openTaskWithKey(db, `faltas:${client.id}`);
    if (alert) {
      db.update('tasks', alert.id, { status: 'feito', completedAt: iso(ctx) });
      fired.push(`${first} voltou: o alerta de faltas foi fechado.`);
    }
  }

  // Pack de aulas: avisa quando está a acabar e cria uma tarefa para renovar quando acaba.
  if (status !== 'justificada') {
    const pack = statsByClient(db).get(client.id)?.pack;
    if (pack && pack.left === 0) {
      const key = `pack:${client.id}:${pack.invoiceNumber}`;
      if (!db.all('tasks').some((t) => t.automationKey === key)) {
        createTask(db, ctx, {
          title: `Renovar pack: ${client.name}`,
          description: `${first} gastou as ${pack.size} aulas do pack (${pack.invoiceNumber}). Propõe o próximo pack ou um plano mensal e emite a fatura.`,
          priority: 'normal',
          assigneeId: ctx.user.id,
          clientId: client.id,
          dueDate: today(ctx),
          source: 'follow-up',
          automationKey: key,
        });
        fired.push(`O pack de ${first} acabou: foi criada uma tarefa para renovar.`);
        log(db, ctx, 'automacao', `Pack de ${client.name} esgotado.`);
      }
    } else if (pack && pack.left <= PACK_LOW) {
      fired.push(`${first}: ${pack.left === 1 ? 'resta 1 aula' : `restam ${pack.left} aulas`} no pack.`);
    }
  }

  if (status === 'falta') {
    const streak = absenceStreak(rows);
    if (streak >= 3 && !openTaskWithKey(db, `faltas:${client.id}`)) {
      createTask(db, ctx, {
        title: `Contactar ${client.name}: ${streak} faltas seguidas`,
        description: `${first} faltou às últimas ${streak} aulas sem justificação. Liga com cuidado, sem pressão: pergunta se está tudo bem e se o horário ainda funciona.`,
        priority: 'alta',
        assigneeId: ctx.user.id,
        clientId: client.id,
        dueDate: today(ctx),
        source: 'faltas',
        automationKey: `faltas:${client.id}`,
      });
      fired.push(`${first} chegou a ${streak} faltas seguidas: foi criada uma tarefa de contacto.`);
      log(db, ctx, 'automacao', `Alerta de 3 faltas: ${client.name}.`);
    }
  }
  return fired;
}

const attendance = {
  day(db: Db, ctx: Ctx, input: { date?: string } = {}) {
    const date = input.date ?? today(ctx);
    return decorate(db, projectSessions(db, date, date));
  },
  session(db: Db, ctx: Ctx, input: { key: string }) {
    const session = must(projectOne(db, input.key), 'Sessão');
    const [decorated] = decorate(db, [session]);
    return { session: decorated, roster: rosterFor(db, ctx, session) };
  },
  record(db: Db, ctx: Ctx, input: { key: string; clientId: string; status: AttendanceStatus | null }) {
    return db.transaction(() => {
      const session = must(projectOne(db, input.key), 'Sessão');
      if (session.cancelled) throw new ApiError(409, 'Esta aula foi cancelada: não há presenças a registar.');
      if (session.date > today(ctx)) throw new ApiError(409, 'Ainda não podes registar presenças numa aula futura.');
      const client = must(db.get('clients', input.clientId), 'Cliente');
      const existing = db.all('attendance').find((a) => a.sessionKey === input.key && a.clientId === client.id);
      if (input.status === null) {
        if (existing) db.remove('attendance', existing.id);
        return { automations: [] as string[] };
      }
      if (!['presente', 'falta', 'justificada'].includes(input.status)) throw new ApiError(400, 'Estado de presença inválido.');
      const { seriesId, date } = parseSessionKey(input.key);
      if (existing) {
        if (existing.status === input.status) return { automations: [] as string[] };
        db.update('attendance', existing.id, { status: input.status, recordedAt: iso(ctx), recordedBy: ctx.user.id });
      } else {
        db.insert('attendance', {
          id: uid('att'), sessionKey: input.key, seriesId, date, clientId: client.id, status: input.status,
          recordedAt: iso(ctx), recordedBy: ctx.user.id,
        });
      }
      if (input.status === 'presente' && client.status === 'inativo') db.update('clients', client.id, { status: 'ativo' });
      const automations = runAutomations(db, ctx, client, session, input.status);
      return { automations };
    });
  },
};

/* ───────────────────────────── Lista de espera ───────────────────────────── */

export const dayPartOf = (time: string): DayPart => {
  const h = Number(time.slice(0, 2));
  return h < 12 ? 'manhã' : h < 14 ? 'almoço' : h < 18 ? 'tarde' : 'noite';
};

/** Mínimo de pessoas sem lugar para sugerir uma turma nova. Cada modalidade tem o seu; por omissão 3. */
export const WAITLIST_MIN_DEFAULT = 3;
const waitlistMinOf = (m?: Modality) => (typeof m?.waitlistMin === 'number' && m.waitlistMin >= 1 ? m.waitlistMin : WAITLIST_MIN_DEFAULT);
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

const waitlist = {
  /**
   * Abre uma turma semanal a partir de um grupo da lista de espera: cria a série na agenda e inscreve
   * as pessoas escolhidas (os pedidos delas passam a «inscrito»). Tudo ou nada.
   */
  openClass(db: Db, ctx: Ctx, input: {
    modalityId: string; teacherId: string; weekday: number; startTime: string; durationMin?: number; capacity?: number;
    room?: string; startDate?: string; clientIds: string[];
  }) {
    requireAdmin(ctx, 'a abertura de turmas');
    const mod = must(db.get('modalities', required(input.modalityId, 'modalidade')), 'Modalidade');
    const teacher = must(db.get('teachers', required(input.teacherId, 'professor')), 'Professor');
    if (!input.weekday) throw new ApiError(400, 'Escolhe o dia da semana.');
    if (!/^\d{2}:\d{2}$/.test(input.startTime ?? '')) throw new ApiError(400, 'Hora inválida (HH:MM).');
    const capacity = Number(input.capacity ?? mod.capacity);
    const duration = Number(input.durationMin ?? mod.durationMin);
    if (!(capacity >= 1)) throw new ApiError(400, 'A lotação tem de ser pelo menos 1.');
    if (input.clientIds.length > capacity) throw new ApiError(400, `Escolheste ${input.clientIds.length} pessoas para uma turma de ${capacity} lugares.`);
    const startDate = input.startDate || today(ctx);
    if (startDate < today(ctx)) throw new ApiError(400, 'A turma não pode começar no passado.');
    // O professor não pode ter outra turma à mesma hora.
    const start = toMin(input.startTime), end = start + duration;
    const clash = db.all('series').find((s) => s.teacherId === teacher.id && s.weekday === input.weekday && (s.endDate === null || s.endDate >= startDate)
      && toMin(s.startTime) < end && start < toMin(s.startTime) + s.durationMin);
    if (clash) throw new ApiError(409, `${teacher.name.split(' ')[0]} já dá ${db.get('modalities', clash.modalityId)?.name ?? 'uma aula'} às ${clash.startTime} nesse dia.`);
    return db.transaction(() => {
      const s = agenda.createSeries(db, ctx, {
        modalityId: mod.id, teacherId: teacher.id, weekday: input.weekday, startTime: input.startTime, durationMin: duration,
        capacity, room: input.room?.trim() || 'Sala 1', startDate, endDate: null,
      });
      for (const clientId of input.clientIds) agenda.enroll(db, ctx, { seriesId: s.id, clientId });
      log(db, ctx, 'agenda', `Turma de ${mod.name} aberta a partir da lista de espera, com ${input.clientIds.length} inscrições.`);
      return db.get('series', s.id)!;
    });
  },
  /** Agrupada por procura: modalidade + dia + período, ordenada pelo número de pessoas à espera. */
  list(db: Db, ctx: Ctx) {
    const mods = new Map(db.all('modalities').map((m) => [m.id, m]));
    const entries = db.all('waitlist');
    const clientsById = new Map(db.all('clients').map((c) => [c.id, c]));
    const t = today(ctx);
    const series = db.all('series').filter((s) => s.endDate === null || s.endDate >= t);
    const leaving = leavingMap(db);
    const taken = (s: Series) => peakFrom(s, leaving, t);
    const groups = new Map<string, { key: string; modalityId: string; weekday: number | null; dayPart: DayPart | null; entries: Array<WaitlistEntry & { clientName: string; waitingDays: number }> }>();
    for (const w of entries) {
      if (w.status === 'inscrito' || w.status === 'desistiu') continue;
      const key = `${w.modalityId}|${w.weekday ?? '*'}|${w.dayPart ?? '*'}`;
      const g = groups.get(key) ?? { key, modalityId: w.modalityId, weekday: w.weekday, dayPart: w.dayPart, entries: [] };
      g.entries.push({ ...w, clientName: clientsById.get(w.clientId)?.name ?? '—', waitingDays: diffDays(w.createdAt.slice(0, 10), t) });
      groups.set(key, g);
    }
    return [...groups.values()]
      .map((g) => {
        const matching = series.filter(
          (s) => s.modalityId === g.modalityId && (g.weekday === null || s.weekday === g.weekday) && (g.dayPart === null || dayPartOf(s.startTime) === g.dayPart),
        );
        const openSeats = matching.reduce((n, s) => n + Math.max(0, s.capacity - taken(s)), 0);
        // Quem não cabe nas turmas atuais. A partir do mínimo do estúdio, sugerimos abrir uma turma nova.
        const unplaced = Math.max(0, g.entries.length - openSeats);
        const minToOpen = waitlistMinOf(mods.get(g.modalityId));
        return {
          unplaced,
          minToOpen,
          readyToOpen: unplaced >= minToOpen,
          ...g,
          entries: g.entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
          demand: g.entries.length,
          matchingSeries: matching.map((s) => ({ id: s.id, weekday: s.weekday, startTime: s.startTime, free: s.capacity - taken(s) })),
          openSeats,
        };
      })
      .sort((a, b) => b.demand - a.demand || a.key.localeCompare(b.key));
  },
  create(db: Db, ctx: Ctx, input: { clientId: string; modalityId: string; weekday?: number | null; dayPart?: DayPart | null; note?: string }) {
    const c = must(db.get('clients', required(input.clientId, 'cliente')), 'Cliente');
    must(db.get('modalities', required(input.modalityId, 'modalidade')), 'Modalidade');
    const dup = db.all('waitlist').find(
      (w) => w.clientId === c.id && w.modalityId === input.modalityId && (w.weekday ?? null) === (input.weekday ?? null) && (w.dayPart ?? null) === (input.dayPart ?? null) && w.status !== 'inscrito' && w.status !== 'desistiu',
    );
    if (dup) throw new ApiError(409, `${c.name.split(' ')[0]} já está nesta lista de espera.`);
    const w: WaitlistEntry = {
      id: uid('wl'), clientId: c.id, modalityId: input.modalityId, weekday: input.weekday ?? null,
      dayPart: input.dayPart ?? null, status: 'à espera', note: input.note ?? '', createdAt: iso(ctx),
    };
    return db.insert('waitlist', w);
  },
  update(db: Db, _ctx: Ctx, input: { id: string; status?: WaitlistStatus; note?: string; modalityId?: string; weekday?: number | null; dayPart?: DayPart | null }) {
    const cur = must(db.get('waitlist', input.id), 'Pedido');
    const patch: Partial<WaitlistEntry> = {};
    if (input.status !== undefined) patch.status = input.status;
    if (input.note !== undefined) patch.note = input.note.trim();
    if (input.modalityId !== undefined) { must(db.get('modalities', required(input.modalityId, 'modalidade')), 'Modalidade'); patch.modalityId = input.modalityId; }
    if (input.weekday !== undefined) {
      if (input.weekday !== null && !(Number.isInteger(input.weekday) && input.weekday >= 1 && input.weekday <= 7)) throw new ApiError(400, 'Dia da semana inválido.');
      patch.weekday = input.weekday;
    }
    if (input.dayPart !== undefined) patch.dayPart = input.dayPart;
    const next = { ...cur, ...patch };
    const dup = db.all('waitlist').find(
      (w) => w.id !== cur.id && w.clientId === cur.clientId && w.modalityId === next.modalityId && (w.weekday ?? null) === (next.weekday ?? null)
        && (w.dayPart ?? null) === (next.dayPart ?? null) && w.status !== 'inscrito' && w.status !== 'desistiu',
    );
    if (dup) throw new ApiError(409, 'Já existe um pedido igual desta pessoa na lista de espera.');
    return db.update('waitlist', cur.id, patch);
  },
  remove(db: Db, _ctx: Ctx, input: { id: string }) {
    db.remove('waitlist', input.id);
    return { ok: true };
  },
};

/* ───────────────────────────── Faturação ───────────────────────────── */

function nextNumber(rows: { number: string }[], prefix: string, year: string) {
  const re = new RegExp(`^${prefix} ${year}/(\\d+)$`);
  const max = rows.reduce((m, r) => Math.max(m, Number(re.exec(r.number)?.[1] ?? 0)), 0);
  return `${prefix} ${year}/${String(max + 1).padStart(4, '0')}`;
}

const PAYMENT_METHODS: PaymentMethod[] = ['MB WAY', 'Multibanco', 'Numerário', 'Transferência', 'Cartão'];

/** Regista o pagamento de uma fatura em aberto e emite o recibo interno numerado. */
function issueReceipt(db: Db, ctx: Ctx, inv: Invoice, method: PaymentMethod, note = '') {
  const r: Receipt = {
    id: uid('rec'),
    number: nextNumber(db.all('receipts'), 'RI', today(ctx).slice(0, 4)),
    invoiceId: inv.id,
    clientId: inv.clientId,
    amount: inv.total,
    method,
    issuedAt: iso(ctx),
    issuedBy: ctx.user.id,
  };
  db.insert('receipts', r);
  db.update('invoices', inv.id, { status: 'pago', paidAt: iso(ctx), method, receiptId: r.id });
  log(db, ctx, 'pagamento', `Recibo ${r.number} emitido (${inv.number})${note}.`);
  return r;
}

const billing = {
  list(db: Db, ctx: Ctx, input: { status?: string; month?: string } = {}) {
    const names = new Map(db.all('clients').map((c) => [c.id, c.name]));
    const t = today(ctx);
    return db
      .all('invoices')
      .filter((i) => !input.status || input.status === 'todas' || (input.status === 'em atraso' ? i.status === 'pendente' && i.dueDate < t : i.status === input.status))
      .filter((i) => !input.month || i.issueDate.startsWith(input.month))
      .sort((a, b) => b.number.localeCompare(a.number))
      .map((i) => ({ ...i, clientName: names.get(i.clientId) ?? '—', overdue: i.status === 'pendente' && i.dueDate < t }));
  },
  summary(db: Db, ctx: Ctx, input: { month?: string } = {}) {
    const month = input.month ?? today(ctx).slice(0, 7);
    const t = today(ctx);
    const all = db.all('invoices');
    const receipts = db.all('receipts').filter((r) => r.issuedAt.startsWith(month));
    const pending = all.filter((i) => i.status === 'pendente');
    return {
      month,
      collected: round2(receipts.reduce((n, r) => n + r.amount, 0)),
      receipts: receipts.length,
      issued: round2(all.filter((i) => i.issueDate.startsWith(month) && i.status !== 'anulado').reduce((n, i) => n + i.total, 0)),
      pending: round2(pending.reduce((n, i) => n + i.total, 0)),
      pendingCount: pending.length,
      overdue: round2(pending.filter((i) => i.dueDate < t).reduce((n, i) => n + i.total, 0)),
      overdueCount: pending.filter((i) => i.dueDate < t).length,
    };
  },
  /**
   * Emite uma fatura. `discount` omitido = aplica o desconto ativo do cliente; `null` = sem desconto;
   * um objeto = desconto desta fatura (só administradores podem dar um desconto diferente do da ficha).
   */
  create(db: Db, ctx: Ctx, input: { clientId: string; items: InvoiceItem[]; dueDate?: string; note?: string; issueDate?: string; discount?: { type: DiscountType; value: number; note?: string } | null }) {
    const c = must(db.get('clients', required(input.clientId, 'cliente')), 'Cliente');
    const items = (input.items ?? [])
      .map((i) => ({ description: String(i.description ?? '').trim(), quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) }))
      .filter((i) => i.description);
    if (!items.length) throw new ApiError(400, 'Adiciona pelo menos uma linha à fatura.');
    if (items.some((i) => !(i.quantity > 0) || !(i.unitPrice >= 0))) throw new ApiError(400, 'Quantidades e preços têm de ser positivos.');
    const issueDate = input.issueDate ?? today(ctx);
    const subtotal = round2(items.reduce((n, i) => n + i.quantity * i.unitPrice, 0));
    const fromClient = activeDiscount(c, issueDate);
    let rule: DiscountRule | null = fromClient;
    if (input.discount === null) rule = null;
    else if (input.discount) {
      checkDiscount(input.discount.type, input.discount.value);
      rule = { type: input.discount.type, value: Number(input.discount.value), reason: String(input.discount.note ?? '').trim().slice(0, 80) };
      const same = fromClient && fromClient.type === rule.type && fromClient.value === rule.value;
      if (!same) requireAdmin(ctx, 'descontos fora da ficha do cliente');
    }
    const discount = discountAmount(subtotal, rule);
    const inv: Invoice = {
      id: uid('inv'),
      number: nextNumber(db.all('invoices'), 'FI', issueDate.slice(0, 4)),
      clientId: c.id,
      items,
      subtotal,
      discount,
      discountNote: discount > 0 && rule ? `Desconto ${discountLabel(rule)}` : '',
      total: round2(subtotal - discount),
      issueDate,
      dueDate: input.dueDate ?? addDays(issueDate, 8),
      status: 'pendente',
      paidAt: null,
      method: null,
      receiptId: null,
      note: input.note ?? '',
    };
    db.insert('invoices', inv);
    log(db, ctx, 'pagamento', `Fatura ${inv.number} emitida a ${c.name}.`);
    return inv;
  },
  /**
   * Faturas do mês para quem paga mensalidade: clientes ativos com um plano que tem preço na ficha do estúdio,
   * que ainda não têm a fatura desse plano no mês e não saem antes de o mês começar. O desconto da ficha entra.
   */
  prepareMonth(db: Db, ctx: Ctx, input: { month: string }) {
    const month = String(input?.month ?? '');
    if (!/^\d{4}-\d{2}$/.test(month)) throw new ApiError(400, 'Mês inválido.');
    const { from } = monthBounds(month);
    const prices = currentStudio(db, ctx).planPrices ?? {};
    const label = new Date(`${from}T12:00:00`).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
    const billed = new Set(db.all('invoices')
      // A linha da fatura leva o plano e o mês («Mensal 2x/semana · janeiro de 2027»), seja qual for a data de emissão.
      .filter((i) => i.status !== 'anulado')
      .flatMap((i) => i.items.map((it) => `${i.clientId}|${it.description}`)));
    const rows = db.all('clients')
      .filter((c) => c.status === 'ativo' && !c.anonymizedAt && !(c.leavingOn && c.leavingOn < from))
      .map((c) => {
        const description = `${c.plan} · ${label}`;
        const rule = activeDiscount(c, from > today(ctx) ? from : today(ctx));
        // Com preço especial a mensalidade sai mesmo que o plano não tenha preço na ficha do estúdio.
        const price = prices[c.plan] > 0 ? prices[c.plan] : rule?.type === 'price' ? rule.value : 0;
        if (!(price > 0)) return null;
        const discount = discountAmount(price, rule);
        return { clientId: c.id, name: c.name, plan: c.plan, description, price, discount, total: round2(price - discount), special: rule?.type === 'price' ? rule.reason || 'Preço especial' : null, done: billed.has(`${c.id}|${description}`) };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => Number(a.done) - Number(b.done) || a.name.localeCompare(b.name, 'pt'));
    const todo = rows.filter((r) => !r.done);
    return { month, label, rows, pending: todo.length, total: round2(todo.reduce((n, r) => n + r.total, 0)), plansWithoutPrice: Object.keys(prices).length === 0 };
  },
  /** Emite as faturas do mês escolhidas (ignora quem entretanto já foi faturado). */
  issueMonth(db: Db, ctx: Ctx, input: { month: string; clientIds: string[] }) {
    const plan = billing.prepareMonth(db, ctx, { month: input.month });
    const wanted = new Set(input.clientIds ?? []);
    const rows = plan.rows.filter((r) => !r.done && wanted.has(r.clientId));
    if (!rows.length) throw new ApiError(400, 'Não há faturas por emitir.');
    const { from } = monthBounds(plan.month);
    const issueDate = today(ctx);
    const out = db.transaction(() => rows.map((r) => billing.create(db, ctx, {
      clientId: r.clientId, items: [{ description: r.description, quantity: 1, unitPrice: r.price }], issueDate,
      dueDate: addDays(from > issueDate ? from : issueDate, 8),
    })));
    log(db, ctx, 'pagamento', `Mensalidades de ${plan.label}: ${out.length} faturas emitidas.`);
    return { count: out.length, total: round2(out.reduce((n, i) => n + i.total, 0)) };
  },
  /** Regista o pagamento e emite o recibo interno numerado. */
  markPaid(db: Db, ctx: Ctx, input: { id: string; method: PaymentMethod }) {
    return db.transaction(() => {
      const inv = must(db.get('invoices', input.id), 'Fatura');
      if (inv.status !== 'pendente') throw new ApiError(409, `A fatura ${inv.number} já está ${inv.status}.`);
      if (!PAYMENT_METHODS.includes(input.method)) throw new ApiError(400, 'Método de pagamento inválido.');
      return issueReceipt(db, ctx, inv, input.method);
    });
  },
  cancel(db: Db, ctx: Ctx, input: { id: string; reason?: string }) {
    requireAdmin(ctx, 'a anulação de faturas');
    const inv = must(db.get('invoices', input.id), 'Fatura');
    if (inv.status === 'pago') throw new ApiError(409, 'Uma fatura paga não pode ser anulada: emite uma nota de crédito.');
    return db.update('invoices', inv.id, { status: 'anulado', note: [inv.note, input.reason && `Anulada: ${input.reason}`].filter(Boolean).join(' · ') });
  },
  /** Dados para o cliente pagar uma fatura em aberto (referência Multibanco, MB WAY, IBAN) e o texto para lhe enviar. */
  paymentInfo(db: Db, ctx: Ctx, input: { id: string }) {
    const inv = must(db.get('invoices', input.id), 'Fatura');
    const c = db.get('clients', inv.clientId);
    const st = currentStudio(db, ctx);
    const amount = inv.total.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
    const first = (c?.name ?? '').split(' ')[0];
    return {
      number: inv.number, total: inv.total, dueDate: inv.dueDate, status: inv.status,
      client: { name: c?.name ?? '—', phone: c?.phone ?? '', email: c?.email ?? '' },
      info: paymentInfo(st, inv),
      message: `Olá ${first}! Seguem os dados para pagares a fatura ${inv.number} (${amount}), com vencimento a ${ptDate(inv.dueDate)}:\n${paymentText(st, inv)}\nObrigado!`,
    };
  },
  receipt(db: Db, ctx: Ctx, input: { id: string }) {
    const r = must(db.get('receipts', input.id), 'Recibo');
    const inv = must(db.get('invoices', r.invoiceId), 'Fatura');
    const c = db.get('clients', r.clientId);
    const by = db.get('staff', r.issuedBy);
    const st = currentStudio(db, ctx);
    return {
      receipt: r, invoice: inv, client: c ? { name: c.name, nif: c.nif, address: c.address } : null, issuedBy: by?.name ?? (r.issuedBy === IFTHENPAY_USER ? 'ifthenpay (automático)' : r.issuedBy === STRIPE_USER ? 'Stripe (automático)' : '—'),
      studio: { name: st.name, legalName: st.legalName, nif: st.nif, address: st.address, postalCode: st.postalCode, city: st.city },
    };
  },
  receipts(db: Db) {
    const names = new Map(db.all('clients').map((c) => [c.id, c.name]));
    return db
      .all('receipts')
      .sort((a, b) => b.number.localeCompare(a.number))
      .map((r) => ({ ...r, clientName: names.get(r.clientId) ?? '—' }));
  },
};

/* ───────────────────────────── Tarefas ───────────────────────────── */

const tasks = {
  list(db: Db, _ctx: Ctx, input: { assigneeId?: string } = {}) {
    const names = new Map(db.all('clients').map((c) => [c.id, c.name]));
    const rank: Record<TaskPriority, number> = { alta: 0, normal: 1, baixa: 2 };
    return db
      .all('tasks')
      .filter((t) => !input.assigneeId || t.assigneeId === input.assigneeId)
      .sort((a, b) => rank[a.priority] - rank[b.priority] || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9') || b.createdAt.localeCompare(a.createdAt))
      .map((t) => ({ ...t, clientName: t.clientId ? names.get(t.clientId) ?? null : null }));
  },
  create(db: Db, ctx: Ctx, input: Partial<Task>) {
    const t = createTask(db, ctx, {
      title: required(input.title, 'título'),
      description: input.description ?? '',
      priority: input.priority ?? 'normal',
      assigneeId: input.assigneeId ?? ctx.user.id,
      clientId: input.clientId ?? null,
      dueDate: input.dueDate || null,
      source: 'manual',
      automationKey: null,
      status: input.status,
    });
    return t;
  },
  update(db: Db, ctx: Ctx, input: Partial<Task> & { id: string }) {
    const t = must(db.get('tasks', input.id), 'Tarefa');
    const { id, source: _s, automationKey: _k, createdAt: _c, ...patch } = input;
    void _s; void _k; void _c;
    if (patch.status && patch.status !== t.status) {
      patch.completedAt = patch.status === 'feito' ? iso(ctx) : null;
      if (patch.status === 'feito') log(db, ctx, 'tarefa', `${ctx.user.name} concluiu “${t.title}”.`);
    }
    return db.update('tasks', id, patch);
  },
  remove(db: Db, _ctx: Ctx, input: { id: string }) {
    db.remove('tasks', input.id);
    return { ok: true };
  },
};

/* ───────────────────────────── Chat ───────────────────────────── */

export const CHANNELS = [
  { id: 'geral', name: 'Geral', description: 'Toda a equipa' },
  { id: 'rececao', name: 'Receção', description: 'Marcações, pagamentos e contactos' },
  { id: 'professores', name: 'Professores', description: 'Planeamento de aulas e substituições' },
];

const chat = {
  channels(db: Db) {
    const msgs = db.all('messages');
    return CHANNELS.map((c) => {
      const mine = msgs.filter((m) => m.channel === c.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { ...c, count: mine.length, last: mine[mine.length - 1] ?? null };
    });
  },
  messages(db: Db, _ctx: Ctx, input: { channel: string }) {
    return db
      .all('messages')
      .filter((m) => m.channel === input.channel)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-200);
  },
  send(db: Db, ctx: Ctx, input: { channel: string; body: string }) {
    if (!CHANNELS.some((c) => c.id === input.channel)) throw new ApiError(404, 'Canal não encontrado.');
    const body = required(input.body, 'mensagem');
    if (body.length > 2000) throw new ApiError(400, 'Mensagem demasiado longa (máx. 2000 caracteres).');
    const m: ChatMessage = { id: uid('msg'), channel: input.channel, authorId: ctx.user.id, body, createdAt: iso(ctx) };
    return db.insert('messages', m);
  },
};

/* ───────────────────────────── Dashboard ───────────────────────────── */

/* ───────────────────────────── Objetivos do mês ───────────────────────────── */

const prevMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };

/** Números de um mês até um dia (inclusive): faturação recebida, clientes novos e ocupação das aulas dadas. */
function monthStats(db: Db, month: string, until: string) {
  const { from, to } = monthBounds(month);
  const end = until < to ? until : to;
  const days = Number(to.slice(8, 10));
  const daily = Array.from({ length: days }, () => 0);
  for (const r of db.all('receipts')) {
    const d = r.issuedAt.slice(0, 10);
    if (d >= from && d <= end) daily[Number(d.slice(8, 10)) - 1] += r.amount;
  }
  const newClients = db.all('clients').filter((c) => c.joinedAt >= from && c.joinedAt <= end && !c.anonymizedAt);
  const sessions = end >= from ? decorate(db, projectSessions(db, from, end)).filter((x) => !x.cancelled) : [];
  const seats = sessions.reduce((n, x) => n + x.capacity, 0);
  const booked = sessions.reduce((n, x) => n + Math.min(x.booked, x.capacity), 0);
  const byModality = new Map<string, { booked: number; seats: number }>();
  for (const x of sessions) {
    const m = byModality.get(x.modalityId) ?? { booked: 0, seats: 0 };
    m.booked += Math.min(x.booked, x.capacity);
    m.seats += x.capacity;
    byModality.set(x.modalityId, m);
  }
  return {
    revenue: round2(daily.reduce((a, b) => a + b, 0)),
    newClients: newClients.length,
    occupancy: seats ? booked / seats : 0,
    daily: daily.map(round2),
    newClientDays: newClients.map((c) => Number(c.joinedAt.slice(8, 10))),
    byModality: [...byModality.entries()].map(([modalityId, v]) => ({ modalityId, ...v, rate: v.seats ? v.booked / v.seats : 0 })).sort((a, b) => b.rate - a.rate),
  };
}

/**
 * Saúde do mês (anéis da Visão geral), até um dia inclusive:
 * - assiduidade: inscritos que vieram ÷ inscritos, só nas aulas dadas com presenças registadas;
 * - cobrança: valor pago ÷ valor faturado das faturas emitidas no mês (sem anuladas);
 * - retenção: clientes que vieram no mês anterior e já voltaram este mês ÷ os que vieram no mês anterior.
 */
function monthHealth(db: Db, month: string, until: string) {
  const { from, to } = monthBounds(month);
  const end = until < to ? until : to;
  const attendance = db.all('attendance');
  const recorded = new Map<string, Map<string, string>>();
  for (const a of attendance) {
    if (a.date < from || a.date > end) continue;
    const m = recorded.get(a.sessionKey) ?? new Map<string, string>();
    m.set(a.clientId, a.status);
    recorded.set(a.sessionKey, m);
  }
  let expected = 0, came = 0, sessionsCounted = 0;
  if (end >= from) {
    for (const x of projectSessions(db, from, end)) {
      const rows = recorded.get(x.key);
      if (x.cancelled || !rows || !x.clientIds.length) continue;
      sessionsCounted++;
      expected += x.clientIds.length;
      came += x.clientIds.filter((id) => rows.get(id) === 'presente').length;
    }
  }
  const invoices = db.all('invoices').filter((i) => i.status !== 'anulado' && i.issueDate >= from && i.issueDate <= end);
  const issued = round2(invoices.reduce((n, i) => n + i.total, 0));
  const paid = round2(invoices.filter((i) => i.status === 'pago').reduce((n, i) => n + i.total, 0));
  const pm = prevMonth(month);
  const pmb = monthBounds(pm);
  const visitors = (a: string, b: string) => new Set(attendance.filter((x) => x.status === 'presente' && x.date >= a && x.date <= b).map((x) => x.clientId));
  const before = visitors(pmb.from, pmb.to);
  const now = end >= from ? visitors(from, end) : new Set<string>();
  const returned = [...before].filter((id) => now.has(id)).length;
  return {
    attendance: { came, expected, sessions: sessionsCounted, rate: expected ? came / expected : null },
    collection: { paid, issued, pending: round2(issued - paid), invoices: invoices.length, rate: issued ? paid / issued : null },
    retention: { returned, base: before.size, rate: before.size ? returned / before.size : null },
  };
}

/** Metas sugeridas: média dos três meses anteriores com uma margem pequena de crescimento. */
function suggestGoals(db: Db, month: string) {
  const months = [prevMonth(month), prevMonth(prevMonth(month)), prevMonth(prevMonth(prevMonth(month)))];
  const stats = months.map((m) => monthStats(db, m, monthBounds(m).to));
  // Cada meta usa só os meses em que essa medida teve atividade (um mês sem faturação não puxa a meta para baixo).
  const avg = (f: (x: (typeof stats)[number]) => number) => {
    const vals = stats.map(f).filter((v) => v > 0);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const rev = avg((x) => x.revenue), nc = avg((x) => x.newClients), occ = avg((x) => x.occupancy);
  return {
    revenue: rev === null ? 1500 : Math.max(50, Math.round((rev * 1.05) / 50) * 50),
    newClients: nc === null ? 5 : Math.max(3, Math.round(nc * 1.1)),
    occupancy: occ === null ? 0.7 : Math.min(0.95, Math.round((occ + 0.03) * 100) / 100),
  };
}

const goals = {
  month(db: Db, ctx: Ctx, input: { month?: string } = {}) {
    const t = today(ctx);
    const month = input.month && /^\d{4}-\d{2}$/.test(input.month) ? input.month : t.slice(0, 7);
    const { to } = monthBounds(month);
    const days = Number(to.slice(8, 10));
    const isCurrent = month === t.slice(0, 7);
    const isPast = month < t.slice(0, 7);
    const day = isCurrent ? Number(t.slice(8, 10)) : isPast ? days : 0;
    const saved = db.get('goals', `${ctx.studioId}@${month}`);
    const targets = saved ? { revenue: saved.revenue, newClients: saved.newClients, occupancy: saved.occupancy } : suggestGoals(db, month);
    const actual = monthStats(db, month, isCurrent ? t : to);
    const pm = prevMonth(month);
    const pmTo = monthBounds(pm).to;
    const sameDay = `${pm}-${String(Math.min(day || 1, Number(pmTo.slice(8, 10)))).padStart(2, '0')}`;
    const previous = monthStats(db, pm, isCurrent ? sameDay : pmTo);
    const history: Array<{ month: string; revenue: number; newClients: number; occupancy: number; target: number | null }> = [];
    let m = month;
    for (let i = 0; i < 6; i++) {
      const st = i === 0 ? actual : monthStats(db, m, monthBounds(m).to);
      history.unshift({ month: m, revenue: st.revenue, newClients: st.newClients, occupancy: st.occupancy, target: db.get('goals', `${ctx.studioId}@${m}`)?.revenue ?? null });
      m = prevMonth(m);
    }
    return {
      month, isCurrent, day, days, daysLeft: isCurrent ? days - day : 0,
      pace: days ? day / days : 0,
      saved: !!saved, updatedBy: saved?.updatedBy ?? null, updatedAt: saved?.updatedAt ?? null,
      targets, actual, previous: { revenue: previous.revenue, newClients: previous.newClients, occupancy: previous.occupancy },
      health: monthHealth(db, month, isCurrent ? t : to),
      history,
    };
  },
  set(db: Db, ctx: Ctx, input: { month: string; revenue: number; newClients: number; occupancy: number }) {
    requireAdmin(ctx, 'a definição de metas');
    if (!/^\d{4}-\d{2}$/.test(input.month ?? '')) throw new ApiError(400, 'Mês inválido.');
    const revenue = Number(input.revenue), newClients = Number(input.newClients), occupancy = Number(input.occupancy);
    if (!(revenue >= 0 && revenue <= 10_000_000)) throw new ApiError(400, 'Meta de faturação inválida.');
    if (!(Number.isInteger(newClients) && newClients >= 0 && newClients <= 10_000)) throw new ApiError(400, 'A meta de novos clientes tem de ser um número inteiro.');
    if (!(occupancy > 0 && occupancy <= 1)) throw new ApiError(400, 'A meta de ocupação fica entre 1 % e 100 %.');
    const row: MonthlyGoal = { id: `${ctx.studioId}@${input.month}`, month: input.month, revenue: round2(revenue), newClients, occupancy: Math.round(occupancy * 100) / 100, updatedAt: iso(ctx), updatedBy: ctx.user.name };
    if (db.get('goals', row.id)) db.update('goals', row.id, row); else db.insert('goals', row);
    log(db, ctx, 'pagamento', `${ctx.user.name} definiu as metas de ${input.month}.`);
    return row;
  },
};

/* ───────────────────────────── Despesas e lucro ───────────────────────────── */

export const EXPENSE_CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'renda', label: 'Renda do espaço' },
  { value: 'publicidade', label: 'Anúncios e marketing' },
  { value: 'pessoal', label: 'Pessoal e limpeza' },
  { value: 'servicos', label: 'Água, luz e internet' },
  { value: 'equipamento', label: 'Equipamento e material' },
  { value: 'software', label: 'Software e subscrições' },
  { value: 'contabilidade', label: 'Contabilidade e seguros' },
  { value: 'outros', label: 'Outros' },
];
const isCategory = (v: unknown): v is ExpenseCategory => EXPENSE_CATEGORIES.some((c) => c.value === v);
const isMonth = (m: unknown): m is string => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** Uma despesa conta no mês se for pontual desse mês, ou mensal já começada e ainda não terminada. */
function expenseIn(e: Expense, month: string) {
  const start = e.date.slice(0, 7);
  return e.recurring ? start <= month && (!e.endMonth || month <= e.endMonth) : start === month;
}

/** Dia em que uma despesa mensal cai num mês (o dia 31 passa para o último dia dos meses curtos). */
function occurrenceDate(e: Expense, month: string) {
  if (!e.recurring) return e.date;
  const last = monthBounds(month).to;
  const day = Math.min(Number(e.date.slice(8, 10)), Number(last.slice(8, 10)));
  return `${month}-${String(day).padStart(2, '0')}`;
}

/** Contas de um mês: recebido, despesas registadas, professores (pela agenda) e lucro. Mês em curso: até hoje. */
function profitFor(db: Db, ctx: Ctx, month: string) {
  const t = today(ctx);
  const { from, to } = monthBounds(month);
  const end = month === t.slice(0, 7) ? t : to;
  const revenue = round2(db.all('receipts').filter((r) => { const d = r.issuedAt.slice(0, 10); return d >= from && d <= end; }).reduce((n, r) => n + r.amount, 0));
  const items = db.all('expenses').filter((e) => expenseIn(e, month));
  const expenses = round2(items.reduce((n, e) => n + e.amount, 0));
  const sessions = projectSessions(db, from, to);
  // Um valor fixo só conta nos meses em que o professor tem aulas na agenda (antes de entrar, ou num estúdio novo, não).
  const teachers = round2(db.all('teachers').reduce((n, tc) => { const p = payrollFor(ctx, tc, sessions, month); return n + (p.sessionsPlanned > 0 ? p.amountDue : 0); }, 0));
  const profit = round2(revenue - expenses - teachers);
  return { month, revenue, expenses, teachers, costs: round2(expenses + teachers), profit, margin: revenue > 0 ? profit / revenue : null, items };
}

type ExpenseInput = { category: ExpenseCategory; description: string; supplier?: string; amount: number | string; date: string; recurring?: boolean; note?: string };

function cleanExpense(input: Partial<ExpenseInput>) {
  const out: Partial<Expense> = {};
  if (input.category !== undefined) {
    if (!isCategory(input.category)) throw new ApiError(400, 'Categoria inválida.');
    out.category = input.category;
  }
  if (input.description !== undefined) out.description = required(input.description, 'descrição');
  if (input.supplier !== undefined) out.supplier = String(input.supplier).trim();
  if (input.note !== undefined) out.note = String(input.note).trim();
  if (input.amount !== undefined) {
    const amount = Number(String(input.amount).replace(/\s/g, '').replace(',', '.'));
    if (!(amount > 0 && amount <= 1_000_000)) throw new ApiError(400, 'Indica um valor maior do que zero.');
    out.amount = round2(amount);
  }
  if (input.date !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date ?? '')) throw new ApiError(400, 'Data inválida.');
    out.date = input.date;
  }
  if (input.recurring !== undefined) out.recurring = !!input.recurring;
  return out;
}

const expenses = {
  /** Despesas do mês, totais por categoria, lucro real e os últimos seis meses. Só administradores. */
  month(db: Db, ctx: Ctx, input: { month?: string } = {}) {
    requireAdmin(ctx, 'a consulta de despesas e lucro');
    const t = today(ctx);
    const month = isMonth(input.month) ? input.month : t.slice(0, 7);
    const current = profitFor(db, ctx, month);
    const items = current.items
      .map((e) => ({ ...e, occurrence: occurrenceDate(e, month), firstMonth: e.date.slice(0, 7) === month }))
      .sort((a, b) => b.occurrence.localeCompare(a.occurrence) || b.amount - a.amount);
    const byCategory = EXPENSE_CATEGORIES
      .map((c) => ({ category: c.value, label: c.label, total: round2(items.filter((e) => e.category === c.value).reduce((n, e) => n + e.amount, 0)) }))
      .filter((c) => c.total > 0)
      .sort((a, b) => b.total - a.total);
    const history: Array<Omit<ReturnType<typeof profitFor>, 'items'>> = [];
    let m = month;
    for (let i = 0; i < 6; i++) {
      const { items: _skip, ...row } = i === 0 ? current : profitFor(db, ctx, m);
      void _skip;
      history.unshift(row);
      m = prevMonth(m);
    }
    const { items: _i, ...prev } = profitFor(db, ctx, prevMonth(month));
    void _i;
    const pending = round2(db.all('invoices').filter((inv) => inv.status === 'pendente' && inv.issueDate.slice(0, 7) === month).reduce((n, inv) => n + inv.total, 0));
    const { items: _x, ...totals } = current;
    void _x;
    return {
      month, isCurrent: month === t.slice(0, 7), isFuture: month > t.slice(0, 7),
      totals, previous: prev, pending,
      recurringTotal: round2(items.filter((e) => e.recurring).reduce((n, e) => n + e.amount, 0)),
      items, byCategory, history,
    };
  },
  create(db: Db, ctx: Ctx, input: ExpenseInput) {
    requireAdmin(ctx, 'o registo de despesas');
    const clean = cleanExpense(input);
    if (!clean.category || !clean.description || clean.amount === undefined || !clean.date) throw new ApiError(400, 'Faltam dados da despesa.');
    const e: Expense = {
      id: uid('exp'), category: clean.category, description: clean.description, supplier: clean.supplier ?? '', amount: clean.amount,
      date: clean.date, recurring: clean.recurring ?? false, endMonth: null, note: clean.note ?? '', createdAt: iso(ctx), createdBy: ctx.user.name,
    };
    db.insert('expenses', e);
    log(db, ctx, 'pagamento', `${ctx.user.name} registou a despesa "${e.description}" (${e.amount.toFixed(2).replace('.', ',')} €${e.recurring ? ' por mês' : ''}).`);
    return e;
  },
  update(db: Db, ctx: Ctx, input: Partial<ExpenseInput> & { id: string }) {
    requireAdmin(ctx, 'a edição de despesas');
    const row = must(db.get('expenses', input.id), 'Despesa');
    const patch = cleanExpense(input);
    // Deixar de ser mensal apaga o fim marcado; voltar a ser mensal recomeça sem fim.
    if (patch.recurring !== undefined && patch.recurring !== row.recurring) patch.endMonth = null;
    return db.update('expenses', row.id, patch);
  },
  /** Termina uma despesa mensal: deixa de contar a partir do mês indicado (inclusive). O histórico fica. */
  stop(db: Db, ctx: Ctx, input: { id: string; fromMonth: string }) {
    requireAdmin(ctx, 'a edição de despesas');
    const row = must(db.get('expenses', input.id), 'Despesa');
    if (!row.recurring) throw new ApiError(400, 'Só as despesas mensais podem ser terminadas.');
    if (!isMonth(input.fromMonth)) throw new ApiError(400, 'Mês inválido.');
    if (input.fromMonth <= row.date.slice(0, 7)) throw new ApiError(400, 'Esta despesa começou neste mês. Para a tirar por completo, apaga-a.');
    const updated = db.update('expenses', row.id, { endMonth: prevMonth(input.fromMonth) });
    log(db, ctx, 'pagamento', `${ctx.user.name} terminou a despesa mensal "${row.description}".`);
    return updated;
  },
  remove(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'a remoção de despesas');
    const row = must(db.get('expenses', input.id), 'Despesa');
    db.remove('expenses', row.id);
    return { ok: true };
  },
};

/* ───────────────────────────── Campanhas de email ───────────────────────────── */

const CLIENT_STATUSES: ClientStatus[] = ['ativo', 'experimental', 'pausado', 'inativo'];
const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** Quem recebe: fichas não anonimizadas nos estados escolhidos, com email; marketing só com consentimento (RGPD). */
function campaignAudience(db: Db, kind: CampaignKind, statuses: ClientStatus[]) {
  const pool = db.all('clients').filter((c) => !c.anonymizedAt && statuses.includes(c.status));
  const withEmail = pool.filter((c) => /^\S+@\S+\.\S+$/.test(c.email ?? ''));
  const recipients = kind === 'marketing' ? withEmail.filter((c) => c.consentMarketing) : withEmail;
  return {
    recipients: recipients.sort((a, b) => a.name.localeCompare(b.name, 'pt')),
    total: pool.length,
    noEmail: pool.length - withEmail.length,
    noConsent: withEmail.length - recipients.length,
  };
}

function campaignFooter(st: Studio, kind: CampaignKind) {
  const contact = [st.email, st.phone].filter(Boolean).join(' · ');
  return kind === 'marketing'
    ? `\n\n—\n${st.name}${contact ? `\n${contact}` : ''}\nRecebes este email porque aceitaste receber novidades do ${st.name}. Se não quiseres receber mais, responde a este email com «Remover» e tiramos-te da lista.`
    : `\n\n—\n${st.name}${contact ? `\n${contact}` : ''}`;
}

/** Texto para um cliente: {nome} passa a ser o primeiro nome. Sem nome (envio manual), «Olá {nome},» fica «Olá,». */
export function personalize(body: string, name: string | null) {
  return name ? body.replace(/\{nome\}/g, firstNameOf(name)) : body.replace(/[ \t]*\{nome\}/g, '');
}

function cleanStatuses(v: unknown): ClientStatus[] {
  const list = Array.isArray(v) ? v.filter((x): x is ClientStatus => CLIENT_STATUSES.includes(x as ClientStatus)) : [];
  if (!list.length) throw new ApiError(400, 'Escolhe pelo menos um grupo de clientes.');
  return [...new Set(list)];
}

const campaigns = {
  list(db: Db, ctx: Ctx) {
    requireAdmin(ctx, 'a consulta de campanhas');
    const clientsAll = db.all('clients').filter((c) => !c.anonymizedAt);
    const active = clientsAll.filter((c) => c.status === 'ativo' || c.status === 'experimental');
    const t = today(ctx);
    const items = db.all('campaigns').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      items,
      stats: {
        clients: clientsAll.length,
        activeClients: active.length,
        marketingConsent: active.filter((c) => c.consentMarketing && c.email).length,
        sentThisMonth: items.filter((c) => c.status === 'enviada' && (c.sentAt ?? c.createdAt).slice(0, 7) === t.slice(0, 7)).length,
        emailsThisMonth: items.filter((c) => c.status === 'enviada' && (c.sentAt ?? c.createdAt).slice(0, 7) === t.slice(0, 7)).reduce((n, c) => n + (c.delivery === 'email' ? c.delivered : c.recipients), 0),
      },
      // O servidor só envia sozinho se tiver SMTP configurado; no Modo Demo e sem SMTP o envio é manual.
      canSend: !!ctx.queueEmails,
    };
  },
  audience(db: Db, ctx: Ctx, input: { kind?: CampaignKind; statuses?: ClientStatus[] }) {
    requireAdmin(ctx, 'a consulta de campanhas');
    const kind: CampaignKind = input.kind === 'aviso' ? 'aviso' : 'marketing';
    const a = campaignAudience(db, kind, Array.isArray(input.statuses) && input.statuses.length ? cleanStatuses(input.statuses) : []);
    return { count: a.recipients.length, total: a.total, noEmail: a.noEmail, noConsent: a.noConsent, sample: a.recipients.slice(0, 5).map((c) => c.name), footer: campaignFooter(currentStudio(db, ctx), kind) };
  },
  get(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'a consulta de campanhas');
    const c = must(db.get('campaigns', input.id), 'Campanha');
    const byId = new Map(db.all('clients').map((x) => [x.id, x]));
    const recipients = c.recipientIds.map((id) => byId.get(id)).filter((x): x is Client => !!x && !x.anonymizedAt).map((x) => ({ id: x.id, name: x.name, email: x.email }));
    const st = currentStudio(db, ctx);
    return { campaign: c, recipients, manualText: personalize(c.body, null) + campaignFooter(st, c.kind), replyTo: st.email };
  },
  send(db: Db, ctx: Ctx, input: { kind: CampaignKind; subject: string; body: string; statuses: ClientStatus[] }) {
    requireAdmin(ctx, 'o envio de campanhas');
    const kind: CampaignKind = input.kind === 'aviso' ? 'aviso' : 'marketing';
    const subject = required(input.subject, 'assunto');
    const body = required(input.body, 'mensagem');
    if (subject.length > 150) throw new ApiError(400, 'O assunto é demasiado longo (máx. 150 caracteres).');
    if (body.length > 5000) throw new ApiError(400, 'A mensagem é demasiado longa (máx. 5000 caracteres).');
    const statuses = cleanStatuses(input.statuses);
    const { recipients } = campaignAudience(db, kind, statuses);
    if (!recipients.length) throw new ApiError(400, kind === 'marketing' ? 'Ninguém neste grupo aceitou receber novidades por email.' : 'Ninguém neste grupo tem email na ficha.');
    const st = currentStudio(db, ctx);
    const auto = !!ctx.queueEmails;
    const c: Campaign = {
      id: uid('cmp'), kind, subject, body, statuses, recipientIds: recipients.map((r) => r.id), recipients: recipients.length,
      delivered: 0, failed: 0, status: auto ? 'a enviar' : 'preparada', delivery: auto ? 'email' : 'manual', error: '',
      createdAt: iso(ctx), createdBy: ctx.user.name, sentAt: null,
    };
    db.insert('campaigns', c);
    if (ctx.queueEmails) {
      const footer = campaignFooter(st, kind);
      const messages: OutgoingEmail[] = recipients.map((r) => ({ to: r.email, subject, text: personalize(body, r.name) + footer, replyTo: st.email || undefined, fromName: st.name }));
      ctx.queueEmails(c.id, messages);
    }
    log(db, ctx, 'cliente', `${ctx.user.name} ${auto ? 'enviou' : 'preparou'} a campanha «${subject}» para ${recipients.length} ${recipients.length === 1 ? 'cliente' : 'clientes'}.`);
    return c;
  },
  /** Envio manual: a pessoa confirma que já enviou pelo email do estúdio. */
  markSent(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'o envio de campanhas');
    const c = must(db.get('campaigns', input.id), 'Campanha');
    if (c.status !== 'preparada') throw new ApiError(409, 'Esta campanha já foi enviada.');
    return db.update('campaigns', c.id, { status: 'enviada', sentAt: iso(ctx), delivered: c.recipients });
  },
  remove(db: Db, ctx: Ctx, input: { id: string }) {
    requireAdmin(ctx, 'o envio de campanhas');
    const c = must(db.get('campaigns', input.id), 'Campanha');
    if (c.status === 'a enviar' || c.status === 'enviada') throw new ApiError(409, 'Campanhas enviadas ficam no histórico.');
    db.remove('campaigns', c.id);
    return { ok: true };
  },
};

const dashboard = {
  overview(db: Db, ctx: Ctx) {
    const t = today(ctx);
    const weekFrom = startOfWeek(t);
    const week = decorate(db, projectSessions(db, weekFrom, addDays(weekFrom, 6))).filter((s) => !s.cancelled);
    const todays = week.filter((s) => s.date === t);
    const seats = week.reduce((n, s) => n + s.capacity, 0);
    const booked = week.reduce((n, s) => n + Math.min(s.booked, s.capacity), 0);
    const allClients = db.all('clients');
    const att = db.all('attendance');
    const last30 = att.filter((a) => a.date > addDays(t, -30) && a.status !== 'justificada');
    const trend = Array.from({ length: 8 }, (_, i) => {
      const from = addDays(weekFrom, -7 * (7 - i));
      const to = addDays(from, 6);
      const rows = att.filter((a) => a.date >= from && a.date <= to);
      return { week: from, present: rows.filter((r) => r.status === 'presente').length, absent: rows.filter((r) => r.status === 'falta').length };
    });
    const summary = billing.summary(db, ctx);
    const openTasks = db.all('tasks').filter((x) => x.status !== 'feito');
    const stats = statsByClient(db);
    const atRisk = allClients
      .filter((c) => c.status === 'ativo' && (stats.get(c.id)?.absenceStreak ?? 0) >= 2)
      .map((c) => ({ id: c.id, name: c.name, streak: stats.get(c.id)!.absenceStreak }))
      .sort((a, b) => b.streak - a.streak);
    const packsLow = allClients
      .filter((c) => c.status !== 'inativo' && !c.anonymizedAt && stats.get(c.id)?.pack && packState(stats.get(c.id)!.pack!, t).attention)
      .map((c) => { const p = stats.get(c.id)!.pack!; const ps = packState(p, t); return { id: c.id, name: c.name, left: p.left, size: p.size, label: ps.label, tone: ps.tone }; })
      .sort((a, b) => a.left - b.left);
    return {
      today: t,
      greetingName: ctx.user.name.split(' ')[0],
      kpis: {
        activeClients: allClients.filter((c) => c.status === 'ativo').length,
        trialClients: allClients.filter((c) => c.status === 'experimental').length,
        sessionsToday: todays.length,
        occupancy: seats ? booked / seats : 0,
        attendanceRate: last30.length ? last30.filter((a) => a.status === 'presente').length / last30.length : 0,
        collected: summary.collected,
        pending: summary.pending,
        overdueCount: summary.overdueCount,
        openTasks: openTasks.length,
        automatedTasks: openTasks.filter((x) => x.source !== 'manual').length,
        waiting: db.all('waitlist').filter((w) => w.status === 'à espera').length,
      },
      todaySessions: todays,
      trend,
      atRisk,
      packsLow,
      myTasks: tasks.list(db, ctx).filter((x) => x.status !== 'feito' && x.assigneeId === ctx.user.id).slice(0, 5),
      activity: db.all('activity').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8),
      topWaitlist: waitlist.list(db, ctx).slice(0, 3),
    };
  },
};

/* ───────────────────────────── Todos os estúdios ───────────────────────────── */

/** Operações que veem vários estúdios: recebem a base de dados inteira e filtram pelos acessos da pessoa. */
const CROSS_STUDIO = new Set(['studios.overview']);

const studios = {
  /**
   * Os números principais de cada estúdio a que a pessoa tem acesso, lado a lado, e o total.
   * Os valores em euros só aparecem nos estúdios onde a pessoa é administradora.
   */
  overview(db: Db, ctx: Ctx) {
    const prevMonth = (m: string) => addDays(`${m}-01`, -1).slice(0, 7);
    const rows = db.all('studios')
      .flatMap((st) => {
        const m = ctx.user.memberships.find((x) => x.studioId === st.id);
        if (!m) return [];
        const sdb = scopedDb(db, st.id);
        const sctx: Ctx = { ...ctx, studioId: st.id, user: asMember(ctx.user, st.id) };
        const o = dashboard.overview(sdb, sctx);
        const admin = m.role === 'admin';
        const month = today(sctx).slice(0, 7);
        const last = billing.summary(sdb, sctx, { month: prevMonth(month) });
        const now = billing.summary(sdb, sctx, { month });
        return [{
          id: st.id, name: st.name, city: st.city, role: m.role, current: st.id === ctx.studioId,
          activeClients: o.kpis.activeClients,
          trialClients: o.kpis.trialClients,
          sessionsToday: o.kpis.sessionsToday,
          occupancy: o.kpis.occupancy,
          attendanceRate: o.kpis.attendanceRate,
          waiting: o.kpis.waiting,
          openTasks: o.kpis.openTasks,
          alerts: { atRisk: o.atRisk.length, packsLow: o.packsLow.length, overdue: o.kpis.overdueCount },
          money: admin ? { collected: now.collected, collectedLastMonth: last.collected, pending: now.pending, overdue: now.overdue } : null,
        }];
      })
      .sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name, 'pt'));
    const sum = (f: (r: typeof rows[number]) => number) => round2(rows.reduce((n, r) => n + f(r), 0));
    const withMoney = rows.filter((r) => r.money);
    return {
      studios: rows,
      totals: {
        activeClients: sum((r) => r.activeClients),
        trialClients: sum((r) => r.trialClients),
        sessionsToday: sum((r) => r.sessionsToday),
        waiting: sum((r) => r.waiting),
        alerts: sum((r) => r.alerts.atRisk + r.alerts.packsLow + r.alerts.overdue),
        money: withMoney.length ? {
          collected: round2(withMoney.reduce((n, r) => n + r.money!.collected, 0)),
          collectedLastMonth: round2(withMoney.reduce((n, r) => n + r.money!.collectedLastMonth, 0)),
          pending: round2(withMoney.reduce((n, r) => n + r.money!.pending, 0)),
          partial: withMoney.length < rows.length,
        } : null,
      },
    };
  },
};

/* ───────────────────────────── Acompanhamento ───────────────────────────── */

export const FOLLOW_UP_LABEL: Record<FollowUpReason, string> = {
  agendado: 'Acompanhamento marcado',
  pagamento: 'Pagamento em atraso',
  faltas: 'Faltas seguidas',
  experimental: 'Aula experimental',
  ausente: 'Deixou de vir',
  aniversario: 'Aniversário',
  pack: 'Pack a acabar',
};
const FOLLOW_UP_WEIGHT: Record<FollowUpReason, number> = { agendado: 5, pagamento: 4, faltas: 4, pack: 3, experimental: 3, ausente: 2, aniversario: 1 };
const CHANNEL_LABEL: Record<ContactChannel, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'email', telefone: 'chamada', presencial: 'conversa no estúdio' };
/** Dias sem vir a partir dos quais um cliente ativo entra no acompanhamento. */
const AWAY_DAYS = 21;
/** Depois de um contacto sem data marcada, o cliente sai da lista durante estes dias. */
const QUIET_DAYS = 7;

type FollowUpItem = {
  client: Pick<Client, 'id' | 'name' | 'email' | 'phone' | 'status' | 'plan' | 'consentMarketing'>;
  reasons: Array<{ key: FollowUpReason; label: string; detail: string }>;
  lastContact: { channel: ContactChannel; createdAt: string; staffName: string; note: string } | null;
  nextDate: string | null;
  openTasks: number;
  score: number;
};

const followup = {
  /** Lista de quem precisa de contacto, com os motivos, e os acompanhamentos já marcados. */
  list(db: Db, ctx: Ctx) {
    const t = today(ctx);
    const stats = statsByClient(db);
    const contacts = db.all('contacts').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const lastByClient = new Map<string, ClientContact>();
    for (const c of contacts) if (!lastByClient.has(c.clientId)) lastByClient.set(c.clientId, c);
    const overdue = new Map<string, Invoice[]>();
    for (const i of db.all('invoices')) {
      if (i.status !== 'pendente' || !i.dueDate || i.dueDate >= t) continue;
      overdue.set(i.clientId, [...(overdue.get(i.clientId) ?? []), i]);
    }
    const openTasks = new Map<string, number>();
    for (const k of db.all('tasks')) if (k.clientId && k.status !== 'feito' && k.source !== 'manual') openTasks.set(k.clientId, (openTasks.get(k.clientId) ?? 0) + 1);

    const queue: FollowUpItem[] = [];
    const scheduled: FollowUpItem[] = [];
    for (const c of db.all('clients')) {
      if (c.anonymizedAt) continue;
      const st = stats.get(c.id);
      const last = lastByClient.get(c.id) ?? null;
      const reasons: Array<{ key: FollowUpReason; label: string; detail: string }> = [];
      const add = (key: FollowUpReason, detail: string) => reasons.push({ key, label: FOLLOW_UP_LABEL[key], detail });

      if (last?.nextDate && last.nextDate <= t) add('agendado', last.nextDate < t ? `marcado para ${ptDate(last.nextDate)}` : 'marcado para hoje');
      const debts = overdue.get(c.id);
      if (debts) {
        const total = round2(debts.reduce((n, i) => n + i.total, 0));
        const oldest = debts.map((i) => i.dueDate!).sort()[0];
        add('pagamento', `${total.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })} desde ${ptDate(oldest)}`);
      }
      if (c.status !== 'inativo' && (st?.absenceStreak ?? 0) >= 2) add('faltas', `${st!.absenceStreak} faltas sem aviso`);
      if (c.status !== 'inativo' && st?.pack && packState(st.pack, t).attention) add('pack', packLabel(st.pack, t));
      if (c.status === 'experimental') add('experimental', st?.lastVisit ? `veio a ${ptDate(st.lastVisit)}` : 'ainda sem aula registada');
      if (c.status === 'ativo') {
        const away = st?.lastVisit ? diffDays(st.lastVisit, t) : null;
        if (away === null ? diffDays(c.joinedAt, t) > AWAY_DAYS : away > AWAY_DAYS) add('ausente', away === null ? 'sem presenças registadas' : `há ${away} dias sem vir`);
      }
      if (c.birthDate && c.status !== 'inativo') {
        for (let d = 0; d <= 7; d++) {
          if (addDays(t, d).slice(5) === c.birthDate.slice(5)) { add('aniversario', d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `daqui a ${d} dias`); break; }
        }
      }

      const item: FollowUpItem = {
        client: { id: c.id, name: c.name, email: c.email, phone: c.phone, status: c.status, plan: c.plan, consentMarketing: c.consentMarketing },
        reasons: reasons.sort((a, b) => FOLLOW_UP_WEIGHT[b.key] - FOLLOW_UP_WEIGHT[a.key]),
        lastContact: last ? { channel: last.channel, createdAt: last.createdAt, staffName: last.staffName, note: last.note } : null,
        nextDate: last?.nextDate ?? null,
        openTasks: openTasks.get(c.id) ?? 0,
        score: reasons.reduce((n, r) => n + FOLLOW_UP_WEIGHT[r.key], 0),
      };
      // Já tem acompanhamento marcado para mais tarde: fica nos agendados, não na lista de hoje.
      if (last?.nextDate && last.nextDate > t) { scheduled.push(item); continue; }
      if (!reasons.length) continue;
      // Contactado há pouco e sem nada marcado: dá-lhe uns dias, exceto se o motivo for o próprio agendamento.
      const quiet = last && !last.nextDate && diffDays(last.createdAt.slice(0, 10), t) < QUIET_DAYS;
      if (quiet && !reasons.some((r) => r.key === 'pagamento')) continue;
      queue.push(item);
    }
    queue.sort((a, b) => b.score - a.score || a.client.name.localeCompare(b.client.name, 'pt'));
    scheduled.sort((a, b) => (a.nextDate ?? '').localeCompare(b.nextDate ?? ''));

    const names = new Map(db.all('clients').map((c) => [c.id, c.name]));
    const weekAgo = addDays(t, -6);
    const count = (k: FollowUpReason) => queue.filter((q) => q.reasons.some((r) => r.key === k)).length;
    return {
      studioName: currentStudio(db, ctx).name,
      queue,
      scheduled,
      recent: contacts.slice(0, 12).map((c) => ({ ...c, clientName: names.get(c.clientId) ?? '—' })),
      counts: {
        queue: queue.length,
        agendado: count('agendado'), pagamento: count('pagamento'), faltas: count('faltas'),
        experimental: count('experimental'), ausente: count('ausente'), aniversario: count('aniversario'), pack: count('pack'),
        scheduled: scheduled.length,
        thisWeek: contacts.filter((c) => c.createdAt.slice(0, 10) >= weekAgo).length,
      },
    };
  },

  history(db: Db, _ctx: Ctx, input: { clientId: string }) {
    return db.all('contacts').filter((c) => c.clientId === input.clientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  /** Regista um contacto. A mensagem em si é enviada pelo dispositivo da equipa (WhatsApp, SMS ou email). */
  log(db: Db, ctx: Ctx, input: {
    clientId: string; channel: ContactChannel; reason?: FollowUpReason | 'outro'; subject?: string; body?: string; note?: string;
    nextDate?: string | null; closeTasks?: boolean;
  }) {
    const c = must(db.get('clients', input.clientId), 'Cliente');
    if (c.anonymizedAt) throw new ApiError(400, 'Esta ficha foi anonimizada: já não é possível contactar.');
    if (!(input.channel in CHANNEL_LABEL)) throw new ApiError(400, 'Escolhe como contactaste o cliente.');
    if (input.channel === 'email' && !c.email) throw new ApiError(400, `${c.name} não tem email na ficha.`);
    if ((input.channel === 'sms' || input.channel === 'whatsapp' || input.channel === 'telefone') && !c.phone) throw new ApiError(400, `${c.name} não tem telemóvel na ficha.`);
    const next = input.nextDate || null;
    if (next && !/^\d{4}-\d{2}-\d{2}$/.test(next)) throw new ApiError(400, 'A data do próximo acompanhamento não é válida.');
    if (next && next < today(ctx)) throw new ApiError(400, 'O próximo acompanhamento não pode ser no passado.');
    return db.transaction(() => {
      const row = db.insert('contacts', {
        id: uid('ctc'), clientId: c.id, channel: input.channel, reason: input.reason ?? 'outro',
        subject: (input.subject ?? '').trim(), body: (input.body ?? '').trim(), note: (input.note ?? '').trim(),
        nextDate: next, staffId: ctx.user.id, staffName: ctx.user.name, createdAt: iso(ctx),
      });
      if (input.closeTasks) {
        for (const k of db.all('tasks')) {
          if (k.clientId === c.id && k.status !== 'feito' && k.source !== 'manual') db.update('tasks', k.id, { status: 'feito', completedAt: iso(ctx) });
        }
      }
      log(db, ctx, 'cliente', `${ctx.user.name} contactou ${c.name} por ${CHANNEL_LABEL[input.channel]}.`);
      return row;
    });
  },

  remove(db: Db, ctx: Ctx, input: { id: string }) {
    const row = must(db.get('contacts', input.id), 'Contacto');
    if (row.staffId !== ctx.user.id) requireAdmin(ctx, 'a remoção de contactos registados por outras pessoas');
    db.remove('contacts', row.id);
    return { ok: true };
  },
};

/* ───────────────────────────── Marcações pelos clientes ───────────────────────────── */

/** Dias à frente que o link de marcações mostra. */
export const PORTAL_DAYS = 14;
/** Horas antes da aula até às quais o cliente pode desmarcar pelo link. */
export const PORTAL_CANCEL_HOURS = 2;

function newToken(): string {
  const bytes = new Uint8Array(18);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Encontra o cliente dono de um link de marcações, em qualquer estúdio. Recusa fichas anonimizadas ou inativas. */
function portalClient(db: Db, token: string): { client: Client; sdb: Db; studio: Studio } {
  const t = String(token ?? '');
  const client = t.length >= 24 ? db.all('clients').find((c) => c.bookingToken === t) : undefined;
  if (!client || client.anonymizedAt || client.status === 'inativo' || !client.studioId) {
    throw new ApiError(404, 'Este link de marcações já não é válido. Pede um novo ao estúdio.');
  }
  const studio = must(db.get('studios', client.studioId), 'Estúdio');
  if (!hasFeature(studio.subscription, 'portal')) throw new ApiError(404, 'Este link de marcações já não está ativo. Fala com o estúdio.');
  return { client, sdb: scopedDb(db, client.studioId), studio };
}

/** Minutos que faltam até ao início de uma aula. */
function minutesUntil(now: Date, date: string, time: string): number {
  const [h, m] = time.split(':').map(Number);
  const start = new Date(`${date}T00:00:00`);
  start.setHours(h, m, 0, 0);
  return (start.getTime() - now.getTime()) / 60000;
}

function portalSessions(sdb: Db, clientId: string, now: Date) {
  const from = todayISO(now);
  const sessions = decorate(sdb, projectSessions(sdb, from, addDays(from, PORTAL_DAYS - 1)))
    .filter((x) => !x.cancelled && minutesUntil(now, x.date, x.startTime) > 0);
  const books = sdb.all('bookings').filter((b) => b.clientId === clientId);
  const mods = new Map(sdb.all('modalities').map((m) => [m.id, m]));
  const tchs = new Map(sdb.all('teachers').map((t) => [t.id, t]));
  return sessions.map((x) => {
    const own = x.clientIds.includes(clientId);
    const away = books.some((b) => b.sessionKey === x.key && b.kind === 'ausencia');
    const extra = books.some((b) => b.sessionKey === x.key && b.kind === 'extra');
    const mine = (own && !away) || extra;
    return {
      key: x.key, date: x.date, startTime: x.startTime, endTime: x.endTime, room: x.room, modalityId: x.modalityId,
      modality: mods.get(x.modalityId)?.name ?? 'Aula', color: mods.get(x.modalityId)?.color ?? '#999999',
      teacher: (tchs.get(x.teacherId)?.name ?? '').split(' ')[0],
      free: Math.max(0, x.capacity - x.booked),
      mine, own, away,
      canCancel: mine && minutesUntil(now, x.date, x.startTime) >= PORTAL_CANCEL_HOURS * 60,
    };
  });
}

/**
 * Modalidades com vagas no link, para o filtro: primeiro as do cliente (as das turmas onde está inscrito,
 * ou, sem turma fixa, as que frequentou nos últimos 60 dias), depois as outras por ordem alfabética.
 */
function portalModalities(sdb: Db, clientId: string, today: string, open: Array<{ modalityId: string; modality: string; color: string }>) {
  const ownMods = new Set(sdb.all('series').filter((s) => s.clientIds.includes(clientId)).map((s) => s.modalityId));
  if (!ownMods.size) {
    const since = addDays(today, -60);
    const series = new Map(sdb.all('series').map((s) => [s.id, s.modalityId]));
    for (const a of sdb.all('attendance')) {
      if (a.clientId !== clientId || a.status !== 'presente' || a.date < since) continue;
      const m = series.get(parseSessionKey(a.sessionKey).seriesId);
      if (m) ownMods.add(m);
    }
  }
  const seen = new Map<string, { id: string; name: string; color: string; mine: boolean }>();
  for (const x of open) if (!seen.has(x.modalityId)) seen.set(x.modalityId, { id: x.modalityId, name: x.modality, color: x.color, mine: ownMods.has(x.modalityId) });
  return [...seen.values()].sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name, 'pt'));
}

/**
 * Página pública do cliente. Não passa pelo `runOp` (não há pessoa da equipa autenticada): o segredo do link
 * identifica o cliente e cada função só lê e escreve no estúdio dele. Mostra o mínimo: primeiro nome, aulas e vagas.
 */
export const portal = {
  view(db: Db, token: string, now: Date, opts: { mbway?: boolean; card?: boolean } = {}) {
    const { client, sdb, studio } = portalClient(db, token);
    const list = portalSessions(sdb, client.id, now);
    const pack = statsByClient(sdb).get(client.id)?.pack ?? null;
    const open = list.filter((x) => !x.mine && x.free > 0);
    return {
      studio: { name: studio.name, phone: studio.phone, email: studio.email },
      client: { firstName: client.name.split(' ')[0], plan: client.plan },
      pack: pack && { left: pack.left, size: pack.size, expiresOn: pack.expiresOn, expired: !!pack.expiresOn && pack.expiresOn < todayISO(now) },
      cancelHours: PORTAL_CANCEL_HOURS,
      /** O estúdio aceita pagamentos MB WAY no link (chave ifthenpay do estúdio, a antiga do servidor, ou a demonstração). */
      canPayMbway: !!studio.ifthenpayMbwayKey || !!opts.mbway,
      /** O estúdio tem a conta Stripe ligada e o servidor tem a Stripe (ou é a demonstração). */
      canPayCard: !!studio.stripeAccountId && !!studio.stripeChargesEnabled && (opts.card ?? true),
      days: PORTAL_DAYS,
      // Faturas em aberto, com os dados para pagar (o valor e o número, nunca o detalhe das outras pessoas).
      invoices: sdb.all('invoices').filter((i) => i.clientId === client.id && i.status === 'pendente')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map((i) => ({ number: i.number, total: i.total, dueDate: i.dueDate, overdue: i.dueDate < todayISO(now), pay: paymentInfo(studio, i) })),
      mine: list.filter((x) => x.mine),
      open,
      modalities: portalModalities(sdb, client.id, todayISO(now), open),
    };
  },
  book(db: Db, token: string, now: Date, input: { key: string }) {
    const { client, sdb } = portalClient(db, token);
    const x = portalSessions(sdb, client.id, now).find((y) => y.key === input?.key);
    if (!x) throw new ApiError(404, 'Esta aula já não está disponível para marcar.');
    if (x.mine) return portal.view(db, token, now);
    if (x.free <= 0) throw new ApiError(409, 'Esta aula acabou de encher. Escolhe outra.');
    const ctx: Ctx = { user: { id: 'cliente' } as PublicStaff, now, studioId: client.studioId! };
    sdb.transaction(() => {
      const away = sdb.all('bookings').find((b) => b.sessionKey === x.key && b.clientId === client.id && b.kind === 'ausencia');
      if (away) sdb.remove('bookings', away.id);
      else {
        const { seriesId, date } = parseSessionKey(x.key);
        sdb.insert('bookings', { id: uid('bkg'), sessionKey: x.key, seriesId, date, clientId: client.id, kind: 'extra', createdAt: iso(ctx), createdBy: 'cliente' });
      }
      log(sdb, ctx, 'agenda', `${client.name} marcou ${x.modality} de ${ptDate(x.date)} às ${x.startTime} pelo link.`);
    });
    return portal.view(db, token, now);
  },
  cancel(db: Db, token: string, now: Date, input: { key: string }, opts: Pick<Ctx, 'sendEmails' | 'publicUrl'> = {}) {
    const { client, sdb } = portalClient(db, token);
    const x = portalSessions(sdb, client.id, now).find((y) => y.key === input?.key);
    if (!x || !x.mine) throw new ApiError(404, 'Não tens esta aula marcada.');
    if (!x.canCancel) throw new ApiError(409, `Já só podes desmarcar até ${PORTAL_CANCEL_HOURS} horas antes. Liga para o estúdio.`);
    const ctx: Ctx = { user: { id: 'cliente' } as PublicStaff, now, studioId: client.studioId!, ...opts };
    sdb.transaction(() => {
      const extra = sdb.all('bookings').find((b) => b.sessionKey === x.key && b.clientId === client.id && b.kind === 'extra');
      if (extra) sdb.remove('bookings', extra.id);
      if (x.own) {
        const { seriesId, date } = parseSessionKey(x.key);
        sdb.insert('bookings', { id: uid('bkg'), sessionKey: x.key, seriesId, date, clientId: client.id, kind: 'ausencia', createdAt: iso(ctx), createdBy: 'cliente' });
      }
      log(sdb, ctx, 'agenda', `${client.name} desmarcou ${x.modality} de ${ptDate(x.date)} às ${x.startTime} pelo link${x.own ? ': o lugar ficou livre' : ''}.`);
      offerFreedSeat(sdb, ctx, x.key, client.id);
    });
    return portal.view(db, token, now);
  },
};

/**
 * Um lugar ficou livre numa aula: oferece-o a quem está há mais tempo na lista de espera para essa modalidade,
 * dia e período. Cria uma tarefa para a equipa e, com email configurado, envia já o link de marcações à pessoa.
 */
function offerFreedSeat(db: Db, ctx: Ctx, key: string, freedBy: string) {
  const s = projectOne(db, key);
  if (!s || s.cancelled) return null;
  const [x] = decorate(db, [s]);
  if (x.capacity - x.booked <= 0) return null;
  const seated = new Set(seatedIds(s, db.all('attendance').filter((a) => a.sessionKey === key), db.all('bookings').filter((b) => b.sessionKey === key)));
  const wd = isoWeekday(s.date), part = dayPartOf(s.startTime);
  const entry = db.all('waitlist')
    .filter((w) => w.status === 'à espera' && w.modalityId === s.modalityId && (w.weekday == null || w.weekday === wd) && (w.dayPart == null || w.dayPart === part)
      && w.clientId !== freedBy && !seated.has(w.clientId))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .find((w) => { const c = db.get('clients', w.clientId); return !!c && !c.anonymizedAt && c.status !== 'inativo'; });
  if (!entry) return null;
  const c = db.get('clients', entry.clientId)!;
  const mod = db.get('modalities', s.modalityId)?.name ?? 'aula';
  const when = `${ptDate(s.date)} às ${s.startTime}`;
  const autoKey = `vaga:${key}:${c.id}`;
  if (db.all('tasks').some((t) => t.automationKey === autoKey)) return null;
  let emailed = false;
  if (ctx.sendEmails && ctx.publicUrl && c.email) {
    let token = c.bookingToken;
    if (!token) { token = newToken(); db.update('clients', c.id, { bookingToken: token }); }
    const st = currentStudio(db, ctx);
    ctx.sendEmails([{
      to: c.email, replyTo: st.email || undefined, fromName: st.name,
      subject: `Abriu uma vaga: ${mod}, ${when}`,
      text: `Olá ${c.name.split(' ')[0]}!\n\nEstavas na lista de espera e abriu um lugar em ${mod}, ${when}. Quem marcar primeiro fica com ele:\n${ctx.publicUrl.replace(/\/$/, '')}/marcar/${token}\n\nAté já,\n${st.name}`,
    }]);
    db.update('waitlist', entry.id, { status: 'contactado' });
    emailed = true;
  }
  createTask(db, ctx, {
    title: `Vaga libertada: oferecer a ${c.name}`,
    description: `Abriu um lugar em ${mod}, ${when}. ${c.name.split(' ')[0]} é a primeira da lista de espera para esta aula.${emailed ? ' Já recebeu o link de marcações por email; confirma se marcou.' : ' Envia-lhe o link de marcações (ficha do cliente) ou liga.'}`,
    priority: 'normal', assigneeId: null, clientId: c.id, dueDate: today(ctx), source: 'follow-up', automationKey: autoKey,
  });
  log(db, ctx, 'automacao', `Vaga em ${mod} (${when}) oferecida a ${c.name}, da lista de espera${emailed ? ' por email' : ''}.`);
  return c.id;
}

/* ───────────────────────────── Pagamentos automáticos (ifthenpay) ───────────────────────────── */

/** Quem fica como emissor dos recibos passados pelo aviso da ifthenpay. */
export const IFTHENPAY_USER = 'ifthenpay';

export type IfthenpayResult =
  | { status: 'pago'; invoice: string; receipt: string }
  | { status: 'já paga'; invoice: string }
  | { status: 'ambígua'; invoices: string[] }
  | { status: 'desconhecida' };

/**
 * Aviso de pagamento da ifthenpay (callback): um cliente pagou uma referência Multibanco.
 * Procura a fatura em aberto do estúdio com essa entidade, referência e valor, marca-a como paga e emite o recibo.
 * A chave anti-phishing é verificada antes, no servidor. Repetir o mesmo aviso não paga duas vezes.
 */
export function ifthenpayPaid(db: Db, now: Date, input: { entity: string; reference: string; amount: string | number; paidAt?: string }, opts: { studioId?: string } = {}): IfthenpayResult {
  const entity = String(input.entity ?? '').trim();
  const reference = String(input.reference ?? '').replace(/\D/g, '');
  const amount = round2(Number(String(input.amount ?? '').replace(',', '.')));
  if (!/^\d{5}$/.test(entity) || !/^\d{9}$/.test(reference) || !(amount > 0)) throw new ApiError(400, 'Aviso de pagamento incompleto.');
  const refOf = (st: Studio, inv: Invoice) => paymentInfo(st, inv).multibanco?.reference.replace(/\D/g, '');
  const hits: { st: Studio; inv: Invoice }[] = [];
  for (const st of db.all('studios').filter((x) => x.mbEntity === entity && hasFeature(x.subscription, 'pagamentosAuto') && (!opts.studioId || x.id === opts.studioId))) {
    const sdb = scopedDb(db, st.id);
    for (const inv of sdb.all('invoices')) {
      if (inv.status !== 'anulado' && round2(inv.total) === amount && refOf(st, inv) === reference) hits.push({ st, inv });
    }
  }
  const open = hits.filter((h) => h.inv.status === 'pendente');
  if (!open.length) {
    const paid = hits.find((h) => h.inv.status === 'pago');
    return paid ? { status: 'já paga', invoice: paid.inv.number } : { status: 'desconhecida' };
  }
  if (open.length > 1) {
    // A referência só usa os últimos 4 dígitos do número da fatura: com duas faturas iguais em aberto, decide a equipa.
    for (const { st, inv } of open) {
      const sdb = scopedDb(db, st.id);
      const ctx: Ctx = { user: { id: IFTHENPAY_USER } as PublicStaff, now, studioId: st.id };
      const autoKey = `mb:${reference}:${inv.id}`;
      if (sdb.all('tasks').some((t) => t.automationKey === autoKey)) continue;
      createTask(sdb, ctx, {
        title: `Confirmar pagamento Multibanco de ${eurS(amount)}`,
        description: `A ifthenpay avisou um pagamento na referência ${formatMbReference(reference)} (${eurS(amount)}), que serve a mais do que uma fatura em aberto (${open.map((h) => h.inv.number).join(', ')}). Vê no extrato qual foi e marca-a como paga.`,
        priority: 'alta', assigneeId: null, clientId: inv.clientId, dueDate: today(ctx), source: 'follow-up', automationKey: autoKey,
      });
    }
    return { status: 'ambígua', invoices: open.map((h) => h.inv.number) };
  }
  const { st, inv } = open[0];
  const sdb = scopedDb(db, st.id);
  const ctx: Ctx = { user: { id: IFTHENPAY_USER } as PublicStaff, now, studioId: st.id };
  const r = sdb.transaction(() => issueReceipt(sdb, ctx, inv, 'Multibanco', ', pago por Multibanco e confirmado pela ifthenpay'));
  return { status: 'pago', invoice: inv.number, receipt: r.number };
}

/* ───────────────────────────── Pagamentos de cada estúdio ───────────────────────────── */

/** Quem fica como emissor dos recibos dos pagamentos com cartão confirmados pela Stripe. */
export const STRIPE_USER = 'stripe';

/** Chaves e conta de pagamentos de um estúdio. Só para o servidor: nunca vão para a app. */
export function studioSecrets(db: Db, studioId: string | null | undefined) {
  const st = studioId ? db.get('studios', studioId) : undefined;
  return {
    mbwayKey: st?.ifthenpayMbwayKey || '',
    antiPhishingKey: st?.ifthenpayAntiPhishingKey || '',
    stripeAccountId: st?.stripeAccountId || '',
    stripeChargesEnabled: !!st?.stripeChargesEnabled,
    studio: st,
  };
}

/** Guarda a conta Stripe criada para o estúdio (ainda sem poder receber até a Stripe aprovar). */
export function stripeAccountSaved(db: Db, studioId: string, accountId: string) {
  db.update('studios', studioId, { stripeAccountId: accountId, stripeChargesEnabled: false });
}

/** A Stripe avisou que a conta mudou (registo terminado, verificação, bloqueio). */
export function stripeAccountUpdated(db: Db, accountId: string, chargesEnabled: boolean) {
  const st = db.all('studios').find((s) => s.stripeAccountId === accountId);
  if (!st) return null;
  if (!!st.stripeChargesEnabled !== chargesEnabled) {
    db.update('studios', st.id, { stripeChargesEnabled: chargesEnabled });
    const ctx: Ctx = { user: { id: STRIPE_USER, name: 'Stripe' } as PublicStaff, now: new Date(), studioId: st.id };
    log(scopedDb(db, st.id), ctx, 'pagamento', chargesEnabled ? 'Pagamentos com cartão ligados: a Stripe aprovou a conta do estúdio.' : 'A Stripe suspendeu os pagamentos com cartão deste estúdio.');
  }
  return st.id;
}

/** Comissão da Welly num pagamento, em cêntimos (0 enquanto a percentagem for 0). */
export const platformFeeCents = (amountCents: number, feePercent: number) => (feePercent > 0 ? Math.round((amountCents * feePercent) / 100) : 0);

/** Confirma que a fatura é do cliente, está por pagar e o estúdio aceita cartão; devolve o que pedir à Stripe. */
export function cardPrepare(db: Db, token: string, input: { invoice: string }) {
  const { client, sdb, studio } = portalClient(db, token);
  if (!studio.stripeAccountId || !studio.stripeChargesEnabled) throw new ApiError(404, 'Este estúdio ainda não aceita cartão pelo link.');
  const inv = sdb.all('invoices').find((i) => i.clientId === client.id && i.number === String(input?.invoice ?? ''));
  if (!inv || inv.status !== 'pendente') throw new ApiError(404, 'Esta fatura já não está por pagar.');
  return {
    invoiceId: inv.id, studioId: studio.id, accountId: studio.stripeAccountId, amountCents: Math.round(inv.total * 100),
    description: `${studio.name} · ${inv.number}`.slice(0, 100), email: client.email || undefined,
  };
}

/** Pagamento com cartão confirmado (aviso da Stripe): marca a fatura como paga e emite o recibo, uma só vez. */
export function cardPaid(db: Db, now: Date, input: { studioId: string; invoiceId: string; accountId?: string }) {
  const st = db.get('studios', input.studioId);
  if (!st) return { status: 'desconhecida' as const };
  // O aviso tem de vir da conta deste estúdio.
  if (input.accountId && st.stripeAccountId !== input.accountId) return { status: 'desconhecida' as const };
  const sdb = scopedDb(db, st.id);
  return sdb.transaction(() => {
    const inv = sdb.get('invoices', input.invoiceId);
    if (!inv) return { status: 'desconhecida' as const };
    if (inv.status !== 'pendente') return { status: 'já paga' as const, invoice: inv.number };
    const ctx: Ctx = { user: { id: STRIPE_USER } as PublicStaff, now, studioId: st.id };
    const r = issueReceipt(sdb, ctx, inv, 'Cartão', ', pago com cartão pelo link do cliente');
    return { status: 'pago' as const, invoice: inv.number, receipt: r.number };
  });
}

const mask = (v: string | null | undefined) => (v ? `••••${v.slice(-4)}` : '');

const payments = {
  /** Estado dos pagamentos do estúdio, sem mostrar as chaves (só os 4 últimos caracteres). */
  status(db: Db, ctx: Ctx) {
    requireAdmin(ctx, 'os pagamentos do estúdio');
    const s = currentStudio(db, ctx);
    const stripeAvailable = !!ctx.demo || !!ctx.payments?.stripe;
    return {
      demo: !!ctx.demo,
      ifthenpay: {
        entity: s.mbEntity, subEntity: s.mbSubEntity,
        mbwayKey: mask(s.ifthenpayMbwayKey), antiPhishingKey: mask(s.ifthenpayAntiPhishingKey),
        legacyMbway: !!ctx.payments?.legacyMbway,
        callbackPath: `/api/ifthenpay/callback/${s.id}`,
        autoConfirm: hasFeature(s.subscription, 'pagamentosAuto'),
      },
      stripe: {
        available: stripeAvailable,
        account: s.stripeAccountId ? mask(s.stripeAccountId) : '',
        state: !s.stripeAccountId ? 'desligado' as const : s.stripeChargesEnabled ? 'ligado' as const : 'por terminar' as const,
        feePercent: ctx.payments?.feePercent ?? 0,
      },
    };
  },
  /** Guarda as chaves ifthenpay do estúdio. Campo vazio = fica como está; `null` = apaga. */
  setIfthenpay(db: Db, ctx: Ctx, input: { mbwayKey?: string | null; antiPhishingKey?: string | null }) {
    requireAdmin(ctx, 'os pagamentos do estúdio');
    const s = currentStudio(db, ctx);
    const patch: Partial<Studio> = {};
    const clean = (v: string) => v.replace(/\s+/g, '');
    if (input.mbwayKey === null) patch.ifthenpayMbwayKey = null;
    else if (input.mbwayKey) {
      const k = clean(input.mbwayKey);
      if (!/^[A-Za-z0-9-]{6,64}$/.test(k)) throw new ApiError(400, 'A chave MB WAY não parece certa. Copia-a do backoffice da ifthenpay (ex.: ABC-123456).');
      patch.ifthenpayMbwayKey = k;
    }
    if (input.antiPhishingKey === null) patch.ifthenpayAntiPhishingKey = null;
    else if (input.antiPhishingKey) {
      const k = clean(input.antiPhishingKey);
      if (k.length < 8 || k.length > 128) throw new ApiError(400, 'A chave anti-phishing tem de ter entre 8 e 128 caracteres.');
      patch.ifthenpayAntiPhishingKey = k;
    }
    if (Object.keys(patch).length) {
      db.update('studios', s.id, patch);
      log(db, ctx, 'pagamento', `${ctx.user.name} atualizou as chaves da ifthenpay.`);
    }
    return payments.status(db, ctx);
  },
  /** Só na demonstração: simula a ligação à Stripe (o registo a sério é feito no servidor). */
  stripeDemo(db: Db, ctx: Ctx) {
    requireAdmin(ctx, 'os pagamentos do estúdio');
    if (!ctx.demo) throw new ApiError(400, 'Liga a conta Stripe pelo botão «Ligar pagamentos».');
    const s = currentStudio(db, ctx);
    db.update('studios', s.id, { stripeAccountId: `acct_demo${s.id.slice(-6)}`, stripeChargesEnabled: true });
    log(db, ctx, 'pagamento', `${ctx.user.name} ligou os pagamentos com cartão (demonstração).`);
    return payments.status(db, ctx);
  },
  /** Desliga a conta Stripe deste estúdio na Welly (a conta continua a existir na Stripe). */
  stripeDisconnect(db: Db, ctx: Ctx) {
    requireAdmin(ctx, 'os pagamentos do estúdio');
    const s = currentStudio(db, ctx);
    db.update('studios', s.id, { stripeAccountId: null, stripeChargesEnabled: false });
    log(db, ctx, 'pagamento', `${ctx.user.name} desligou os pagamentos com cartão.`);
    return payments.status(db, ctx);
  },
};

/* ───────────────────────────── MB WAY pelo link do cliente ───────────────────────────── */

/** Telemóvel português de 9 dígitos (aceita +351 e espaços). */
export function mbwayPhone(raw: string): string | null {
  const d = String(raw ?? '').replace(/\D/g, '').replace(/^00351|^351/, '');
  return /^9\d{8}$/.test(d) ? d : null;
}

/** Confirma que a fatura é do cliente e está por pagar, e devolve o pedido a fazer à ifthenpay. */
export function mbwayPrepare(db: Db, token: string, input: { invoice: string; phone: string }) {
  const { client, sdb, studio } = portalClient(db, token);
  const inv = sdb.all('invoices').find((i) => i.clientId === client.id && i.number === String(input?.invoice ?? ''));
  if (!inv || inv.status !== 'pendente') throw new ApiError(404, 'Esta fatura já não está por pagar.');
  const phone = mbwayPhone(input?.phone);
  if (!phone) throw new ApiError(400, 'Indica o teu telemóvel com MB WAY (9 dígitos).');
  return {
    invoiceId: inv.id, clientId: client.id, studioId: studio.id, phone,
    orderId: inv.number.replace(/\D/g, '').slice(-15), amount: inv.total.toFixed(2),
    description: `${studio.name} · ${inv.number}`.slice(0, 100), email: client.email || undefined,
  };
}

/** Guarda o pedido feito (só os 3 últimos dígitos do telemóvel). */
export function mbwayRecord(db: Db, now: Date, p: ReturnType<typeof mbwayPrepare>, requestId: string) {
  const sdb = scopedDb(db, p.studioId);
  const row: MbwayRequest = {
    id: uid('mbw'), invoiceId: p.invoiceId, clientId: p.clientId, requestId, phone: `•••••${p.phone.slice(-3)}`,
    amount: Number(p.amount), status: 'pendente', createdAt: now.toISOString(), paidAt: null,
  };
  sdb.insert('mbway', row);
  return row;
}

/** Pedido MB WAY de um cliente, pelo segredo do link. */
export function mbwayOwn(db: Db, token: string, requestId: string) {
  const { client, sdb } = portalClient(db, token);
  const row = sdb.all('mbway').find((r) => r.requestId === requestId && r.clientId === client.id);
  if (!row) throw new ApiError(404, 'Pedido MB WAY desconhecido.');
  return row;
}

/** Pagamento MB WAY confirmado: marca a fatura como paga e emite o recibo (uma só vez). */
export function mbwayPaid(db: Db, now: Date, requestId: string) {
  const row = db.all('mbway').find((r) => r.requestId === requestId);
  if (!row || !row.studioId) return { status: 'desconhecido' as const };
  const sdb = scopedDb(db, row.studioId);
  return sdb.transaction(() => {
    if (row.status === 'pago') return { status: 'já paga' as const };
    sdb.update('mbway', row.id, { status: 'pago', paidAt: now.toISOString() });
    const inv = sdb.get('invoices', row.invoiceId);
    if (!inv || inv.status !== 'pendente') return { status: 'já paga' as const };
    const ctx: Ctx = { user: { id: IFTHENPAY_USER } as PublicStaff, now, studioId: row.studioId! };
    const r = issueReceipt(sdb, ctx, inv, 'MB WAY', ', pago por MB WAY pelo link do cliente');
    return { status: 'pago' as const, receipt: r.number };
  });
}

/** O cliente recusou ou deixou expirar o pedido. */
export function mbwayClosed(db: Db, requestId: string, status: 'recusado' | 'expirado') {
  const row = db.all('mbway').find((r) => r.requestId === requestId);
  if (row && row.studioId && row.status === 'pendente') scopedDb(db, row.studioId).update('mbway', row.id, { status });
}

/* ───────────────────────────── Calendários para subscrever (iCalendar) ───────────────────────────── */

/** Dias para trás e para a frente que entram no calendário subscrito. */
const ICS_PAST = 14, ICS_AHEAD = 90;

/** Aulas do cliente (as fixas e as marcadas pelo link, sem as desmarcadas), para o calendário do telemóvel. */
export function clientCalendar(db: Db, token: string, now: Date): string {
  const { client, sdb, studio } = portalClient(db, token);
  const from = addDays(todayISO(now), -ICS_PAST), to = addDays(todayISO(now), ICS_AHEAD);
  const books = sdb.all('bookings').filter((b) => b.clientId === client.id);
  const mods = new Map(sdb.all('modalities').map((m) => [m.id, m.name]));
  const tchs = new Map(sdb.all('teachers').map((t) => [t.id, t.name.split(' ')[0]]));
  const events: IcsEvent[] = projectSessions(sdb, from, to)
    .filter((s) => {
      const away = books.some((b) => b.sessionKey === s.key && b.kind === 'ausencia');
      const extra = books.some((b) => b.sessionKey === s.key && b.kind === 'extra');
      return (s.clientIds.includes(client.id) && !away) || extra;
    })
    .map((s) => ({
      uid: `${s.key}-${client.id}`, date: s.date, start: s.startTime, end: s.endTime, cancelled: s.cancelled,
      title: `${mods.get(s.modalityId) ?? 'Aula'} · ${studio.name}`, location: [s.room, studio.address, studio.city].filter(Boolean).join(', '),
      description: `Com ${tchs.get(s.teacherId) ?? 'a equipa'}. Para desmarcar usa o teu link de marcações.`,
    }));
  return buildIcs(`${studio.name} · as minhas aulas`, events, now);
}

/** Aulas de um professor (com as substituições do dia), para o calendário do telemóvel. */
export function teacherCalendar(db: Db, token: string, now: Date): string {
  const t = String(token ?? '');
  const teacher = t.length >= 24 ? db.all('teachers').find((x) => x.calendarToken === t) : undefined;
  if (!teacher || !teacher.studioId) throw new ApiError(404, 'Este calendário já não existe.');
  const sdb = scopedDb(db, teacher.studioId);
  const studio = must(db.get('studios', teacher.studioId), 'Estúdio');
  if (!hasFeature(studio.subscription, 'calendario')) throw new ApiError(404, 'Este calendário já não está ativo.');
  const from = addDays(todayISO(now), -ICS_PAST), to = addDays(todayISO(now), ICS_AHEAD);
  const mods = new Map(sdb.all('modalities').map((m) => [m.id, m.name]));
  const events: IcsEvent[] = decorate(sdb, projectSessions(sdb, from, to))
    .filter((s) => s.teacherId === teacher.id)
    .map((s) => ({
      uid: `${s.key}-${teacher.id}`, date: s.date, start: s.startTime, end: s.endTime, cancelled: s.cancelled,
      title: `${mods.get(s.modalityId) ?? 'Aula'}${s.originalTeacherId !== teacher.id ? ' (substituição)' : ''}`,
      location: [s.room, studio.name].filter(Boolean).join(', '),
      description: `${s.booked} de ${s.capacity} lugares ocupados.`,
    }));
  return buildIcs(`${studio.name} · aulas de ${teacher.name.split(' ')[0]}`, events, now);
}

/* ───────────────────────────── Lembretes automáticos ───────────────────────────── */

/** Hora a partir da qual saem os lembretes das aulas de amanhã, e a dos pagamentos. */
export const REMIND_CLASS_HOUR = 17;
export const REMIND_PAYMENT_HOUR = 10;
/** Dias entre lembretes da mesma fatura, e o máximo de lembretes por fatura. */
const REMIND_PAYMENT_EVERY = 7;
const REMIND_PAYMENT_MAX = 3;
/** Hora dos parabéns (de manhã, para chegar no próprio dia). */
export const REMIND_BIRTHDAY_HOUR = 9;
/** Tamanho máximo do texto da oferta de anos. */
const BIRTHDAY_GIFT_MAX = 140;

/** O dia de anos este ano (quem faz anos a 29 de fevereiro, nos anos comuns, recebe a 28). */
export function birthdayThisYear(birthDate: string, year: number): string {
  const md = birthDate.slice(5, 10);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return `${year}-${md === '02-29' && !leap ? '02-28' : md}`;
}

interface PlannedReminder {
  kind: Reminder['kind'];
  ref: string;
  clientId: string;
  clientName: string;
  to: string;
  subject: string;
  text: string;
}

/**
 * Lembretes que estão por enviar agora: aulas de amanhã (a quem tem lugar e email na ficha) e faturas em atraso
 * (no máximo um a cada 7 dias e 3 por fatura). Não depende das opções do estúdio: serve também a pré-visualização.
 */
function plannedReminders(db: Db, ctx: Ctx): PlannedReminder[] {
  const st = currentStudio(db, ctx);
  const t = today(ctx);
  const sent = db.all('reminders');
  const clients = new Map(db.all('clients').filter((c) => !c.anonymizedAt && c.email).map((c) => [c.id, c]));
  const mods = new Map(db.all('modalities').map((m) => [m.id, m.name]));
  const tchs = new Map(db.all('teachers').map((x) => [x.id, x.name]));
  const sign = `\n\nAté já,\n${st.name}${st.phone ? `\n${st.phone}` : ''}`;
  const out: PlannedReminder[] = [];

  const tomorrow = addDays(t, 1);
  const att = attendanceBySession(db);
  const bk = bookingsBySession(db);
  for (const x of projectSessions(db, tomorrow, tomorrow)) {
    if (x.cancelled) continue;
    for (const id of seatedIds(x, att.get(x.key) ?? [], bk.get(x.key) ?? [])) {
      const c = clients.get(id);
      if (!c || sent.some((r) => r.kind === 'aula' && r.ref === x.key && r.clientId === id)) continue;
      const first = c.name.split(' ')[0];
      const mod = mods.get(x.modalityId) ?? 'aula';
      const link = c.bookingToken && ctx.publicUrl ? `\n\nNão podes vir? Desmarca aqui até ${PORTAL_CANCEL_HOURS} horas antes, para o lugar ficar livre: ${ctx.publicUrl.replace(/\/$/, '')}/marcar/${c.bookingToken}` : `\n\nNão podes vir? Avisa-nos com antecedência, para o lugar ficar livre.`;
      out.push({
        kind: 'aula', ref: x.key, clientId: id, clientName: c.name, to: c.email,
        subject: `Amanhã: ${mod} às ${x.startTime}`,
        text: `Olá ${first}!\n\nLembrete da tua aula de amanhã: ${mod}, às ${x.startTime}, com ${(tchs.get(x.teacherId) ?? '').split(' ')[0]} (${x.room}).${link}${sign}`,
      });
    }
  }

  for (const inv of db.all('invoices')) {
    if (inv.status !== 'pendente' || inv.dueDate >= t) continue;
    const c = clients.get(inv.clientId);
    if (!c) continue;
    const prev = sent.filter((r) => r.kind === 'pagamento' && r.ref === inv.id).map((r) => r.sentAt.slice(0, 10)).sort();
    if (prev.length >= REMIND_PAYMENT_MAX || (prev.length && diffDays(prev[prev.length - 1], t) < REMIND_PAYMENT_EVERY)) continue;
    const amount = inv.total.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
    out.push({
      kind: 'pagamento', ref: inv.id, clientId: c.id, clientName: c.name, to: c.email,
      subject: `Lembrete de pagamento: ${inv.number}`,
      text: `Olá ${c.name.split(' ')[0]},\n\num lembrete simpático: a fatura ${inv.number}, de ${amount}, venceu a ${ptDate(inv.dueDate)} e ainda está em aberto.\n\nPodes pagar:\n${paymentText(st, inv)}\n\nSe já pagaste, ignora esta mensagem. Obrigado!${sign}`,
    });
  }

  for (const c of clients.values()) {
    if (!c.birthDate || c.status === 'inativo' || birthdayThisYear(c.birthDate, Number(t.slice(0, 4))) !== t) continue;
    const year = t.slice(0, 4);
    if (sent.some((r) => r.kind === 'aniversario' && r.ref === year && r.clientId === c.id)) continue;
    out.push({ kind: 'aniversario', ref: year, clientId: c.id, clientName: c.name, to: c.email, ...birthdayEmail(st, c) });
  }
  return out;
}

/** Email de parabéns. A oferta só vai para quem aceitou comunicações do estúdio. */
function birthdayEmail(st: Studio, c: Client): { subject: string; text: string } {
  const first = c.name.split(' ')[0];
  const gift = st.birthdayGift?.trim() && c.consentMarketing
    ? `\n\nPara festejar, temos um miminho para ti: ${st.birthdayGift.trim().replace(/\.$/, '')}. É só dizeres na receção.` : '';
  return {
    subject: `Parabéns, ${first}!`,
    text: `Olá ${first}!\n\nHoje o dia é teu: toda a equipa do ${st.name} te deseja um feliz aniversário, com muita saúde e boas aulas.${gift}\n\nUm abraço,\n${st.name}${st.phone ? `\n${st.phone}` : ''}`,
  };
}

/** Exemplo de parabéns para a pré-visualização: o próximo aniversário (com consentimento, para mostrar a oferta). */
function birthdaySample(db: Db, ctx: Ctx): PlannedReminder | null {
  const st = currentStudio(db, ctx);
  const t = today(ctx);
  const next = (c: Client) => { const b = birthdayThisYear(c.birthDate!, Number(t.slice(0, 4))); return b >= t ? b : birthdayThisYear(c.birthDate!, Number(t.slice(0, 4)) + 1); };
  const c = db.all('clients')
    .filter((x) => !x.anonymizedAt && x.email && x.birthDate && x.status !== 'inativo')
    .sort((a, b) => Number(b.consentMarketing) - Number(a.consentMarketing) || next(a).localeCompare(next(b)))[0];
  return c ? { kind: 'aniversario', ref: next(c).slice(0, 4), clientId: c.id, clientName: c.name, to: c.email, ...birthdayEmail(st, c) } : null;
}

const reminders = {
  /** O que sairia agora, as opções do estúdio e se o envio por email está ligado. */
  preview(db: Db, ctx: Ctx) {
    const st = currentStudio(db, ctx);
    const planned = plannedReminders(db, ctx);
    const recent = db.all('reminders').sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    const names = new Map(db.all('clients').map((c) => [c.id, c.name]));
    return {
      remindClasses: !!st.remindClasses,
      remindPayments: !!st.remindPayments,
      remindBirthdays: !!st.remindBirthdays,
      birthdayGift: st.birthdayGift ?? '',
      birthdayHour: REMIND_BIRTHDAY_HOUR,
      birthdaysThisWeek: db.all('clients')
        .filter((c) => !c.anonymizedAt && c.email && c.birthDate && c.status !== 'inativo')
        .filter((c) => { const t = today(ctx); const b = birthdayThisYear(c.birthDate!, Number(t.slice(0, 4))); return b >= t && b <= addDays(t, 6); }).length,
      canSend: !!ctx.sendEmails,
      classHour: REMIND_CLASS_HOUR,
      paymentHour: REMIND_PAYMENT_HOUR,
      planned: planned.map(({ text: _t, ...r }) => { void _t; return r; }),
      sample: {
        aula: planned.find((r) => r.kind === 'aula') ?? null,
        pagamento: planned.find((r) => r.kind === 'pagamento') ?? null,
        aniversario: birthdaySample(db, ctx),
      },
      recent: recent.slice(0, 10).map((r) => ({ ...r, clientName: names.get(r.clientId) ?? '—' })),
      sentThisWeek: recent.filter((r) => r.sentAt.slice(0, 10) >= addDays(today(ctx), -6)).length,
    };
  },
  settings(db: Db, ctx: Ctx, input: { remindClasses?: boolean; remindPayments?: boolean; remindBirthdays?: boolean; birthdayGift?: string }) {
    requireAdmin(ctx, 'alterações aos lembretes');
    const st = currentStudio(db, ctx);
    const patch: Partial<Studio> = {};
    if (typeof input.remindClasses === 'boolean') patch.remindClasses = input.remindClasses;
    if (typeof input.remindPayments === 'boolean') patch.remindPayments = input.remindPayments;
    if (typeof input.remindBirthdays === 'boolean') patch.remindBirthdays = input.remindBirthdays;
    if (typeof input.birthdayGift === 'string') patch.birthdayGift = input.birthdayGift.trim().slice(0, BIRTHDAY_GIFT_MAX);
    db.update('studios', st.id, patch);
    return reminders.preview(db, ctx);
  },
  /**
   * Envia os lembretes devidos (chamado pelo servidor de meia em meia hora, para cada estúdio).
   * Só envia com SMTP configurado e com a opção ligada, e só depois da hora de cada tipo.
   */
  run(db: Db, ctx: Ctx) {
    if (!ctx.sendEmails) return { sent: 0 };
    const st = currentStudio(db, ctx);
    const hour = ctx.now.getHours();
    const due = plannedReminders(db, ctx).filter((r) =>
      r.kind === 'aula' ? st.remindClasses && hour >= REMIND_CLASS_HOUR
        : r.kind === 'pagamento' ? st.remindPayments && hour >= REMIND_PAYMENT_HOUR
          : st.remindBirthdays && hour >= REMIND_BIRTHDAY_HOUR);
    if (!due.length) return { sent: 0 };
    db.transaction(() => {
      for (const r of due) db.insert('reminders', { id: uid('rmd'), kind: r.kind, ref: r.ref, clientId: r.clientId, to: r.to, sentAt: iso(ctx) });
    });
    ctx.sendEmails(due.map((r) => ({ to: r.to, subject: r.subject, text: r.text, replyTo: st.email || undefined, fromName: st.name })));
    const n = (k: Reminder['kind']) => due.filter((r) => r.kind === k).length;
    const parts = [n('aula') && `${n('aula')} de aulas`, n('pagamento') && `${n('pagamento')} de pagamentos`, n('aniversario') && `${n('aniversario')} de parabéns`].filter(Boolean);
    log(db, ctx, 'automacao', `Lembretes enviados por email: ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts[0]}.`);
    return { sent: due.length };
  },
};

/* ───────────────────────────── Relatório mensal ───────────────────────────── */

/** Dia e hora a partir dos quais sai o relatório do mês anterior. */
export const REPORT_DAY = 1;
export const REPORT_HOUR = 8;

// Separador de milhares sempre (o pt-PT omite-o nos números de 4 dígitos: «4039 €» → «4 039 €»).
const eurTxt = (n: number) => `${Math.round(n).toLocaleString('pt-PT', { useGrouping: 'always' as unknown as boolean })} €`;
const signedEur = (n: number) => (n < -0.5 ? `−${eurTxt(Math.abs(n))}` : eurTxt(Math.max(0, n)));
const pctTxt = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)} %`);
const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
/** Diferença em texto curto: «+12 %», «−3 pp», «igual». */
function delta(now: number, before: number, kind: 'pct' | 'pp' | 'n'): string {
  if (kind === 'pp') { const d = Math.round((now - before) * 100); return d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(d)} pp`; }
  if (kind === 'n') { const d = Math.round(now - before); return d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`; }
  if (!before) return now ? 'novo' : 'igual';
  const d = Math.round(((now - before) / Math.abs(before)) * 100);
  return d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(d)} %`;
}

/** Os números de um mês fechado, para o relatório: dinheiro, clientes, aulas, metas e o que pede atenção. */
function monthlyReport(db: Db, ctx: Ctx, month: string) {
  const st = currentStudio(db, ctx);
  const { from, to } = monthBounds(month);
  const pm = prevMonth(month);
  const stats = monthStats(db, month, to), prevStats = monthStats(db, pm, monthBounds(pm).to);
  const health = monthHealth(db, month, to);
  const profit = profitFor(db, ctx, month), prevProfit = profitFor(db, ctx, pm);
  const goal = db.get('goals', `${ctx.studioId}@${month}`);
  const sessions = projectSessions(db, from, to);
  const clients = db.all('clients').filter((c) => !c.anonymizedAt);
  const t = today(ctx);
  const pending = db.all('invoices').filter((i) => i.status === 'pendente');
  const overdue = pending.filter((i) => i.dueDate < t);
  const statsBy = statsByClient(db);
  const mods = new Map(db.all('modalities').map((m) => [m.id, m.name]));
  const teacherRows = db.all('teachers')
    .map((tc) => ({ name: tc.name, done: payrollFor(ctx, tc, sessions, month).sessionsDone }))
    .filter((x) => x.done > 0).sort((a, b) => b.done - a.done);
  return {
    month, label: monthName(month), studio: st.name,
    money: {
      collected: stats.revenue, prevCollected: prevStats.revenue,
      expenses: profit.expenses, teachers: profit.teachers, profit: profit.profit, prevProfit: prevProfit.profit, margin: profit.margin,
      issued: health.collection.issued, collectionRate: health.collection.rate,
      pendingNow: round2(pending.reduce((n, i) => n + i.total, 0)),
      overdueNow: round2(overdue.reduce((n, i) => n + i.total, 0)), overdueCount: overdue.length,
    },
    clients: {
      active: clients.filter((c) => c.status === 'ativo').length,
      trials: clients.filter((c) => c.status === 'experimental').length,
      newClients: stats.newClients, prevNew: prevStats.newClients,
      left: clients.filter((c) => c.leavingOn && c.leavingOn >= from && c.leavingOn <= to).length,
      retention: health.retention.rate,
    },
    classes: {
      given: sessions.filter((x) => !x.cancelled).length, cancelled: sessions.filter((x) => x.cancelled).length,
      occupancy: stats.occupancy, prevOccupancy: prevStats.occupancy, attendance: health.attendance.rate,
      top: stats.byModality.slice(0, 3).map((m) => ({ name: mods.get(m.modalityId) ?? 'Aula', rate: m.rate })),
      teachers: teacherRows,
    },
    goals: goal ? [
      { label: 'Recebido', target: eurTxt(goal.revenue), actual: eurTxt(stats.revenue), hit: stats.revenue >= goal.revenue },
      { label: 'Clientes novos', target: String(goal.newClients), actual: String(stats.newClients), hit: stats.newClients >= goal.newClients },
      { label: 'Ocupação', target: pctTxt(goal.occupancy), actual: pctTxt(stats.occupancy), hit: stats.occupancy >= goal.occupancy },
    ] : [],
    attention: {
      overdue: overdue.length,
      atRisk: clients.filter((c) => c.status === 'ativo' && (statsBy.get(c.id)?.absenceStreak ?? 0) >= 2).length,
      packsLow: clients.filter((c) => c.status !== 'inativo' && statsBy.get(c.id)?.pack && packState(statsBy.get(c.id)!.pack!, t).attention).length,
      waiting: db.all('waitlist').filter((w) => w.status === 'à espera').length,
    },
  };
}
type MonthlyReport = ReturnType<typeof monthlyReport>;

const escHtml = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** O relatório como email: assunto, texto simples e HTML com estilos em linha (funciona no Gmail e no Outlook). */
function renderReport(r: MonthlyReport, publicUrl?: string) {
  const m = r.money, c = r.clients, k = r.classes, a = r.attention;
  const label = r.label.replace(/^./, (x) => x.toUpperCase());
  const subject = `${r.studio} · relatório de ${r.label}`;
  const attention = [
    a.overdue && `${a.overdue} ${a.overdue === 1 ? 'fatura em atraso' : 'faturas em atraso'} (${eurTxt(m.overdueNow)})`,
    a.atRisk && `${a.atRisk} ${a.atRisk === 1 ? 'cliente com faltas seguidas' : 'clientes com faltas seguidas'}`,
    a.packsLow && `${a.packsLow} ${a.packsLow === 1 ? 'pack a acabar' : 'packs a acabar'}`,
    a.waiting && `${a.waiting} ${a.waiting === 1 ? 'pessoa' : 'pessoas'} na lista de espera`,
  ].filter(Boolean) as string[];
  const app = publicUrl ? publicUrl.replace(/\/$/, '') : '';

  const lines = [
    `${label} em ${r.studio}`,
    '',
    'DINHEIRO',
    `Recebido: ${eurTxt(m.collected)} (${delta(m.collected, m.prevCollected, 'pct')} face ao mês anterior)`,
    `Despesas: ${eurTxt(m.expenses)} · Professores: ${eurTxt(m.teachers)}`,
    `Resultado: ${signedEur(m.profit)}${m.margin !== null && m.profit > 0 ? ` (margem de ${pctTxt(m.margin)})` : ''} · mês anterior: ${signedEur(m.prevProfit)}`,
    `Faturado no mês: ${eurTxt(m.issued)}, ${pctTxt(m.collectionRate)} já pago. Por receber hoje: ${eurTxt(m.pendingNow)}.`,
    '',
    'CLIENTES',
    `Ativos: ${c.active} · Em aula experimental: ${c.trials}`,
    `Novos no mês: ${c.newClients} (${delta(c.newClients, c.prevNew, 'n')}) · Saídas: ${c.left}`,
    `Voltaram do mês anterior: ${pctTxt(c.retention)}`,
    '',
    'AULAS',
    `Dadas: ${k.given}${k.cancelled ? ` · Canceladas: ${k.cancelled}` : ''}`,
    `Ocupação: ${pctTxt(k.occupancy)} (${delta(k.occupancy, k.prevOccupancy, 'pp')}) · Assiduidade: ${pctTxt(k.attendance)}`,
    ...(k.top.length ? [`Mais cheias: ${k.top.map((x) => `${x.name} ${pctTxt(x.rate)}`).join(', ')}`] : []),
    ...(k.teachers.length ? [`Por professor: ${k.teachers.map((x) => `${x.name.split(' ')[0]} ${x.done}`).join(', ')}`] : []),
    ...(r.goals.length ? ['', 'METAS', ...r.goals.map((g) => `${g.hit ? '✓' : '·'} ${g.label}: ${g.actual} de ${g.target}`)] : []),
    '',
    'A PEDIR ATENÇÃO',
    ...(attention.length ? attention.map((x) => `· ${x}`) : ['Nada pendente. Bom mês!']),
    ...(app ? ['', `Abrir o Welly: ${app}`] : []),
    '',
    'Relatório automático do Welly. Para deixar de o receber, desliga-o na ficha do estúdio.',
  ];

  const ink = '#3C315B', muted = '#706B85', soft = '#F3F1F7', lilac = '#AB9FF2', loss = '#A63E6C';
  const tile = (title: string, value: string, note: string, color = ink) =>
    `<td style="width:33%;padding:6px;vertical-align:top"><div style="background:${soft};border-radius:16px;padding:14px 16px">
      <div style="font-size:12px;color:${muted}">${escHtml(title)}</div>
      <div style="font-size:22px;font-weight:600;color:${color};margin-top:4px">${escHtml(value)}</div>
      <div style="font-size:12px;color:${muted};margin-top:2px">${escHtml(note)}</div></div></td>`;
  const section = (title: string, rows: Array<[string, string]>) => `
    <h2 style="font-size:14px;color:${ink};margin:24px 0 8px">${escHtml(title)}</h2>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px">
      ${rows.map(([k2, v]) => `<tr><td style="padding:8px 0;border-top:1px solid #E5E2EC;color:${muted}">${escHtml(k2)}</td><td style="padding:8px 0;border-top:1px solid #E5E2EC;color:${ink};text-align:right;font-weight:500">${escHtml(v)}</td></tr>`).join('')}
    </table>`;
  const html = `<!doctype html><html lang="pt-PT"><body style="margin:0;background:#FFFDF8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${ink}">
  <div style="max-width:600px;margin:0 auto;padding:28px 20px">
    <div style="font-size:13px;color:${muted}">${escHtml(r.studio)} · relatório mensal</div>
    <h1 style="font-size:26px;margin:6px 0 18px;color:${ink}">${escHtml(label)}</h1>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 -6px"><tr>
      ${tile('Recebido', eurTxt(m.collected), `${delta(m.collected, m.prevCollected, 'pct')} face ao mês anterior`)}
      ${tile('Resultado', signedEur(m.profit), m.profit < 0 ? 'prejuízo no mês' : m.margin !== null ? `margem de ${pctTxt(m.margin)}` : 'sem receita', m.profit < 0 ? loss : ink)}
      ${tile('Ocupação', pctTxt(k.occupancy), `${delta(k.occupancy, k.prevOccupancy, 'pp')} face ao mês anterior`)}
    </tr></table>
    ${section('Dinheiro', [
      ['Recebido', eurTxt(m.collected)], ['Despesas', eurTxt(m.expenses)], ['Professores', eurTxt(m.teachers)],
      ['Resultado', signedEur(m.profit)], ['Faturado no mês', `${eurTxt(m.issued)} · ${pctTxt(m.collectionRate)} pago`], ['Por receber hoje', eurTxt(m.pendingNow)],
    ])}
    ${section('Clientes', [
      ['Ativos', String(c.active)], ['Em aula experimental', String(c.trials)], ['Novos no mês', `${c.newClients} (${delta(c.newClients, c.prevNew, 'n')})`],
      ['Saídas', String(c.left)], ['Voltaram do mês anterior', pctTxt(c.retention)],
    ])}
    ${section('Aulas', [
      ['Dadas', `${k.given}${k.cancelled ? ` · ${k.cancelled} canceladas` : ''}`], ['Assiduidade', pctTxt(k.attendance)],
      ...k.top.map((x, i) => [i === 0 ? 'Mais cheias' : '', `${x.name} · ${pctTxt(x.rate)}`] as [string, string]),
      ...(k.teachers.length ? [['Aulas por professor', k.teachers.map((x) => `${x.name.split(' ')[0]} ${x.done}`).join(' · ')] as [string, string]] : []),
    ])}
    ${r.goals.length ? section('Metas', r.goals.map((g) => [`${g.hit ? '✓ ' : ''}${g.label}`, `${g.actual} de ${g.target}`] as [string, string])) : ''}
    <h2 style="font-size:14px;color:${ink};margin:24px 0 8px">A pedir atenção</h2>
    <div style="background:${attention.length ? '#FBEFF4' : soft};border-radius:16px;padding:14px 16px;font-size:14px;line-height:1.6">
      ${attention.length ? attention.map((x) => `• ${escHtml(x)}`).join('<br>') : 'Nada pendente. Bom mês!'}
    </div>
    ${app ? `<p style="margin:24px 0 0"><a href="${escHtml(app)}" style="display:inline-block;background:${lilac};color:${ink};text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">Abrir o Welly</a></p>` : ''}
    <p style="font-size:12px;color:${muted};margin-top:28px">Relatório automático do Welly. Para deixar de o receber, desliga-o na ficha do estúdio.</p>
  </div></body></html>`;
  return { subject, text: lines.join('\n'), html };
}

/** Quem recebe: os administradores do estúdio com email. */
const reportRecipients = (db: Db, ctx: Ctx) => db.all('staff')
  .filter((s) => membershipIn(s, ctx.studioId)?.role === 'admin' && /^\S+@\S+\.\S+$/.test(s.email ?? ''))
  .map((s) => ({ name: s.name, email: s.email }));

function sendReport(db: Db, ctx: Ctx, month: string) {
  const to = reportRecipients(db, ctx);
  if (!to.length) throw new ApiError(400, 'Nenhum administrador deste estúdio tem email.');
  const st = currentStudio(db, ctx);
  const mail = renderReport(monthlyReport(db, ctx, month), ctx.publicUrl);
  ctx.sendEmails!(to.map((r) => ({ to: r.email, subject: mail.subject, text: mail.text, html: mail.html, fromName: `Welly · ${st.name}` })));
  db.update('studios', st.id, { lastReportMonth: month });
  return to.length;
}

const report = {
  /** O relatório de um mês (por omissão o anterior), as opções e quem o recebe. Só administradores. */
  preview(db: Db, ctx: Ctx, input: { month?: string } = {}) {
    requireAdmin(ctx, 'a consulta do relatório mensal');
    const st = currentStudio(db, ctx);
    const month = isMonth(input.month) ? input.month : prevMonth(today(ctx).slice(0, 7));
    const data = monthlyReport(db, ctx, month);
    return {
      month, data, ...renderReport(data, ctx.publicUrl),
      monthlyReport: !!st.monthlyReport, lastReportMonth: st.lastReportMonth ?? null,
      recipients: reportRecipients(db, ctx), canSend: !!ctx.sendEmails, day: REPORT_DAY, hour: REPORT_HOUR,
    };
  },
  settings(db: Db, ctx: Ctx, input: { monthlyReport: boolean }) {
    requireAdmin(ctx, 'alterações ao relatório mensal');
    const st = currentStudio(db, ctx);
    db.update('studios', st.id, { monthlyReport: !!input.monthlyReport });
    return { monthlyReport: !!input.monthlyReport };
  },
  /** Envia já o relatório de um mês aos administradores. */
  send(db: Db, ctx: Ctx, input: { month?: string } = {}) {
    requireAdmin(ctx, 'o envio do relatório mensal');
    if (!ctx.sendEmails) throw new ApiError(400, 'O envio de emails não está configurado no servidor.');
    const month = isMonth(input.month) ? input.month : prevMonth(today(ctx).slice(0, 7));
    const sent = sendReport(db, ctx, month);
    log(db, ctx, 'automacao', `${ctx.user.name} enviou o relatório de ${monthName(month)} a ${sent} ${sent === 1 ? 'administrador' : 'administradores'}.`);
    return { sent };
  },
  /** Chamado pelo servidor: no dia 1, a partir das 8h, envia o relatório do mês anterior uma só vez. */
  run(db: Db, ctx: Ctx) {
    if (!ctx.sendEmails) return { sent: 0 };
    const st = currentStudio(db, ctx);
    const month = prevMonth(today(ctx).slice(0, 7));
    if (!st.monthlyReport || st.lastReportMonth === month || ctx.now.getDate() < REPORT_DAY || (ctx.now.getDate() === REPORT_DAY && ctx.now.getHours() < REPORT_HOUR)) return { sent: 0 };
    if (!reportRecipients(db, ctx).length) return { sent: 0 };
    const sent = sendReport(db, ctx, month);
    log(db, ctx, 'automacao', `Relatório de ${monthName(month)} enviado por email a ${sent} ${sent === 1 ? 'administrador' : 'administradores'}.`);
    return { sent };
  },
};

/* ───────────────────────────── Registo de operações ───────────────────────────── */

export const services = {
  'studio.get': studio.get,
  'studio.list': studio.list,
  'studio.create': studio.create,
  'studio.update': studio.update,
  'studio.setPlan': studio.setPlan,
  'payments.status': payments.status,
  'payments.setIfthenpay': payments.setIfthenpay,
  'payments.stripeDemo': payments.stripeDemo,
  'payments.stripeDisconnect': payments.stripeDisconnect,
  'dashboard.overview': dashboard.overview,
  'studios.overview': studios.overview,
  'goals.month': goals.month,
  'goals.set': goals.set,
  'staff.list': staff.list,
  'team.me': team.me,
  'team.list': team.list,
  'team.add': team.add,
  'team.update': team.update,
  'team.remove': team.remove,
  'team.resetPassword': team.resetPassword,
  'clients.list': clients.list,
  'clients.get': clients.get,
  'clients.create': clients.create,
  'clients.update': clients.update,
  'clients.bookingLink': clients.bookingLink,
  'reminders.preview': reminders.preview,
  'billing.paymentInfo': billing.paymentInfo,
  'reminders.settings': reminders.settings,
  'reminders.run': reminders.run,
  'report.preview': report.preview,
  'report.settings': report.settings,
  'report.send': report.send,
  'report.run': report.run,
  'clients.anonymize': clients.anonymize,
  'clients.export': clients.export,
  'teachers.list': teachers.list,
  'teachers.month': teachers.month,
  'teachers.create': teachers.create,
  'teachers.update': teachers.update,
  'teachers.calendarLink': teachers.calendarLink,
  'modalities.list': modalities.list,
  'modalities.create': modalities.create,
  'modalities.update': modalities.update,
  'modalities.remove': modalities.remove,
  'agenda.range': agenda.range,
  'agenda.series': agenda.series,
  'agenda.createSeries': agenda.createSeries,
  'agenda.updateSeries': agenda.updateSeries,
  'agenda.endSeries': agenda.endSeries,
  'agenda.enroll': agenda.enroll,
  'agenda.unenroll': agenda.unenroll,
  'agenda.openings': agenda.openings,
  'agenda.setException': agenda.setException,
  'attendance.day': attendance.day,
  'attendance.session': attendance.session,
  'attendance.record': attendance.record,
  'waitlist.list': waitlist.list,
  'waitlist.openClass': waitlist.openClass,
  'waitlist.create': waitlist.create,
  'waitlist.update': waitlist.update,
  'waitlist.remove': waitlist.remove,
  'billing.list': billing.list,
  'billing.summary': billing.summary,
  'billing.create': billing.create,
  'billing.markPaid': billing.markPaid,
  'billing.prepareMonth': billing.prepareMonth,
  'billing.issueMonth': billing.issueMonth,
  'billing.cancel': billing.cancel,
  'billing.receipt': billing.receipt,
  'billing.receipts': billing.receipts,
  'tasks.list': tasks.list,
  'tasks.create': tasks.create,
  'tasks.update': tasks.update,
  'tasks.remove': tasks.remove,
  'chat.channels': chat.channels,
  'chat.messages': chat.messages,
  'chat.send': chat.send,
  'followup.list': followup.list,
  'followup.history': followup.history,
  'followup.log': followup.log,
  'followup.remove': followup.remove,
  'expenses.month': expenses.month,
  'campaigns.list': campaigns.list,
  'campaigns.audience': campaigns.audience,
  'campaigns.get': campaigns.get,
  'campaigns.send': campaigns.send,
  'campaigns.markSent': campaigns.markSent,
  'campaigns.remove': campaigns.remove,
  'expenses.create': expenses.create,
  'expenses.update': expenses.update,
  'expenses.stop': expenses.stop,
  'expenses.remove': expenses.remove,
} as const;

export type Services = typeof services;
export type OpName = keyof Services;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Fn = (db: Db, ctx: Ctx, input: any) => unknown;
export type OpInput<K extends OpName> = Services[K] extends (db: Db, ctx: Ctx, input: infer I) => unknown ? I : never;
export type OpOutput<K extends OpName> = ReturnType<Services[K]>;

/** Operações de leitura (GET); todas as outras são escritas (POST). */
export const READ_OPS = new Set<OpName>([
  'studio.get', 'studio.list', 'reminders.preview', 'billing.paymentInfo', 'team.list', 'team.me', 'goals.month',
  'dashboard.overview', 'studios.overview', 'staff.list', 'clients.list', 'clients.get', 'clients.export', 'teachers.list', 'teachers.month',
  'modalities.list', 'agenda.range', 'agenda.series', 'agenda.openings', 'attendance.day', 'attendance.session', 'waitlist.list',
  'billing.list', 'billing.summary', 'billing.prepareMonth', 'billing.receipt', 'billing.receipts', 'tasks.list', 'chat.channels', 'chat.messages', 'followup.list', 'followup.history', 'expenses.month', 'report.preview', 'payments.status', 'campaigns.list', 'campaigns.audience', 'campaigns.get',
]);

/** Recusa (402) uma funcionalidade que o plano do estúdio não inclui. */
export function requireFeature(db: Db, studioId: string, f: Feature) {
  const st = db.get('studios', studioId);
  if (!hasFeature(st?.subscription, f)) throw new ApiError(402, lockedMessage(f));
}
/** Se o plano do estúdio inclui a funcionalidade (para os envios automáticos e as rotas públicas). */
export const studioHas = (db: Db, studioId: string, f: Feature) => hasFeature(db.get('studios', studioId)?.subscription, f);

export function runOp(db: Db, ctx: Ctx, op: string, input: unknown): unknown {
  const fn = (services as Record<string, Fn>)[op];
  if (!fn) throw new ApiError(404, `Operação desconhecida: ${op}`);
  // O plano do estúdio decide que operações estão disponíveis.
  const feature = featureOfOp(op);
  if (feature) requireFeature(db, ctx.studioId, feature);
  if (CROSS_STUDIO.has(op)) return fn(db, ctx, input ?? {});
  // Cada operação só vê os dados do estúdio ativo, e a pessoa age com o papel que tem nesse estúdio.
  return fn(scopedDb(db, ctx.studioId), { ...ctx, user: asMember(ctx.user, ctx.studioId) }, input ?? {});
}

export { sessionKey };
