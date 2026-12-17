// Dados de demonstração determinísticos (PRNG com semente fixa), relativos à data de hoje.
// Usados pelo servidor (npm run db:reset) e pelo Modo Demo (localStorage).

import type {
  Studio, Attendance, ChatMessage, Client, ClientStatus, Invoice, Modality, Receipt, Series, Staff, Task, Teacher,
  WaitlistEntry, Activity, SessionException, ClientContact, Expense, ExpenseCategory, Campaign, PaymentMethod,
} from './types';
import type { Snapshot } from './db';
import { addDays, startOfWeek, todayISO } from './dates';
import { projectSessions } from './projection';
import { ibanFor } from './validation';
import belchiorDefault from '@belchior';
import { MemoryDb, scopedDb, TENANT_TABLES } from './db';
import { activeDiscount, discountAmount, discountLabel, publicStaff, runOp } from './services';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** NIF português com dígito de controlo válido. */
function nif(rand: () => number): string {
  const digits = [2, ...Array.from({ length: 7 }, () => Math.floor(rand() * 10))];
  const sum = digits.reduce((n, d, i) => n + d * (9 - i), 0);
  const check = 11 - (sum % 11);
  return [...digits, check >= 10 ? 0 : check].join('');
}

const FIRST = [
  'Ana', 'Beatriz', 'Carolina', 'Daniela', 'Francisca', 'Helena', 'Inês', 'Joana', 'Leonor', 'Mafalda', 'Mariana',
  'Matilde', 'Rita', 'Sofia', 'Teresa', 'Vera', 'Catarina', 'Raquel', 'Patrícia', 'Sara', 'João', 'Miguel', 'Pedro',
  'Tomás', 'Duarte', 'Ricardo', 'Nuno', 'André', 'Gonçalo', 'Luís', 'Marta', 'Filipa', 'Cláudia', 'Isabel', 'Margarida',
  'Bruno',
];
const LAST = [
  'Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Jesus', 'Sousa', 'Fernandes',
  'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves', 'Almeida', 'Ribeiro', 'Pinto', 'Carvalho', 'Teixeira', 'Moreira',
  'Correia', 'Mendes', 'Nunes', 'Soares', 'Vieira', 'Monteiro', 'Cardoso', 'Rocha',
];
const STREETS = [
  'Rua de Santa Catarina', 'Avenida da Boavista', 'Rua Miguel Bombarda', 'Rua do Breiner', 'Rua de Cedofeita',
  'Avenida de França', 'Rua da Constituição', 'Rua Júlio Dinis', 'Praça da República', 'Rua do Campo Alegre',
];
const HEALTH = [
  'Hérnia discal L4-L5. Evitar flexão lombar profunda e rotações com carga.',
  'Grávida (24 semanas). Autorização médica entregue. Evitar decúbito ventral.',
  'Pós-operatório do joelho direito (LCA, 2025). Sem saltos; amplitude progressiva.',
  'Hipertensão controlada com medicação. Evitar apneia e inversões prolongadas.',
  'Escoliose ligeira. Trabalho de simetria e respiração lateral.',
  'Osteopenia. Evitar flexão da coluna com carga; priorizar extensão.',
  'Tendinopatia no ombro esquerdo. Limitar elevação acima dos 90°.',
  'Diástase abdominal pós-parto (2 cm). Progressão cuidadosa no core.',
];
const PLANS = [
  { name: 'Mensal 1x/semana', price: 75 },
  { name: 'Mensal 2x/semana', price: 119 },
  { name: 'Ilimitado', price: 159 },
  { name: 'Pack 10 aulas', price: 190 },
];

export const DEMO_PASSWORD = 'welly2026';
export const DEMO_STUDIO_ID = 'std_welly';
export const LISBON_STUDIO_ID = 'std_lisboa';

/** Estúdio de demonstração. Os dados são fictícios mas com dígitos de controlo válidos. */
export function buildStudio(): Studio {
  return {
    id: DEMO_STUDIO_ID,
    name: 'Welly Studio Porto',
    legalName: 'Welly Studio, Lda.',
    legalForm: 'Sociedade por quotas (Lda.)',
    nif: '515000000',
    cae: '93130',
    email: 'ola@wellystudio.pt',
    phone: '+351 220 000 000',
    website: 'wellystudio.pt',
    address: 'Rua de Cedofeita, 210',
    postalCode: '4050-174',
    city: 'Porto',
    country: 'PT',
    vatRegime: 'normal',
    defaultVatRate: 23,
    vatExemptionCode: '',
    accountHolder: 'Welly Studio, Lda.',
    iban: ibanFor('PT', '003500000012345678901'),
    bic: 'CGDIPTPL',
    bankName: 'Caixa Geral de Depósitos',
    sepaCreditorId: '',
    accountingProvider: 'nenhum',
    accountingCompanyId: '',
    accountingDocumentSeries: '',
    paymentProvider: 'nenhum',
    updatedAt: null,
    updatedBy: null,
  };
}

export function buildSeed(now: Date = new Date(), belchior: BelchiorData = belchiorDefault as BelchiorData): Snapshot {
  const rand = mulberry32(20260917);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const today = todayISO(now);
  const ts = (date: string, time = '10:00') => new Date(`${date}T${time}:00`).toISOString();
  const seriesStart = addDays(startOfWeek(today), -7 * 8);
  // As turmas existem há seis meses (para as contas do mês baterem certo); o histórico de presenças cobre as últimas oito semanas.
  const agendaStart = addDays(startOfWeek(today), -7 * 26);

  const staff: Staff[] = [
    { id: 'stf_marta', name: 'Marta Sousa', email: 'marta@welly.pt', role: 'admin', title: 'Diretora do estúdio', color: '#6980FD', memberships: [{ studioId: DEMO_STUDIO_ID, role: 'admin', title: 'Diretora do estúdio' }, { studioId: LISBON_STUDIO_ID, role: 'admin', title: 'Diretora geral' }] },
    { id: 'stf_rui', name: 'Rui Almeida', email: 'rui@welly.pt', role: 'member', title: 'Receção', color: '#38bdf8', memberships: [{ studioId: DEMO_STUDIO_ID, role: 'member', title: 'Receção' }] },
    { id: 'stf_ines', name: 'Inês Carvalho', email: 'ines@welly.pt', role: 'member', title: 'Professora', color: '#f59e8b', memberships: [{ studioId: DEMO_STUDIO_ID, role: 'member', title: 'Professora' }, { studioId: LISBON_STUDIO_ID, role: 'admin', title: 'Coordenadora' }] },
    { id: 'stf_sofia', name: 'Sofia Lopes', email: 'sofia@welly.pt', role: 'member', title: 'Receção', color: '#34d399', memberships: [{ studioId: LISBON_STUDIO_ID, role: 'member', title: 'Receção' }] },
  ];

  const modalities: Modality[] = [
    { id: 'mod_reformer', name: 'Pilates Reformer', description: 'Aulas em máquina, grupos pequenos e muito acompanhamento.', color: '#6980FD', durationMin: 50, capacity: 6, dropInPrice: 25, level: 'Todos os níveis' },
    { id: 'mod_mat', name: 'Pilates Mat', description: 'Pilates clássico no tapete, com pequenos acessórios.', color: '#34d399', durationMin: 55, capacity: 12, dropInPrice: 15, level: 'Todos os níveis' },
    { id: 'mod_barre', name: 'Barre', description: 'Força e tónus com inspiração no ballet, ao ritmo da música.', color: '#f472b6', durationMin: 45, capacity: 10, dropInPrice: 14, level: 'Intermédio' },
    { id: 'mod_yoga', name: 'Yoga Flow', description: 'Vinyasa fluido para mobilidade, respiração e foco.', color: '#fbbf24', durationMin: 60, capacity: 14, dropInPrice: 14, level: 'Todos os níveis' },
    { id: 'mod_mobilidade', name: 'Mobilidade & Core', description: 'Sessão curta de mobilidade articular e estabilidade.', color: '#38bdf8', durationMin: 45, capacity: 10, dropInPrice: 12, level: 'Iniciação' },
    { id: 'mod_prenatal', name: 'Pilates Pré-natal', description: 'Adaptado à gravidez, com autorização médica.', color: '#c084fc', durationMin: 50, capacity: 6, dropInPrice: 20, level: 'Iniciação' },
  ];

  const teachers: Teacher[] = [
    { id: 'tch_ines', name: 'Inês Carvalho', email: 'ines@welly.pt', phone: '+351 912 345 210', bio: 'Pilates clássico e reabilitação. Formada pela Polestar.', color: '#f59e8b', payType: 'per_session', fixedMonthly: 0, perSessionRate: 18, modalityIds: ['mod_reformer', 'mod_mat', 'mod_prenatal'], active: true },
    { id: 'tch_tiago', name: 'Tiago Ferreira', email: 'tiago@welly.pt', phone: '+351 936 112 487', bio: 'Fisioterapeuta e professor de Reformer a tempo inteiro.', color: '#6980FD', payType: 'fixed', fixedMonthly: 950, perSessionRate: 0, modalityIds: ['mod_reformer', 'mod_mobilidade'], active: true },
    { id: 'tch_beatriz', name: 'Beatriz Lopes', email: 'beatriz@welly.pt', phone: '+351 965 220 931', bio: 'Bailarina de formação. Barre e Pilates Mat.', color: '#f472b6', payType: 'per_session', fixedMonthly: 0, perSessionRate: 20, modalityIds: ['mod_barre', 'mod_mat'], active: true },
    { id: 'tch_joana', name: 'Joana Matos', email: 'joana@welly.pt', phone: '+351 927 554 019', bio: 'Yoga Flow e respiração. RYT 500.', color: '#fbbf24', payType: 'per_session', fixedMonthly: 0, perSessionRate: 17, modalityIds: ['mod_yoga', 'mod_mobilidade'], active: true },
    { id: 'tch_carlos', name: 'Carlos Pinto', email: 'carlos@welly.pt', phone: '+351 918 007 342', bio: 'Em pausa sabática até janeiro.', color: '#94a3b8', payType: 'per_session', fixedMonthly: 0, perSessionRate: 20, modalityIds: ['mod_mat'], active: false },
  ];

  const S = (id: string, modalityId: string, teacherId: string, weekday: number, startTime: string, room: string): Series => {
    const m = modalities.find((x) => x.id === modalityId)!;
    return { id, modalityId, teacherId, weekday, startTime, durationMin: m.durationMin, capacity: m.capacity, room, startDate: agendaStart, endDate: null, clientIds: [], active: true };
  };
  const series: Series[] = [
    S('ser_ref_seg_08', 'mod_reformer', 'tch_tiago', 1, '08:00', 'Sala Reformer'),
    S('ser_mat_seg_13', 'mod_mat', 'tch_ines', 1, '13:00', 'Sala Grande'),
    S('ser_ref_seg_19', 'mod_reformer', 'tch_ines', 1, '19:00', 'Sala Reformer'),
    S('ser_yoga_ter_07', 'mod_yoga', 'tch_joana', 2, '07:30', 'Sala Grande'),
    S('ser_ref_ter_18', 'mod_reformer', 'tch_tiago', 2, '18:30', 'Sala Reformer'),
    S('ser_barre_ter_19', 'mod_barre', 'tch_beatriz', 2, '19:30', 'Sala Grande'),
    S('ser_mob_qua_12', 'mod_mobilidade', 'tch_tiago', 3, '12:30', 'Sala Grande'),
    S('ser_ref_qua_19', 'mod_reformer', 'tch_ines', 3, '19:00', 'Sala Reformer'),
    S('ser_mat_qui_09', 'mod_mat', 'tch_beatriz', 4, '09:30', 'Sala Grande'),
    S('ser_ref_qui_18', 'mod_reformer', 'tch_tiago', 4, '18:30', 'Sala Reformer'),
    S('ser_yoga_qui_20', 'mod_yoga', 'tch_joana', 4, '20:00', 'Sala Grande'),
    S('ser_barre_sex_08', 'mod_barre', 'tch_beatriz', 5, '08:00', 'Sala Grande'),
    S('ser_ref_sex_17', 'mod_reformer', 'tch_ines', 5, '17:30', 'Sala Reformer'),
    S('ser_pre_sab_10', 'mod_prenatal', 'tch_ines', 6, '10:00', 'Sala Reformer'),
    S('ser_mat_sab_11', 'mod_mat', 'tch_beatriz', 6, '11:00', 'Sala Grande'),
    S('ser_yoga_dom_10', 'mod_yoga', 'tch_joana', 7, '10:00', 'Sala Grande'),
  ];

  // Clientes
  const statuses: ClientStatus[] = [
    ...Array<ClientStatus>(30).fill('ativo'), 'experimental', 'experimental', 'experimental', 'pausado', 'pausado', 'inativo',
  ];
  const usedNames = new Set<string>();
  const clients: Client[] = statuses.map((status, i) => {
    let name = '';
    do {
      const a = pick(LAST);
      let b = pick(LAST);
      while (b === a) b = pick(LAST);
      name = `${FIRST[i % FIRST.length]} ${a} ${b}`;
    } while (usedNames.has(name));
    usedNames.add(name);
    const [first, , last] = name.split(' ');
    const slug = `${first}.${last}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const plan = status === 'experimental' ? 'Aula experimental' : pick(PLANS).name;
    const hasHealth = status !== 'experimental' && rand() < 0.32;
    const joined = status === 'experimental' ? addDays(today, -Math.floor(rand() * 5)) : addDays(today, -60 - Math.floor(rand() * 600));
    return {
      id: `cli_${String(i + 1).padStart(3, '0')}`,
      name,
      email: `${slug}@${pick(['gmail.com', 'sapo.pt', 'outlook.pt', 'hotmail.com'])}`,
      phone: `+351 9${pick(['1', '2', '3', '6'])}${Math.floor(rand() * 10)} ${String(Math.floor(rand() * 1000)).padStart(3, '0')} ${String(Math.floor(rand() * 1000)).padStart(3, '0')}`,
      birthDate: `${1960 + Math.floor(rand() * 42)}-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`,
      nif: nif(rand),
      address: `${pick(STREETS)}, ${10 + Math.floor(rand() * 400)}, Porto`,
      plan,
      status,
      joinedAt: joined,
      notes: status === 'experimental' ? 'Veio por recomendação. Interessada em Reformer.' : rand() < 0.3 ? 'Prefere aulas ao fim do dia.' : '',
      healthNotes: hasHealth ? pick(HEALTH) : '',
      emergencyContact: rand() < 0.7 ? `${pick(FIRST)} ${pick(LAST)} · +351 91${Math.floor(rand() * 10)} ${String(Math.floor(rand() * 1000)).padStart(3, '0')} ${String(Math.floor(rand() * 1000)).padStart(3, '0')}` : '',
      consentData: true,
      consentHealth: hasHealth || rand() < 0.5,
      consentMarketing: rand() < 0.55,
      consentAt: ts(joined, '11:00'),
      anonymizedAt: null,
      tags: rand() < 0.2 ? ['Fundadora'] : rand() < 0.15 ? ['Empresa parceira'] : [],
      discountType: null, discountValue: 0, discountReason: '', discountUntil: null,
      leavingOn: null, leavingReason: '',
    };
  });
  // Descontos nas mensalidades (sem gastar números aleatórios, para o resto da demo não mudar).
  {
    const act = clients.filter((c) => c.status === 'ativo');
    const give = (c: Client | undefined, discountType: Client['discountType'], discountValue: number, discountReason: string, discountUntil: string | null = null) => {
      if (c) Object.assign(c, { discountType, discountValue, discountReason, discountUntil });
    };
    give(act[9], 'percent', 10, 'Família');
    give(act[10], 'percent', 10, 'Família');
    give(act[12], 'percent', 15, 'Estudante', `${addDays(today, 200).slice(0, 4)}-06-30`);
    give(clients.find((c) => c.tags.includes('Fundadora') && c.status === 'ativo'), 'amount', 10, 'Cliente fundadora');
    give(clients.find((c) => c.tags.includes('Empresa parceira') && c.status === 'ativo'), 'percent', 20, 'Protocolo com empresa');
  }
  // Notas de saúde coerentes com a aula pré-natal
  const pregnant = clients.filter((c) => c.status === 'ativo').slice(4, 7);
  for (const c of pregnant) { c.healthNotes = HEALTH[1]; c.consentHealth = true; }

  // Inscrições fixas nas séries
  const active = clients.filter((c) => c.status === 'ativo');
  const fill = (s: Series, ids: string[]) => { for (const id of ids) if (s.clientIds.length < s.capacity && !s.clientIds.includes(id)) s.clientIds.push(id); };
  const prenatal = series.find((s) => s.id === 'ser_pre_sab_10')!;
  fill(prenatal, pregnant.map((c) => c.id));
  const others = active.filter((c) => !pregnant.includes(c));
  let cursor = 0;
  for (const c of others) {
    const plan = PLANS.find((p) => p.name === c.plan);
    const n = plan?.name.includes('2x') ? 3 : plan?.name === 'Ilimitado' ? 4 : 2;
    for (let k = 0; k < n; k++) {
      // Distribui com rotação, deixando as turmas de Reformer ao fim do dia cheias.
      for (let tries = 0; tries < series.length; tries++) {
        const s = series[(cursor++ * 7) % series.length];
        if (s.id === prenatal.id || s.clientIds.includes(c.id) || s.clientIds.length >= s.capacity) continue;
        s.clientIds.push(c.id);
        break;
      }
    }
  }
  for (const id of ['ser_ref_ter_18', 'ser_ref_qui_18', 'ser_ref_seg_19']) fill(series.find((s) => s.id === id)!, others.map((c) => c.id));
  // Duas clientes já avisaram que vão sair: o lugar delas fica livre depois do último dia.
  {
    const leaver1 = clients.find((c) => c.id === series.find((s) => s.id === 'ser_ref_ter_18')?.clientIds[0]);
    const leaver2 = clients.find((c) => c.id !== leaver1?.id && series.find((s) => s.id === 'ser_ref_qui_18')?.clientIds.includes(c.id));
    if (leaver1) Object.assign(leaver1, { leavingOn: addDays(today, 12), leavingReason: 'Vai mudar-se para outra cidade' });
    if (leaver2) Object.assign(leaver2, { leavingOn: addDays(today, 26), leavingReason: 'Novo horário de trabalho' });
  }

  // Exceções: uma substituição e um cancelamento na semana corrente
  const weekStart = startOfWeek(today);
  const exceptions: SessionException[] = [
    { id: `ser_barre_sex_08@${addDays(weekStart, 4)}`, seriesId: 'ser_barre_sex_08', date: addDays(weekStart, 4), cancelled: false, teacherId: 'tch_ines', note: 'Beatriz numa formação. Substitui a Inês.' },
    { id: `ser_yoga_dom_10@${addDays(weekStart, 6)}`, seriesId: 'ser_yoga_dom_10', date: addDays(weekStart, 6), cancelled: true, teacherId: null, note: 'Estúdio fechado para manutenção do soalho.' },
  ];

  // Histórico de presenças (até ontem): ~86 % presente, 9 % falta, 5 % justificada
  const tmp = new MemoryDb({ goals: [], studios: [], staff, clients, teachers, modalities, series, exceptions, attendance: [], waitlist: [], invoices: [], receipts: [], tasks: [], messages: [], activity: [], contacts: [], expenses: [], campaigns: [] });
  const past = projectSessions(tmp, seriesStart, addDays(today, -1)).filter((s) => !s.cancelled);
  const attendance: Attendance[] = [];
  let n = 0;
  for (const s of past) {
    for (const clientId of s.clientIds) {
      const r = rand();
      attendance.push({
        id: `att_${String(++n).padStart(5, '0')}`,
        sessionKey: s.key, seriesId: s.seriesId, date: s.date, clientId,
        status: r < 0.86 ? 'presente' : r < 0.95 ? 'falta' : 'justificada',
        recordedAt: ts(s.date, s.endTime), recordedBy: pick(['stf_rui', 'stf_ines', 'stf_marta']),
      });
    }
  }
  // Duas clientes com 2 faltas seguidas (a próxima falta dispara a automação) e uma já com 3.
  const setStreak = (clientId: string, k: number) => {
    const rows = attendance.filter((a) => a.clientId === clientId).sort((a, b) => b.date.localeCompare(a.date) || b.sessionKey.localeCompare(a.sessionKey));
    rows.forEach((r, i) => { r.status = i < k ? 'falta' : r.status === 'falta' ? 'presente' : r.status; });
  };
  const streakers = others.filter((c) => series.some((s) => s.clientIds.includes(c.id)));
  setStreak(streakers[2].id, 2);
  setStreak(streakers[9].id, 2);
  setStreak(streakers[14].id, 3);

  // Lista de espera: maior procura em Reformer ao fim do dia
  const waitlistClients = [...clients.filter((c) => c.status !== 'ativo' && c.status !== 'inativo'), ...active.slice(18, 26)];
  const W = (i: number, modalityId: string, weekday: number | null, dayPart: WaitlistEntry['dayPart'], days: number, note = ''): WaitlistEntry => ({
    id: `wl_${String(i).padStart(3, '0')}`, clientId: waitlistClients[i % waitlistClients.length].id, modalityId, weekday, dayPart,
    status: i % 5 === 4 ? 'contactado' : 'à espera', note, createdAt: ts(addDays(today, -days), '12:00'),
  });
  const waitlist: WaitlistEntry[] = [
    W(0, 'mod_reformer', 2, 'noite', 21, 'Só consegue depois das 18h.'),
    W(1, 'mod_reformer', 2, 'noite', 14),
    W(2, 'mod_reformer', 2, 'noite', 9),
    W(3, 'mod_reformer', 2, 'noite', 3),
    W(4, 'mod_reformer', 4, 'noite', 18),
    W(5, 'mod_reformer', 4, 'noite', 6),
    W(6, 'mod_reformer', 4, 'noite', 2),
    W(7, 'mod_prenatal', 6, 'manhã', 11, 'Grávida de 16 semanas.'),
    W(8, 'mod_prenatal', 6, 'manhã', 4),
    W(9, 'mod_barre', null, 'noite', 8),
    W(10, 'mod_yoga', 2, 'manhã', 5, 'Prefere antes do trabalho.'),
  ];

  // Faturação: mês anterior (quase tudo pago) e mês corrente (parte pendente)
  const invoices: Invoice[] = [];
  const receipts: Receipt[] = [];
  const monthStart = `${today.slice(0, 7)}-01`;
  const prevStart = `${addDays(monthStart, -1).slice(0, 7)}-01`;
  let inv = 0;
  let rec = 0;
  const methods = ['MB WAY', 'MB WAY', 'Multibanco', 'Transferência', 'Numerário', 'Cartão'] as const;
  // Seis meses de histórico para os gráficos e as metas sugeridas: meses antigos todos pagos.
  const starts: Array<readonly [string, number]> = [];
  let ms = monthStart;
  for (let i = 0; i < 6; i++) { starts.unshift([ms, i === 0 ? 0.8 : i === 1 ? 0.95 : 1] as const); ms = `${addDays(ms, -1).slice(0, 7)}-01`; }
  void prevStart;
  for (const [start, paidShare] of starts) {
    const year = start.slice(0, 4);
    const older = start < prevStart;
    for (const c of clients.filter((x) => x.status === 'ativo' || x.status === 'pausado')) {
      if (c.joinedAt > addDays(start, 20)) continue;
      if (older && rand() < 0.12) continue; // meses com algumas pausas e férias
      const plan = PLANS.find((p) => p.name === c.plan) ?? PLANS[0];
      const issueDate = addDays(start, Math.floor(rand() * 3));
      if (issueDate > today) continue;
      const id = `inv_${String(++inv).padStart(4, '0')}`;
      const paid = rand() < paidShare;
      const rule = activeDiscount(c, issueDate);
      const discount = discountAmount(plan.price, rule);
      const invoice: Invoice = {
        id, number: `FI ${year}/${String(invoices.filter((x) => x.number.includes(year)).length + 1).padStart(4, '0')}`,
        clientId: c.id, items: [{ description: `${plan.name} · ${new Date(`${start}T12:00:00`).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}`, quantity: 1, unitPrice: plan.price }],
        subtotal: plan.price, discount, discountNote: rule && discount ? `Desconto ${discountLabel(rule)}` : '',
        total: plan.price - discount, issueDate, dueDate: addDays(issueDate, 8), status: 'pendente', paidAt: null, method: null, receiptId: null, note: '',
      };
      if (paid) {
        const paidDate = addDays(issueDate, Math.floor(rand() * 7));
        const when = paidDate > today ? today : paidDate;
        const method = methods[Math.floor(rand() * methods.length)];
        const r: Receipt = {
          id: `rec_${String(++rec).padStart(4, '0')}`, number: `RI ${when.slice(0, 4)}/${String(receipts.filter((x) => x.number.includes(when.slice(0, 4))).length + 1).padStart(4, '0')}`,
          invoiceId: id, clientId: c.id, amount: plan.price - discount, method, issuedAt: ts(when, '15:30'), issuedBy: 'stf_rui',
        };
        receipts.push(r);
        Object.assign(invoice, { status: 'pago', paidAt: r.issuedAt, method, receiptId: r.id });
      }
      invoices.push(invoice);
    }
  }
  // Aulas experimentais faturadas nos últimos dias (pendentes, ainda dentro do prazo)
  for (const c of clients.filter((x) => x.status === 'experimental')) {
    const issueDate = addDays(today, -1);
    invoices.push({
      id: `inv_${String(++inv).padStart(4, '0')}`, number: `FI ${issueDate.slice(0, 4)}/${String(invoices.filter((x) => x.number.includes(issueDate.slice(0, 4))).length + 1).padStart(4, '0')}`,
      clientId: c.id, items: [{ description: 'Aula experimental Reformer', quantity: 1, unitPrice: 15 }], total: 15, issueDate, dueDate: addDays(issueDate, 8),
      status: 'pendente', paidAt: null, method: null, receiptId: null, note: 'Desconta na primeira mensalidade.',
    });
  }
  const anull = invoices.find((i) => i.status === 'pendente' && i.issueDate < monthStart);
  if (anull) Object.assign(anull, { status: 'anulado', note: 'Anulada: plano pausado antes do início do mês.' });

  const tasks: Task[] = [
    { id: 'tsk_001', title: 'Renovar seguro de responsabilidade civil', description: 'Pedir 3 orçamentos e comparar coberturas.', status: 'em curso', priority: 'alta', assigneeId: 'stf_marta', clientId: null, dueDate: addDays(today, 5), source: 'manual', automationKey: null, createdAt: ts(addDays(today, -6)), completedAt: null },
    { id: 'tsk_002', title: 'Revisão das molas do Reformer 3', description: 'A mola vermelha faz ruído. Contactar o fornecedor.', status: 'por fazer', priority: 'normal', assigneeId: 'stf_rui', clientId: null, dueDate: addDays(today, 2), source: 'manual', automationKey: null, createdAt: ts(addDays(today, -2)), completedAt: null },
    { id: 'tsk_003', title: 'Preparar plano de aulas de dezembro', description: 'Tema do mês: respiração e mobilidade torácica.', status: 'por fazer', priority: 'normal', assigneeId: 'stf_ines', clientId: null, dueDate: addDays(today, 7), source: 'manual', automationKey: null, createdAt: ts(addDays(today, -1)), completedAt: null },
    { id: 'tsk_004', title: `Contactar ${streakers[14].name}: 3 faltas seguidas`, description: `${streakers[14].name.split(' ')[0]} faltou às últimas 3 aulas sem justificação. Liga com cuidado, sem pressão.`, status: 'por fazer', priority: 'alta', assigneeId: 'stf_rui', clientId: streakers[14].id, dueDate: addDays(today, -1), source: 'faltas', automationKey: `faltas:${streakers[14].id}`, createdAt: ts(addDays(today, -1), '19:40'), completedAt: null },
    { id: 'tsk_005', title: 'Encomendar bolas de Pilates (6)', description: '', status: 'feito', priority: 'baixa', assigneeId: 'stf_rui', clientId: null, dueDate: addDays(today, -3), source: 'manual', automationKey: null, createdAt: ts(addDays(today, -9)), completedAt: ts(addDays(today, -4)) },
    { id: 'tsk_006', title: 'Publicar horário de Natal', description: 'Avisar clientes por email (só quem deu consentimento de marketing).', status: 'por fazer', priority: 'normal', assigneeId: 'stf_marta', clientId: null, dueDate: addDays(today, 10), source: 'manual', automationKey: null, createdAt: ts(addDays(today, -3)), completedAt: null },
  ];

  const trial = clients.filter((c) => c.status === 'experimental');
  const M = (i: number, channel: string, authorId: string, daysAgo: number, time: string, body: string): ChatMessage => ({
    id: `msg_${String(i).padStart(3, '0')}`, channel, authorId, body, createdAt: ts(addDays(today, -daysAgo), time),
  });
  const messages: ChatMessage[] = [
    M(1, 'geral', 'stf_marta', 3, '09:02', 'Bom dia, equipa! Esta semana queremos fechar a lista de espera de Reformer à terça. Ideias para uma nova turma?'),
    M(2, 'geral', 'stf_ines', 3, '09:15', 'Posso dar uma às terças às 20h. Fica a seguir à do Tiago.'),
    M(3, 'geral', 'stf_rui', 3, '09:31', 'Há 4 pessoas à espera para terça à noite. Se abrirmos, ligo-lhes hoje.'),
    M(4, 'geral', 'stf_marta', 2, '18:47', 'Combinado. Lembrem-se de que o estúdio fecha no domingo por causa do soalho.'),
    M(5, 'rececao', 'stf_rui', 1, '10:12', `A ${trial[0]?.name.split(' ')[0] ?? 'nova cliente'} marcou aula experimental. Fica no Reformer de segunda às 19h.`),
    M(6, 'rececao', 'stf_marta', 1, '10:20', 'Ótimo. Não te esqueças do consentimento RGPD antes da aula.'),
    M(7, 'rececao', 'stf_rui', 0, '09:05', 'Há 3 faturas em atraso do mês passado. Envio lembrete por MB WAY?'),
    M(8, 'professores', 'stf_ines', 2, '21:10', 'Sexta dou a aula de Barre das 8h no lugar da Beatriz.'),
    M(9, 'professores', 'stf_marta', 2, '21:22', 'Obrigada, Inês! Já ficou registado na agenda como substituição.'),
    M(10, 'professores', 'stf_ines', 0, '08:40', 'Nota: há duas alunas grávidas novas no pré-natal. Vejam as notas de saúde antes da aula.'),
  ];

  const activity: Activity[] = [
    { id: 'act_001', kind: 'automacao', message: `Alerta de 3 faltas: ${streakers[14].name}.`, createdAt: ts(addDays(today, -1), '19:40') },
    { id: 'act_002', kind: 'pagamento', message: 'Recibo emitido a 4 clientes por MB WAY.', createdAt: ts(addDays(today, -1), '15:30') },
    { id: 'act_003', kind: 'agenda', message: 'Yoga Flow de domingo cancelada: manutenção do soalho.', createdAt: ts(addDays(today, -2), '18:50') },
    { id: 'act_004', kind: 'cliente', message: `${trial[0]?.name ?? 'Nova cliente'} marcou uma aula experimental.`, createdAt: ts(addDays(today, -1), '10:12') },
  ];

  // Alguns contactos já feitos, para o acompanhamento ter histórico na demo.
  const C = (i: number, client: Client | undefined, channel: ClientContact['channel'], reason: ClientContact['reason'], daysAgo: number, time: string, staffId: string, body: string, note: string, nextIn: number | null): ClientContact[] =>
    client ? [{
      id: `ctc_${String(i).padStart(3, '0')}`, clientId: client.id, channel, reason, subject: '', body: body.replace('{nome}', client.name.split(' ')[0]), note,
      nextDate: nextIn === null ? null : addDays(today, nextIn), staffId, staffName: staff.find((s) => s.id === staffId)?.name ?? '', createdAt: ts(addDays(today, -daysAgo), time),
    }] : [];
  const regulars = clients.filter((c) => c.status === 'ativo' && !streakers.includes(c));
  const contacts: ClientContact[] = [
    ...C(1, trial[0], 'whatsapp', 'experimental', 1, '18:20', 'stf_rui', 'Olá {nome}! Obrigado por teres vindo experimentar a aula. Como te sentiste?', 'Gostou muito. Vai decidir o plano até sexta.', 3),
    ...C(2, regulars[2], 'telefone', 'ausente', 9, '11:05', 'stf_marta', '', 'Esteve doente. Disse que volta esta semana; voltar a falar.', -1),
    ...C(3, regulars[0], 'presencial', 'outro', 2, '19:10', 'stf_ines', '', 'Pediu para passar para a turma de quinta às 19h.', null),
    ...C(4, regulars[1], 'email', 'pagamento', 4, '10:30', 'stf_rui', 'Olá {nome}, lembrete simpático: tens a mensalidade em aberto.', 'Pagou no dia seguinte por MB WAY.', null),
  ];

  const data: Snapshot = { goals: [], studios: [buildStudio()], staff, clients, teachers, modalities, series, exceptions, attendance, waitlist, invoices, receipts, tasks, messages, activity, contacts, expenses: buildExpenses(today), campaigns: buildCampaigns(today, clients) };
  // Tudo o que foi criado acima pertence ao estúdio do Porto.
  for (const t of TENANT_TABLES) for (const row of data[t] as Array<{ studioId?: string }>) row.studioId = DEMO_STUDIO_ID;
  addLisbon(data, now);
  addBelchior(data, now, belchior);
  return data;
}

/** Gastos do estúdio do Porto nos últimos seis meses: despesas fixas mensais e gastos pontuais (anúncios, material, seguro). */
function buildExpenses(today: string): Expense[] {
  const month0 = today.slice(0, 7);
  const monthAgo = (n: number) => { const [y, m] = month0.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 7); };
  const first = monthAgo(5);
  const at = (month: string, day: number) => `${month}-${String(day).padStart(2, '0')}`;
  let n = 0;
  const E = (category: ExpenseCategory, description: string, supplier: string, amount: number, date: string, recurring = false, note = ''): Expense[] =>
    date > today ? [] : [{ id: `exp_${String(++n).padStart(3, '0')}`, category, description, supplier, amount, date, recurring, endMonth: null, note, createdAt: `${date}T10:00:00.000Z`, createdBy: 'Marta Sousa' }];
  const ads = [[90, 0], [80, 45], [110, 0], [140, 60], [120, 50], [100, 0]];
  return [
    ...E('renda', 'Renda do espaço', 'Imobiliária Boavista', 950, at(first, 1), true, 'Contrato até 2028. Inclui condomínio.'),
    ...E('servicos', 'Eletricidade, água e internet', 'Vários', 165, at(first, 8), true),
    ...E('pessoal', 'Limpeza semanal', 'Brilho & Cia', 160, at(first, 28), true),
    ...E('contabilidade', 'Contabilista certificado', 'Contas Claras, Lda.', 120, at(first, 15), true),
    ...E('software', 'Welly · plano Estúdio', 'Welly', 59, at(first, 1), true),
    ...ads.flatMap(([meta, google], i) => {
      const m = monthAgo(5 - i);
      return [
        ...E('publicidade', 'Anúncios no Instagram e Facebook', 'Meta', meta, at(m, 12), false, i === 4 ? 'Campanha de regresso às aulas.' : ''),
        ...(google ? E('publicidade', 'Anúncios no Google', 'Google Ads', google, at(m, 18)) : []),
      ];
    }),
    ...E('contabilidade', 'Seguro de responsabilidade civil (anual)', 'Fidelidade', 310, at(monthAgo(4), 5)),
    ...E('equipamento', 'Molas novas para os reformers', 'Balanced Body', 340, at(monthAgo(2), 9)),
    ...E('equipamento', 'Bolas, faixas elásticas e tapetes', 'Decathlon', 85, at(month0, 4)),
    ...E('outros', 'Chá, flores e toalhas para a receção', 'Mercado do Bolhão', 32, at(month0, 2)),
  ];
}

/** Duas campanhas já enviadas, para o histórico da demo. */
function buildCampaigns(today: string, clients: Client[]): Campaign[] {
  const at = (days: number, time: string) => new Date(`${addDays(today, -days)}T${time}:00`).toISOString();
  const pick = (kind: Campaign['kind']) => clients.filter((c) => !c.anonymizedAt && (c.status === 'ativo' || c.status === 'experimental') && c.email && (kind === 'aviso' || c.consentMarketing)).map((c) => c.id);
  const promo = pick('marketing');
  const notice = pick('aviso');
  return [
    {
      id: 'cmp_001', kind: 'marketing', subject: 'Nova turma de Reformer ao sábado de manhã', statuses: ['ativo', 'experimental'],
      body: 'Olá {nome},\n\nA turma de Reformer de sábado encheu em duas semanas, por isso abrimos uma segunda às 11h00, com a Inês.\n\nSe quiseres experimentar, responde a este email ou fala connosco na receção. As primeiras 5 inscrições têm a primeira aula oferecida.\n\nAté já!',
      recipientIds: promo, recipients: promo.length, delivered: promo.length, failed: 0, status: 'enviada', delivery: 'email', error: '',
      createdAt: at(16, '10:05'), createdBy: 'Marta Sousa', sentAt: at(16, '10:06'),
    },
    {
      id: 'cmp_002', kind: 'aviso', subject: 'Estúdio fechado no domingo para manutenção', statuses: ['ativo', 'experimental'],
      body: 'Olá {nome},\n\nNo domingo o estúdio vai estar fechado para renovarmos o soalho da sala grande. A aula de Yoga Flow das 10h00 fica cancelada.\n\nObrigada pela compreensão!',
      recipientIds: notice, recipients: notice.length, delivered: notice.length, failed: 0, status: 'enviada', delivery: 'email', error: '',
      createdAt: at(3, '18:40'), createdBy: 'Marta Sousa', sentAt: at(3, '18:41'),
    },
  ];
}

/** Segundo estúdio (Lisboa), aberto há três semanas. Criado pelos próprios serviços, como faria a equipa. */
function addLisbon(data: Snapshot, now: Date) {
  const rand = mulberry32(20261101);
  const today = todayISO(now);
  const start = addDays(startOfWeek(today), -21);
  data.studios.push({
    ...buildStudio(), id: LISBON_STUDIO_ID, name: 'Welly Studio Lisboa', legalName: 'Welly Lisboa, Unipessoal Lda.',
    legalForm: 'Sociedade unipessoal por quotas', nif: '516000004', address: 'Rua da Esperança, 45', postalCode: '1200-656',
    city: 'Lisboa', email: 'lisboa@wellystudio.pt', phone: '+351 210 000 000', accountHolder: 'Welly Lisboa, Unipessoal Lda.',
    iban: ibanFor('PT', '003300000045678901234'), bic: 'BCOMPTPL', bankName: 'Millennium bcp',
  });
  const db = new MemoryDb(data);
  const staffById = (id: string) => publicStaff(data.staff.find((s) => s.id === id)!);
  const ctx = { user: staffById('stf_marta'), now, studioId: LISBON_STUDIO_ID };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const op = (name: string, input: unknown, c = ctx): any => runOp(db, c, name, input);

  const reformer = op('modalities.create', { name: 'Pilates Reformer', description: 'Grupos de 5 em máquina.', color: '#6980FD', durationMin: 50, capacity: 5, dropInPrice: 28, level: 'Todos os níveis' });
  const mat = op('modalities.create', { name: 'Pilates Mat', description: 'Pilates no tapete.', color: '#34d399', durationMin: 50, capacity: 10, dropInPrice: 16, level: 'Todos os níveis' });
  const stretch = op('modalities.create', { name: 'Stretch & Release', description: 'Alongamentos e libertação miofascial.', color: '#38bdf8', durationMin: 45, capacity: 8, dropInPrice: 14, level: 'Iniciação' });
  const rita = op('teachers.create', { name: 'Rita Fonseca', email: 'rita@welly.pt', phone: '+351 913 440 118', bio: 'Pilates clínico. STOTT Pilates.', color: '#6980FD', payType: 'per_session', perSessionRate: 24, fixedMonthly: 0, modalityIds: [reformer.id, mat.id], active: true });
  const hugo = op('teachers.create', { name: 'Hugo Santos', email: 'hugo@welly.pt', phone: '+351 926 318 552', bio: 'Treino funcional e mobilidade.', color: '#38bdf8', payType: 'fixed', fixedMonthly: 1200, perSessionRate: 0, modalityIds: [mat.id, stretch.id], active: true });
  const S = (m: { id: string }, t: { id: string }, weekday: number, startTime: string, room: string) =>
    op('agenda.createSeries', { modalityId: m.id, teacherId: t.id, weekday, startTime, room, startDate: start });
  const series = [
    S(reformer, rita, 1, '18:30', 'Estúdio 1'), S(mat, hugo, 2, '08:00', 'Estúdio 2'), S(reformer, rita, 3, '19:00', 'Estúdio 1'),
    S(stretch, hugo, 4, '13:00', 'Estúdio 2'), S(reformer, rita, 5, '09:00', 'Estúdio 1'), S(mat, rita, 6, '10:30', 'Estúdio 2'),
  ];

  const names = ['Leonor Teixeira Gomes', 'Carolina Mendes Pinto', 'Tiago Correia Lopes', 'Madalena Soares Rocha', 'Vasco Monteiro Dias',
    'Sara Nunes Ferreira', 'Benedita Alves Cunha', 'Diogo Ribeiro Matos', 'Constança Sousa Reis', 'Mariana Cardoso Vaz', 'Pedro Gaspar Simões', 'Clara Pires Antunes'];
  const clients = names.map((name, i) => {
    const [first, , last] = name.split(' ');
    return op('clients.create', {
      name, email: `${first}.${last}@gmail.com`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
      phone: `+351 91${Math.floor(rand() * 10)} ${String(100 + Math.floor(rand() * 900))} ${String(100 + Math.floor(rand() * 900))}`,
      plan: i < 9 ? pick(rand, ['Mensal 1x/semana', 'Mensal 2x/semana', 'Pack 10 aulas']) : 'Aula experimental',
      status: i < 9 ? 'ativo' : 'experimental', joinedAt: i < 9 ? addDays(start, Math.floor(rand() * 5)) : addDays(today, -1),
      consentData: true, consentHealth: false, consentMarketing: rand() < 0.5,
    });
  });
  clients.forEach((c, i) => {
    op('agenda.enroll', { seriesId: series[i % series.length].id, clientId: c.id });
    if (i < 6) op('agenda.enroll', { seriesId: series[(i + 2) % series.length].id, clientId: c.id });
  });

  // Presenças das últimas três semanas (registadas diretamente para não disparar automações de primeira visita).
  const scoped = scopedDb(db, LISBON_STUDIO_ID);
  let n = 0;
  for (const s of projectSessions(scoped, start, addDays(today, -1))) {
    for (const clientId of s.clientIds) {
      const r = rand();
      scoped.insert('attendance', {
        id: `att_lis_${String(++n).padStart(4, '0')}`, sessionKey: s.key, seriesId: s.seriesId, date: s.date, clientId,
        status: r < 0.9 ? 'presente' : 'falta', recordedAt: new Date(`${s.date}T${s.endTime}:00`).toISOString(), recordedBy: 'stf_sofia',
      });
    }
  }

  clients.slice(0, 9).forEach((c, i) => {
    const price = c.plan === 'Mensal 2x/semana' ? 85 : c.plan === 'Pack 10 aulas' ? 170 : 55;
    const invoice = op('billing.create', { clientId: c.id, items: [{ description: c.plan, quantity: 1, unitPrice: price }], issueDate: addDays(today, -6) });
    if (i % 3 !== 2) op('billing.markPaid', { id: invoice.id, method: pick(rand, ['MB WAY', 'Multibanco', 'Cartão']) });
  });
  op('waitlist.create', { clientId: clients[10].id, modalityId: reformer.id, weekday: 1, dayPart: 'noite', note: 'Prefere segunda depois do trabalho.' });
  op('waitlist.create', { clientId: clients[11].id, modalityId: reformer.id, weekday: 1, dayPart: 'noite' });
  const sofia = { ...ctx, user: staffById('stf_sofia') };
  op('tasks.create', { title: 'Confirmar ICS com o banco para débitos diretos', priority: 'normal', assigneeId: 'stf_marta', dueDate: addDays(today, 5) });
  op('chat.send', { channel: 'geral', body: 'Bom dia! A turma de Reformer de segunda está quase cheia. Vale a pena abrir outra?' }, sofia);
  op('chat.send', { channel: 'geral', body: 'Vamos ver a lista de espera esta semana. Obrigada, Sofia!' });
  op('expenses.create', { category: 'renda', description: 'Renda do espaço', supplier: 'Lisboa Prime Imóveis', amount: 1650, date: start, recurring: true, note: 'Primeiro ano com desconto de abertura.' });
  op('expenses.create', { category: 'servicos', description: 'Eletricidade, água e internet', supplier: 'Vários', amount: 140, date: addDays(start, 6), recurring: true });
  op('expenses.create', { category: 'publicidade', description: 'Campanha de abertura no Instagram', supplier: 'Meta', amount: 350, date: addDays(start, 1) });
  op('expenses.create', { category: 'equipamento', description: 'Dois reformers em segunda mão', supplier: 'Pilates Store PT', amount: 2400, date: addDays(start, -3), note: 'Pagos a pronto.' });

  // O registo de atividade gerado ao montar os dados não interessa: fica uma história curta e realista.
  for (const a of scoped.all('activity')) scoped.remove('activity', a.id);
  const at = (days: number, time: string) => new Date(`${addDays(today, -days)}T${time}:00`).toISOString();
  scoped.insert('activity', { id: 'act_lis_1', kind: 'pagamento', message: '6 mensalidades pagas por MB WAY e cartão.', createdAt: at(1, '18:10') });
  scoped.insert('activity', { id: 'act_lis_2', kind: 'cliente', message: `${clients[11].name} marcou uma aula experimental.`, createdAt: at(1, '11:25') });
  scoped.insert('activity', { id: 'act_lis_3', kind: 'agenda', message: 'Estúdio de Lisboa abriu com 6 turmas semanais.', createdAt: at(21, '09:00') });
}

function pick<T>(rand: () => number, arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

/** Dados do estúdio «Ana Belchior», gerados por scripts/importar-excel.py a partir da folha de pagamentos. */
export interface BelchiorData {
  anonymized: boolean;
  months: string[];
  modalities: Record<string, { name: string; color: string; capacity: number; description: string }>;
  series: Array<{ modality: string; weekday: number; time: string; clients: number[] }>;
  clients: Array<{ name: string; email: string; phone: string; plan: string; price: number; modalities: string[]; months: Array<string | null>; notes: string }>;
}

export const BELCHIOR_STUDIO_ID = 'std_belchior';

/**
 * Terceiro estúdio, simulado a partir do Excel que a Ana Belchior usava antes do Welly: as mesmas modalidades, turmas,
 * planos e o estado de cada mês (pago, em falta, suspensão, cancelamento). As colunas do Excel (abril a janeiro)
 * passam a ser os últimos dez meses até ao mês atual. O Excel não tem preços, métodos de pagamento nem presenças:
 * os preços são estimados por modalidade e não há histórico de presenças.
 */
function addBelchior(data: Snapshot, now: Date, src: BelchiorData) {
  const rand = mulberry32(20260317);
  const today = todayISO(now);
  const monthStart = (back: number) => {
    const d = new Date(`${today.slice(0, 7)}-01T12:00:00`);
    d.setMonth(d.getMonth() - back);
    return d.toISOString().slice(0, 10);
  };
  const cols = src.months.length;
  // A última coluna (janeiro) estava quase vazia quando a folha foi guardada: dezembro passa a ser o mês atual.
  const startOf = (col: number) => monthStart(cols - 2 - col);
  data.studios.push({
    ...buildStudio(), id: BELCHIOR_STUDIO_ID, name: 'Ana Belchior Pilates', legalName: 'Ana Belchior Pilates',
    legalForm: 'Empresário em nome individual', nif: '245000017', email: 'geral@anabelchior.pt', phone: '+351 220 000 000',
  });
  data.staff.push({ id: 'stf_ana', name: 'Ana Belchior', email: 'ana@anabelchior.pt', role: 'admin', title: 'Diretora e professora', color: '#6980FD', memberships: [{ studioId: BELCHIOR_STUDIO_ID, role: 'admin', title: 'Diretora e professora' }] });
  data.staff.find((s) => s.id === 'stf_marta')?.memberships.push({ studioId: BELCHIOR_STUDIO_ID, role: 'admin', title: 'Consultora' });

  const db = new MemoryDb(data);
  const ctx = { user: publicStaff(data.staff.find((s) => s.id === 'stf_ana')!), now, studioId: BELCHIOR_STUDIO_ID };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const op = (name: string, input: unknown, c = ctx): any => runOp(db, c, name, input);

  const mods: Record<string, { id: string }> = {};
  for (const [key, m] of Object.entries(src.modalities)) {
    mods[key] = op('modalities.create', { name: m.name, description: m.description, color: m.color, durationMin: key === 'particular' ? 60 : 50, capacity: m.capacity, dropInPrice: key === 'particular' ? 45 : 15, level: key === 'senior' || key === 'parto' ? 'Iniciação' : 'Todos os níveis' });
  }
  const ana = op('teachers.create', { name: 'Ana Belchior', email: 'ana@anabelchior.pt', phone: '+351 910 000 000', bio: 'Fundadora do estúdio. Pilates clínico, máquinas e aéreo.', color: '#6980FD', payType: 'fixed', fixedMonthly: 0, perSessionRate: 0, modalityIds: Object.values(mods).map((m) => m.id), active: true });

  // Clientes: estado e data de entrada a partir do último e do primeiro mês com registo.
  const clients = src.clients.map((c) => {
    const lastIdx = c.months.reduce((n, v, i) => (v ? i : n), -1);
    const last = lastIdx >= 0 ? c.months[lastIdx] : null;
    const firstIdx = c.months.findIndex((v) => v === 'pago' || v === 'falta' || v === 'suspensa' || v === 'taxa');
    const status = last === 'cancela' ? 'inativo' : last === 'suspensa' || last === 'taxa' ? 'pausado' : last === 'antes' || firstIdx < 0 ? 'experimental' : 'ativo';
    const joinedAt = firstIdx >= 0 ? addDays(startOf(firstIdx), Math.floor(rand() * 10)) : addDays(today, -Math.floor(rand() * 10));
    const created = op('clients.create', {
      name: c.name, email: c.email, phone: c.phone, plan: status === 'experimental' ? 'Aula experimental' : c.plan, status, joinedAt,
      consentData: true, consentHealth: Boolean(c.notes), consentMarketing: rand() < 0.5, healthNotes: c.notes,
    });
    return { ...c, id: created.id as string, status };
  });

  // Turmas tal como estavam no Excel; a lotação nunca fica abaixo das inscrições reais.
  const seriesStart = startOf(0);
  for (const s of src.series) {
    const m = src.modalities[s.modality];
    const enrolled = s.clients.map((i) => clients[i]).filter((c) => c.status === 'ativo' || c.status === 'pausado');
    const room = s.modality === 'maquinas' ? 'Sala Máquinas' : s.modality === 'aereo' ? 'Sala Aéreo' : 'Sala 1';
    const created = op('agenda.createSeries', { modalityId: mods[s.modality].id, teacherId: ana.id, weekday: s.weekday, startTime: s.time, room, startDate: seriesStart, capacity: Math.max(m.capacity, enrolled.length) });
    for (const c of enrolled) op('agenda.enroll', { seriesId: created.id, clientId: c.id });
  }

  // Mensalidades: uma fatura por mês com registo; paga na primeira semana do mês, ou em aberto quando o Excel diz que falta.
  // São mais de mil, por isso entram diretamente (numeradas por ordem, como a faturação faria), sem passar pelos serviços.
  const scoped = scopedDb(db, BELCHIOR_STUDIO_ID);
  const methods: PaymentMethod[] = ['MB WAY', 'MB WAY', 'Transferência', 'Numerário', 'Multibanco'];
  const rows: Array<{ inv: Invoice; paid: string | null; method: PaymentMethod }> = [];
  for (const c of clients) {
    c.months.forEach((v, col) => {
      if (v !== 'pago' && v !== 'falta' && v !== 'taxa') return;
      const issueDate = startOf(col);
      if (issueDate > today) return;
      const item = v === 'taxa' ? { description: 'Taxa de suspensão', quantity: 1, unitPrice: 15 } : { description: `Mensalidade ${c.plan}`, quantity: 1, unitPrice: c.price };
      const paidOn = addDays(issueDate, 1 + Math.floor(rand() * 7));
      rows.push({
        inv: { id: '', number: '', clientId: c.id, items: [item], subtotal: item.unitPrice, discount: 0, discountNote: '', total: item.unitPrice, issueDate, dueDate: addDays(issueDate, 8), status: 'pendente', paidAt: null, method: null, receiptId: null, note: '' },
        paid: v === 'falta' ? null : paidOn > today ? today : paidOn, method: pick(rand, methods),
      });
    });
  }
  const seq: Record<string, number> = {};
  const next = (prefix: string, date: string) => `${prefix} ${date.slice(0, 4)}/${String((seq[prefix + date.slice(0, 4)] = (seq[prefix + date.slice(0, 4)] ?? 0) + 1)).padStart(4, '0')}`;
  rows.sort((x, y) => x.inv.issueDate.localeCompare(y.inv.issueDate)).forEach((r, i) => {
    r.inv.id = `inv_bel_${String(i + 1).padStart(4, '0')}`;
    r.inv.number = next('FI', r.inv.issueDate);
  });
  rows.filter((r) => r.paid).sort((x, y) => x.paid!.localeCompare(y.paid!)).forEach((r, i) => {
    const issuedAt = new Date(`${r.paid}T18:00:00`).toISOString();
    const receipt: Receipt = { id: `rec_bel_${String(i + 1).padStart(4, '0')}`, number: next('RI', r.paid!), invoiceId: r.inv.id, clientId: r.inv.clientId, amount: r.inv.total, method: r.method, issuedAt, issuedBy: 'stf_ana' };
    scoped.insert('receipts', receipt);
    Object.assign(r.inv, { status: 'pago', paidAt: issuedAt, method: r.method, receiptId: receipt.id });
  });
  for (const r of rows) scoped.insert('invoices', r.inv);

  for (const a of scoped.all('activity')) scoped.remove('activity', a.id);
  const ago = (days: number, time: string) => new Date(`${addDays(today, -days)}T${time}:00`).toISOString();
  const active = clients.filter((c) => c.status === 'ativo').length;
  scoped.insert('activity', { id: 'act_bel_1', kind: 'cliente', message: `Clientes importados da folha de pagamentos: ${active} ativos de ${clients.length}.`, createdAt: ago(0, '09:00') });
}
