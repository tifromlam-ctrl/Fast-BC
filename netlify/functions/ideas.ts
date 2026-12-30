/*
 * Fast Redução de Custo: the shared idea box (Netlify Function + Netlify Blobs).
 *
 * Open to anyone with the link (the factory QR code):
 *   POST {op:"submit", draft}      creates an idea with a CR-YYYY-XXX protocol and status "recebida"
 *   POST {op:"lookup", protocol}   status and evaluator comments only: no name, contact or numbers
 *   POST {op:"snap", snap}         stores a frozen read-only copy of a one page (written once, never changed)
 *   POST {op:"getsnap", id, rev, s} reads that copy (s is the random key in the link)
 *   POST {op:"feedback", id, rev, s, feedback} adds a comment to the copy; the numbers never change
 *   POST {op:"getcfg"}             what the company turned on (doors, goal, monthly list)
 *   POST {op:"board"}              the shared goal and the ideas of the month: title, sector, first name, saving
 * Only for the person in charge (Authorization: Bearer <token> from op "login"):
 *   POST {op:"login", email, password}
 *   POST {op:"list"} | {op:"update", protocol, patch} | {op:"delete", protocol} (admin) | {op:"setcfg", cfg} (admin)
 *
 * Variables: see src/server/respAuth.ts (FBC_AUTH_SECRET, FBC_ADMIN_EMAIL, FBC_ADMIN_PASSWORD...).
 * FBC_ALLOWED_ORIGIN works as in the agent function. The ideas live in the Blobs store "fbc-ideas".
 */
import { getStore } from '@netlify/blobs';
import { authReady, login, verify } from '../../src/server/respAuth';
import {
  LIM, applyPatch, boardView, newIdea, nextProtocol, notifyStatusChange, parseProtocol, publicView, sanitizeCfg, sanitizeDraft, sanitizePatch,
  type CostReductionIdea,
} from '../../src/ideas/ideaModel';
import { addFeedback, sanitizeFeedback, sanitizeSnap, snapKey, type Snapshot } from '../../src/ideas/snapshot';

function json(status: number, body: unknown, origin?: string): Response {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (origin) { headers['access-control-allow-origin'] = origin; headers.vary = 'Origin'; }
  return new Response(JSON.stringify(body), { status, headers });
}
const store = () => getStore({ name: 'fbc-ideas', consistency: 'strong' });
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

async function allKeys(prefix: string): Promise<string[]> {
  const { blobs } = await store().list({ prefix });
  return blobs.map((b) => b.key);
}
const CFG_KEY = 'cfg-v1';
const readCfg = async () => sanitizeCfg(await store().get(CFG_KEY, { type: 'json' }));
async function allIdeas(): Promise<CostReductionIdea[]> {
  const keys = await allKeys('CR-');
  return (await Promise.all(keys.map((k) => store().get(k, { type: 'json' })))).filter(Boolean) as CostReductionIdea[];
}

export default async (req: Request): Promise<Response> => {
  const allowed = process.env.FBC_ALLOWED_ORIGIN || '';
  const origin = req.headers.get('origin') || '';
  if (allowed && origin && origin !== allowed) return json(403, { ok: false, code: 'forbidden' });
  const cors = allowed || undefined;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors ? { 'access-control-allow-origin': cors, 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type, authorization' } : {} });
  if (req.method === 'GET') return json(200, { ready: authReady() }, cors);
  if (req.method !== 'POST') return json(405, { ok: false, code: 'method' }, cors);
  if (!authReady()) return json(503, { ok: false, code: 'not_configured' }, cors);

  const raw = await req.text();
  if (raw.length > LIM.body) return json(413, { ok: false, code: 'too_large' }, cors);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json(400, { ok: false, code: 'bad_request' }, cors); }
  const op = body.op;

  try {
    if (op === 'login') {
      const r = login(body.email, body.password);
      if (!r) return json(401, { ok: false, code: 'wrong' }, cors);
      return json(200, { ok: true, token: r.token, name: r.session.name, role: r.session.role, email: r.session.email, exp: r.session.exp }, cors);
    }
    if (op === 'submit') {
      const d = sanitizeDraft(body.draft);
      if (!d) return json(400, { ok: false, code: 'empty' }, cors);
      const year = new Date().getFullYear(), keys = await allKeys(`CR-${year}-`);
      let proto = nextProtocol(keys, year);
      for (let tries = 0; tries < 25; tries++) {
        const idea = newIdea(d, proto, rid());
        const w = await store().setJSON(proto, idea, { onlyIfNew: true });
        if (w.modified) return json(200, { ok: true, idea: publicView(idea) }, cors);
        proto = nextProtocol([proto], year); // someone took this number a moment ago: try the next one
      }
      return json(503, { ok: false, code: 'busy' }, cors);
    }
    if (op === 'lookup') {
      const p = parseProtocol(body.protocol);
      if (!p) return json(400, { ok: false, code: 'bad_protocol' }, cors);
      const idea = (await store().get(p, { type: 'json' })) as CostReductionIdea | null;
      if (!idea) return json(404, { ok: false, code: 'not_found' }, cors);
      return json(200, { ok: true, idea: publicView(idea) }, cors);
    }

    if (op === 'getcfg') return json(200, { ok: true, cfg: await readCfg() }, cors);
    if (op === 'board') return json(200, { ok: true, board: boardView(await allIdeas(), await readCfg()) }, cors);

    if (op === 'snap') {
      const x = sanitizeSnap(body.snap);
      if (!x) return json(400, { ok: false, code: 'empty' }, cors);
      const w = await store().setJSON(snapKey(x.id, x.rev, x.s) as string, x, { onlyIfNew: true });
      return json(200, { ok: true, created: !!w.modified }, cors);
    }
    if (op === 'getsnap' || op === 'feedback') {
      const k = snapKey(body.id, body.rev, body.s);
      if (!k) return json(400, { ok: false, code: 'bad_protocol' }, cors);
      const x = (await store().get(k, { type: 'json' })) as Snapshot | null;
      if (!x || x.id !== body.id) return json(404, { ok: false, code: 'not_found' }, cors);
      if (op === 'getsnap') return json(200, { ok: true, snap: x }, cors);
      const fb = sanitizeFeedback(body.feedback);
      if (!fb) return json(400, { ok: false, code: 'empty' }, cors);
      const next = addFeedback(x, fb);
      await store().setJSON(k, next);
      return json(200, { ok: true, snap: next }, cors);
    }

    const who = verify(req);
    if (!who) return json(401, { ok: false, code: 'auth' }, cors);
    const author = who.name || (who.role === 'admin' ? 'Responsável' : 'Avaliador');
    if (op === 'setcfg') {
      if (who.role !== 'admin') return json(403, { ok: false, code: 'role' }, cors);
      const c = sanitizeCfg(body.cfg);
      await store().setJSON(CFG_KEY, c);
      return json(200, { ok: true, cfg: c }, cors);
    }
    if (op === 'list') {
      const ideas = await allIdeas();
      ideas.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return json(200, { ok: true, ideas, role: who.role }, cors);
    }
    if (op === 'update' || op === 'delete') {
      const p = parseProtocol(body.protocol);
      if (!p) return json(400, { ok: false, code: 'bad_protocol' }, cors);
      const cur = (await store().get(p, { type: 'json' })) as CostReductionIdea | null;
      if (!cur) return json(404, { ok: false, code: 'not_found' }, cors);
      if (op === 'delete') {
        if (who.role !== 'admin') return json(403, { ok: false, code: 'role' }, cors);
        await store().delete(p);
        return json(200, { ok: true }, cors);
      }
      const next = applyPatch(cur, sanitizePatch(body.patch), author);
      await store().setJSON(p, next);
      if (next.statusHistory.length > cur.statusHistory.length) notifyStatusChange(next, next.statusHistory[next.statusHistory.length - 1]);
      return json(200, { ok: true, idea: next }, cors);
    }
    return json(400, { ok: false, code: 'bad_op' }, cors);
  } catch {
    return json(500, { ok: false, code: 'store' }, cors);
  }
};
