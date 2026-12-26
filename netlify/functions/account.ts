/*
 * Fast BC: account operations that need the server (mode Supabase).
 *   POST {op:"delete"} with Authorization: Bearer <access token of the person>
 *     stops their subscription (if any), then deletes all their cases and their account. Data protection law: the right to deletion.
 * Env: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (see src/server/supa.ts),
 *      FBC_ALLOWED_ORIGIN (optional).
 */
import { deleteAccount, supaReady, whoIs } from '../../src/server/supa';
import { cancelFor } from '../../src/server/billing';
import { stripeReady } from '../../src/server/stripe';

function json(status: number, body: unknown, origin?: string): Response {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (origin) { headers['access-control-allow-origin'] = origin; headers.vary = 'Origin'; }
  return new Response(JSON.stringify(body), { status, headers });
}

export default async (req: Request): Promise<Response> => {
  const allowed = process.env.FBC_ALLOWED_ORIGIN || '';
  const origin = req.headers.get('origin') || '';
  if (allowed && origin && origin !== allowed) return json(403, { ok: false, code: 'forbidden' });
  const cors = allowed || undefined;
  if (req.method === 'GET') return json(200, { ready: supaReady() }, cors);
  if (req.method !== 'POST') return json(405, { ok: false, code: 'method' }, cors);
  if (!supaReady()) return json(503, { ok: false, code: 'not_configured' }, cors);
  const raw = await req.text();
  if (raw.length > 2000) return json(413, { ok: false, code: 'too_large' }, cors);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json(400, { ok: false, code: 'bad_request' }, cors); }
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  try {
    const who = await whoIs(tok);
    if (!who) return json(401, { ok: false, code: 'auth' }, cors);
    if (body.op === 'delete') {
      if (stripeReady() && !(await cancelFor(who.id))) return json(502, { ok: false, code: 'unavailable' }, cors);
      const ok = await deleteAccount(who.id);
      return ok ? json(200, { ok: true }, cors) : json(502, { ok: false, code: 'unavailable' }, cors);
    }
    return json(400, { ok: false, code: 'bad_op' }, cors);
  } catch { return json(502, { ok: false, code: 'unavailable' }, cors); }
};
