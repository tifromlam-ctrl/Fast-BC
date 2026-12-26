/*
 * The signed-in account behind an AI call (Authorization: Bearer <Supabase token>), with its
 * plan and the plan's daily AI limit. Paid plans use the AI without the access code; every
 * account counts against its own daily limit (plan_limits.ai_per_day).
 */
import { supaReady, whoIs } from './supa';
import { getSub, limits, planOf, type Plan } from './subs';

export interface Acct { id: string; plan: Plan; perDay: number }

export async function accountOf(req: Request, f: typeof fetch = fetch): Promise<Acct | null> {
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!tok || !supaReady()) return null;
  try {
    const who = await whoIs(tok, f);
    if (!who) return null;
    const plan = planOf(await getSub(who.id, f).catch(() => null));
    return { id: who.id, plan, perDay: (await limits(f))[plan].ai_per_day };
  } catch { return null; }
}
