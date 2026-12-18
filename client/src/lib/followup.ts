// Acompanhamento de clientes: modelos de mensagem e ligações diretas para WhatsApp, SMS, email e chamada.
// A mensagem é enviada pelo dispositivo de quem está ao balcão (app do WhatsApp, Mensagens ou email);
// o Welly prepara o texto e regista o contacto no histórico do cliente.

import type { ContactChannel, FollowUpReason } from '@shared/types';

export const CHANNELS: Array<{ value: ContactChannel; label: string; action: string }> = [
  { value: 'whatsapp', label: 'WhatsApp', action: 'Abrir WhatsApp' },
  { value: 'sms', label: 'SMS', action: 'Abrir SMS' },
  { value: 'email', label: 'Email', action: 'Abrir email' },
  { value: 'telefone', label: 'Chamada', action: 'Ligar e registar' },
  { value: 'presencial', label: 'No estúdio', action: 'Registar contacto' },
];
export const CHANNEL_NAME: Record<ContactChannel, string> = {
  whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email', telefone: 'Chamada', presencial: 'No estúdio',
};
/** Canais que levam uma mensagem escrita. */
export const WRITES: ReadonlySet<ContactChannel> = new Set(['whatsapp', 'sms', 'email']);

export const REASON_LABEL: Record<FollowUpReason | 'outro', string> = {
  agendado: 'Acompanhamento marcado',
  pagamento: 'Pagamento em atraso',
  faltas: 'Faltas seguidas',
  experimental: 'Aula experimental',
  ausente: 'Deixou de vir',
  aniversario: 'Aniversário',
  pack: 'Pack a acabar',
  outro: 'Outro assunto',
};

export interface Template {
  key: FollowUpReason | 'outro';
  label: string;
  subject: string;
  body: string;
}

/** Modelos em português de Portugal, tratamento por "tu". {nome}, {estudio} e {detalhe} são substituídos. */
export const TEMPLATES: Template[] = [
  {
    key: 'experimental', label: 'Depois da aula experimental', subject: 'Como correu a tua primeira aula?',
    body: 'Olá {nome}! Obrigado por teres vindo experimentar uma aula no {estudio}. Como te sentiste? Se quiseres continuar, guardo-te lugar numa turma fixa esta semana.',
  },
  {
    key: 'faltas', label: 'Faltas seguidas', subject: 'Sentimos a tua falta',
    body: 'Olá {nome}, sentimos a tua falta nas últimas aulas no {estudio}. Está tudo bem? Se o horário deixou de dar jeito, diz-me e encontramos uma turma melhor para ti.',
  },
  {
    key: 'ausente', label: 'Deixou de vir', subject: 'Há algum tempo que não te vemos',
    body: 'Olá {nome}! Há algum tempo que não te vemos no {estudio}. Queres que te reserve lugar numa aula esta semana?',
  },
  {
    key: 'pagamento', label: 'Lembrete de pagamento', subject: 'Lembrete de pagamento',
    body: 'Olá {nome}, um lembrete simpático: tens um pagamento em aberto no {estudio} ({detalhe}). Podes pagar por MB WAY, Multibanco ou ao balcão. Obrigado!',
  },
  {
    key: 'pack', label: 'Renovar pack', subject: 'O teu pack está a acabar',
    body: 'Olá {nome}! O teu pack de aulas no {estudio} está a acabar ({detalhe}). Queres que prepare já o próximo, para não perderes o lugar na turma?',
  },
  {
    key: 'aniversario', label: 'Parabéns', subject: 'Parabéns!',
    body: 'Parabéns, {nome}! Toda a equipa do {estudio} te deseja um dia muito feliz.',
  },
  {
    key: 'agendado', label: 'Voltar a falar', subject: 'Como estás?',
    body: 'Olá {nome}! Como combinámos, estou a voltar a falar contigo. Como estás? Queres marcar a próxima aula no {estudio}?',
  },
  { key: 'outro', label: 'Mensagem livre', subject: '', body: 'Olá {nome}, ' },
];

export function fillTemplate(text: string, vars: { nome: string; estudio: string; detalhe?: string }) {
  return text
    .replace(/\{nome\}/g, vars.nome)
    .replace(/\{estudio\}/g, vars.estudio)
    .replace(/\{detalhe\}/g, vars.detalhe || 'valor em aberto');
}

/** Número em formato internacional sem «+» (o WhatsApp exige-o). Números portugueses de 9 dígitos ganham o 351. */
export function intlPhone(phone: string): string {
  let d = phone.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d.slice(1);
  if (d.startsWith('00')) return d.slice(2);
  d = d.replace(/\D/g, '');
  return d.length === 9 ? `351${d}` : d;
}

/** Ligação que abre a app certa com a mensagem já escrita. Devolve null se faltar o contacto. */
export function contactLink(channel: ContactChannel, to: { email: string; phone: string }, msg: { subject: string; body: string }): string | null {
  const body = encodeURIComponent(msg.body);
  switch (channel) {
    case 'whatsapp': return to.phone ? `https://wa.me/${intlPhone(to.phone)}?text=${body}` : null;
    case 'sms': return to.phone ? `sms:+${intlPhone(to.phone)}?&body=${body}` : null;
    case 'email': return to.email ? `mailto:${to.email}?subject=${encodeURIComponent(msg.subject)}&body=${body}` : null;
    case 'telefone': return to.phone ? `tel:+${intlPhone(to.phone)}` : null;
    default: return null;
  }
}

/** Abre a ligação de forma síncrona (dentro do clique), para o browser não a bloquear como janela não pedida. */
export function openLink(href: string) {
  const a = document.createElement('a');
  a.href = href;
  if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  document.body.appendChild(a);
  a.click();
  a.remove();
}
