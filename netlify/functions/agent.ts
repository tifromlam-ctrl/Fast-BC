/*
 * Fast BC AI agent (Netlify Function, mode 'netlify').
 *
 * Environment variables (Netlify > Site configuration > Environment variables):
 *   ANTHROPIC_API_KEY    required. Never sent to the browser.
 *   ANTHROPIC_MODEL      required. The Claude model id to use.
 *   ANTHROPIC_FALLBACKS  optional. "default" turns on the server-side fallback for refusals.
 *   FBC_ALLOWED_ORIGIN   optional. If set, only this origin may call the function.
 *   FBC_WEB_SEARCH       optional. "off" disables the market research web search.
 *   FBC_ACCESS_CODE      optional. If set, people must type this code in the app to use the AI.
 *   FBC_AI_PER_DAY       optional. AI and voice calls per visitor per day (default 400, 0 = no limit).
 *   (accounts)           with Supabase on, a signed-in account counts against its plan's daily AI limit
 *                        (table plan_limits); Pro and Empresa plans skip FBC_ACCESS_CODE.
 *   FBC_ENG_OPEN         optional. "on" lets "Fale com o Engenheiro" use the AI without the access code
 *                        (only that prompt), so shop floor phones from the QR code get the AI too.
 *
 * The browser sends {task, input}; the prompts are built here, so the endpoint can't be
 * used as a general-purpose LLM proxy with your key.
 */
import Anthropic from '@anthropic-ai/sdk';
import { codeOk, codeRequired } from '../../src/server/access';
import { allow, allowKey } from '../../src/server/usage';
import { accountOf } from '../../src/server/accountGate';
import { usageStore } from '../../src/server/usageStore';
import { ROLES, type Role,
  advisorInput, buildAdvisorPrompt, sanitizeAdvisor, boxesInput, buildBoxesPrompt, sanitizeBoxes,
  fcrReviewInput, buildFcrReviewPrompt, sanitizeFcrReview, engInput, buildEngineerPrompt, sanitizeEngineerTurn, type EngInput,
  buildBriefingPrompt, buildInterviewPrompt, sanitizeBriefing, sanitizeTurn, LIMITS, TPLS,
  type BriefFacts, type ChatLine, type InterviewInput, type Tpl,
} from '../../src/services/agentPrompts';

function json(status: number, body: unknown, origin?: string): Response {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (origin) { headers['access-control-allow-origin'] = origin; headers.vary = 'Origin'; }
  return new Response(JSON.stringify(body), { status, headers });
}

const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function interviewInput(raw: unknown): InterviewInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const message = s(r.message, LIMITS.story).trim();
  if (!message) return null;
  const history: ChatLine[] = Array.isArray(r.history)
    ? r.history.slice(-LIMITS.history).map((h) => {
      const x = (h || {}) as Record<string, unknown>;
      return { role: x.role === 'assistant' ? 'assistant' : 'user', text: s(x.text, LIMITS.line) } as ChatLine;
    }).filter((h) => h.text)
    : [];
  const tpl = TPLS.includes(r.tpl as Tpl) ? (r.tpl as Tpl) : null;
  const current = r.current && typeof r.current === 'object' ? (r.current as Record<string, unknown>) : {};
  const e = r.engine && typeof r.engine === 'object' ? (r.engine as Record<string, unknown>) : null;
  return {
    lang: r.lang === 'en' ? 'en' : 'pt', tpl, tplLocked: r.tplLocked === true, current, history, message, research: r.research === true, researchTopic: s(r.researchTopic, 120) || undefined,
    engine: e ? { verdict: s(e.verdict, 20), npv: s(e.npv, 40), payback: s(e.payback, 60), breakEven: s(e.breakEven, 20) } : null,
    ...extras(r),
  };
}

/** Board chairs, wizard persona/step and the app's deterministic findings, all optional. */
function extras(r: Record<string, unknown>): Partial<InterviewInput> {
  const o: Partial<InterviewInput> = {};
  const b = r.board as Record<string, unknown> | undefined;
  if (b && Array.isArray(b.roles)) { const roles = b.roles.filter((x) => ROLES.includes(x as Role)).slice(0, 6) as Role[]; if (roles.length) { o.board = { roles }; if (b.quiet === true) o.board.quiet = true; if (ROLES.includes(b.call as Role)) o.board.call = b.call as Role; } }
  if (ROLES.includes(r.persona as Role)) o.persona = r.persona as Role;
  const st = r.step as Record<string, unknown> | undefined;
  if (st && typeof st === 'object') o.step = { id: s(st.id, 20), title: s(st.title, 80), alert: s(st.alert, 400) };
  const g = r.guide as Record<string, unknown> | undefined;
  if (g && typeof g === 'object' && ROLES.includes(g.role as Role)) o.guide = { role: g.role as Role, step: s(g.step, 20), title: s(g.title, 80), brief: g.brief === true };
  if (Array.isArray(r.rules)) o.rules = r.rules.slice(0, 12).map((x) => s(x, 240)).filter(Boolean);
  return o;
}

function briefFacts(raw: unknown): BriefFacts | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const v = r.verdict === 'green' || r.verdict === 'amber' || r.verdict === 'red' ? r.verdict : 'none';
  const pm = typeof r.paybackMonth === 'number' && isFinite(r.paybackMonth) ? Math.round(r.paybackMonth) : null;
  const keys = ['name', 'kind', 'verdictText', 'npv', 'payback', 'capex', 'leadTime', 'ramp', 'rate', 'horizon', 'npv20', 'npv30', 'breakEven', 'monthly', 'lever', 'ref', 'speakers'] as const;
  const f = { lang: r.lang === 'en' ? 'en' : 'pt', verdict: v, paybackMonth: pm } as BriefFacts;
  for (const k of keys) (f as unknown as Record<string, string>)[k] = s(r[k], 200);
  return f;
}

type Block = { type: string; text?: string };
function textOf(msg: { content: Block[] }): string {
  return msg.content.filter((b) => b.type === 'text').map((b) => b.text || '').join('');
}
/** With web search the JSON is in the last text block; earlier blocks may be narration. */
function parseFromBlocks(content: Block[]): unknown {
  const texts = content.filter((b) => b.type === 'text').map((b) => b.text || '');
  for (let i = texts.length - 1; i >= 0; i--) { try { return parseJson(texts[i]); } catch { /* try earlier */ } }
  return parseJson(texts.join(''));
}

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { /* try the outer object */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new SyntaxError('no json');
}

export default async (req: Request): Promise<Response> => {
  const allowed = process.env.FBC_ALLOWED_ORIGIN || '';
  const origin = req.headers.get('origin') || '';
  if (allowed && origin && origin !== allowed) return json(403, { ok: false, code: 'forbidden' });
  const cors = allowed || undefined;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors ? { 'access-control-allow-origin': cors, 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type, x-fbc-code, authorization' } : {} });

  const ready = !!process.env.ANTHROPIC_API_KEY && !!process.env.ANTHROPIC_MODEL;
  if (req.method === 'GET') return json(200, { ready, code: codeRequired(), engOpen: process.env.FBC_ENG_OPEN === 'on' }, cors);
  if (req.method !== 'POST') return json(405, { ok: false, code: 'method' }, cors);
  if (!ready) return json(503, { ok: false, code: 'unavailable', message: 'Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL in Netlify.' }, cors);

  const rawText = await req.text();
  if (rawText.length > LIMITS.body) return json(413, { ok: false, code: 'too_large' }, cors);
  let body: { task?: string; input?: unknown };
  try { body = JSON.parse(rawText); } catch { return json(400, { ok: false, code: 'bad_request' }, cors); }
  const acct = await accountOf(req);
  const paid = !!acct && acct.plan !== 'free';
  if (!paid && !codeOk(req) && !(body.task === 'eng' && process.env.FBC_ENG_OPEN === 'on')) return json(401, { ok: false, code: 'need_code' }, cors);
  if (acct && !(await allowKey(acct.id, acct.perDay, usageStore()))) return json(429, { ok: false, code: 'rate_limited', limit: 'plan', plan: acct.plan }, cors);
  if (!paid && !(await allow(req, usageStore()))) return json(429, { ok: false, code: 'rate_limited', limit: 'daily' }, cors);

  let prompt = '', maxTokens = 2000, research = false;
  const task = body.task;
  let facts: BriefFacts | null = null;
  let advKeys: string[] = [];
  let eng: EngInput | null = null;
  if (task === 'interview') {
    const inp = interviewInput(body.input);
    if (!inp) return json(400, { ok: false, code: 'bad_request' }, cors);
    prompt = buildInterviewPrompt(inp);
    research = inp.research === true && process.env.FBC_WEB_SEARCH !== 'off';
    if (research) maxTokens = 4000;
  } else if (task === 'briefing') {
    facts = briefFacts(body.input);
    if (!facts) return json(400, { ok: false, code: 'bad_request' }, cors);
    prompt = buildBriefingPrompt(facts); maxTokens = 1500;
  } else if (task === 'advisor') {
    const inp = advisorInput(body.input);
    if (!inp) return json(400, { ok: false, code: 'bad_request' }, cors);
    prompt = buildAdvisorPrompt(inp); advKeys = inp.fields.map((f) => f.key); maxTokens = 1500;
    research = inp.research === true && process.env.FBC_WEB_SEARCH !== 'off';
    if (research) maxTokens = 4000;
  } else if (task === 'boxes') {
    const inp = boxesInput(body.input);
    if (!inp) return json(400, { ok: false, code: 'bad_request' }, cors);
    prompt = buildBoxesPrompt(inp); maxTokens = 800;
  } else if (task === 'fcr') {
    const inp = fcrReviewInput(body.input);
    if (!inp) return json(400, { ok: false, code: 'bad_request' }, cors);
    prompt = buildFcrReviewPrompt(inp); maxTokens = 1000;
  } else if (task === 'eng') {
    eng = engInput(body.input);
    if (!eng) return json(400, { ok: false, code: 'bad_request' }, cors);
    prompt = buildEngineerPrompt(eng); maxTokens = 700;
  } else return json(400, { ok: false, code: 'bad_task' }, cors);

  const client = new Anthropic();
  const model = process.env.ANTHROPIC_MODEL as string;
  // Market research: Anthropic's server-side web search tool, only when the app asks for it.
  const tools = research ? [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }] : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const messages: any[] = [{ role: 'user', content: prompt }];
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let msg: any;
    for (let round = 0; round < 3; round++) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const params: any = { model, max_tokens: maxTokens, messages, ...(tools ? { tools } : {}) };
      msg = process.env.ANTHROPIC_FALLBACKS === 'default'
        ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
        : await client.messages.create(params);
      // A long search can pause the turn; send the partial answer back so it continues.
      if (msg.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: msg.content });
    }
    if (msg.stop_reason === 'refusal') return json(200, { ok: false, code: 'refused' }, cors);
    let parsed: unknown;
    try { parsed = tools ? parseFromBlocks(msg.content as Block[]) : parseJson(textOf(msg as { content: Block[] })); } catch { return json(502, { ok: false, code: 'bad_output' }, cors); }
    const data = task === 'interview' ? sanitizeTurn(parsed) : task === 'advisor' ? sanitizeAdvisor(parsed, advKeys) : task === 'boxes' ? sanitizeBoxes(parsed) : task === 'fcr' ? sanitizeFcrReview(parsed) : task === 'eng' ? sanitizeEngineerTurn(parsed, (eng as EngInput).known) : sanitizeBriefing(parsed);
    return json(200, { ok: true, data }, cors);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json(429, { ok: false, code: 'rate_limited' }, cors);
    if (err instanceof Anthropic.AuthenticationError) return json(503, { ok: false, code: 'unavailable', message: 'Invalid ANTHROPIC_API_KEY.' }, cors);
    if (err instanceof Anthropic.BadRequestError) return json(502, { ok: false, code: 'unavailable', message: 'Check ANTHROPIC_MODEL.' }, cors);
    if (err instanceof Anthropic.APIError) return json(502, { ok: false, code: 'unavailable', status: err.status }, cors);
    return json(500, { ok: false, code: 'unavailable' }, cors);
  }
};
