/*
 * Fast BC plans in the browser (V8.1). Talks only to the app's own function
 * /.netlify/functions/billing; the payment company's pages open by address from the server,
 * and only https addresses on checkout.stripe.com or billing.stripe.com are followed.
 */
export type PlanId = 'free' | 'pro' | 'team';
export interface Limits { max_cases: number; ai_per_day: number }
export interface PriceInfo { cycle: 'month' | 'year'; amount: number; currency: string }
export interface BillingInfo { ready: boolean; trialDays?: number; pix?: boolean; prices?: PriceInfo[]; limits?: Record<PlanId, Limits> }
export interface MyPlan { plan: PlanId; status: string; cycle: string | null; periodEnd: string | null; cancelAtEnd: boolean; trialEnd: string | null; trialUsed: boolean; canManage: boolean; limits: Limits }
export type BillingErrorCode = 'offline' | 'auth' | 'already' | 'not_ready' | 'server';
export class BillingError extends Error { constructor(public code: BillingErrorCode) { super(code); } }

export const DEFAULT_LIMITS: Record<PlanId, Limits> = { free: { max_cases: 10, ai_per_day: 20 }, pro: { max_cases: 500, ai_per_day: 400 }, team: { max_cases: 2000, ai_per_day: 1500 } };

export function safeStripeUrl(u: unknown): string {
  try { const x = new URL(String(u)); return x.protocol === 'https:' && (x.hostname === 'checkout.stripe.com' || x.hostname === 'billing.stripe.com') ? x.href : ''; } catch { return ''; }
}

export function createBilling(o: { endpoint?: string; token: () => Promise<string>; fetchImpl?: typeof fetch }) {
  const ep = o.endpoint || '/.netlify/functions/billing';
  const f = () => o.fetchImpl || fetch;
  async function post(body: Record<string, unknown>): Promise<any> {
    let tok = '';
    try { tok = await o.token(); } catch { throw new BillingError('auth'); }
    if (!tok) throw new BillingError('auth');
    let r: Response;
    try { r = await f()(ep, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify(body) }); }
    catch { throw new BillingError('offline'); }
    const j = await r.json().catch(() => null);
    if (r.status === 401) throw new BillingError('auth');
    if (r.status === 503) throw new BillingError('not_ready');
    if (j && j.code === 'already') throw new BillingError('already');
    if (!r.ok || !j || j.ok !== true) throw new BillingError('server');
    return j;
  }
  return {
    async info(): Promise<BillingInfo> {
      try { const r = await f()(ep, { method: 'GET' }); const j = await r.json(); return r.ok && j && j.ready ? j : { ready: false }; } catch { return { ready: false }; }
    },
    async me(): Promise<MyPlan> { return (await post({ op: 'me' })).data; },
    async checkout(cycle: 'month' | 'year'): Promise<string> { const u = safeStripeUrl((await post({ op: 'checkout', cycle })).url); if (!u) throw new BillingError('server'); return u; },
    async portal(): Promise<string> { const u = safeStripeUrl((await post({ op: 'portal' })).url); if (!u) throw new BillingError('server'); return u; },
  };
}
