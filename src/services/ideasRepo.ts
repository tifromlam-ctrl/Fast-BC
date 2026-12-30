/*
 * Where the ideas live. The app talks only to this interface, so the storage can change
 * (Supabase, BaseTec...) without touching the screens.
 *
 * mode 'local':   this browser's localStorage ("fastbc.ideas"). Good for a demo on one device:
 *                 an idea sent on a phone is NOT seen on another phone or computer.
 * mode 'netlify': /.netlify/functions/ideas (Netlify Blobs). Shared by every device. The person
 *                 in charge signs in on the server (FBC_ADMIN_EMAIL / FBC_ADMIN_PASSWORD).
 */
import {
  applyPatch, boardView, newIdea, nextProtocol, notifyStatusChange, parseProtocol, publicView, sanitizeCfg, sanitizeDraft, sanitizePatch,
  type Board, type CostReductionIdea, type IdeaCfg, type IdeaPatch, type PublicIdea,
} from '../ideas/ideaModel';
import { addFeedback, sanitizeFeedback, sanitizeSnap, snapKey, type Snapshot } from '../ideas/snapshot';

export type RepoMode = 'local' | 'netlify';
export type RepoErrorCode = 'empty' | 'not_found' | 'bad_protocol' | 'auth' | 'wrong' | 'role' | 'network' | 'unavailable' | 'too_large';
export class RepoError extends Error { constructor(public code: RepoErrorCode) { super(code); this.name = 'RepoError'; } }

export interface RespUser { name: string; email: string; role: 'admin' | 'evaluator' }

export interface IdeasRepo {
  readonly mode: RepoMode;
  /** 'missing' when the ideas function exists but its variables are not set. */
  readonly cfg: 'ok' | 'missing' | 'none';
  submit(draft: unknown): Promise<PublicIdea>;
  lookup(protocol: string): Promise<PublicIdea | null>;
  list(): Promise<CostReductionIdea[]>;
  update(protocol: string, patch: IdeaPatch, author: string): Promise<CostReductionIdea>;
  remove(protocol: string): Promise<void>;
  /** Server sign-in (netlify only). */
  login(email: string, password: string): Promise<RespUser>;
  logout(): void;
  session(): RespUser | null;
  /** Frozen read-only copy of a one page (written once). */
  snapPut(snap: unknown): Promise<void>;
  snapGet(id: string, rev: number, s: string): Promise<Snapshot | null>;
  /** Feedback on a copy; the numbers never change. Returns the copy with its feedback. */
  snapFeedback(id: string, rev: number, s: string, fb: unknown): Promise<Snapshot>;
  /** V8.5: what the company turns on (open to read; only the person in charge saves it). */
  getCfg(): Promise<IdeaCfg>;
  setCfg(cfg: unknown): Promise<IdeaCfg>;
  /** V8.5: the shared goal and the ideas of the month, open to everyone. */
  board(): Promise<Board>;
}

const LKEY = 'fastbc.ideas', SKEY = 'fbc.resp', NKEY = 'fastbc.snaps', CKEY = 'fastbc.ideacfg';
export const IDEAS_ENDPOINT = '/.netlify/functions/ideas';
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function createLocalRepo(o: { storage?: Storage; cfg?: 'missing' | 'none' } = {}): IdeasRepo {
  const st = o.storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const read = (): CostReductionIdea[] => {
    try { const v = JSON.parse((st && st.getItem(LKEY)) || 'null'); if (v && Array.isArray(v.items)) return v.items; } catch { /* broken */ }
    return [];
  };
  const write = (items: CostReductionIdea[]) => {
    try { if (st) st.setItem(LKEY, JSON.stringify({ v: 1, items })); } catch { throw new RepoError('too_large'); }
  };
  const snaps = (): Record<string, Snapshot> => {
    try { const v = JSON.parse((st && st.getItem(NKEY)) || 'null'); if (v && typeof v === 'object') return v; } catch { /* broken */ }
    return {};
  };
  const snapWrite = (all: Record<string, Snapshot>) => {
    try { if (st) st.setItem(NKEY, JSON.stringify(all)); } catch { throw new RepoError('too_large'); }
  };
  const cfgRead = (): IdeaCfg => { try { return sanitizeCfg(JSON.parse((st && st.getItem(CKEY)) || 'null')); } catch { return sanitizeCfg(null); } };
  return {
    mode: 'local', cfg: o.cfg || 'none',
    async submit(raw) {
      const d = sanitizeDraft(raw);
      if (!d) throw new RepoError('empty');
      const items = read(), year = new Date().getFullYear();
      const idea = newIdea(d, nextProtocol(items.map((x) => x.protocol), year), rid());
      items.unshift(idea); write(items);
      return publicView(idea);
    },
    async lookup(p) {
      const k = parseProtocol(p);
      if (!k) throw new RepoError('bad_protocol');
      const x = read().find((i) => i.protocol === k);
      return x ? publicView(x) : null;
    },
    async list() { return read(); },
    async update(p, patch, author) {
      const k = parseProtocol(p), items = read(), i = items.findIndex((x) => x.protocol === k);
      if (i < 0) throw new RepoError('not_found');
      const before = items[i], next = applyPatch(before, sanitizePatch(patch), author);
      items[i] = next; write(items);
      if (next.statusHistory.length > before.statusHistory.length) notifyStatusChange(next, next.statusHistory[next.statusHistory.length - 1]);
      return next;
    },
    async remove(p) { const k = parseProtocol(p); write(read().filter((x) => x.protocol !== k)); },
    async login() { throw new RepoError('unavailable'); },
    logout() { /* the local mode uses the app's own sign-in */ },
    session() { return null; },
    async snapPut(raw) {
      const x = sanitizeSnap(raw);
      if (!x) throw new RepoError('empty');
      const all = snaps(), k = snapKey(x.id, x.rev, x.s) as string;
      if (all[k]) return; // written once
      all[k] = x; snapWrite(all);
    },
    async snapGet(id, rev, sk) {
      const k = snapKey(id, rev, sk);
      if (!k) throw new RepoError('bad_protocol');
      const x = snaps()[k];
      return x && x.id === id ? x : null;
    },
    async snapFeedback(id, rev, sk, raw) {
      const k = snapKey(id, rev, sk), fb = sanitizeFeedback(raw);
      if (!k) throw new RepoError('bad_protocol');
      if (!fb) throw new RepoError('empty');
      const all = snaps(), x = all[k];
      if (!x || x.id !== id) throw new RepoError('not_found');
      all[k] = addFeedback(x, fb); snapWrite(all);
      return all[k];
    },
    async getCfg() { return cfgRead(); },
    async setCfg(raw) {
      const c = sanitizeCfg(raw);
      try { if (st) st.setItem(CKEY, JSON.stringify(c)); } catch { throw new RepoError('too_large'); }
      return c;
    },
    async board() { return boardView(read(), cfgRead()); },
  };
}

export function createNetlifyRepo(o: { endpoint?: string; fetchImpl?: typeof fetch; storage?: Storage } = {}): IdeasRepo {
  const ep = o.endpoint || IDEAS_ENDPOINT;
  const st = o.storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const f = o.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined);
  const sess = (): ({ token: string; exp: number } & RespUser) | null => {
    try { const s = JSON.parse((st && st.getItem(SKEY)) || 'null'); if (s && s.token && s.exp > Date.now()) return s; } catch { /* broken */ }
    return null;
  };
  async function call(body: Record<string, unknown>, auth = false): Promise<Record<string, unknown>> {
    if (!f) throw new RepoError('unavailable');
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (auth) { const s = sess(); if (!s) throw new RepoError('auth'); headers.authorization = 'Bearer ' + s.token; }
    let r: Response;
    try { r = await f(ep, { method: 'POST', headers, body: JSON.stringify(body) }); } catch { throw new RepoError('network'); }
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (r.ok && j.ok === true) return j;
    const c = String(j.code || '');
    if (r.status === 401 && auth && st) st.removeItem(SKEY);
    throw new RepoError(c === 'not_found' ? 'not_found' : c === 'wrong' ? 'wrong' : c === 'auth' ? 'auth' : c === 'role' ? 'role' : c === 'bad_protocol' ? 'bad_protocol' : c === 'empty' ? 'empty' : c === 'too_large' ? 'too_large' : 'unavailable');
  }
  return {
    mode: 'netlify', cfg: 'ok',
    async submit(draft) { return (await call({ op: 'submit', draft })).idea as PublicIdea; },
    async lookup(p) {
      const k = parseProtocol(p);
      if (!k) throw new RepoError('bad_protocol');
      try { return (await call({ op: 'lookup', protocol: k })).idea as PublicIdea; } catch (e) { if ((e as RepoError).code === 'not_found') return null; throw e; }
    },
    async list() { return (await call({ op: 'list' }, true)).ideas as CostReductionIdea[]; },
    async update(p, patch) { return (await call({ op: 'update', protocol: p, patch }, true)).idea as CostReductionIdea; },
    async remove(p) { await call({ op: 'delete', protocol: p }, true); },
    async login(email, password) {
      const j = await call({ op: 'login', email, password });
      const u: RespUser = { name: String(j.name || ''), email: String(j.email || ''), role: j.role === 'evaluator' ? 'evaluator' : 'admin' };
      if (st) st.setItem(SKEY, JSON.stringify({ ...u, token: j.token, exp: j.exp }));
      return u;
    },
    logout() { if (st) st.removeItem(SKEY); },
    session() { const s = sess(); return s ? { name: s.name, email: s.email, role: s.role } : null; },
    async snapPut(snap) { await call({ op: 'snap', snap }); },
    async snapGet(id, rev, s) {
      try { return (await call({ op: 'getsnap', id, rev, s })).snap as Snapshot; } catch (e) { if ((e as RepoError).code === 'not_found') return null; throw e; }
    },
    async snapFeedback(id, rev, s, feedback) { return (await call({ op: 'feedback', id, rev, s, feedback })).snap as Snapshot; },
    async getCfg() { return sanitizeCfg((await call({ op: 'getcfg' })).cfg); },
    async setCfg(cfg) { return sanitizeCfg((await call({ op: 'setcfg', cfg }, true)).cfg); },
    async board() { return (await call({ op: 'board' })).board as Board; },
  };
}

/**
 * Inside the Claude app: local. Elsewhere: ask the ideas function. Ready -> netlify;
 * there but not configured -> local with cfg 'missing'; not there -> local.
 */
export async function detectRepo(o: { inClaude?: boolean; fetchImpl?: typeof fetch; endpoint?: string; storage?: Storage; doc?: Document } = {}): Promise<IdeasRepo> {
  const doc = o.doc || (typeof document !== 'undefined' ? document : undefined);
  const forced = doc?.querySelector('meta[name="fbc-ideas"]')?.getAttribute('content') || '';
  if (o.inClaude || forced === 'local') return createLocalRepo({ storage: o.storage });
  const f = o.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined);
  if (!f) return createLocalRepo({ storage: o.storage });
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 5000);
    const r = await f(o.endpoint || IDEAS_ENDPOINT, { method: 'GET', signal: ctl.signal }).finally(() => clearTimeout(tm));
    const b = (await r.json().catch(() => null)) as { ready?: boolean } | null;
    if (r.ok && b && b.ready === true) return createNetlifyRepo({ endpoint: o.endpoint, fetchImpl: o.fetchImpl, storage: o.storage });
    if (r.ok && b && b.ready === false) return createLocalRepo({ storage: o.storage, cfg: 'missing' });
  } catch { /* no function here */ }
  return createLocalRepo({ storage: o.storage });
}
