/*
 * Sign-in for the person in charge (Responsável), checked on the server only.
 *
 * Environment variables (Netlify > Site configuration > Environment variables):
 *   FBC_AUTH_SECRET          required. A long random text used to sign the session token.
 *   FBC_ADMIN_EMAIL          required. E-mail of the admin.
 *   FBC_ADMIN_PASSWORD       required. Password of the admin (at least 8 characters).
 *   FBC_ADMIN_NAME           optional. Name shown in the history of the ideas ("Responsável" if empty).
 *   FBC_EVALUATOR_EMAIL      optional. A second login with the role "evaluator".
 *   FBC_EVALUATOR_PASSWORD   optional.
 *   FBC_EVALUATOR_NAME       optional.
 *
 * Nothing here is ever sent to the browser except a signed token that expires in 12 hours.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export type RespRole = 'admin' | 'evaluator';
export interface RespSession { email: string; name: string; role: RespRole; exp: number }

const env = (k: string) => (process.env[k] || '').trim();
const digest = (v: string) => createHash('sha256').update(v, 'utf8').digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const unb64u = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

export const TOKEN_HOURS = 12;

/** True when the server can sign people in. */
export function authReady(): boolean {
  return env('FBC_AUTH_SECRET').length >= 16 && !!env('FBC_ADMIN_EMAIL') && env('FBC_ADMIN_PASSWORD').length >= 8;
}

function accounts(): { email: string; pw: string; name: string; role: RespRole }[] {
  const a = [{ email: env('FBC_ADMIN_EMAIL').toLowerCase(), pw: env('FBC_ADMIN_PASSWORD'), name: env('FBC_ADMIN_NAME'), role: 'admin' as RespRole }];
  if (env('FBC_EVALUATOR_EMAIL') && env('FBC_EVALUATOR_PASSWORD').length >= 8) a.push({ email: env('FBC_EVALUATOR_EMAIL').toLowerCase(), pw: env('FBC_EVALUATOR_PASSWORD'), name: env('FBC_EVALUATOR_NAME'), role: 'evaluator' });
  return a;
}

function sign(payload: string): string { return b64u(createHmac('sha256', env('FBC_AUTH_SECRET')).update(payload).digest()); }

/** Checks e-mail and password; returns a token or null. Every account is compared, so timing says nothing. */
export function login(email: unknown, password: unknown, now = Date.now()): { token: string; session: RespSession } | null {
  if (!authReady()) return null;
  const e = String(email || '').trim().toLowerCase().slice(0, 200), p = String(password || '').slice(0, 200);
  let hit: ReturnType<typeof accounts>[number] | null = null;
  for (const a of accounts()) { const ok = same(e, a.email) && same(p, a.pw); if (ok && !hit) hit = a; }
  if (!hit) return null;
  const session: RespSession = { email: hit.email, name: hit.name || '', role: hit.role, exp: now + TOKEN_HOURS * 3600 * 1000 };
  const body = b64u(JSON.stringify(session));
  return { token: body + '.' + sign(body), session };
}

/** Reads "authorization: Bearer <token>"; returns the session when the signature and the date hold. */
export function verify(req: Request, now = Date.now()): RespSession | null {
  if (!authReady()) return null;
  const h = req.headers.get('authorization') || '';
  const m = /^Bearer\s+([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(h.trim());
  if (!m) return null;
  const want = sign(m[1]);
  if (want.length !== m[2].length || !same(want, m[2])) return null;
  try {
    const s = JSON.parse(unb64u(m[1])) as RespSession;
    if (!s || typeof s.exp !== 'number' || s.exp < now) return null;
    if (s.role !== 'admin' && s.role !== 'evaluator') return null;
    return s;
  } catch { return null; }
}
