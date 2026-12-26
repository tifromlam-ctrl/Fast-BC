/*
 * Payment company (Stripe) for the Fast BC plans. Server side only: the secret key never
 * reaches the browser. No SDK: plain REST calls, so the functions stay small.
 *
 * Env (Netlify > Site configuration > Environment variables):
 *   STRIPE_SECRET_KEY        secret key (sk_live_... or sk_test_... ; a restricted rk_ key also works)
 *   STRIPE_WEBHOOK_SECRET    signing secret of the webhook endpoint (whsec_...)
 *   STRIPE_PRICE_PRO_MONTH   price id of the Pro plan, monthly (price_...)
 *   STRIPE_PRICE_PRO_YEAR    price id of the Pro plan, yearly (optional)
 *   STRIPE_PIX               "on" offers Pix Automático besides the card on the monthly plan
 *   FBC_TRIAL_DAYS           free days before the first charge, once per person (default 7, 0 = none)
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const env = (k: string) => (process.env[k] || '').trim();
export type Cycle = 'month' | 'year';

export function stripeReady(): boolean { return /^(sk|rk)_(live|test)_/.test(env('STRIPE_SECRET_KEY')) && !!priceId('month'); }
export function priceId(c: Cycle): string { const v = env(c === 'year' ? 'STRIPE_PRICE_PRO_YEAR' : 'STRIPE_PRICE_PRO_MONTH'); return /^price_[A-Za-z0-9]+$/.test(v) ? v : ''; }
export function pixOn(): boolean { return env('STRIPE_PIX') === 'on'; }
export function trialDays(): number { const v = env('FBC_TRIAL_DAYS'); if (v === '') return 7; const n = Math.floor(Number(v)); return isFinite(n) && n >= 0 && n <= 90 ? n : 7; }

/** application/x-www-form-urlencoded with Stripe's brackets: {a:{b:1}} -> a[b]=1 */
export function form(o: Record<string, unknown>, pre = ''): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const key = pre ? pre + '[' + k + ']' : k;
    if (typeof v === 'object') { const s = form(v as Record<string, unknown>, key); if (s) out.push(s); }
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}

export class StripeError extends Error { constructor(public status: number, public type: string) { super('stripe ' + status + ' ' + type); } }

export async function api<T = Record<string, unknown>>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: Record<string, unknown>, f: typeof fetch = fetch): Promise<T> {
  const h: Record<string, string> = { authorization: 'Bearer ' + env('STRIPE_SECRET_KEY') };
  let url = 'https://api.stripe.com/v1/' + path, data: string | undefined;
  if (body && method === 'POST') { h['content-type'] = 'application/x-www-form-urlencoded'; data = form(body); }
  else if (body) url += '?' + form(body);
  const r = await f(url, { method, headers: h, body: data });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new StripeError(r.status, String(((j.error || {}) as Record<string, unknown>).type || 'api_error'));
  return j as T;
}

/**
 * Checks the Stripe-Signature header: HMAC-SHA256 of "<t>.<raw body>" with the webhook
 * secret, compared in constant time, and the time stamp no older than 5 minutes.
 */
export function verifySignature(raw: string, header: string, secret = env('STRIPE_WEBHOOK_SECRET'), nowSec = Math.floor(Date.now() / 1000), tolerance = 300): boolean {
  if (!secret || !header || header.length > 2000) return false;
  const parts = header.split(',').map((x) => x.trim());
  const t = Number((parts.find((p) => p.startsWith('t=')) || '').slice(2));
  const sigs = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!isFinite(t) || !t || !sigs.length || Math.abs(nowSec - t) > tolerance) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(t + '.' + raw, 'utf8').digest('hex'), 'utf8');
  return sigs.some((s) => { const got = Buffer.from(s, 'utf8'); return got.length === want.length && timingSafeEqual(got, want); });
}

/** Only addresses on the payment company's own pages go back to the browser. */
export function stripeUrl(u: unknown): string {
  try { const x = new URL(String(u)); return x.protocol === 'https:' && (x.hostname === 'checkout.stripe.com' || x.hostname === 'billing.stripe.com') ? x.href : ''; } catch { return ''; }
}
