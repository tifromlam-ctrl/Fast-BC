/*
 * Fast BC plans: what the two Netlify functions billing.ts and stripe-webhook.ts do, kept here
 * so the tests can run it against a fake payment company and a fake database.
 */
import { api, Cycle, pixOn, priceId, stripeUrl, trialDays } from './stripe';
import { getSub, limits, ownerByCustomer, Plan, planOf, putSub, SubRow } from './subs';

const env = (k: string) => (process.env[k] || '').trim();
/** The app's own address, from Netlify (URL) or FBC_SITE_URL. Never taken from the request. */
export function siteUrl(): string { const u = env('FBC_SITE_URL') || env('URL'); return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u.replace(/\/$/, '')) ? u.replace(/\/$/, '') : ''; }

type Obj = Record<string, any>;
const iso = (s: unknown) => (typeof s === 'number' && s > 0 ? new Date(s * 1000).toISOString() : null);
const teamPrices = () => env('STRIPE_PRICE_TEAM').split(',').map((x) => x.trim()).filter(Boolean);

export interface PriceInfo { cycle: Cycle; amount: number; currency: string }
let priceCache: { at: number; v: PriceInfo[] } | null = null;
export async function prices(f: typeof fetch = fetch, now = Date.now()): Promise<PriceInfo[]> {
  if (priceCache && now - priceCache.at < 600000) return priceCache.v;
  const out: PriceInfo[] = [];
  for (const c of ['month', 'year'] as Cycle[]) {
    const id = priceId(c);
    if (!id) continue;
    try { const p = await api<Obj>('GET', 'prices/' + id, undefined, f); if (p.active !== false && typeof p.unit_amount === 'number') out.push({ cycle: c, amount: p.unit_amount, currency: String(p.currency || 'brl') }); } catch { /* skip */ }
  }
  priceCache = { at: now, v: out };
  return out;
}
export function resetPriceCache() { priceCache = null; }

export async function publicInfo(f: typeof fetch = fetch) {
  const L = await limits(f);
  return { ready: true, trialDays: trialDays(), pix: pixOn(), prices: await prices(f), limits: L };
}

export async function me(owner: string, f: typeof fetch = fetch) {
  const s = await getSub(owner, f);
  const plan: Plan = planOf(s), L = await limits(f);
  return { plan, status: s ? s.status : 'none', cycle: s?.cycle || null, periodEnd: s?.current_period_end || null, cancelAtEnd: !!s?.cancel_at_period_end, trialEnd: s?.trial_end || null, trialUsed: !!s?.trial_used, canManage: !!s?.customer_id, limits: L[plan] };
}

export type CheckoutResult = { url: string } | { code: 'already' | 'no_price' | 'no_site' };
export async function checkout(who: { id: string; email: string }, cycle: Cycle, f: typeof fetch = fetch): Promise<CheckoutResult> {
  const site = siteUrl();
  if (!site) return { code: 'no_site' };
  const price = priceId(cycle);
  if (!price) return { code: 'no_price' };
  const s = await getSub(who.id, f);
  if (planOf(s) !== 'free') return { code: 'already' };
  let customer = s?.customer_id || '';
  if (!customer) {
    const c = await api<Obj>('POST', 'customers', { email: who.email || undefined, metadata: { owner: who.id } }, f);
    customer = String(c.id);
    await putSub({ owner: who.id, status: s?.status || 'none', customer_id: customer, trial_used: !!s?.trial_used, event_at: s?.event_at || 0 }, f);
  }
  const td = trialDays();
  const body: Obj = {
    mode: 'subscription', customer, client_reference_id: who.id,
    line_items: { 0: { price, quantity: 1 } },
    success_url: site + '/?billing=ok', cancel_url: site + '/?billing=cancel',
    allow_promotion_codes: true, locale: 'auto',
    tax_id_collection: { enabled: true }, customer_update: { name: 'auto' },
    subscription_data: { metadata: { owner: who.id }, trial_period_days: td > 0 && !s?.trial_used ? td : undefined },
  };
  if (pixOn() && cycle === 'month') {
    const p = (await prices(f)).find((x) => x.cycle === 'month');
    body.payment_method_types = { 0: 'card', 1: 'pix' };
    body.payment_method_options = { pix: { mandate_options: { amount_type: 'maximum', payment_schedule: 'monthly', amount: p ? Math.ceil(p.amount * 1.2) : undefined } } };
  }
  const cs = await api<Obj>('POST', 'checkout/sessions', body, f);
  const url = stripeUrl(cs.url);
  if (!url) throw new Error('checkout url');
  return { url };
}

export async function portal(owner: string, f: typeof fetch = fetch): Promise<{ url: string } | { code: 'no_customer' | 'no_site' }> {
  const site = siteUrl();
  if (!site) return { code: 'no_site' };
  const s = await getSub(owner, f);
  if (!s?.customer_id) return { code: 'no_customer' };
  const ps = await api<Obj>('POST', 'billing_portal/sessions', { customer: s.customer_id, return_url: site + '/?billing=back' }, f);
  const url = stripeUrl(ps.url);
  if (!url) throw new Error('portal url');
  return { url };
}

/** Writes the subscription as the payment company sees it now. */
export async function applySubscription(sub: Obj, eventAt: number, f: typeof fetch = fetch): Promise<'saved' | 'stale' | 'no_owner'> {
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id || '';
  let owner = String((sub.metadata || {}).owner || '');
  if (!/^[0-9a-f-]{36}$/i.test(owner)) owner = await ownerByCustomer(customer, f);
  if (!owner) return 'no_owner';
  const prev = await getSub(owner, f);
  if (prev && prev.customer_id && customer && prev.customer_id !== customer) return 'no_owner';
  if (prev && (prev.event_at || 0) > eventAt && prev.sub_id === sub.id) return 'stale';
  if (prev && prev.sub_id && prev.sub_id !== sub.id && planOf(prev) !== 'free' && (sub.status === 'canceled' || sub.status === 'incomplete_expired')) return 'stale';
  const item = (sub.items && sub.items.data && sub.items.data[0]) || {};
  const price = item.price || {};
  const row: SubRow = {
    owner, customer_id: customer || prev?.customer_id || null, sub_id: String(sub.id || ''),
    plan: teamPrices().includes(String(price.id || '')) ? 'team' : 'pro',
    status: String(sub.status || 'none'), price_id: price.id || null, cycle: (price.recurring && price.recurring.interval) || null,
    current_period_end: iso(sub.current_period_end ?? item.current_period_end),
    cancel_at_period_end: !!sub.cancel_at_period_end || !!sub.cancel_at,
    trial_end: iso(sub.trial_end), trial_used: !!prev?.trial_used || !!sub.trial_end || sub.status === 'trialing',
    event_at: Math.max(eventAt, prev?.event_at || 0),
  };
  await putSub(row, f);
  return 'saved';
}

const SUB_EVENTS = new Set(['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'customer.subscription.paused', 'customer.subscription.resumed', 'customer.subscription.trial_will_end']);
/** One webhook event. The subscription is always read again from the payment company, so the order of the events doesn't matter. */
export async function handleEvent(ev: Obj, f: typeof fetch = fetch): Promise<string> {
  const type = String(ev.type || ''), o = (ev.data && ev.data.object) || {}, at = Number(ev.created) || 0;
  let subId = '';
  if (SUB_EVENTS.has(type)) subId = String(o.id || '');
  else if (type === 'checkout.session.completed' && o.mode === 'subscription') subId = String(o.subscription || '');
  else if (type === 'invoice.paid' || type === 'invoice.payment_failed') subId = String(o.subscription || (o.parent && o.parent.subscription_details && o.parent.subscription_details.subscription) || '');
  else return 'ignored';
  if (!/^sub_[A-Za-z0-9]+$/.test(subId)) return 'ignored';
  const sub = await api<Obj>('GET', 'subscriptions/' + subId, undefined, f);
  return applySubscription(sub, at, f);
}

/** On account deletion: stop charging at once. */
export async function cancelFor(owner: string, f: typeof fetch = fetch): Promise<boolean> {
  const s = await getSub(owner, f).catch(() => null);
  if (!s || !s.sub_id || ['canceled', 'incomplete_expired', 'none'].includes(s.status)) return true;
  try { await api('DELETE', 'subscriptions/' + s.sub_id, undefined, f); return true; } catch (e: any) { return e && e.status === 404; }
}
