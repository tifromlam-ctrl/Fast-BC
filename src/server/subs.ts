/*
 * Subscriptions and plan limits in Supabase, read and written with the service role key
 * (server only). The browser can read its own row but never write it.
 */
const env = (k: string) => (process.env[k] || '').trim();
const base = () => env('SUPABASE_URL').replace(/\/$/, '');
const H = () => { const k = env('SUPABASE_SERVICE_ROLE_KEY'); return { apikey: k, authorization: 'Bearer ' + k, 'content-type': 'application/json' }; };

export type Plan = 'free' | 'pro' | 'team';
export interface SubRow {
  owner: string; plan?: 'pro' | 'team'; status: string; customer_id?: string | null; sub_id?: string | null; price_id?: string | null;
  cycle?: string | null; current_period_end?: string | null; cancel_at_period_end?: boolean; trial_end?: string | null; trial_used?: boolean; event_at?: number;
}
export interface Limits { max_cases: number; ai_per_day: number }
export const DEFAULT_LIMITS: Record<Plan, Limits> = { free: { max_cases: 10, ai_per_day: 20 }, pro: { max_cases: 500, ai_per_day: 400 }, team: { max_cases: 2000, ai_per_day: 1500 } };

/** Same rule as public.plan_of in supabase/schema.sql. */
export function planOf(s: SubRow | null, now = Date.now()): Plan {
  if (!s) return 'free';
  const paid = s.plan === 'team' ? 'team' : 'pro';
  if (s.status === 'active' || s.status === 'trialing') return paid;
  if (s.status === 'past_due') { const e = s.current_period_end ? Date.parse(s.current_period_end) : NaN; if (isNaN(e) || e > now - 7 * 864e5) return paid; }
  return 'free';
}

export async function getSub(owner: string, f: typeof fetch = fetch): Promise<SubRow | null> {
  const r = await f(base() + '/rest/v1/subscriptions?select=*&owner=eq.' + encodeURIComponent(owner), { headers: H() });
  if (!r.ok) throw new Error('subs ' + r.status);
  const a = (await r.json()) as SubRow[];
  return Array.isArray(a) && a[0] ? a[0] : null;
}

export async function ownerByCustomer(customer: string, f: typeof fetch = fetch): Promise<string> {
  if (!/^cus_[A-Za-z0-9]+$/.test(customer)) return '';
  const r = await f(base() + '/rest/v1/subscriptions?select=owner&customer_id=eq.' + encodeURIComponent(customer), { headers: H() });
  if (!r.ok) return '';
  const a = (await r.json().catch(() => [])) as { owner: string }[];
  return a && a[0] ? a[0].owner : '';
}

export async function putSub(row: SubRow, f: typeof fetch = fetch): Promise<void> {
  const r = await f(base() + '/rest/v1/subscriptions?on_conflict=owner', { method: 'POST', headers: { ...H(), prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }) });
  if (!r.ok) throw new Error('subs write ' + r.status);
}

let cache: { at: number; v: Record<Plan, Limits> } | null = null;
/** The limits table, kept for 5 minutes. Falls back to the defaults if it can't be read. */
export async function limits(f: typeof fetch = fetch, now = Date.now()): Promise<Record<Plan, Limits>> {
  if (cache && now - cache.at < 300000) return cache.v;
  const v: Record<Plan, Limits> = JSON.parse(JSON.stringify(DEFAULT_LIMITS));
  try {
    const r = await f(base() + '/rest/v1/plan_limits?select=plan,max_cases,ai_per_day', { headers: H() });
    if (r.ok) for (const x of (await r.json()) as ({ plan: Plan } & Limits)[]) if (v[x.plan]) v[x.plan] = { max_cases: Number(x.max_cases) || 0, ai_per_day: Number(x.ai_per_day) || 0 };
    cache = { at: now, v };
  } catch { /* keep defaults */ }
  return v;
}
export function resetLimitsCache() { cache = null; }
