/*
 * Fast BC: optional sign-in. Visitors use the whole app without an account.
 *
 * mode 'local':    accounts kept in this browser only (localStorage "fastbc.auth"). The password
 *                  is never stored: only a salted PBKDF2-SHA-256 hash (Web Crypto). Good for
 *                  testing the flow; it is NOT real security and nothing leaves the device.
 * mode 'supabase': Supabase Auth (GoTrue REST) with e-mail/password and Google, e-mail
 *                  confirmation, password recovery and a session that renews itself.
 *                  Turned on by public/config.js (written at build time from the Netlify
 *                  variables SUPABASE_URL and SUPABASE_ANON_KEY) or by the old meta tags
 *                  fbc-auth / fbc-supabase-url / fbc-supabase-anon. The anon key is public by
 *                  design; the data is protected by Row Level Security (supabase/schema.sql).
 */

export type AuthMode = 'local' | 'supabase';
export interface User { id: string; email: string; name: string; provider: 'password' | 'google'; terms: string }
export type AuthErrorCode = 'invalid' | 'exists' | 'wrong' | 'weak' | 'unavailable' | 'network' | 'confirm' | 'expired' | 'rate';
export class AuthError extends Error { constructor(public code: AuthErrorCode) { super(code); } }

/** Version of the terms of use and privacy policy a person accepts. Change it when the texts change. */
export const TERMS_VERSION = '2026-12-26';

export interface Auth {
  readonly mode: AuthMode;
  readonly googleReady: boolean;
  /** True when cases can be saved in the cloud (Supabase mode). */
  readonly cloud: boolean;
  current(): User | null;
  /** Local mode: whether an account was already created in this browser. */
  hasAccounts(): boolean;
  /** Throws AuthError('confirm') when the account was made but the e-mail still has to be confirmed. */
  signUp(email: string, password: string, name?: string, terms?: string): Promise<User>;
  signIn(email: string, password: string): Promise<User>;
  google(): Promise<void>;
  /** Sends the e-mail with the link to choose a new password. */
  recover(email: string): Promise<void>;
  /** Sets a new password for the signed-in person (after the recovery link). */
  setPassword(password: string): Promise<void>;
  /** Records that the signed-in person accepted the terms of this version. */
  acceptTerms(version?: string): Promise<void>;
  /** A valid access token, renewed when it is about to expire; null when signed out or local. */
  token(): Promise<string | null>;
  /** Reads the session that Supabase puts in the address after Google, e-mail confirmation or recovery. */
  fromRedirect(): Promise<'signin' | 'recovery' | 'signup' | null>;
  /** Deletes the account and all its data (server function in Supabase mode). */
  deleteAccount(): Promise<void>;
  signOut(): Promise<void>;
  onChange(h: (u: User | null) => void): () => void;
}

export interface AuthOptions {
  mode?: AuthMode; url?: string; anonKey?: string; storage?: Storage; crypto?: Crypto; fetchImpl?: typeof fetch; redirect?: string;
  /** Netlify function that deletes the account (default /.netlify/functions/account). */
  accountUrl?: string;
  now?: () => number;
  loc?: { hash: string; href: string; assign(u: string): void; replaceHash?(): void };
}

const KEY = 'fastbc.auth';
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const b64 = (u: Uint8Array) => { let s = ''; u.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };

interface LocalUser { email: string; name: string; salt: string; hash: string; terms?: string; id?: string }
interface Session { id?: string; email: string; name: string; provider: 'password' | 'google'; terms?: string }
interface Store { users: LocalUser[]; session: Session | null }
interface Tokens { a: string; r: string; exp: number }

export function createAuth(o: AuthOptions = {}): Auth {
  const mode: AuthMode = o.mode === 'supabase' && o.url && o.anonKey ? 'supabase' : 'local';
  const st = o.storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const cr = o.crypto || (typeof crypto !== 'undefined' ? crypto : undefined);
  const f = o.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined);
  const now = o.now || (() => Date.now());
  const loc = o.loc || (typeof location !== 'undefined' ? {
    get hash() { return location.hash; }, get href() { return location.href; }, assign: (u: string) => location.assign(u),
    replaceHash: () => { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* old browser */ } },
  } : undefined);
  const base = (o.url || '').replace(/\/$/, '');
  const hs = new Set<(u: User | null) => void>();
  let refreshing: Promise<string | null> | null = null;

  const read = (): Store => {
    try { const s = JSON.parse((st && st.getItem(KEY)) || 'null'); if (s && Array.isArray(s.users)) return s; } catch { /* broken store */ }
    return { users: [], session: null };
  };
  const write = (s: Store) => { if (st) st.setItem(KEY, JSON.stringify(s)); };
  const readTok = (): Tokens | null => {
    try { const t = JSON.parse((st && st.getItem(KEY + '.tok')) || 'null'); if (t && t.a) return t; } catch { /* broken */ }
    return null;
  };
  const writeTok = (t: Tokens | null) => { if (!st) return; if (t) st.setItem(KEY + '.tok', JSON.stringify(t)); else st.removeItem(KEY + '.tok'); st.removeItem(KEY + '.token'); };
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

  async function sb(path: string, body: unknown, opt: { method?: string; bearer?: string } = {}): Promise<Record<string, unknown>> {
    if (!f) throw new AuthError('unavailable');
    let r: Response;
    const headers: Record<string, string> = { 'content-type': 'application/json', apikey: o.anonKey! };
    if (opt.bearer) headers.authorization = 'Bearer ' + opt.bearer;
    try {
      r = await f(base + path, { method: opt.method || 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch { throw new AuthError('network'); }
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) {
      const msg = String(j.msg || j.error_description || j.message || j.error_code || '').toLowerCase();
      if (r.status === 429) throw new AuthError('rate');
      if (msg.includes('not confirmed')) throw new AuthError('confirm');
      if (r.status === 422 && (msg.includes('registered') || msg.includes('exists'))) throw new AuthError('exists');
      if (r.status === 422 && (msg.includes('password') || msg.includes('weak'))) throw new AuthError('weak');
      throw new AuthError(r.status === 400 || r.status === 401 || r.status === 403 ? 'wrong' : 'unavailable');
    }
    return j;
  }
  function keepTokens(j: Record<string, unknown>) {
    if (!j.access_token) return;
    const exp = Number(j.expires_at) > 0 ? Number(j.expires_at) * 1000 : now() + (Number(j.expires_in) || 3600) * 1000;
    writeTok({ a: String(j.access_token), r: String(j.refresh_token || ''), exp });
  }
  function sbSession(j: Record<string, unknown>, provider: 'password' | 'google'): User {
    const u = (j.user || j) as Record<string, unknown>, meta = (u.user_metadata || {}) as Record<string, unknown>;
    const ap = (u.app_metadata || {}) as Record<string, unknown>;
    const sess: Session = { id: String(u.id || ''), email: String(u.email || ''), name: String(meta.name || meta.full_name || '').slice(0, 60), provider: ap.provider === 'google' ? 'google' : provider, terms: String(meta.terms || '') };
    const s = read(); s.session = sess; write(s);
    keepTokens(j);
    return api.current()!;
  }
  async function refresh(): Promise<string | null> {
    const t = readTok();
    if (!t || !t.r) return null;
    try {
      const j = await sb('/auth/v1/token?grant_type=refresh_token', { refresh_token: t.r });
      keepTokens(j);
      if (j.user) sbSession(j, 'password');
      return String(j.access_token || '') || null;
    } catch (e) {
      // A refused refresh token means the session is over; a network error keeps it for later.
      if (e instanceof AuthError && e.code === 'wrong') { const s = read(); s.session = null; write(s); writeTok(null); emit(); }
      return null;
    }
  }
  async function mustToken(): Promise<string> {
    const t = await api.token();
    if (!t) throw new AuthError('expired');
    return t;
  }

  const api: Auth = {
    mode,
    get googleReady() { return mode === 'supabase'; },
    get cloud() { return mode === 'supabase'; },
    hasAccounts() { return mode === 'local' ? read().users.length > 0 : true; },
    current() {
      const s = read().session;
      return s ? { id: s.id || (mode === 'local' ? 'local:' + s.email : ''), email: s.email, name: s.name, provider: s.provider, terms: s.terms || '' } : null;
    },
    async signUp(email, pw, name, terms) {
      email = clean(email); check(email, pw);
      const nm = String(name || '').trim().slice(0, 60), tv = String(terms || '').slice(0, 20);
      if (mode === 'supabase') {
        const redirect = o.redirect || (loc ? loc.href.split('#')[0] : '');
        const j = await sb('/auth/v1/signup' + (redirect ? '?redirect_to=' + encodeURIComponent(redirect) : ''), { email, password: pw, data: { name: nm, terms: tv } });
        if (!j.access_token) throw new AuthError('confirm');
        const u = sbSession(j, 'password'); emit(); return u;
      }
      const s = read();
      if (s.users.some((x) => x.email === email)) throw new AuthError('exists');
      if (!cr) throw new AuthError('unavailable');
      const salt = cr.getRandomValues(new Uint8Array(16));
      s.users.push({ email, name: nm, salt: b64(salt), hash: await hash(pw, salt), terms: tv });
      s.session = { email, name: nm, provider: 'password', terms: tv };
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
      s.session = { email, name: u.name, provider: 'password', terms: u.terms || '' };
      write(s); emit();
      return api.current()!;
    },
    async google() {
      if (mode !== 'supabase') throw new AuthError('unavailable');
      const back = o.redirect || (loc ? loc.href.split('#')[0] : '');
      if (loc) loc.assign(base + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back));
    },
    async recover(email) {
      email = clean(email);
      if (!EMAIL.test(email)) throw new AuthError('invalid');
      if (mode !== 'supabase') throw new AuthError('unavailable');
      const back = o.redirect || (loc ? loc.href.split('#')[0] : '');
      await sb('/auth/v1/recover' + (back ? '?redirect_to=' + encodeURIComponent(back) : ''), { email });
    },
    async setPassword(pw) {
      if (typeof pw !== 'string' || pw.length < 8) throw new AuthError('weak');
      if (mode !== 'supabase') throw new AuthError('unavailable');
      const j = await sb('/auth/v1/user', { password: pw }, { method: 'PUT', bearer: await mustToken() });
      if (j.id) { const s = read(); if (s.session) { s.session.id = String(j.id); write(s); } }
    },
    async acceptTerms(version) {
      const v = String(version || TERMS_VERSION).slice(0, 20);
      const s = read();
      if (!s.session) throw new AuthError('expired');
      if (mode === 'supabase') await sb('/auth/v1/user', { data: { terms: v } }, { method: 'PUT', bearer: await mustToken() });
      else { const u = s.users.find((x) => x.email === s.session!.email); if (u) u.terms = v; }
      s.session.terms = v; write(s); emit();
    },
    async token() {
      if (mode !== 'supabase' || !read().session) return null;
      const t = readTok();
      if (!t) return null;
      if (t.exp - now() > 60000) return t.a;
      if (!refreshing) refreshing = refresh().finally(() => { refreshing = null; });
      return refreshing;
    },
    async fromRedirect() {
      if (mode !== 'supabase' || !loc) return null;
      const h = String(loc.hash || '').replace(/^#/, '');
      if (!/(^|&)(access_token|error)=/.test(h)) return null;
      const p = new URLSearchParams(h);
      if (loc.replaceHash) loc.replaceHash();
      if (p.get('error')) return null;
      const a = p.get('access_token') || '';
      const tokens = { access_token: a, refresh_token: p.get('refresh_token') || '', expires_in: p.get('expires_in') || '3600', expires_at: p.get('expires_at') || '' };
      const u = await sb('/auth/v1/user', undefined, { method: 'GET', bearer: a });
      sbSession({ ...tokens, user: u }, 'password');
      emit();
      const ty = p.get('type');
      return ty === 'recovery' ? 'recovery' : ty === 'signup' ? 'signup' : 'signin';
    },
    async deleteAccount() {
      const s = read();
      if (!s.session) throw new AuthError('expired');
      if (mode === 'supabase') {
        if (!f) throw new AuthError('unavailable');
        let r: Response;
        try { r = await f(o.accountUrl || '/.netlify/functions/account', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await mustToken()) }, body: JSON.stringify({ op: 'delete' }) }); }
        catch { throw new AuthError('network'); }
        if (!r.ok) throw new AuthError(r.status === 401 ? 'expired' : 'unavailable');
      } else {
        s.users = s.users.filter((x) => x.email !== s.session!.email);
      }
      s.session = null; write(s); writeTok(null); emit();
    },
    async signOut() {
      const t = mode === 'supabase' ? readTok() : null;
      const s = read(); s.session = null; write(s); writeTok(null);
      emit();
      if (t && f) { try { await f(base + '/auth/v1/logout', { method: 'POST', headers: { apikey: o.anonKey!, authorization: 'Bearer ' + t.a } }); } catch { /* offline: the token just expires */ } }
    },
    onChange(h) { hs.add(h); return () => { hs.delete(h); }; },
  };
  return api;
}
