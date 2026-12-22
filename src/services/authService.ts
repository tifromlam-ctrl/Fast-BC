/*
 * Fast BC: optional sign-in. Visitors use the whole app without an account.
 *
 * mode 'local':    accounts kept in this browser only (localStorage "fastbc.auth"). The password
 *                  is never stored: only a salted PBKDF2-SHA-256 hash (Web Crypto). Good for
 *                  testing the flow; it is NOT real security and nothing leaves the device.
 * mode 'supabase': Supabase Auth (GoTrue REST) with e-mail/password and Google. Needs
 *                  <meta name="fbc-auth" content="supabase">, <meta name="fbc-supabase-url">
 *                  and <meta name="fbc-supabase-anon"> (the public anon key, never a secret).
 */

export type AuthMode = 'local' | 'supabase';
export interface User { email: string; name: string; provider: 'password' | 'google' }
export type AuthErrorCode = 'invalid' | 'exists' | 'wrong' | 'weak' | 'unavailable' | 'network';
export class AuthError extends Error { constructor(public code: AuthErrorCode) { super(code); } }

export interface Auth {
  readonly mode: AuthMode;
  readonly googleReady: boolean;
  current(): User | null;
  /** Local mode: whether an account was already created in this browser. */
  hasAccounts(): boolean;
  signUp(email: string, password: string, name?: string): Promise<User>;
  signIn(email: string, password: string): Promise<User>;
  google(): Promise<void>;
  signOut(): Promise<void>;
  onChange(h: (u: User | null) => void): () => void;
}

export interface AuthOptions { mode?: AuthMode; url?: string; anonKey?: string; storage?: Storage; crypto?: Crypto; fetchImpl?: typeof fetch; redirect?: string }

const KEY = 'fastbc.auth';
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const b64 = (u: Uint8Array) => { let s = ''; u.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };

interface LocalUser { email: string; name: string; salt: string; hash: string }
interface Store { users: LocalUser[]; session: { email: string; name: string; provider: 'password' | 'google' } | null }

export function createAuth(o: AuthOptions = {}): Auth {
  const mode: AuthMode = o.mode === 'supabase' && o.url && o.anonKey ? 'supabase' : 'local';
  const st = o.storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const cr = o.crypto || (typeof crypto !== 'undefined' ? crypto : undefined);
  const f = o.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined);
  const hs = new Set<(u: User | null) => void>();

  const read = (): Store => {
    try { const s = JSON.parse((st && st.getItem(KEY)) || 'null'); if (s && Array.isArray(s.users)) return s; } catch { /* broken store */ }
    return { users: [], session: null };
  };
  const write = (s: Store) => { if (st) st.setItem(KEY, JSON.stringify(s)); };
  const emit = () => { const u = api.current(); hs.forEach((h) => { try { h(u); } catch { /* listener */ } }); };
  const clean = (e: string) => String(e || '').trim().toLowerCase();

  async function hash(pw: string, salt: Uint8Array): Promise<string> {
    if (!cr || !cr.subtle) throw new AuthError('unavailable');
    const k = await cr.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await cr.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: 150000 }, k, 256);
    return b64(new Uint8Array(bits));
  }
  function check(email: string, pw: string) {
    if (!EMAIL.test(email)) throw new AuthError('invalid');
    if (typeof pw !== 'string' || pw.length < 8) throw new AuthError('weak');
  }

  async function sb(path: string, body: unknown): Promise<Record<string, unknown>> {
    if (!f) throw new AuthError('unavailable');
    let r: Response;
    try {
      r = await f(o.url!.replace(/\/$/, '') + path, { method: 'POST', headers: { 'content-type': 'application/json', apikey: o.anonKey! }, body: JSON.stringify(body) });
    } catch { throw new AuthError('network'); }
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) {
      const msg = String(j.msg || j.error_description || j.message || '').toLowerCase();
      throw new AuthError(r.status === 422 && msg.includes('registered') ? 'exists' : r.status === 400 || r.status === 401 ? 'wrong' : 'unavailable');
    }
    return j;
  }
  function sbSession(j: Record<string, unknown>, provider: 'password' | 'google'): User {
    const u = (j.user || j) as Record<string, unknown>, meta = (u.user_metadata || {}) as Record<string, unknown>;
    const user: User = { email: String(u.email || ''), name: String(meta.name || meta.full_name || ''), provider };
    const s = read(); s.session = user; write(s);
    if (st && j.access_token) st.setItem(KEY + '.token', String(j.access_token));
    return user;
  }

  const api: Auth = {
    mode,
    get googleReady() { return mode === 'supabase'; },
    hasAccounts() { return mode === 'local' ? read().users.length > 0 : true; },
    current() { const s = read().session; return s ? { email: s.email, name: s.name, provider: s.provider } : null; },
    async signUp(email, pw, name) {
      email = clean(email); check(email, pw);
      const nm = String(name || '').trim().slice(0, 60);
      if (mode === 'supabase') { const j = await sb('/auth/v1/signup', { email, password: pw, data: { name: nm } }); const u = sbSession(j, 'password'); emit(); return u; }
      const s = read();
      if (s.users.some((x) => x.email === email)) throw new AuthError('exists');
      if (!cr) throw new AuthError('unavailable');
      const salt = cr.getRandomValues(new Uint8Array(16));
      s.users.push({ email, name: nm, salt: b64(salt), hash: await hash(pw, salt) });
      s.session = { email, name: nm, provider: 'password' };
      write(s); emit();
      return api.current()!;
    },
    async signIn(email, pw) {
      email = clean(email);
      if (!EMAIL.test(email)) throw new AuthError('invalid');
      if (mode === 'supabase') { const j = await sb('/auth/v1/token?grant_type=password', { email, password: pw }); const u = sbSession(j, 'password'); emit(); return u; }
      const s = read(), u = s.users.find((x) => x.email === email);
      if (!u) throw new AuthError('wrong');
      const salt = Uint8Array.from(atob(u.salt), (ch) => ch.charCodeAt(0));
      if ((await hash(pw, salt)) !== u.hash) throw new AuthError('wrong');
      s.session = { email, name: u.name, provider: 'password' };
      write(s); emit();
      return api.current()!;
    },
    async google() {
      if (mode !== 'supabase') throw new AuthError('unavailable');
      const back = o.redirect || (typeof location !== 'undefined' ? location.href : '');
      if (typeof location !== 'undefined') location.assign(o.url!.replace(/\/$/, '') + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back));
    },
    async signOut() {
      const s = read(); s.session = null; write(s);
      if (st) st.removeItem(KEY + '.token');
      emit();
    },
    onChange(h) { hs.add(h); return () => { hs.delete(h); }; },
  };
  return api;
}
