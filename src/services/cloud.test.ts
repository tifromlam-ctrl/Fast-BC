/* Checks for the cloud accounts (phase 1): sign-in flows, case sync between devices, account deletion, usage limit. Run: npm test
 * Supabase is replaced by a small fake server that answers the same REST calls; the real project is only reached after deploy. */
import assert from 'node:assert/strict';
import { createAuth, AuthError } from './authService';
import { createCloud, createSync, hashCase, markDirty, plan, type Row, type SyncMeta, type CaseLike } from './cloudSync';
import { allow, clientKey } from '../server/usage';
import { whoIs, deleteAccount } from '../server/supa';

let n = 0;
const test = async (name: string, fn: () => unknown) => { await fn(); n++; console.log('ok', name); };
const mem = (): Storage => { const m = new Map<string, string>(); return { getItem: (k) => (m.has(k) ? (m.get(k) as string) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: () => null, get length() { return m.size; } } as Storage; };
const res = (status: number, body: unknown) => new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Fake Supabase: GoTrue (signup, password, refresh, user, logout) and PostgREST on /rest/v1/cases with owner checks. */
function fakeSupabase(opts: { confirm?: boolean } = {}) {
  let clock = Date.parse('2026-12-26T03:00:00Z');
  const users = new Map<string, { id: string; email: string; pw: string; meta: Record<string, unknown>; confirmed: boolean }>();
  const tokens = new Map<string, string>(); // access token -> user id
  const refresh = new Map<string, string>();
  const rows = new Map<string, { owner: string; id: string; data: unknown; deleted: boolean; updated_at: string }>();
  const log: string[] = [];
  let seq = 0;
  const issue = (uid: string) => { const a = 'at' + (++seq), r = 'rt' + seq; tokens.set(a, uid); refresh.set(r, uid); const u = [...users.values()].find((x) => x.id === uid)!; return { access_token: a, refresh_token: r, expires_in: 3600, user: { id: uid, email: u.email, user_metadata: u.meta, app_metadata: { provider: 'email' } } }; };
  const f = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url), m = (init.method || 'GET').toUpperCase(), h = (init.headers || {}) as Record<string, string>;
    const body = init.body ? JSON.parse(String(init.body)) : null;
    const who = tokens.get(String(h.authorization || '').replace('Bearer ', ''));
    log.push(m + ' ' + u.pathname + u.search);
    if (u.pathname === '/auth/v1/signup') {
      if ([...users.values()].some((x) => x.email === body.email)) return res(422, { msg: 'User already registered' });
      const id = '00000000-0000-4000-8000-' + String(users.size + 1).padStart(12, '0');
      users.set(body.email, { id, email: body.email, pw: body.password, meta: body.data || {}, confirmed: !opts.confirm });
      return opts.confirm ? res(200, { id, email: body.email, user_metadata: body.data }) : res(200, issue(id));
    }
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') {
      const x = users.get(body.email);
      if (!x || x.pw !== body.password) return res(400, { error_description: 'Invalid login credentials' });
      if (!x.confirmed) return res(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
      return res(200, issue(x.id));
    }
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'refresh_token') {
      const id = refresh.get(body.refresh_token);
      if (!id) return res(400, { error_description: 'Invalid Refresh Token' });
      refresh.delete(body.refresh_token);
      return res(200, issue(id));
    }
    if (u.pathname === '/auth/v1/user') {
      if (!who) return res(401, { msg: 'invalid' });
      const x = [...users.values()].find((y) => y.id === who)!;
      if (m === 'PUT') { if (body.data) Object.assign(x.meta, body.data); if (body.password) x.pw = body.password; }
      return res(200, { id: x.id, email: x.email, user_metadata: x.meta, app_metadata: { provider: 'email' } });
    }
    if (u.pathname === '/auth/v1/recover') return res(200, {});
    if (u.pathname === '/auth/v1/logout') { tokens.delete(String(h.authorization).replace('Bearer ', '')); return res(204, undefined); }
    if (u.pathname === '/rest/v1/cases') {
      if (!who) return res(401, { message: 'JWT' });
      if (m === 'GET') return res(200, [...rows.values()].filter((r) => r.owner === who).map(({ id, data, deleted, updated_at }) => ({ id, data, deleted, updated_at })));
      if (m === 'POST') {
        const out = [];
        for (const r of body) {
          if (r.owner !== who) return res(403, { message: 'new row violates row-level security policy' });
          clock += 1000;
          const row = { owner: who, id: r.id, data: r.data, deleted: !!r.deleted, updated_at: new Date(clock).toISOString() };
          rows.set(who + '/' + r.id, row); out.push({ id: row.id, deleted: row.deleted, updated_at: row.updated_at });
        }
        return res(201, out);
      }
      if (m === 'DELETE') { for (const [k, r] of rows) if (r.owner === who) rows.delete(k); return res(204, undefined); }
    }
    return res(404, {});
  }) as unknown as typeof fetch;
  return { f, users, rows, log, refresh, tick: (ms: number) => { clock += ms; } };
}

const URL0 = 'https://demo.supabase.co', ANON = 'anon-public';
function device(sb: ReturnType<typeof fakeSupabase>, now: { t: number }) {
  const storage = mem();
  const auth = createAuth({ mode: 'supabase', url: URL0, anonKey: ANON, storage, fetchImpl: sb.f, now: () => now.t, loc: { hash: '', href: 'https://app.example/', assign: () => {} } });
  let cases: CaseLike[] = [];
  const cloud = createCloud({ url: URL0, anonKey: ANON, token: () => auth.token(), uid: () => (auth.current() || { id: '' }).id, fetchImpl: sb.f });
  const sync = createSync({ cloud, uid: () => (auth.current() || { id: '' }).id, getCases: () => cases, setCases: (L) => { cases = L; }, storage, now: () => now.t });
  return { auth, sync, get cases() { return cases; }, set cases(v: CaseLike[]) { cases = v; } };
}

(async () => {
  await test('case fingerprint is stable and changes with the content', () => {
    const a = { id: 'x1', name: 'Loja', v: 2 };
    assert.equal(hashCase(a), hashCase({ id: 'x1', name: 'Loja', v: 2 }));
    assert.notEqual(hashCase(a), hashCase({ ...a, v: 3 }));
  });

  await test('merge plan: new, pulled, deleted, newest wins', () => {
    const meta: SyncMeta = { uid: 'u', at: '', map: { k: { h: hashCase({ id: 'k', v: 1 }), at: '2026-12-26T01:00:00Z' }, gone: { h: 'z', at: '2026-12-26T01:00:00Z' } }, dirty: {} };
    const local: CaseLike[] = [{ id: 'ex', example: true }, { id: 'new1', v: 1 }, { id: 'k', v: 1 }];
    const rows: Row[] = [{ id: 'far', data: { id: 'far', v: 9 }, deleted: false, updated_at: '2026-12-26T02:00:00Z' }, { id: 'k', data: { id: 'k', v: 5 }, deleted: false, updated_at: '2026-12-26T02:00:00Z' }, { id: 'gone', data: { id: 'gone' }, deleted: false, updated_at: '2026-12-26T01:00:00Z' }];
    const m2 = markDirty(local, meta, Date.parse('2026-12-26T02:30:00Z'));
    assert.ok(m2.dirty.gone, 'case removed here is marked');
    const p = plan(local, rows, m2);
    const ids = p.cases.map((c) => c.id);
    assert.ok(ids.includes('far'), 'case from the other device comes in');
    assert.equal((p.cases.find((c) => c.id === 'k') as CaseLike).v, 5, 'unchanged here, changed there: cloud copy wins');
    assert.ok(p.push.some((x) => x.id === 'ex'), 'a case started from a template is uploaded too');
    assert.ok(p.push.some((x) => x.id === 'new1' && !x.deleted), 'new case is uploaded');
    assert.ok(p.push.some((x) => x.id === 'gone' && x.deleted), 'deleted case goes up as deleted');
    // Both changed: the later edit wins.
    const meta2: SyncMeta = { uid: 'u', at: '', map: { k: { h: 'old', at: '2026-12-26T01:00:00Z' } }, dirty: { k: Date.parse('2026-12-26T03:00:00Z') } };
    const p2 = plan([{ id: 'k', v: 7 }], [{ id: 'k', data: { id: 'k', v: 5 }, deleted: false, updated_at: '2026-12-26T02:00:00Z' }], meta2);
    assert.ok(p2.push.some((x) => x.id === 'k' && (x.data as CaseLike).v === 7));
    const p3 = plan([{ id: 'k', v: 7 }], [{ id: 'k', data: { id: 'k', v: 5 }, deleted: false, updated_at: '2026-12-26T04:00:00Z' }], meta2);
    assert.equal((p3.cases[0] as CaseLike).v, 5);
    // Deleted on the other device, untouched here: removed here.
    const meta3: SyncMeta = { uid: 'u', at: '', map: { k: { h: hashCase({ id: 'k', v: 1 }), at: '2026-12-26T01:00:00Z' } }, dirty: {} };
    const p4 = plan([{ id: 'k', v: 1 }], [{ id: 'k', data: null, deleted: true, updated_at: '2026-12-26T02:00:00Z' }], meta3);
    assert.equal(p4.cases.length, 0);
  });

  await test('sign-up asks for e-mail confirmation when Supabase requires it', async () => {
    const sb = fakeSupabase({ confirm: true }), now = { t: Date.now() };
    const d = device(sb, now);
    await assert.rejects(d.auth.signUp('ana@empresa.com', 'segredo123', 'Ana', '2026-12-26'), (e: AuthError) => e.code === 'confirm');
    assert.equal(d.auth.current(), null);
    await assert.rejects(d.auth.signIn('ana@empresa.com', 'segredo123'), (e: AuthError) => e.code === 'confirm');
    sb.users.get('ana@empresa.com')!.confirmed = true;
    const u = await d.auth.signIn('ana@empresa.com', 'segredo123');
    assert.equal(u.terms, '2026-12-26');
    assert.match(u.id, /^0{8}-/);
  });

  await test('session renews itself and ends when the refresh is refused', async () => {
    const sb = fakeSupabase(), now = { t: Date.now() };
    const d = device(sb, now);
    await d.auth.signUp('bia@empresa.com', 'segredo123', 'Bia', 'v1');
    const t1 = await d.auth.token();
    now.t += 3590 * 1000;
    const t2 = await d.auth.token();
    assert.ok(t1 && t2 && t1 !== t2, 'token renewed near expiry');
    sb.refresh.clear();
    now.t += 3590 * 1000;
    assert.equal(await d.auth.token(), null, 'refused refresh ends the session');
    assert.equal(d.auth.current(), null);
  });

  await test('recovery link opens the new password form and saves it', async () => {
    const sb = fakeSupabase(), now = { t: Date.now() };
    const pre = device(sb, now);
    await pre.auth.signUp('caio@empresa.com', 'segredo123', '', 'v1');
    const access = (await pre.auth.token())!;
    let cleared = false;
    const storage = mem();
    const auth = createAuth({ mode: 'supabase', url: URL0, anonKey: ANON, storage, fetchImpl: sb.f, loc: { hash: '#access_token=' + access + '&refresh_token=rtx&expires_in=3600&type=recovery', href: 'https://app.example/#x', assign: () => {}, replaceHash: () => { cleared = true; } } });
    assert.equal(await auth.fromRedirect(), 'recovery');
    assert.ok(cleared, 'tokens are removed from the address bar');
    assert.equal(auth.current()!.email, 'caio@empresa.com');
    await auth.setPassword('novaSenha99');
    assert.equal(sb.users.get('caio@empresa.com')!.pw, 'novaSenha99');
    await assert.rejects(auth.setPassword('curta'), (e: AuthError) => e.code === 'weak');
  });

  await test('terms accepted after Google sign-in are saved on the account', async () => {
    const sb = fakeSupabase(), now = { t: Date.now() };
    const d = device(sb, now);
    await d.auth.signUp('duda@empresa.com', 'segredo123', '', '');
    assert.equal(d.auth.current()!.terms, '');
    await d.auth.acceptTerms('2026-12-26');
    assert.equal(d.auth.current()!.terms, '2026-12-26');
    assert.equal(sb.users.get('duda@empresa.com')!.meta.terms, '2026-12-26');
  });

  await test('two devices share cases: create, edit, delete', async () => {
    const sb = fakeSupabase(), now = { t: Date.parse('2026-12-26T03:00:00Z') };
    const A = device(sb, now), B = device(sb, now);
    await A.auth.signUp('eva@empresa.com', 'segredo123', 'Eva', 'v1');
    await B.auth.signIn('eva@empresa.com', 'segredo123');
    A.cases = [{ id: 'c1', name: 'Restaurante', example: true, v: 1 }];
    await A.sync.sync();
    assert.equal(A.sync.state().error, null);
    assert.equal(sb.rows.size, 1);
    const row = [...sb.rows.values()][0];
    assert.equal(row.owner, A.auth.current()!.id);
    await B.sync.sync();
    assert.deepEqual(B.cases.map((c) => c.name), ['Restaurante']);
    now.t += 60000;
    B.cases[0] = { ...B.cases[0], v: 2 };
    B.sync.soon(0);
    await new Promise((r) => setTimeout(r, 20));
    await B.sync.sync();
    await A.sync.sync();
    assert.equal(A.cases.find((c) => c.id === 'c1')!.v, 2, 'edit made on B shows on A');
    now.t += 60000;
    A.cases = A.cases.filter((c) => c.id !== 'c1');
    await A.sync.sync();
    await B.sync.sync();
    assert.equal(B.cases.length, 0, 'delete made on A removes it on B');
    assert.equal([...sb.rows.values()][0].deleted, true);
    assert.deepEqual(A.sync.ownedIds(), []);
  });

  await test('another account on the same server never gets the first one\'s cases', async () => {
    const sb = fakeSupabase(), now = { t: Date.now() };
    const A = device(sb, now), C = device(sb, now);
    await A.auth.signUp('fabi@empresa.com', 'segredo123', '', 'v1');
    A.cases = [{ id: 'p1', name: 'Privado' }];
    await A.sync.sync();
    await C.auth.signUp('gil@outra.com', 'segredo123', '', 'v1');
    await C.sync.sync();
    assert.equal(C.cases.length, 0);
    // A forged owner is refused by the policy.
    const forged = createCloud({ url: URL0, anonKey: ANON, token: () => C.auth.token(), uid: () => A.auth.current()!.id, fetchImpl: sb.f });
    await assert.rejects(forged.put([{ id: 'p1', data: { hack: 1 }, deleted: false }]));
    assert.equal(([...sb.rows.values()][0].data as CaseLike).name, 'Privado');
  });

  await test('sync reports no connection without losing local cases', async () => {
    const sb = fakeSupabase(), now = { t: Date.now() };
    const A = device(sb, now);
    await A.auth.signUp('hugo@empresa.com', 'segredo123', '', 'v1');
    const off = createSync({ cloud: createCloud({ url: URL0, anonKey: ANON, token: () => A.auth.token(), uid: () => A.auth.current()!.id, fetchImpl: (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch }), uid: () => A.auth.current()!.id, getCases: () => [{ id: 'z1', v: 1 }], setCases: () => { throw new Error('must not replace'); }, storage: mem() });
    await off.sync();
    assert.equal(off.state().error, 'offline');
  });

  await test('account deletion calls the server with the person\'s own token and signs out', async () => {
    const sb = fakeSupabase(), now = { t: Date.now() };
    const calls: { url: string; auth: string }[] = [];
    const f = (async (url: string, init: RequestInit = {}) => {
      if (url === '/.netlify/functions/account') { calls.push({ url, auth: String((init.headers as Record<string, string>).authorization) }); return res(200, { ok: true }); }
      return sb.f(url, init);
    }) as unknown as typeof fetch;
    const auth = createAuth({ mode: 'supabase', url: URL0, anonKey: ANON, storage: mem(), fetchImpl: f, now: () => now.t, loc: { hash: '', href: 'https://app.example/', assign: () => {} } });
    await auth.signUp('ines@empresa.com', 'segredo123', '', 'v1');
    const tok = await auth.token();
    await auth.deleteAccount();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].auth, 'Bearer ' + tok);
    assert.equal(auth.current(), null);
  });

  await test('server: account function checks the token with Supabase, then deletes cases and user', async () => {
    process.env.SUPABASE_URL = URL0; process.env.SUPABASE_ANON_KEY = ANON; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-secret';
    const seen: string[] = [];
    const f = (async (url: string, init: RequestInit = {}) => {
      const h = (init.headers || {}) as Record<string, string>;
      seen.push((init.method || 'GET') + ' ' + url.replace(URL0, '') + ' ' + (h.authorization === 'Bearer service-secret' ? 'service' : 'user'));
      if (url.endsWith('/auth/v1/user')) return h.authorization === 'Bearer good' ? res(200, { id: '11111111-2222-4333-8444-555555555555', email: 'j@x.com' }) : res(401, {});
      return res(200, {});
    }) as unknown as typeof fetch;
    assert.equal(await whoIs('bad', f), null);
    const who = await whoIs('good', f);
    assert.equal(who!.id, '11111111-2222-4333-8444-555555555555');
    assert.ok(await deleteAccount(who!.id, f));
    assert.deepEqual(seen.slice(-2), ['DELETE /rest/v1/cases?owner=eq.11111111-2222-4333-8444-555555555555 service', 'DELETE /auth/v1/admin/users/11111111-2222-4333-8444-555555555555 service']);
  });

  await test('server: daily AI limit per visitor, address kept only as a hash', async () => {
    const m = new Map<string, string>();
    const store = { get: async (k: string) => m.get(k) || null, set: async (k: string, v: string) => { m.set(k, v); } };
    const req = (ip: string) => new Request('https://x/', { headers: { 'x-nf-client-connection-ip': ip } });
    process.env.FBC_AI_PER_DAY = '3';
    const day = new Date('2026-12-26T12:00:00Z');
    assert.ok(await allow(req('10.0.0.1'), store, day));
    assert.ok(await allow(req('10.0.0.1'), store, day));
    assert.ok(await allow(req('10.0.0.1'), store, day));
    assert.equal(await allow(req('10.0.0.1'), store, day), false);
    assert.ok(await allow(req('10.0.0.2'), store, day), 'another visitor is not affected');
    assert.ok(await allow(req('10.0.0.1'), store, new Date('2026-12-27T00:00:01Z')), 'new day starts over');
    assert.ok(![...m.keys()].some((k) => k.includes('10.0.0')), 'no raw address stored');
    assert.notEqual(clientKey(req('10.0.0.1')), clientKey(req('10.0.0.2')));
    process.env.FBC_AI_PER_DAY = '0';
    for (let i = 0; i < 10; i++) assert.ok(await allow(req('10.0.0.1'), store, day));
    delete process.env.FBC_AI_PER_DAY;
  });

  await test('local test mode still works offline and deletes its own account', async () => {
    const auth = createAuth({ mode: 'local', storage: mem() });
    assert.equal(auth.cloud, false);
    await auth.signUp('lu@empresa.com', 'segredo123', 'Lu', 'v1');
    assert.equal(auth.current()!.terms, 'v1');
    assert.equal(await auth.token(), null);
    await assert.rejects(auth.recover('lu@empresa.com'), (e: AuthError) => e.code === 'unavailable');
    await auth.deleteAccount();
    assert.equal(auth.current(), null);
    await assert.rejects(auth.signIn('lu@empresa.com', 'segredo123'), (e: AuthError) => e.code === 'wrong');
  });

  console.log(n + ' cloud tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
