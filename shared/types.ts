// Tipos de domínio partilhados entre o servidor (SQLite) e o Modo Demo (localStorage).

export type Role = 'admin' | 'member';

/** Acesso de uma pessoa a um estúdio, com o papel e a função nesse estúdio. */
export interface Membership {
  studioId: string;
  role: Role;
  title: string;
}

export interface Staff {
  id: string;
  name: string;
  email: string;
  /**
   * Papel e função no estúdio ativo. Guardados como perfil por omissão; em cada pedido são substituídos
   * pelos do acesso ao estúdio ativo (ver `asMember`), por isso as permissões dependem sempre do estúdio.
   */
  role: Role;
  title: string;
  color: string;
  memberships: Membership[];
  /** Palavra-passe temporária (criada ou reposta por um admin): tem de ser mudada na próxima entrada. */
  mustChangePassword?: boolean;
  passwordHash?: string | null;
}

export type PublicStaff = Omit<Staff, 'passwordHash'>;

export type VatRegime = 'normal' | 'isento_art53' | 'isento_art9';
export type AccountingProvider = 'nenhum' | 'moloni' | 'invoicexpress' | 'toconline' | 'outro';
export type PaymentProvider = 'nenhum' | 'gocardless' | 'stripe' | 'easypay' | 'ifthenpay' | 'outro';

/** Ficha do estúdio: dados da empresa usados na faturação, cobranças SEPA e ligação à contabilidade. */
export interface Studio {
  id: string;
  name: string;
  legalName: string;
  legalForm: string;
  nif: string;
  cae: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  postalCode: string;
  city: string;
  country: string;
  vatRegime: VatRegime;
  defaultVatRate: number;
  vatExemptionCode: string;
  accountHolder: string;
  iban: string;
  bic: string;
  bankName: string;
  sepaCreditorId: string;
  accountingProvider: AccountingProvider;
  accountingCompanyId: string;
  accountingDocumentSeries: string;
  paymentProvider: PaymentProvider;
  /** Multibanco (ifthenpay): entidade de 5 dígitos e subentidade de 3, para gerar referências nas faturas. */
  mbEntity?: string;
  mbSubEntity?: string;
  /** Número de telemóvel para onde os clientes enviam pagamentos MB WAY. */
  mbwayPhone?: string;
  /** Dias para gastar um pack de aulas, a contar da fatura. 0 ou vazio = sem validade. */
  packValidityDays?: number;
  /** Preço de cada mensalidade (nome do plano → euros), para faturar o mês todo de uma vez. */
  planPrices?: Record<string, number>;
  /** Lembretes automáticos por email: aula do dia seguinte e pagamentos em atraso. */
  remindClasses?: boolean;
  remindPayments?: boolean;
  /** Email de parabéns no dia de anos, e a oferta que leva (só para quem aceitou comunicações). */
  remindBirthdays?: boolean;
  birthdayGift?: string;
  /** Relatório mensal por email aos administradores, e o último mês enviado (para não repetir). */
  monthlyReport?: boolean;
  /** Plano de subscrição (essencial, estudio ou multi). Vazio = multi (estúdios anteriores aos planos). */
  subscription?: string | null;
  /** Chave MB WAY da conta ifthenpay do estúdio. Segredo: nunca sai do servidor (a app só sabe se existe). */
  ifthenpayMbwayKey?: string | null;
  /** Chave anti-phishing dos avisos de pagamento da ifthenpay deste estúdio. Segredo. */
  ifthenpayAntiPhishingKey?: string | null;
  /** Conta Stripe Connect (Express) do estúdio, para pagamentos com cartão. O dinheiro vai para esta conta. */
  stripeAccountId?: string | null;
  /** A Stripe já deixa esta conta receber pagamentos (registo terminado e verificado). */
  stripeChargesEnabled?: boolean;
  lastReportMonth?: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export type ClientStatus = 'ativo' | 'experimental' | 'pausado' | 'inativo';

export interface Client {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  name: string;
  email: string;
  phone: string;
  birthDate: string | null;
  nif: string;
  address: string;
  plan: string;
  status: ClientStatus;
  joinedAt: string;
  notes: string;
  /** Notas de saúde: só visíveis e editáveis por administradores. */
  healthNotes: string;
  emergencyContact: string;
  consentData: boolean;
  consentHealth: boolean;
  consentMarketing: boolean;
  consentAt: string | null;
  anonymizedAt: string | null;
  tags: string[];
  /** Desconto na mensalidade: percentagem, valor fixo em euros ou preço especial. `null` = sem desconto. */
  discountType: DiscountType | null;
  discountValue: number;
  /** Motivo do desconto (ex.: Família, Estudante). Aparece na fatura. */
  discountReason: string;
  /** Último dia em que o desconto se aplica. `null` = sem fim. */
  discountUntil: string | null;
  /** Último dia no estúdio (a cliente avisou que vai sair). Depois disso deixa de ocupar lugar nas turmas. */
  leavingOn: string | null;
  /** Motivo da saída (ex.: muda de cidade). */
  leavingReason: string;
  /** Segredo do link pessoal de marcações (/marcar/<token>). `null` = sem link. */
  bookingToken?: string | null;
}

/** Percentagem, valor fixo a abater, ou preço especial (a mensalidade passa a custar esse valor). */
export type DiscountType = 'percent' | 'amount' | 'price';

/** Cliente tal como é devolvido ao frontend (as notas de saúde podem estar ocultas). */
export interface ClientView extends Omit<Client, 'healthNotes'> {
  healthNotes: string | null;
  healthLocked: boolean;
  lastVisit: string | null;
  visits: number;
  absenceStreak: number;
  /** Saldo do pack de aulas mais recente, se o cliente comprou algum. */
  pack: PackBalance | null;
}

/** Saldo do pack de aulas mais recente de um cliente. */
export interface PackBalance {
  /** Aulas compradas no pack. */
  size: number;
  /** Aulas gastas desde a compra: presenças e faltas sem aviso (as justificadas não gastam). */
  used: number;
  left: number;
  /** Data da fatura do pack: a contagem começa neste dia. */
  since: string;
  invoiceNumber: string;
  paid: boolean;
  /** Último dia em que as aulas do pack podem ser usadas. `null` = sem validade. */
  expiresOn: string | null;
}

export type PayType = 'fixed' | 'per_session';

export interface Teacher {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  name: string;
  email: string;
  phone: string;
  bio: string;
  color: string;
  payType: PayType;
  fixedMonthly: number;
  perSessionRate: number;
  modalityIds: string[];
  active: boolean;
  /** Segredo do endereço do calendário do professor (para subscrever as aulas no telemóvel). */
  calendarToken?: string | null;
}

export interface Modality {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  name: string;
  description: string;
  color: string;
  durationMin: number;
  capacity: number;
  dropInPrice: number;
  level: 'Todos os níveis' | 'Iniciação' | 'Intermédio' | 'Avançado';
  /** Pessoas à espera sem lugar nas turmas atuais a partir das quais o Welly sugere abrir turma. Por omissão 3. */
  waitlistMin?: number;
}

/** Série semanal recorrente. As sessões concretas são projetadas em leitura. */
export interface Series {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  modalityId: string;
  teacherId: string;
  weekday: number; // 1 = segunda … 7 = domingo (ISO)
  startTime: string; // HH:MM
  durationMin: number;
  capacity: number;
  room: string;
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
  clientIds: string[]; // inscrições fixas
  /** Inscrições que só começam numa data futura (ex.: num lugar que vai ficar livre). Cliente → primeiro dia. */
  clientStarts?: Record<string, string>;
  active: boolean;
}

/** Exceção a uma ocorrência projetada (cancelamento, substituição de professor). */
export interface SessionException {
  id: string; // `${seriesId}@${date}`
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  seriesId: string;
  date: string;
  cancelled: boolean;
  teacherId: string | null;
  note: string;
}

export interface Session {
  key: string; // `${seriesId}@${date}`
  seriesId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMin: number;
  modalityId: string;
  teacherId: string;
  originalTeacherId: string;
  room: string;
  capacity: number;
  cancelled: boolean;
  note: string;
  clientIds: string[];
}

export type AttendanceStatus = 'presente' | 'falta' | 'justificada';

export interface Attendance {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  sessionKey: string;
  seriesId: string;
  date: string;
  clientId: string;
  status: AttendanceStatus;
  recordedAt: string;
  recordedBy: string;
}

/**
 * Marcação feita pelo próprio cliente (ou pela equipa) para uma aula concreta:
 * `extra` ocupa um lugar livre numa aula que não é a sua; `ausencia` avisa que não vem à sua aula e liberta o lugar.
 */
export interface Booking {
  id: string;
  studioId?: string;
  sessionKey: string;
  seriesId: string;
  date: string;
  clientId: string;
  kind: 'extra' | 'ausencia';
  createdAt: string;
  /** `cliente` quando foi pelo link de marcações; senão o id de quem registou. */
  createdBy: string;
}

/** Lembrete automático já enviado (evita repetir o mesmo aviso). */
/** Pedido de pagamento MB WAY feito pelo cliente no link de marcações. */
export interface MbwayRequest {
  id: string;
  studioId?: string;
  invoiceId: string;
  clientId: string;
  /** Identificador devolvido pela ifthenpay (ou pela demonstração). */
  requestId: string;
  /** Telemóvel com os últimos 3 dígitos visíveis (nunca o número inteiro). */
  phone: string;
  amount: number;
  status: 'pendente' | 'pago' | 'recusado' | 'expirado';
  createdAt: string;
  paidAt: string | null;
}

export interface Reminder {
  id: string;
  studioId?: string;
  kind: 'aula' | 'pagamento' | 'aniversario';
  /** Aula (chave da sessão), fatura ou ano (aniversário) a que o lembrete se refere. */
  ref: string;
  clientId: string;
  to: string;
  sentAt: string;
}

export type WaitlistStatus = 'à espera' | 'contactado' | 'inscrito' | 'desistiu';
export type DayPart = 'manhã' | 'almoço' | 'tarde' | 'noite';

export interface WaitlistEntry {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  clientId: string;
  modalityId: string;
  weekday: number | null;
  dayPart: DayPart | null;
  status: WaitlistStatus;
  note: string;
  createdAt: string;
}

export type InvoiceStatus = 'pendente' | 'pago' | 'anulado';
export type PaymentMethod = 'MB WAY' | 'Multibanco' | 'Numerário' | 'Transferência' | 'Cartão';

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Invoice {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  number: string;
  clientId: string;
  items: InvoiceItem[];
  total: number;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  paidAt: string | null;
  method: PaymentMethod | null;
  receiptId: string | null;
  note: string;
  /** Soma das linhas antes do desconto (faturas antigas não têm: é igual ao total). */
  subtotal?: number;
  /** Desconto em euros já abatido ao total. */
  discount?: number;
  discountNote?: string;
}

export interface Receipt {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  number: string;
  invoiceId: string;
  clientId: string;
  amount: number;
  method: PaymentMethod;
  issuedAt: string;
  issuedBy: string;
}

export type TaskStatus = 'por fazer' | 'em curso' | 'feito';
export type TaskPriority = 'baixa' | 'normal' | 'alta';

export interface Task {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  clientId: string | null;
  dueDate: string | null;
  source: 'manual' | 'follow-up' | 'faltas';
  automationKey: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface ChatMessage {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  channel: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface Activity {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  kind: 'presenca' | 'automacao' | 'pagamento' | 'cliente' | 'agenda' | 'tarefa';
  message: string;
  createdAt: string;
}

export type ContactChannel = 'whatsapp' | 'sms' | 'email' | 'telefone' | 'presencial';
/** Motivos para acompanhar um cliente. `agendado` é um acompanhamento marcado num contacto anterior. */
export type FollowUpReason = 'experimental' | 'faltas' | 'ausente' | 'pagamento' | 'aniversario' | 'agendado' | 'pack';

/** Um contacto feito a um cliente (mensagem enviada, chamada ou conversa ao balcão). */
export interface ClientContact {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  clientId: string;
  channel: ContactChannel;
  reason: FollowUpReason | 'outro';
  subject: string;
  body: string;
  /** Nota interna da equipa (resultado da conversa). */
  note: string;
  /** Próximo acompanhamento marcado para este cliente. */
  nextDate: string | null;
  staffId: string;
  staffName: string;
  createdAt: string;
}

/** Metas de um mês para um estúdio. Sem registo, o Welly sugere metas a partir dos meses anteriores. */
export interface MonthlyGoal {
  id: string; // `${studioId}@${YYYY-MM}`
  studioId?: string;
  month: string;
  revenue: number;
  newClients: number;
  /** 0 a 1 */
  occupancy: number;
  updatedAt: string;
  updatedBy: string;
}

/** Categorias de despesa. A remuneração dos professores não é uma despesa registada: é calculada pela agenda. */
export type ExpenseCategory = 'renda' | 'publicidade' | 'pessoal' | 'servicos' | 'equipamento' | 'software' | 'contabilidade' | 'outros';

/** Um gasto do estúdio. Se `recurring`, repete-se todos os meses a partir do mês de `date` até `endMonth` (inclusive). */
export interface Expense {
  id: string;
  /** Estúdio dono do registo (preenchido pela camada de dados). */
  studioId?: string;
  category: ExpenseCategory;
  description: string;
  supplier: string;
  /** Valor pago, com IVA. */
  amount: number;
  /** Data do gasto (ou da primeira ocorrência, se for mensal). */
  date: string;
  recurring: boolean;
  /** Último mês (YYYY-MM) em que uma despesa mensal conta. `null` enquanto estiver ativa. */
  endMonth: string | null;
  note: string;
  createdAt: string;
  createdBy: string;
}

export type CampaignKind = 'marketing' | 'aviso';
export type CampaignStatus = 'a enviar' | 'enviada' | 'preparada' | 'falhou';

/** Campanha de email para vários clientes de uma vez. */
export interface Campaign {
  id: string;
  studioId?: string;
  /** `marketing` só vai para quem deu consentimento; `aviso` é informação de serviço (horários, fecho). */
  kind: CampaignKind;
  subject: string;
  body: string;
  /** Estados de cliente incluídos (ativo, experimental, …). */
  statuses: ClientStatus[];
  recipientIds: string[];
  recipients: number;
  delivered: number;
  failed: number;
  status: CampaignStatus;
  /** `email`: enviada pelo servidor (SMTP). `manual`: preparada para enviar pelo email do estúdio. */
  delivery: 'email' | 'manual';
  error: string;
  createdAt: string;
  createdBy: string;
  sentAt: string | null;
}

export interface Tables {
  campaigns: Campaign;
  goals: MonthlyGoal;
  expenses: Expense;
  studios: Studio;
  staff: Staff;
  clients: Client;
  teachers: Teacher;
  modalities: Modality;
  series: Series;
  exceptions: SessionException;
  attendance: Attendance;
  waitlist: WaitlistEntry;
  invoices: Invoice;
  receipts: Receipt;
  tasks: Task;
  messages: ChatMessage;
  activity: Activity;
  contacts: ClientContact;
  bookings: Booking;
  reminders: Reminder;
  mbway: MbwayRequest;
}

export type TableName = keyof Tables;

export interface Ctx {
  user: PublicStaff;
  now: Date;
  /** Estúdio ativo: todas as leituras e escritas ficam limitadas a ele. */
  studioId: string;
  /** Só no servidor: gera o hash de uma palavra-passe (o Modo Demo não tem palavras-passe). */
  hashPassword?: (plain: string) => string;
  /** Só no servidor: termina as sessões abertas de uma pessoa. */
  revokeSessions?: (staffId: string) => void;
  /** Só no servidor com SMTP configurado: põe emails em fila; o servidor atualiza a campanha quando acabar. */
  queueEmails?: (campaignId: string, messages: OutgoingEmail[]) => void;
  /** Só no servidor com SMTP configurado: envia emails avulsos (lembretes automáticos). */
  sendEmails?: (messages: OutgoingEmail[]) => void;
  /** Endereço público da app (ex.: https://app.estudio.pt), para pôr o link de marcações nos lembretes. */
  publicUrl?: string;
  /** O que o servidor tem ligado para pagamentos (a Stripe da plataforma, a comissão e a chave MB WAY antiga). */
  payments?: { stripe: boolean; feePercent: number; legacyMbway?: boolean };
  /** Modo Demo: os pagamentos são simulados neste browser. */
  demo?: boolean;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  /** Versão HTML opcional (o texto simples vai sempre junto). */
  html?: string;
  replyTo?: string;
  fromName?: string;
}
