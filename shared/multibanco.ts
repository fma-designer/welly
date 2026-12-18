// Referências Multibanco geradas localmente pelo algoritmo «offline» da ifthenpay
// (https://ifthenpay.com/docs/en/guides/multibanco/). Precisa de um contrato com a ifthenpay, que dá a
// entidade (5 dígitos) e a subentidade (3 dígitos). O pagamento chega à conta do estúdio e é conciliado
// pela referência: com o aviso da ifthenpay ligado (WELLY_IFTHENPAY_KEY), a fatura fica paga sozinha; senão a equipa marca-a à mão.

const WEIGHTS = [51, 73, 17, 89, 38, 62, 45, 53, 15, 50, 5, 49, 34, 81, 76, 27, 90, 9, 30, 3];

export const isMbEntity = (s: string) => /^\d{5}$/.test(s);
export const isMbSubEntity = (s: string) => /^\d{3}$/.test(s);

/**
 * Referência de 9 dígitos (SSS DDDD CC) para uma entidade, subentidade, identificador do pedido e valor.
 * O identificador usa os 4 dígitos mais à direita; o valor vai em cêntimos com 8 dígitos.
 */
export function mbReference(entity: string, subEntity: string, orderId: string, amount: number): string {
  if (!isMbEntity(entity) || !isMbSubEntity(subEntity)) throw new Error('Entidade ou subentidade Multibanco inválida.');
  const id = orderId.replace(/\D/g, '').slice(-4).padStart(4, '0');
  const cents = String(Math.round(amount * 100)).padStart(8, '0');
  if (cents.length > 8) throw new Error('Valor demasiado alto para uma referência Multibanco.');
  const digits = `${entity}${subEntity}${id}${cents}`;
  const sum = [...digits].reduce((n, d, i) => n + Number(d) * WEIGHTS[i], 0);
  const check = String(98 - (sum % 97)).padStart(2, '0');
  return `${subEntity}${id}${check}`;
}

/** «999 123 490» */
export const formatMbReference = (ref: string) => ref.replace(/(\d{3})(?=\d)/g, '$1 ');
