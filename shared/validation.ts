// Validações de dados fiscais e bancários (Portugal / SEPA). Funções puras, usadas no servidor e no browser.

const compact = (s: string) => s.replace(/\s+/g, '').toUpperCase();

/** Converte letras em números (A=10 … Z=35) e calcula o resto mod 97 sem perder precisão. */
function mod97(value: string): number {
  let r = 0;
  for (const ch of value) {
    const n = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of n) r = (r * 10 + Number(d)) % 97;
  }
  return r;
}

/** NIF/NIPC português: 9 dígitos com dígito de controlo mod 11. */
export function isValidNif(nif: string): boolean {
  const s = nif.replace(/\D/g, '');
  if (!/^[1235689]\d{8}$/.test(s) && !/^(45|70|71|72|74|75|77|79|90|91|98|99)\d{7}$/.test(s)) return false;
  const sum = [...s.slice(0, 8)].reduce((n, d, i) => n + Number(d) * (9 - i), 0);
  const check = 11 - (sum % 11);
  return (check >= 10 ? 0 : check) === Number(s[8]);
}

const IBAN_LENGTH: Record<string, number> = { PT: 25, ES: 24, FR: 27, DE: 22, IT: 27, NL: 18, BE: 16, LU: 20, IE: 22, AT: 20 };

/** IBAN: comprimento do país (quando conhecido) e dígitos de controlo ISO 13616 (mod 97 = 1). */
export function isValidIban(iban: string): boolean {
  const s = compact(iban);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const len = IBAN_LENGTH[s.slice(0, 2)];
  if (len && s.length !== len) return false;
  return mod97(s.slice(4) + s.slice(0, 4)) === 1;
}

export const formatIban = (iban: string) => compact(iban).replace(/(.{4})(?=.)/g, '$1 ');

/** BIC/SWIFT: 8 ou 11 caracteres. */
export const isValidBic = (bic: string) => /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(compact(bic));

/**
 * Identificador de Credor SEPA (ICS / Creditor Identifier), necessário para cobrar por débito direto.
 * Formato: país + 2 dígitos de controlo + código de negócio (3) + identificador nacional.
 * Em Portugal o identificador nacional tem 6 dígitos (ex.: PTxxZZZ123456).
 * O código de negócio não entra no cálculo dos dígitos de controlo.
 */
export function isValidCreditorId(id: string): boolean {
  const s = compact(id);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z0-9]{1,28}$/.test(s)) return false;
  if (s.startsWith('PT') && !/^PT\d{2}[A-Z0-9]{3}\d{6}$/.test(s)) return false;
  return mod97(s.slice(7) + s.slice(0, 2) + s.slice(2, 4)) === 1;
}

export const isValidPostalCodePT = (cp: string) => /^\d{4}-\d{3}$/.test(cp.trim());
export const isValidCae = (cae: string) => /^\d{5}$/.test(cae.trim());

/** Gera dígitos de controlo (útil para dados de demonstração). */
export function ibanFor(country: string, bban: string): string {
  const check = 98 - mod97(bban + country + '00');
  return `${country}${String(check).padStart(2, '0')}${bban}`;
}
export function creditorIdFor(country: string, nationalId: string, business = 'ZZZ'): string {
  const check = 98 - mod97(nationalId + country + '00');
  return `${country}${String(check).padStart(2, '0')}${business}${nationalId}`;
}
