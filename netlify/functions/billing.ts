/*
 * Fast BC: plans and subscription (V8.1, phase 2).
 *   GET                         -> { ready, trialDays, pix, prices, limits }  (public)
 *   POST {op:"me"}              -> the person's plan, status and limits
 *   POST {op:"checkout",cycle}  -> address of the payment company's checkout page
 *   POST {op:"portal"}          -> address of the page to change card, see invoices or cancel
 * The POSTs need Authorization: Bearer <access token of the person> (Supabase).
 * Env: see src/server/stripe.ts and src/server/supa.ts. URL (set by Netlify) or FBC_SITE_URL.
 */
import { checkout, me, portal, publicInfo } from '../../src/server/billing';
import { stripeReady } from '../../src/server/stripe';
import { supaReady, whoIs } from '../../src/server/supa';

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
  const ready = supaReady() && stripeReady();
  if (req.method === 'GET') {
    if (!ready) return json(200, { ready: false }, cors);
    try { return json(200, await publicInfo(), cors); } catch { return json(200, { ready: false }, cors); }
  }
  if (req.method !== 'POST') return json(405, { ok: false, code: 'method' }, cors);
  if (!ready) return json(503, { ok: false, code: 'not_configured' }, cors);
  const raw = await req.text();
  if (raw.length > 1000) return json(413, { ok: false, code: 'too_large' }, cors);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json(400, { ok: false, code: 'bad_request' }, cors); }
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  try {
    const who = await whoIs(tok);
    if (!who) return json(401, { ok: false, code: 'auth' }, cors);
    if (body.op === 'me') return json(200, { ok: true, data: await me(who.id) }, cors);
    if (body.op === 'checkout') {
      const r = await checkout(who, body.cycle === 'year' ? 'year' : 'month');
      return 'url' in r ? json(200, { ok: true, url: r.url }, cors) : json(409, { ok: false, code: r.code }, cors);
    }
    if (body.op === 'portal') {
      const r = await portal(who.id);
      return 'url' in r ? json(200, { ok: true, url: r.url }, cors) : json(409, { ok: false, code: r.code }, cors);
    }
    return json(400, { ok: false, code: 'bad_op' }, cors);
  } catch { return json(502, { ok: false, code: 'unavailable' }, cors); }
};
