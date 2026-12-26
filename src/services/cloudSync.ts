/*
 * Fast BC: business cases saved in the cloud (Supabase table public.cases, see supabase/schema.sql).
 *
 * The app keeps working from localStorage as before; this module only copies changes up and
 * down. Rules:
 *  - each case is one row (owner, id) with the whole case as JSON;
 *  - a deleted case becomes a row with deleted = true, so other devices remove it too;
 *  - when the same case changed on two devices, the newest change wins (server clock for the
 *    cloud copy, the time of the local edit for this device);
 *  - nothing here knows the access token: it asks auth.token(), which renews it.
 */

export interface Row { id: string; data: unknown | null; deleted: boolean; updated_at: string }
export interface CaseLike { id: string; example?: boolean; [k: string]: unknown }
export interface SyncMeta { uid: string; at: string; map: Record<string, { h: string; at: string }>; dirty: Record<string, number> }
export type SyncErrorCode = 'offline' | 'auth' | 'quota' | 'server';
export class SyncError extends Error { constructor(public code: SyncErrorCode) { super(code); } }

/** Short stable fingerprint of a case (FNV-1a over its JSON). */
export function hashCase(c: unknown): string {
  const s = JSON.stringify(c) || '';
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + ':' + s.length.toString(36);
}

export const syncable = (c: CaseLike) => !!c && typeof c.id === 'string' && c.id.length > 0 && c.id.length <= 40;

/** Marks the local cases that changed since the last sync, with the time of the change. */
export function markDirty(cases: CaseLike[], meta: SyncMeta, t: number): SyncMeta {
  const dirty = { ...meta.dirty };
  const ids = new Set<string>();
  for (const c of cases) {
    if (!syncable(c)) continue;
    ids.add(c.id);
    const m = meta.map[c.id];
    if (!m || m.h !== hashCase(c)) { if (!dirty[c.id]) dirty[c.id] = t; } else delete dirty[c.id];
  }
  for (const id in meta.map) if (!ids.has(id) && !dirty[id]) dirty[id] = t; // removed here
  return { ...meta, dirty };
}

export interface Plan { cases: CaseLike[]; push: { id: string; data: unknown | null; deleted: boolean }[]; changed: boolean }

/**
 * Merges the rows from the cloud into the local list and says what to upload.
 * `cases` is the local list (examples included, they are kept as they are).
 */
export function plan(cases: CaseLike[], rows: Row[], meta: SyncMeta): Plan {
  const out: CaseLike[] = cases.slice();
  const push: Plan['push'] = [];
  const byId = new Map<string, number>();
  out.forEach((c, i) => { if (syncable(c)) byId.set(c.id, i); });
  const remote = new Map<string, Row>();
  for (const r of rows) if (r && typeof r.id === 'string') remote.set(r.id, r);
  let changed = false;
  const drop = new Set<string>();
  const added: CaseLike[] = [];

  for (const [id, r] of remote) {
    const i = byId.get(id), local = i === undefined ? null : out[i];
    const known = meta.map[id], dirtyAt = meta.dirty[id];
    const rAt = Date.parse(r.updated_at) || 0;
    const remoteNew = !known || known.at !== r.updated_at;
    if (r.deleted || r.data == null) {
      if (local && remoteNew) {
        if (dirtyAt && dirtyAt > rAt) push.push({ id, data: local, deleted: false });
        else { drop.add(id); changed = true; }
      } else if (local && dirtyAt) push.push({ id, data: local, deleted: false });
      continue;
    }
    if (!local) {
      // Deleted on this device: the delete wins unless the cloud copy changed later somewhere else.
      if (known && dirtyAt && (!remoteNew || dirtyAt > rAt)) { push.push({ id, data: null, deleted: true }); continue; }
      added.push(r.data as CaseLike); changed = true; continue;
    }
    if (dirtyAt && (!remoteNew || dirtyAt > rAt)) { push.push({ id, data: local, deleted: false }); continue; }
    if (remoteNew && hashCase(local) !== hashCase(r.data)) { out[i!] = r.data as CaseLike; changed = true; }
  }
  for (const c of out) {
    if (!syncable(c) || remote.has(c.id) || drop.has(c.id)) continue;
    push.push({ id: c.id, data: c, deleted: false });
  }
  for (const id in meta.dirty) {
    if (remote.has(id) || byId.has(id)) continue;
    if (meta.map[id]) push.push({ id, data: null, deleted: true });
  }
  const kept = drop.size ? out.filter((c) => !(syncable(c) && drop.has(c.id))) : out;
  return { cases: added.length ? added.concat(kept) : kept, push, changed };
}

export interface CloudOptions { url: string; anonKey: string; token: () => Promise<string | null>; uid: () => string; fetchImpl?: typeof fetch }

export interface Cloud {
  list(): Promise<Row[]>;
  put(items: Plan['push']): Promise<Row[]>;
  wipe(): Promise<void>;
}

export function createCloud(o: CloudOptions): Cloud {
  const f = o.fetchImpl || fetch.bind(globalThis);
  const base = o.url.replace(/\/$/, '') + '/rest/v1/cases';
  async function call(path: string, init: RequestInit): Promise<unknown> {
    const tok = await o.token();
    if (!tok) throw new SyncError('auth');
    let r: Response;
    try {
      r = await f(base + path, { ...init, headers: { apikey: o.anonKey, authorization: 'Bearer ' + tok, 'content-type': 'application/json', ...(init.headers as Record<string, string> || {}) } });
    } catch { throw new SyncError('offline'); }
    if (r.status === 401 || r.status === 403) throw new SyncError('auth');
    const txt = await r.text();
    if (!r.ok) throw new SyncError(/quota/.test(txt) ? 'quota' : 'server');
    return txt ? JSON.parse(txt) : null;
  }
  return {
    async list() {
      const j = await call('?select=id,data,deleted,updated_at&order=updated_at.desc&limit=1000', { method: 'GET' });
      return Array.isArray(j) ? (j as Row[]) : [];
    },
    async put(items) {
      if (!items.length) return [];
      const owner = o.uid();
      if (!owner) throw new SyncError('auth');
      const body = items.map((x) => ({ owner, id: x.id, data: x.deleted ? null : x.data, deleted: !!x.deleted }));
      const j = await call('?on_conflict=owner,id&select=id,deleted,updated_at', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(body) });
      return Array.isArray(j) ? (j as Row[]) : [];
    },
    async wipe() { await call('?owner=eq.' + encodeURIComponent(o.uid()), { method: 'DELETE' }); },
  };
}

export interface SyncOptions {
  cloud: Cloud;
  uid: () => string;
  getCases: () => CaseLike[];
  /** Gets the new list after a pull changed something. */
  setCases: (cases: CaseLike[]) => void;
  storage?: Storage;
  now?: () => number;
  onState?: (s: SyncState) => void;
}
export interface SyncState { busy: boolean; at: string; error: SyncErrorCode | null }

const MKEY = 'fastbc.sync';

export function createSync(o: SyncOptions) {
  const st = o.storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const now = o.now || (() => Date.now());
  let state: SyncState = { busy: false, at: '', error: null };
  let timer: ReturnType<typeof setTimeout> | null = null, running: Promise<void> | null = null, again = false;
  const blank = (uid: string): SyncMeta => ({ uid, at: '', map: {}, dirty: {} });
  const readMeta = (): SyncMeta => {
    const uid = o.uid();
    try { const m = JSON.parse((st && st.getItem(MKEY)) || 'null'); if (m && m.uid === uid && m.map && m.dirty) return m; } catch { /* broken */ }
    return blank(uid);
  };
  const writeMeta = (m: SyncMeta) => { if (st) st.setItem(MKEY, JSON.stringify(m)); };
  const set = (p: Partial<SyncState>) => { state = { ...state, ...p }; if (o.onState) o.onState(state); };

  async function once() {
    const uid = o.uid();
    if (!uid) return;
    let meta = markDirty(o.getCases(), readMeta(), now());
    const rows = await o.cloud.list();
    const p = plan(o.getCases(), rows, meta);
    if (p.changed) o.setCases(p.cases);
    const back = await o.cloud.put(p.push);
    const map: SyncMeta['map'] = {};
    const all = new Map<string, Row>();
    for (const r of rows) all.set(r.id, r);
    for (const r of back) all.set(r.id, r);
    const cur = new Map(o.getCases().filter(syncable).map((c) => [c.id, c] as [string, CaseLike]));
    for (const [id, r] of all) {
      const c = cur.get(id);
      if (c) map[id] = { h: hashCase(c), at: r.updated_at };
    }
    meta = { uid, at: new Date(now()).toISOString(), map, dirty: {} };
    // Edits made while this sync was running stay marked for the next round.
    meta = markDirty(o.getCases(), meta, now());
    writeMeta(meta);
    set({ at: meta.at, error: null });
  }
  async function run(): Promise<void> {
    if (running) { again = true; return running; }
    set({ busy: true });
    running = (async () => {
      try { do { again = false; await once(); } while (again); }
      catch (e) { set({ error: e instanceof SyncError ? e.code : 'server' }); }
      finally { running = null; set({ busy: false }); }
    })();
    return running;
  }
  return {
    state: () => state,
    /** Full round: pull, merge, push. */
    sync: run,
    /** Called after every local save; waits a little so typing doesn't send a request per key. */
    soon(ms = 2500) {
      if (!o.uid()) return;
      if (st) writeMeta(markDirty(o.getCases(), readMeta(), now()));
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; run(); }, ms);
    },
    /** Ids of the cases that belong to the signed-in account (to clear them from this device at sign-out). */
    ownedIds(): string[] { return Object.keys(readMeta().map); },
    reset() { if (timer) clearTimeout(timer); timer = null; if (st) st.removeItem(MKEY); state = { busy: false, at: '', error: null }; },
  };
}
