import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { hashPassword, openDatabase, verifyPassword } from './database';
import { emailQueue, emailSender, mailEnabled } from './mail';
import { ApiError, cardPaid, cardPrepare, platformFeeCents, stripeAccountSaved, stripeAccountUpdated, studioSecrets, studioHas, clientCalendar, ifthenpayPaid, teacherCalendar, mbwayClosed, mbwayOwn, mbwayPaid, mbwayPrepare, mbwayRecord, passwordProblem, portal, publicStaff, READ_OPS, resolveStudioId, runOp, services, type OpName } from '../shared/services';
import type { Ctx, PublicStaff, Staff } from '../shared/types';
import { stripe, StripeError, verifyStripeSignature } from './stripe';

const PORT = Number(process.env.PORT ?? 3001);
const db = openDatabase();
const queueEmails = emailQueue(db);
const sendEmails = emailSender();
/** Endereço público da app, para o link de marcações nos lembretes (ex.: https://app.estudio.pt). */
const publicUrl = process.env.WELLY_PUBLIC_URL || undefined;
/**
 * Chaves ifthenpay antigas, de uma só conta para o servidor todo. Agora cada estúdio guarda as suas na ficha
 * (Pagamentos); estas só servem a estúdios que ainda não têm chave própria.
 */
const ifthenpayKey = process.env.WELLY_IFTHENPAY_KEY || '';
const mbwayKey = process.env.WELLY_MBWAY_KEY || '';
/** Stripe Connect: chave secreta da plataforma Welly, segredo do webhook e comissão da Welly (%, 0 = nenhuma). */
const stripeKey = process.env.WELLY_STRIPE_SECRET_KEY || '';
const stripeWebhookSecret = process.env.WELLY_STRIPE_WEBHOOK_SECRET || '';
const stripeFeePercent = Math.max(0, Math.min(20, Number(process.env.WELLY_STRIPE_FEE_PERCENT || 0) || 0));
const paymentsCtx = { stripe: !!stripeKey, feePercent: stripeFeePercent, legacyMbway: !!mbwayKey };
const MBWAY_API = 'https://api.ifthenpay.com/spg/payment/mbway';
const app = express();
app.disable('x-powered-by');

/**
 * Avisos da Stripe (webhook): pagamento com cartão concluído e conta de estúdio aprovada. Precisa do corpo tal
 * como chegou para confirmar a assinatura, por isso vem antes do leitor de JSON.
 */
app.post('/api/stripe/webhook', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
  const payload = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!stripeWebhookSecret || !verifyStripeSignature(payload, req.headers['stripe-signature'] as string | undefined, stripeWebhookSecret)) {
    return res.status(400).json({ error: 'Assinatura inválida.' });
  }
  try {
    const event = JSON.parse(payload) as { type: string; account?: string; data: { object: Record<string, unknown> } };
    const o = event.data?.object ?? {};
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const meta = (o.metadata ?? {}) as Record<string, string>;
      if (o.payment_status === 'paid' && meta.invoiceId && meta.studioId) {
        return res.json({ data: cardPaid(db, new Date(), { studioId: meta.studioId, invoiceId: meta.invoiceId, accountId: meta.accountId }) });
      }
    }
    if (event.type === 'account.updated' && typeof o.id === 'string') {
      return res.json({ data: { studio: stripeAccountUpdated(db, o.id, !!o.charges_enabled) } });
    }
    res.json({ data: { ignored: event.type } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Algo correu mal do nosso lado.' });
  }
});

app.use(express.json({ limit: '1mb' }));

type AuthedRequest = Request & { user?: PublicStaff };

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'welly-api', time: new Date().toISOString() }));

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const row = db.sql.prepare('SELECT id FROM staff WHERE lower(email) = ?').get(email) as { id: string } | undefined;
  const staff = row ? (db.get('staff', row.id) as Staff) : undefined;
  if (!staff || !verifyPassword(password, staff.passwordHash)) {
    return res.status(401).json({ error: 'Email ou palavra-passe incorretos.' });
  }
  if (!staff.memberships?.length) return res.status(403).json({ error: 'A tua conta já não tem acesso a nenhum estúdio.' });
  const token = randomBytes(24).toString('hex');
  db.sql.prepare('INSERT INTO auth_sessions (token, staff_id, created_at) VALUES (?, ?, ?)').run(token, staff.id, new Date().toISOString());
  res.json({ token, user: publicStaff(staff) });
});

function auth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  const row = token ? (db.sql.prepare('SELECT staff_id FROM auth_sessions WHERE token = ?').get(token) as { staff_id: string } | undefined) : undefined;
  const staff = row ? db.get('staff', row.staff_id) : undefined;
  if (!staff) return res.status(401).json({ error: 'A tua sessão terminou. Entra novamente.' });
  req.user = publicStaff(staff);
  next();
}

app.get('/api/auth/me', auth, (req: AuthedRequest, res) => res.json({ user: req.user }));

/** Mudar a própria palavra-passe. Pede a atual e termina as outras sessões abertas. */
app.post('/api/auth/password', auth, (req: AuthedRequest, res) => {
  const current = String(req.body?.current ?? '');
  const next = String(req.body?.next ?? '');
  const staff = db.get('staff', req.user!.id)!;
  if (!verifyPassword(current, staff.passwordHash)) return res.status(400).json({ error: 'A palavra-passe atual não está certa.' });
  const problem = passwordProblem(next, { email: staff.email, current });
  if (problem) return res.status(400).json({ error: problem });
  db.update('staff', staff.id, { passwordHash: hashPassword(next), mustChangePassword: false });
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  db.sql.prepare('DELETE FROM auth_sessions WHERE staff_id = ? AND token <> ?').run(staff.id, token);
  res.json({ user: publicStaff(db.get('staff', staff.id)!) });
});

app.post('/api/auth/logout', auth, (req, res) => {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  db.sql.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token);
  res.json({ ok: true });
});

/** Todas as operações de negócio: GET para leituras (?input=JSON), POST para escritas (corpo JSON). */
app.all('/api/rpc/:op', auth, (req: AuthedRequest, res) => {
  const op = req.params.op as OpName;
  // Com palavra-passe temporária, nada mais funciona até a pessoa a mudar.
  if (req.user!.mustChangePassword) return res.status(403).json({ error: 'Muda primeiro a palavra-passe temporária.', code: 'password_change_required' });
  if (!(op in services)) return res.status(404).json({ error: `Operação desconhecida: ${op}` });
  const isRead = READ_OPS.has(op);
  if (isRead && req.method !== 'GET') return res.status(405).json({ error: 'Usa GET para leituras.' });
  if (!isRead && req.method !== 'POST') return res.status(405).json({ error: 'Usa POST para escritas.' });
  try {
    const input = isRead ? (req.query.input ? JSON.parse(String(req.query.input)) : {}) : req.body ?? {};
    const requested = req.headers['x-welly-studio'];
    const ctx: Ctx = { user: req.user!, now: new Date(), studioId: resolveStudioId(req.user!, typeof requested === 'string' ? requested : null), hashPassword,
      revokeSessions: (staffId: string) => { db.sql.prepare('DELETE FROM auth_sessions WHERE staff_id = ?').run(staffId); },
      queueEmails,
      sendEmails,
      publicUrl,
      payments: paymentsCtx,
    };
    res.json({ data: runOp(db, ctx, op, input) });
  } catch (e) {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
    if (e instanceof SyntaxError) return res.status(400).json({ error: 'Pedido inválido (JSON).' });
    console.error(e);
    res.status(500).json({ error: 'Algo correu mal do nosso lado. Tenta outra vez.' });
  }
});

/**
 * Link de marcações dos clientes: público, sem sessão. O segredo no endereço identifica o cliente;
 * só dá para ver as suas aulas e vagas, marcar uma aula com lugar e desmarcar.
 */
function portalRoute(fn: (token: string, input: { key: string }) => unknown) {
  return (req: Request, res: Response) => {
    res.setHeader('cache-control', 'no-store');
    res.setHeader('referrer-policy', 'no-referrer');
    try {
      const out = fn(String(req.params.token), { key: String(req.body?.key ?? '') });
      // MB WAY: chave do estúdio (já vem na página) ou a antiga do servidor. Cartão: só com a Stripe ligada no servidor.
      res.json({ data: out && typeof out === 'object' ? { ...out, canPayMbway: (out as { canPayMbway?: boolean }).canPayMbway || !!mbwayKey, canPayCard: (out as { canPayCard?: boolean }).canPayCard && !!stripeKey } : out });
    } catch (e) {
      if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Algo correu mal do nosso lado. Tenta outra vez.' });
    }
  };
}
app.get('/api/portal/:token', portalRoute((token) => portal.view(db, token, new Date())));
app.post('/api/portal/:token/book', portalRoute((token, input) => portal.book(db, token, new Date(), input)));
app.post('/api/portal/:token/cancel', portalRoute((token, input) => portal.cancel(db, token, new Date(), input, { sendEmails, publicUrl })));

/**
 * Aviso de pagamento da ifthenpay (callback Multibanco). Configurar na ifthenpay o endereço
 * `<WELLY_PUBLIC_URL>/api/ifthenpay/callback?key=[ANTI_PHISHING_KEY]&entity=[ENTITY]&reference=[REFERENCE]&amount=[AMOUNT]&payment_datetime=[PAYMENT_DATETIME]`
 * com a mesma chave em WELLY_IFTHENPAY_KEY. Responde 200 quando a fatura fica paga (ou já estava);
 * qualquer outra resposta faz a ifthenpay tentar de novo mais tarde.
 */
app.get('/api/ifthenpay/callback', (req, res) => {
  res.setHeader('cache-control', 'no-store');
  const q = (k: string) => (typeof req.query[k] === 'string' ? (req.query[k] as string) : '');
  if (!ifthenpayKey) return res.status(404).json({ error: 'Pagamentos automáticos desligados.' });
  const key = Buffer.from(q('key')), want = Buffer.from(ifthenpayKey);
  if (key.length !== want.length || !timingSafeEqual(key, want)) return res.status(403).json({ error: 'Chave inválida.' });
  try {
    // Aviso de um pagamento MB WAY (traz o requestId em vez da referência Multibanco).
    if (q('requestId')) {
      const m = mbwayPaid(db, new Date(), q('requestId'));
      return res.status(m.status === 'desconhecido' ? 404 : 200).json({ data: m });
    }
    const r = ifthenpayPaid(db, new Date(), { entity: q('entity'), reference: q('reference'), amount: q('amount'), paidAt: q('payment_datetime') });
    if (r.status === 'desconhecida') return res.status(404).json({ data: r });
    res.json({ data: r });
  } catch (e) {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: 'Algo correu mal do nosso lado.' });
  }
});

/**
 * Aviso de pagamento da ifthenpay de um estúdio, com a chave anti-phishing dele. Cada estúdio configura na sua
 * conta ifthenpay o endereço que aparece na ficha do estúdio (Pagamentos).
 */
app.get('/api/ifthenpay/callback/:studioId', (req, res) => {
  res.setHeader('cache-control', 'no-store');
  const q = (k: string) => (typeof req.query[k] === 'string' ? (req.query[k] as string) : '');
  const studioId = String(req.params.studioId);
  const want = studioSecrets(db, studioId).antiPhishingKey;
  if (!want) return res.status(404).json({ error: 'Este estúdio não tem avisos da ifthenpay ligados.' });
  const key = Buffer.from(q('key')), wantB = Buffer.from(want);
  if (key.length !== wantB.length || !timingSafeEqual(key, wantB)) return res.status(403).json({ error: 'Chave inválida.' });
  try {
    if (q('requestId')) {
      const own = db.all('mbway').find((m) => m.requestId === q('requestId'));
      if (!own || own.studioId !== studioId) return res.status(404).json({ data: { status: 'desconhecido' } });
      const m = mbwayPaid(db, new Date(), q('requestId'));
      return res.status(m.status === 'desconhecido' ? 404 : 200).json({ data: m });
    }
    const r = ifthenpayPaid(db, new Date(), { entity: q('entity'), reference: q('reference'), amount: q('amount'), paidAt: q('payment_datetime') }, { studioId });
    res.status(r.status === 'desconhecida' ? 404 : 200).json({ data: r });
  } catch (e) {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: 'Algo correu mal do nosso lado.' });
  }
});

/** Endereço público da app: o configurado ou o do próprio pedido. */
const baseUrl = (req: Request) => (publicUrl || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

/** Pessoa autenticada como administradora do estúdio ativo (o mesmo controlo das operações de pagamentos). */
function adminCtx(req: AuthedRequest): Ctx {
  const requested = req.headers['x-welly-studio'];
  const ctx: Ctx = { user: req.user!, now: new Date(), studioId: resolveStudioId(req.user!, typeof requested === 'string' ? requested : null), payments: paymentsCtx };
  runOp(db, ctx, 'payments.status', {});
  return ctx;
}

function sendError(res: Response, e: unknown, fallback: string) {
  if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
  if (e instanceof StripeError) return res.status(502).json({ error: `Stripe: ${e.message}` });
  console.error(e);
  res.status(502).json({ error: fallback });
}

/**
 * «Ligar pagamentos»: cria a conta Stripe Express do estúdio (se ainda não tiver) e devolve o link de registo
 * da Stripe, onde o estúdio indica os seus dados e o IBAN. No fim volta à ficha do estúdio.
 */
app.post('/api/stripe/connect', auth, async (req: AuthedRequest, res) => {
  try {
    const ctx = adminCtx(req);
    if (!stripeKey) throw new ApiError(400, 'O servidor ainda não tem a Stripe ligada (falta WELLY_STRIPE_SECRET_KEY).');
    const { stripeAccountId, studio } = studioSecrets(db, ctx.studioId);
    let account = stripeAccountId;
    if (!account) {
      const a = await stripe<{ id: string }>(stripeKey, 'POST', '/accounts', {
        type: 'express', country: (studio?.country || 'PT').toUpperCase(), email: studio?.email || undefined,
        business_profile: { name: studio?.name, url: studio?.website || undefined },
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        metadata: { studioId: ctx.studioId },
      });
      account = a.id;
      stripeAccountSaved(db, ctx.studioId, account);
    }
    const link = await stripe<{ url: string }>(stripeKey, 'POST', '/account_links', {
      account, type: 'account_onboarding',
      refresh_url: `${baseUrl(req)}/estudio?stripe=voltar#pagamentos`, return_url: `${baseUrl(req)}/estudio?stripe=feito#pagamentos`,
    });
    res.json({ data: { url: link.url } });
  } catch (e) { sendError(res, e, 'Não foi possível falar com a Stripe. Tenta outra vez.'); }
});

/** Pergunta à Stripe se a conta do estúdio já pode receber (depois de voltar do registo). */
app.post('/api/stripe/refresh', auth, async (req: AuthedRequest, res) => {
  try {
    const ctx = adminCtx(req);
    const { stripeAccountId } = studioSecrets(db, ctx.studioId);
    if (stripeKey && stripeAccountId) {
      const a = await stripe<{ charges_enabled?: boolean }>(stripeKey, 'GET', `/accounts/${encodeURIComponent(stripeAccountId)}`);
      stripeAccountUpdated(db, stripeAccountId, !!a.charges_enabled);
    }
    res.json({ data: runOp(db, ctx, 'payments.status', {}) });
  } catch (e) { sendError(res, e, 'Não foi possível falar com a Stripe. Tenta outra vez.'); }
});

/** Painel da Stripe do estúdio (pagamentos recebidos, transferências para o banco). */
app.post('/api/stripe/dashboard', auth, async (req: AuthedRequest, res) => {
  try {
    const ctx = adminCtx(req);
    const { stripeAccountId } = studioSecrets(db, ctx.studioId);
    if (!stripeKey || !stripeAccountId) throw new ApiError(404, 'Este estúdio ainda não tem conta Stripe.');
    const l = await stripe<{ url: string }>(stripeKey, 'POST', `/accounts/${encodeURIComponent(stripeAccountId)}/login_links`);
    res.json({ data: { url: l.url } });
  } catch (e) { sendError(res, e, 'Não foi possível abrir o painel da Stripe.'); }
});

/**
 * O cliente quer pagar uma fatura com cartão: página de pagamento da Stripe, com o dinheiro a ir para a conta
 * do estúdio. A comissão da Welly (WELLY_STRIPE_FEE_PERCENT) só entra se for maior do que zero.
 */
app.post('/api/portal/:token/card', async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    if (!stripeKey) throw new ApiError(404, 'Este estúdio ainda não aceita cartão pelo link.');
    const token = String(req.params.token);
    const p = cardPrepare(db, token, { invoice: String(req.body?.invoice ?? '') });
    const fee = platformFeeCents(p.amountCents, stripeFeePercent);
    const back = `${baseUrl(req)}/marcar/${encodeURIComponent(token)}`;
    const meta = { invoiceId: p.invoiceId, studioId: p.studioId, accountId: p.accountId };
    const session = await stripe<{ url: string }>(stripeKey, 'POST', '/checkout/sessions', {
      mode: 'payment', locale: 'pt', customer_email: p.email,
      line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: p.amountCents, product_data: { name: p.description } } }],
      payment_intent_data: { on_behalf_of: p.accountId, transfer_data: { destination: p.accountId }, application_fee_amount: fee || undefined, description: p.description, metadata: meta },
      metadata: meta,
      success_url: `${back}?pago=cartao`, cancel_url: back,
    });
    res.json({ data: { url: session.url } });
  } catch (e) { sendError(res, e, 'O pagamento com cartão não está disponível agora. Tenta outra vez.'); }
});

/** Calendários para subscrever no telemóvel: as aulas do cliente (pelo link de marcações) e as de cada professor. */
function icsRoute(fn: (token: string) => string) {
  return (req: Request, res: Response) => {
    res.setHeader('cache-control', 'no-store');
    try {
      const body = fn(String(req.params.token).replace(/\.ics$/, ''));
      res.type('text/calendar; charset=utf-8').setHeader('content-disposition', 'inline; filename="welly.ics"');
      res.send(body);
    } catch (e) {
      if (e instanceof ApiError) return res.status(e.status).type('text/plain').send(e.message);
      console.error(e);
      res.status(500).type('text/plain').send('Erro');
    }
  };
}
app.get('/api/portal/:token/aulas.ics', icsRoute((token) => clientCalendar(db, token, new Date())));
app.get('/api/calendario/:token', icsRoute((token) => teacherCalendar(db, token, new Date())));

/** Respostas de erro da ifthenpay ao pedido MB WAY, em linguagem do cliente. */
const MBWAY_INIT_ERRORS: Record<string, string> = {
  '100': 'O MB WAY não conseguiu fazer o pedido. Tenta outra vez.',
  '122': 'O pedido foi recusado. Confirma o número e tenta outra vez.',
  '999': 'O MB WAY não respondeu. Tenta outra vez daqui a pouco.',
};

/** O cliente pede para pagar uma fatura com MB WAY: a ifthenpay envia o pedido para a app dele. */
app.post('/api/portal/:token/mbway', async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    const p = mbwayPrepare(db, String(req.params.token), { invoice: String(req.body?.invoice ?? ''), phone: String(req.body?.phone ?? '') });
    // Cada estúdio recebe na sua conta ifthenpay; a chave do servidor só para quem ainda não tem a sua.
    const key = studioSecrets(db, p.studioId).mbwayKey || mbwayKey;
    if (!key) throw new ApiError(404, 'Este estúdio ainda não aceita MB WAY pelo link.');
    const r = await fetch(MBWAY_API, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mbWayKey: key, orderId: p.orderId, amount: p.amount, mobileNumber: p.phone, email: p.email, description: p.description }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await r.json().catch(() => ({})) as { Status?: string; RequestId?: string; Message?: string };
    if (body.Status !== '000' || !body.RequestId) throw new ApiError(502, MBWAY_INIT_ERRORS[body.Status ?? ''] ?? 'O MB WAY não respondeu. Tenta outra vez daqui a pouco.');
    const row = mbwayRecord(db, new Date(), p, body.RequestId);
    res.json({ data: { requestId: row.requestId, status: row.status } });
  } catch (e) {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
    console.error(e);
    res.status(502).json({ error: 'O MB WAY não respondeu. Tenta outra vez daqui a pouco.' });
  }
});

/** Estado do pedido MB WAY: pergunta à ifthenpay enquanto está pendente e passa o recibo quando é pago. */
app.get('/api/portal/:token/mbway/:requestId', async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  try {
    const requestId = String(req.params.requestId);
    let row = mbwayOwn(db, String(req.params.token), requestId);
    const key = studioSecrets(db, row.studioId).mbwayKey || mbwayKey;
    if (row.status === 'pendente' && key) {
      const q = new URLSearchParams({ mbWayKey: key, requestId });
      const r = await fetch(`${MBWAY_API}/status?${q}`, { signal: AbortSignal.timeout(10000) });
      const body = await r.json().catch(() => ({})) as { Status?: string };
      if (body.Status === '000') mbwayPaid(db, new Date(), requestId);
      else if (body.Status === '020' || body.Status === '122') mbwayClosed(db, requestId, 'recusado');
      else if (body.Status === '101') mbwayClosed(db, requestId, 'expirado');
      row = mbwayOwn(db, String(req.params.token), requestId);
    }
    res.json({ data: { requestId, status: row.status } });
  } catch (e) {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
    console.error(e);
    res.status(502).json({ error: 'Não foi possível saber o estado do pagamento.' });
  }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

// Em produção (npm start) o próprio Express serve o frontend compilado.
const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(resolve(dist, 'index.html')));
}

// Lembretes automáticos: de meia em meia hora, para cada estúdio com a opção ligada. Só com SMTP configurado.
if (sendEmails) {
  const tick = () => {
    for (const st of db.all('studios')) {
      if (!st.remindClasses && !st.remindPayments && !st.remindBirthdays && !st.monthlyReport) continue;
      try {
        const system = { id: 'sistema', name: 'Welly', email: '', role: 'admin', title: 'Automação', color: '#000000', memberships: [{ studioId: st.id, role: 'admin', title: 'Automação' }] } as PublicStaff;
        const ctx = { user: system, now: new Date(), studioId: st.id, sendEmails, publicUrl };
        // Só o que o plano do estúdio inclui (descer de plano desliga os envios sem mexer nas opções).
        if ((st.remindClasses || st.remindPayments || st.remindBirthdays) && studioHas(db, st.id, 'lembretes')) runOp(db, ctx, 'reminders.run', {});
        if (st.monthlyReport && studioHas(db, st.id, 'relatorio')) runOp(db, ctx, 'report.run', {});
      } catch (e) { console.error(`[welly] Lembretes do estúdio ${st.id}:`, e); }
    }
  };
  setTimeout(tick, 10_000);
  setInterval(tick, 30 * 60_000);
}

app.listen(PORT, () => console.log(`[welly] API a correr em http://localhost:${PORT}${mailEnabled ? ' · envio de emails ativo' : ''}`));
