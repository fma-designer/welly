const eurFmt = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', useGrouping: 'always' as unknown as boolean });
const pctFmt = new Intl.NumberFormat('pt-PT', { style: 'percent', maximumFractionDigits: 0 });

export const eur = (n: number) => eurFmt.format(n);
// Inteiros com separador de milhares sempre (o pt-PT omite-o em números de 4 dígitos: «2986» → «2 986»).
const intFmt = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 0, useGrouping: 'always' as unknown as boolean });
export const int = (n: number) => intFmt.format(Math.round(n));
export const eur0 = (n: number) => `${int(n)} €`;
export const pct = (n: number) => pctFmt.format(n);

export const WEEKDAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
export const WEEKDAYS_SHORT = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
export const weekdayName = (iso: number) => WEEKDAYS[iso - 1] ?? '';

const asDate = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d);

export const dateShort = (d: string) => asDate(d).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' }).replace('.', '');
export const dateLong = (d: string) => asDate(d).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
export const dateFull = (d: string) => asDate(d).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const monthLabel = (m: string) => asDate(`${m}-15`).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
export const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });

export function relative(iso: string, now = new Date()) {
  const diff = (now.getTime() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'agora mesmo';
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`;
  const days = Math.floor(diff / 86400);
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;
  return dateShort(iso);
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).filter((_, i, a) => i === 0 || i === a.length - 1).map((p) => p[0]).join('').toUpperCase();

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
