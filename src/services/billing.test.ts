/* Checks for the plans (phase 2): checkout, webhook, plan rules, limits, portal, cancel on delete. Run: npm test
 * Stripe and Supabase are replaced by a small fake server that answers the same REST calls; the
 * real accounts are only reached after deploy. */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { form, verifySignature, stripeUrl } from '../server/stripe';
import { planOf, resetLimitsCache } from '../server/subs';
import { applySubscription, cancelFor, handleEvent, me, resetPriceCache } from '../server/billing';
import { accountOf } from '../server/accountGate';
import { allowKey } from '../server/usage';
import billingFn from '../../netlify/functions/billing';
import webhookFn from '../../netlify/functions/stripe-webhook';
import { createBilling, safeStripeUrl, BillingError } from './billing';

let n = 0;
const test = async (name: string, fn: () => unknown) => { await fn(); n++; console.log('ok', name); };
const res = (status: number, body: unknown) => new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const parseForm = (s: string) => Object.fromEntries(s.split('&').filter(Boolean).map((p) => p.split('=').map(decodeURIComponent)));
const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';

function fake() {
  const tokens = new Map([['tokA', { id: A, email: 'a@exemplo.com' }], ['tokB', { id: B, email: 'b@exemplo.com' }]]);
  const subsT = new Map<string, Record<string, any>>();
  const subsS = new Map<string, Record<string, any>>();
  const sessions: Record<string, string>[] = [];
  const log: string[] = [];
  let cus = 0, now = 1798300000;
  const f = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url), m = (init.method || 'GET').toUpperCase(), h = (init.headers || {}) as Record<string, string>;
    log.push(m + ' ' + u.host + u.pathname);
    if (u.host === 'sb.test') {
      const svc = h.authorization === 'Bearer svc';
      if (u.pathname === '/auth/v1/user') { const w = tokens.get(String(h.authorization || '').replace('Bearer ', '')); return w ? res(200, w) : res(401, {}); }
      if (!svc) return res(401, {});
      if (u.pathname === '/rest/v1/plan_limits') return res(200, [{ plan: 'free', max_cases: 10, ai_per_day: 3 }, { plan: 'pro', max_cases: 500, ai_per_day: 5 }, { plan: 'team', max_cases: 2000, ai_per_day: 9 }]);
      if (u.pathname === '/rest/v1/subscriptions') {
        if (m === 'GET') {
          const o = u.searchParams.get('owner'), c = u.searchParams.get('customer_id');
          const all = [...subsT.values()];
          return res(200, o ? all.filter((x) => 'eq.' + x.owner === o) : c ? all.filter((x) => 'eq.' + x.customer_id === c) : []);
        }
        if (m === 'POST') { const b = JSON.parse(String(init.body)); subsT.set(b.owner, { ...(subsT.get(b.owner) || {}), ...b }); return res(201, undefined); }
      }
      return res(404, {});
    }
    if (u.host === 'api.stripe.com') {
      if (h.authorization !== 'Bearer sk_test_123') return res(401, { error: { type: 'invalid_request_error' } });
      const p = u.pathname.replace('/v1/', ''), body = init.body ? parseForm(String(init.body)) : {};
      if (p === 'customers' && m === 'POST') { cus++; return res(200, { id: 'cus_' + cus, metadata: { owner: body['metadata[owner]'] } }); }
      if (p === 'prices/price_m') return res(200, { id: 'price_m', active: true, unit_amount: 4900, currency: 'brl', recurring: { interval: 'month' } });
      if (p === 'prices/price_y') return res(200, { id: 'price_y', active: true, unit_amount: 49000, currency: 'brl', recurring: { interval: 'year' } });
      if (p === 'checkout/sessions' && m === 'POST') { sessions.push(body); return res(200, { id: 'cs_test_' + sessions.length, url: 'https://checkout.stripe.com/c/pay/cs_test_' + sessions.length }); }
      if (p === 'billing_portal/sessions' && m === 'POST') return res(200, { url: 'https://billing.stripe.com/p/session/test_' + body.customer });
      const sm = /^subscriptions\/(sub_\w+)$/.exec(p);
      if (sm) {
        const s = subsS.get(sm[1]);
        if (!s) return res(404, { error: { type: 'invalid_request_error' } });
        if (m === 'DELETE') { s.status = 'canceled'; return res(200, s); }
        return res(200, s);
      }
      return res(404, { error: { type: 'invalid_request_error' } });
    }
    return res(404, {});
  }) as typeof fetch;
  const makeSub = (id: string, owner: string, customer: string, status: string, extra: Record<string, any> = {}) => {
    subsS.set(id, { id, object: 'subscription', customer, status, metadata: { owner }, cancel_at_period_end: false, trial_end: status === 'trialing' ? now + 7 * 86400 : null, items: { data: [{ current_period_end: now + 30 * 86400, price: { id: 'price_m', recurring: { interval: 'month' } } }] }, ...extra });
    return subsS.get(id)!;
  };
  return { f, subsT, subsS, sessions, log, makeSub, tick: () => ++now, now: () => now };
}

function env(extra: Record<string, string> = {}) {
  for (const k of ['STRIPE_PIX', 'FBC_TRIAL_DAYS', 'STRIPE_PRICE_PRO_YEAR', 'STRIPE_PRICE_TEAM', 'FBC_SITE_URL']) delete process.env[k];
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'svc', STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_WEBHOOK_SECRET: 'whsec_test', STRIPE_PRICE_PRO_MONTH: 'price_m', URL: 'https://fastbc.exemplo.com' }, extra);
  resetLimitsCache(); resetPriceCache();
}
const sign = (raw: string, t: number, secret = 'whsec_test') => 't=' + t + ',v1=' + createHmac('sha256', secret).update(t + '.' + raw).digest('hex');
const post = (fn: (r: Request) => Promise<Response>, body: unknown, tok?: string) => fn(new Request('https://fastbc.exemplo.com/.netlify/functions/billing', { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) }));
const hook = (ev: unknown, sig?: string) => { const raw = JSON.stringify(ev); return webhookFn(new Request('https://fastbc.exemplo.com/.netlify/functions/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': sig || sign(raw, Math.floor(Date.now() / 1000)) }, body: raw })); };

(async () => {
  await test('form encoding with brackets, skipping empty values', () => {
    assert.equal(form({ a: 1, b: { c: 'x y', d: undefined }, l: { 0: { price: 'p', quantity: 1 } } }), 'a=1&b%5Bc%5D=x%20y&l%5B0%5D%5Bprice%5D=p&l%5B0%5D%5Bquantity%5D=1');
  });

  await test('webhook signature: right, tampered, old, other secret', () => {
    const raw = '{"id":"evt_1"}', t = 1798300000;
    assert.equal(verifySignature(raw, sign(raw, t), 'whsec_test', t), true);
    assert.equal(verifySignature(raw + ' ', sign(raw, t), 'whsec_test', t), false);
    assert.equal(verifySignature(raw, sign(raw, t), 'whsec_test', t + 301), false);
    assert.equal(verifySignature(raw, sign(raw, t, 'whsec_other'), 'whsec_test', t), false);
    assert.equal(verifySignature(raw, '', 'whsec_test', t), false);
  });

  await test('only the payment company addresses are followed', () => {
    for (const fn of [stripeUrl, safeStripeUrl]) {
      assert.ok(fn('https://checkout.stripe.com/c/pay/cs_1'));
      assert.ok(fn('https://billing.stripe.com/p/session/x'));
      assert.equal(fn('https://checkout.stripe.com.evil.io/x'), '');
      assert.equal(fn('http://checkout.stripe.com/x'), '');
      assert.equal(fn('javascript:alert(1)'), '');
    }
  });

  await test('plan rules: active, trial, 7 days after a failed payment, canceled, company', () => {
    const now = Date.parse('2026-12-26T12:00:00Z'), day = 864e5;
    assert.equal(planOf(null, now), 'free');
    assert.equal(planOf({ owner: A, status: 'active' }, now), 'pro');
    assert.equal(planOf({ owner: A, status: 'trialing' }, now), 'pro');
    assert.equal(planOf({ owner: A, status: 'past_due', current_period_end: new Date(now - 3 * day).toISOString() }, now), 'pro');
    assert.equal(planOf({ owner: A, status: 'past_due', current_period_end: new Date(now - 8 * day).toISOString() }, now), 'free');
    assert.equal(planOf({ owner: A, status: 'canceled' }, now), 'free');
    assert.equal(planOf({ owner: A, status: 'active', plan: 'team' }, now), 'team');
  });

  await test('billing GET: off until both accounts are set, then prices and limits', async () => {
    const F = fake(); globalThis.fetch = F.f; env({ STRIPE_SECRET_KEY: '' });
    let r = await billingFn(new Request('https://x.test/', { method: 'GET' }));
    assert.deepEqual(await r.json(), { ready: false });
    env({ STRIPE_PRICE_PRO_YEAR: 'price_y' });
    r = await billingFn(new Request('https://x.test/', { method: 'GET' }));
    const j = await r.json();
    assert.equal(j.ready, true); assert.equal(j.trialDays, 7); assert.equal(j.pix, false);
    assert.deepEqual(j.prices, [{ cycle: 'month', amount: 4900, currency: 'brl' }, { cycle: 'year', amount: 49000, currency: 'brl' }]);
    assert.equal(j.limits.free.ai_per_day, 3);
    assert.ok(!JSON.stringify(j).includes('sk_test'));
  });

  await test('POST needs the person: no token or a bad one is refused', async () => {
    const F = fake(); globalThis.fetch = F.f; env();
    assert.equal((await post(billingFn, { op: 'me' })).status, 401);
    assert.equal((await post(billingFn, { op: 'checkout' }, 'forged')).status, 401);
    assert.ok(!F.sessions.length);
  });

  await test('checkout: one customer per person, trial once, owner in the subscription, return to the app', async () => {
    const F = fake(); globalThis.fetch = F.f; env();
    let r = await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    const j = await r.json();
    assert.equal(j.url, 'https://checkout.stripe.com/c/pay/cs_test_1');
    const s = F.sessions[0];
    assert.equal(s.mode, 'subscription'); assert.equal(s.customer, 'cus_1'); assert.equal(s.client_reference_id, A);
    assert.equal(s['line_items[0][price]'], 'price_m');
    assert.equal(s['subscription_data[metadata][owner]'], A);
    assert.equal(s['subscription_data[trial_period_days]'], '7');
    assert.equal(s.success_url, 'https://fastbc.exemplo.com/?billing=ok');
    assert.equal(s['payment_method_types[1]'], undefined);
    assert.equal(F.subsT.get(A)!.customer_id, 'cus_1');
    r = await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    assert.equal(F.sessions[1].customer, 'cus_1', 'same customer the second time');
    r = await post(billingFn, { op: 'checkout', cycle: 'year' }, 'tokA');
    assert.equal(r.status, 409, 'no yearly price set');
  });

  await test('Pix Automático only on the monthly plan, with a mandate above the price', async () => {
    const F = fake(); globalThis.fetch = F.f; env({ STRIPE_PIX: 'on', STRIPE_PRICE_PRO_YEAR: 'price_y', FBC_TRIAL_DAYS: '0' });
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    await post(billingFn, { op: 'checkout', cycle: 'year' }, 'tokA');
    const [m, y] = F.sessions;
    assert.equal(m['payment_method_types[1]'], 'pix');
    assert.equal(m['payment_method_options[pix][mandate_options][payment_schedule]'], 'monthly');
    assert.equal(m['payment_method_options[pix][mandate_options][amount]'], '5880');
    assert.equal(m['subscription_data[trial_period_days]'], undefined);
    assert.equal(y['payment_method_types[1]'], undefined);
    assert.equal(y['line_items[0][price]'], 'price_y');
  });

  await test('webhook: unsigned refused; signed checkout turns the plan on, read again from the payment company', async () => {
    const F = fake(); globalThis.fetch = F.f; env();
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    F.makeSub('sub_1', A, 'cus_1', 'trialing');
    const ev = { id: 'evt_1', object: 'event', type: 'checkout.session.completed', created: F.tick(), data: { object: { mode: 'subscription', subscription: 'sub_1', customer: 'cus_1', client_reference_id: A } } };
    assert.equal((await hook(ev, 't=1,v1=00')).status, 400);
    assert.equal(F.subsT.get(A)!.status, 'none');
    const r = await hook(ev);
    assert.equal(r.status, 200); assert.equal(await r.text(), 'saved');
    const row = F.subsT.get(A)!;
    assert.equal(row.status, 'trialing'); assert.equal(row.trial_used, true); assert.equal(row.cycle, 'month'); assert.ok(row.current_period_end);
    const mine = await (await post(billingFn, { op: 'me' }, 'tokA')).json();
    assert.equal(mine.data.plan, 'pro'); assert.ok(mine.data.trialEnd); assert.equal(mine.data.limits.ai_per_day, 5);
    const again = await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    assert.equal(again.status, 409); assert.equal((await again.json()).code, 'already');
  });

  await test('older events never undo a newer state; cancel goes back to free and the trial is not offered again', async () => {
    const F = fake(); globalThis.fetch = F.f; env();
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    const s = F.makeSub('sub_1', A, 'cus_1', 'active', { trial_end: F.now() - 10 });
    const t2 = F.tick() + 100;
    assert.equal(await applySubscription(s, t2, F.f), 'saved');
    s.status = 'trialing';
    assert.equal(await applySubscription(s, t2 - 50, F.f), 'stale');
    assert.equal(F.subsT.get(A)!.status, 'active');
    s.status = 'canceled';
    assert.equal(await handleEvent({ type: 'customer.subscription.deleted', created: t2 + 10, data: { object: { id: 'sub_1' } } }, F.f), 'saved');
    assert.equal((await me(A, F.f)).plan, 'free');
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    assert.equal(F.sessions[1]['subscription_data[trial_period_days]'], undefined, 'trial only once');
  });

  await test('a subscription can not be pointed at another person', async () => {
    const F = fake(); globalThis.fetch = F.f; env();
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokB');
    const s = F.makeSub('sub_x', B, 'cus_1', 'active');
    assert.equal(await applySubscription(s, F.tick(), F.f), 'no_owner');
    assert.equal(F.subsT.get(B)!.status, 'none');
    assert.equal(await handleEvent({ type: 'invoice.paid', created: 1, data: { object: { subscription: 'not-a-sub' } } }, F.f), 'ignored');
    assert.equal(await handleEvent({ type: 'charge.refunded', created: 1, data: { object: {} } }, F.f), 'ignored');
  });

  await test('portal: card, invoices and cancel on the payment company page; none before a first checkout', async () => {
    const F = fake(); globalThis.fetch = F.f; env();
    let r = await post(billingFn, { op: 'portal' }, 'tokB');
    assert.equal(r.status, 409);
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    r = await post(billingFn, { op: 'portal' }, 'tokA');
    assert.equal((await r.json()).url, 'https://billing.stripe.com/p/session/test_cus_1');
  });

  await test('deleting the account stops the charge first', async () => {
    const F = fake(); globalThis.fetch = F.f; env();
    await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    const s = F.makeSub('sub_1', A, 'cus_1', 'active');
    await applySubscription(s, F.tick(), F.f);
    assert.equal(await cancelFor(A, F.f), true);
    assert.equal(F.subsS.get('sub_1')!.status, 'canceled');
    assert.ok(F.log.includes('DELETE api.stripe.com/v1/subscriptions/sub_1'));
    assert.equal(await cancelFor(B, F.f), true, 'nothing to cancel');
  });

  await test('AI per account: the plan limit counts per day; paid plans get more', async () => {
    const F = fake(); env();
    const m = new Map<string, string>(); const store = { get: async (k: string) => m.get(k) || null, set: async (k: string, v: string) => { m.set(k, v); } };
    const req = (tok: string) => new Request('https://x.test/', { method: 'POST', headers: { authorization: 'Bearer ' + tok } });
    const a = await accountOf(req('tokA'), F.f);
    assert.deepEqual(a, { id: A, plan: 'free', perDay: 3 });
    assert.equal(await accountOf(req('forged'), F.f), null);
    const day = new Date('2026-12-26T10:00:00Z');
    for (let i = 0; i < 3; i++) assert.equal(await allowKey(A, 3, store, day), true);
    assert.equal(await allowKey(A, 3, store, day), false);
    assert.equal(await allowKey(A, 3, store, new Date('2026-12-27T10:00:00Z')), true, 'a new day');
    assert.equal(await allowKey(A, 0, store, day), false);
    globalThis.fetch = F.f; await post(billingFn, { op: 'checkout', cycle: 'month' }, 'tokA');
    await applySubscription(F.makeSub('sub_1', A, 'cus_1', 'active'), F.tick(), F.f);
    assert.deepEqual(await accountOf(req('tokA'), F.f), { id: A, plan: 'pro', perDay: 5 });
  });

  await test('browser client: errors by kind, only payment company addresses', async () => {
    const reply = (status: number, body: unknown) => (async () => res(status, body)) as unknown as typeof fetch;
    const mk = (f: typeof fetch, tok = 'x') => createBilling({ token: async () => tok, fetchImpl: f });
    await assert.rejects(mk(reply(200, { ok: true, url: 'https://evil.example/pay' })).checkout('month'), (e: BillingError) => e.code === 'server');
    assert.equal(await mk(reply(200, { ok: true, url: 'https://checkout.stripe.com/c/1' })).checkout('month'), 'https://checkout.stripe.com/c/1');
    await assert.rejects(mk(reply(409, { ok: false, code: 'already' })).checkout('month'), (e: BillingError) => e.code === 'already');
    await assert.rejects(mk(reply(401, {})).me(), (e: BillingError) => e.code === 'auth');
    await assert.rejects(mk(reply(200, {}), '').me(), (e: BillingError) => e.code === 'auth');
    await assert.rejects(mk((async () => { throw new Error('x'); }) as unknown as typeof fetch).portal(), (e: BillingError) => e.code === 'offline');
    assert.deepEqual(await mk(reply(500, {})).info(), { ready: false });
  });

  console.log(n + ' billing tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
