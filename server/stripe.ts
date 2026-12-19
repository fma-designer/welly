/*
 * Stripe Connect sem SDK: cada estúdio tem a sua conta (Express) e o dinheiro dos pagamentos com cartão
 * vai direto para ela. A Welly só cria a conta, o link de registo e a página de pagamento, e recebe os avisos.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const API = 'https://api.stripe.com/v1';

/** Parâmetros aninhados no formato da Stripe: { a: { b: 1 } } → a[b]=1. */
export function stripeForm(params: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => {
      if (item && typeof item === 'object') out.push(...stripeForm(item as Record<string, unknown>, `${key}[${i}]`));
      else out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(item))}`);
    });
    else if (typeof v === 'object') out.push(...stripeForm(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

export class StripeError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/** Pedido à API da Stripe com a chave secreta da plataforma. */
export async function stripe<T = Record<string, unknown>>(secretKey: string, method: 'GET' | 'POST', path: string, params: Record<string, unknown> = {}): Promise<T> {
  const body = stripeForm(params).join('&');
  const url = method === 'GET' && body ? `${API}${path}?${body}` : `${API}${path}`;
  const r = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${secretKey}`, 'content-type': 'application/x-www-form-urlencoded', 'stripe-version': '2024-06-20' },
    body: method === 'POST' ? body : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const json = await r.json().catch(() => ({})) as { error?: { message?: string } } & T;
  if (!r.ok) throw new StripeError(json.error?.message || `A Stripe respondeu ${r.status}.`, r.status);
  return json;
}

/**
 * Confirma que um aviso (webhook) veio mesmo da Stripe: HMAC-SHA256 de «t.corpo» com o segredo do webhook,
 * e com no máximo 5 minutos de diferença, para não aceitar avisos antigos repetidos.
 */
export function verifyStripeSignature(payload: string, header: string | undefined, secret: string, now = Date.now(), toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || !/^\d+$/.test(t)) return false;
  if (Math.abs(now / 1000 - Number(t)) > toleranceSec) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex'));
  return sigs.some((s) => { const got = Buffer.from(s ?? ''); return got.length === want.length && timingSafeEqual(got, want); });
}
