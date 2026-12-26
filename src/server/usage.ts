/*
 * Daily limit of AI and voice calls per visitor (by network address), so a leaked link can't
 * spend the whole API budget. FBC_AI_PER_DAY sets the limit (default 400; 0 turns it off).
 * Counts are kept in Netlify Blobs under a hash of the address, never the address itself.
 */
import { createHash } from 'node:crypto';

export interface CountStore { get(k: string): Promise<string | null>; set(k: string, v: string): Promise<void> }

export function dailyLimit(): number {
  const v = (process.env.FBC_AI_PER_DAY || '').trim();
  if (v === '') return 400;
  const n = Math.floor(Number(v));
  return isFinite(n) && n >= 0 ? n : 400;
}

export function clientKey(req: Request): string {
  const ip = req.headers.get('x-nf-client-connection-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  return createHash('sha256').update('fbc:' + ip).digest('hex').slice(0, 32);
}

/** True when the call may go on; counts it. */
export async function allow(req: Request, store: CountStore, now = new Date()): Promise<boolean> {
  const lim = dailyLimit();
  if (!lim) return true;
  const k = now.toISOString().slice(0, 10) + '/' + clientKey(req);
  try {
    const n = Number((await store.get(k)) || 0) || 0;
    if (n >= lim) return false;
    await store.set(k, String(n + 1));
  } catch { /* the counter is best effort: a storage hiccup never blocks the app */ }
  return true;
}

/** The same daily counter for a signed-in account, with the limit of its plan. */
export async function allowKey(key: string, lim: number, store: CountStore, now = new Date()): Promise<boolean> {
  if (lim <= 0) return false;
  const k = now.toISOString().slice(0, 10) + '/u/' + createHash('sha256').update('fbc:u:' + key).digest('hex').slice(0, 32);
  try {
    const n = Number((await store.get(k)) || 0) || 0;
    if (n >= lim) return false;
    await store.set(k, String(n + 1));
  } catch { /* best effort */ }
  return true;
}
