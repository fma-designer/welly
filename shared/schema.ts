import type { TableName } from './types';

export type ColType = 'text' | 'int' | 'real' | 'bool' | 'json';

/** Colunas de cada tabela. Usado pelo SQLite (CREATE TABLE + conversão) e documenta o modelo. */
export const schema: Record<TableName, Record<string, ColType>> = {
  studios: {
    id: 'text', name: 'text', legalName: 'text', legalForm: 'text', nif: 'text', cae: 'text', email: 'text', phone: 'text',
    website: 'text', address: 'text', postalCode: 'text', city: 'text', country: 'text', vatRegime: 'text',
    defaultVatRate: 'real', vatExemptionCode: 'text', accountHolder: 'text', iban: 'text', bic: 'text', bankName: 'text',
    sepaCreditorId: 'text', accountingProvider: 'text', accountingCompanyId: 'text', accountingDocumentSeries: 'text',
    paymentProvider: 'text', mbEntity: 'text', mbSubEntity: 'text', mbwayPhone: 'text', packValidityDays: 'int', planPrices: 'json', remindClasses: 'bool', remindPayments: 'bool', remindBirthdays: 'bool', birthdayGift: 'text', monthlyReport: 'bool', subscription: 'text', ifthenpayMbwayKey: 'text', ifthenpayAntiPhishingKey: 'text', stripeAccountId: 'text', stripeChargesEnabled: 'bool', lastReportMonth: 'text', updatedAt: 'text', updatedBy: 'text',
  },
  staff: { id: 'text', name: 'text', email: 'text', role: 'text', title: 'text', color: 'text', memberships: 'json', mustChangePassword: 'bool', passwordHash: 'text' },
  clients: {
    id: 'text', studioId: 'text', name: 'text', email: 'text', phone: 'text', birthDate: 'text', nif: 'text', address: 'text',
    plan: 'text', status: 'text', joinedAt: 'text', notes: 'text', healthNotes: 'text', emergencyContact: 'text',
    consentData: 'bool', consentHealth: 'bool', consentMarketing: 'bool', consentAt: 'text', anonymizedAt: 'text',
    tags: 'json', discountType: 'text', discountValue: 'real', discountReason: 'text', discountUntil: 'text', leavingOn: 'text', leavingReason: 'text', bookingToken: 'text',
  },
  teachers: {
    id: 'text', studioId: 'text', name: 'text', email: 'text', phone: 'text', bio: 'text', color: 'text', payType: 'text',
    fixedMonthly: 'real', perSessionRate: 'real', modalityIds: 'json', active: 'bool', calendarToken: 'text',
  },
  modalities: {
    id: 'text', studioId: 'text', name: 'text', description: 'text', color: 'text', durationMin: 'int', capacity: 'int',
    dropInPrice: 'real', level: 'text', waitlistMin: 'int',
  },
  series: {
    id: 'text', studioId: 'text', modalityId: 'text', teacherId: 'text', weekday: 'int', startTime: 'text', durationMin: 'int',
    capacity: 'int', room: 'text', startDate: 'text', endDate: 'text', clientIds: 'json', clientStarts: 'json', active: 'bool',
  },
  exceptions: { id: 'text', studioId: 'text', seriesId: 'text', date: 'text', cancelled: 'bool', teacherId: 'text', note: 'text' },
  attendance: {
    id: 'text', studioId: 'text', sessionKey: 'text', seriesId: 'text', date: 'text', clientId: 'text', status: 'text',
    recordedAt: 'text', recordedBy: 'text',
  },
  waitlist: {
    id: 'text', studioId: 'text', clientId: 'text', modalityId: 'text', weekday: 'int', dayPart: 'text', status: 'text',
    note: 'text', createdAt: 'text',
  },
  invoices: {
    id: 'text', studioId: 'text', number: 'text', clientId: 'text', items: 'json', total: 'real', issueDate: 'text', dueDate: 'text',
    status: 'text', paidAt: 'text', method: 'text', receiptId: 'text', note: 'text', subtotal: 'real', discount: 'real', discountNote: 'text',
  },
  receipts: {
    id: 'text', studioId: 'text', number: 'text', invoiceId: 'text', clientId: 'text', amount: 'real', method: 'text',
    issuedAt: 'text', issuedBy: 'text',
  },
  tasks: {
    id: 'text', studioId: 'text', title: 'text', description: 'text', status: 'text', priority: 'text', assigneeId: 'text',
    clientId: 'text', dueDate: 'text', source: 'text', automationKey: 'text', createdAt: 'text', completedAt: 'text',
  },
  messages: { id: 'text', studioId: 'text', channel: 'text', authorId: 'text', body: 'text', createdAt: 'text' },
  goals: { id: 'text', studioId: 'text', month: 'text', revenue: 'real', newClients: 'int', occupancy: 'real', updatedAt: 'text', updatedBy: 'text' },
  activity: { id: 'text', studioId: 'text', kind: 'text', message: 'text', createdAt: 'text' },
  campaigns: {
    id: 'text', studioId: 'text', kind: 'text', subject: 'text', body: 'text', statuses: 'json', recipientIds: 'json', recipients: 'int',
    delivered: 'int', failed: 'int', status: 'text', delivery: 'text', error: 'text', createdAt: 'text', createdBy: 'text', sentAt: 'text',
  },
  expenses: {
    id: 'text', studioId: 'text', category: 'text', description: 'text', supplier: 'text', amount: 'real', date: 'text',
    recurring: 'bool', endMonth: 'text', note: 'text', createdAt: 'text', createdBy: 'text',
  },
  contacts: {
    id: 'text', studioId: 'text', clientId: 'text', channel: 'text', reason: 'text', subject: 'text', body: 'text', note: 'text',
    nextDate: 'text', staffId: 'text', staffName: 'text', createdAt: 'text',
  },
  reminders: { id: 'text', studioId: 'text', kind: 'text', ref: 'text', clientId: 'text', to: 'text', sentAt: 'text' },
  mbway: { id: 'text', studioId: 'text', invoiceId: 'text', clientId: 'text', requestId: 'text', phone: 'text', amount: 'real', status: 'text', createdAt: 'text', paidAt: 'text' },
  bookings: { id: 'text', studioId: 'text', sessionKey: 'text', seriesId: 'text', date: 'text', clientId: 'text', kind: 'text', createdAt: 'text', createdBy: 'text' },
};

export const tableNames = Object.keys(schema) as TableName[];
