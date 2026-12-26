/*
 * Fast BC: every text/extraction call to the AI goes through this file.
 *
 * mode 'artifact': the Claude app's own "sample" capability (real Claude call,
 *                  consented by the user on claude.ai). No key in the page.
 * mode 'netlify':  POST /.netlify/functions/agent. The API key lives only in the
 *                  server's environment (ANTHROPIC_API_KEY). The server owns the
 *                  prompts, so the endpoint is not an open LLM proxy.
 *
 * There is no third mode: if neither is available the agent is null and the UI
 * says so honestly. No keyword matching, no canned answers.
 */
import {
  buildAdvisorPrompt, buildBriefingPrompt, buildInterviewPrompt, sanitizeAdvisor, sanitizeBriefing, sanitizeTurn,
  buildBoxesPrompt, sanitizeBoxes, type BoxesInput, type BoxesAnswer,
  buildFcrReviewPrompt, sanitizeFcrReview, type FcrReviewInput, type FcrReviewAnswer,
  buildEngineerPrompt, sanitizeEngineerTurn, engInput, type EngTurn,
  type AdvisorAnswer, type AdvisorInput, type AgentTurn, type BriefFacts, type BriefScript, type InterviewInput,
} from './agentPrompts';

export type AgentMode = 'artifact' | 'netlify';
export type AgentErrorCode = 'not_granted' | 'rate_limited' | 'unavailable' | 'bad_output' | 'refused' | 'network' | 'need_code';

export class AgentError extends Error {
  code: AgentErrorCode;
  constructor(code: AgentErrorCode, message?: string) { super(message || code); this.code = code; this.name = 'AgentError'; }
}

/** Minimal shape of the Claude app's sample capability. */
export interface SampleFn {
  (input: unknown, opts?: Record<string, unknown>): Promise<{ text: string; truncated?: boolean }>;
  json: (input: unknown, opts?: Record<string, unknown>) => Promise<unknown>;
}

export interface AgentOptions {
  mode: AgentMode;
  sample?: SampleFn | null;
  endpoint?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Netlify only: returns the access code the person typed (FBC_ACCESS_CODE on the server). */
  code?: () => string;
  /** Access token of the signed-in account (cloud mode), so the server applies its plan. */
  bearer?: () => Promise<string> | string;
  needsCode?: boolean;
  /** Netlify only: the Engenheiro may use the AI without the code (FBC_ENG_OPEN=on). */
  engOpen?: boolean;
}

export interface Agent {
  mode: AgentMode;
  interview(input: InterviewInput, signal?: AbortSignal): Promise<AgentTurn>;
  briefing(facts: BriefFacts, signal?: AbortSignal): Promise<BriefScript>;
  advisor(input: AdvisorInput, signal?: AbortSignal): Promise<AdvisorAnswer>;
  /** V6.2: the boxes that make up a fixed cost the user named. No values: the user types them. */
  boxes(input: BoxesInput, signal?: AbortSignal): Promise<BoxesAnswer>;
  /** V7.0: the Project Manager's and the Risk Manager's review of a cost reduction idea. */
  fcrReview(input: FcrReviewInput, signal?: AbortSignal): Promise<FcrReviewAnswer>;
  /** V7.2: one turn of "Fale com o Engenheiro" (one question at a time). */
  engineer(input: unknown, signal?: AbortSignal): Promise<EngTurn>;
  /** True when the server asks for an access code before using the AI. */
  needsCode: boolean;
  /** True when the Engenheiro may use the AI without the code. */
  engOpen: boolean;
}

export const DEFAULT_ENDPOINT = '/.netlify/functions/agent';

function mapSampleError(err: unknown): AgentError {
  if (err instanceof AgentError) return err;
  const code = (err as { code?: string } | null)?.code;
  if (code === 'not_granted') return new AgentError('not_granted');
  if (code === 'rate_limited') return new AgentError('rate_limited');
  if (err instanceof SyntaxError) return new AgentError('bad_output');
  return new AgentError('unavailable', (err as Error)?.message);
}

function parseLoose(text: string): unknown {
  const s = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch { /* fall through */ }
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* fall through */ } }
  throw new AgentError('bad_output');
}

export function createAgent(o: AgentOptions): Agent {
  const endpoint = o.endpoint || DEFAULT_ENDPOINT;
  const timeoutMs = o.timeoutMs || 90000;

  async function viaSample(prompt: string, search = false): Promise<unknown> {
    const s = o.sample;
    if (!s) throw new AgentError('unavailable');
    // webSearch lets Claude look up real market data; the URLs come back inside the JSON.
    const opts: Record<string, unknown> = search ? { cache: false, webSearch: true } : { cache: false };
    try {
      return await s.json(prompt, opts);
    } catch (e) {
      const m = mapSampleError(e);
      if (m.code !== 'bad_output') throw m;
      const r = await s(prompt, opts).catch((x) => { throw mapSampleError(x); });
      return parseLoose(r.text);
    }
  }

  async function viaNetlify(task: 'interview' | 'briefing' | 'advisor' | 'boxes' | 'fcr' | 'eng', input: unknown, signal?: AbortSignal): Promise<unknown> {
    const f = o.fetchImpl || fetch;
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), timeoutMs);
    if (signal) signal.addEventListener('abort', () => ctl.abort(), { once: true });
    let res: Response;
    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      const code = o.code ? String(o.code() || '').slice(0, 100) : '';
      if (code) headers['x-fbc-code'] = code;
      const bt = o.bearer ? String((await Promise.resolve(o.bearer()).catch(() => '')) || '').slice(0, 4000) : '';
      if (bt) headers.authorization = 'Bearer ' + bt;
      res = await f(endpoint, { method: 'POST', headers, body: JSON.stringify({ task, input }), signal: ctl.signal });
    } catch {
      throw new AgentError('network');
    } finally { clearTimeout(tm); }
    const body = await res.json().catch(() => null) as { ok?: boolean; data?: unknown; code?: string } | null;
    if (res.status === 429) throw new AgentError('rate_limited');
    if (res.status === 401 || body?.code === 'need_code') throw new AgentError('need_code');
    if (!res.ok || !body || body.ok !== true) {
      const c = body?.code;
      throw new AgentError(c === 'refused' ? 'refused' : c === 'bad_output' ? 'bad_output' : c === 'rate_limited' ? 'rate_limited' : 'unavailable');
    }
    return body.data;
  }

  return {
    mode: o.mode,
    needsCode: o.mode === 'netlify' && !!o.needsCode,
    engOpen: o.mode === 'artifact' || !o.needsCode || !!o.engOpen,
    async interview(input, signal) {
      const raw = o.mode === 'artifact' ? await viaSample(buildInterviewPrompt(input), !!input.research) : await viaNetlify('interview', input, signal);
      const turn = sanitizeTurn(raw);
      if (!turn.reply && !Object.keys(turn.patch).length) throw new AgentError('bad_output');
      return turn;
    },
    async briefing(facts, signal) {
      const raw = o.mode === 'artifact' ? await viaSample(buildBriefingPrompt(facts)) : await viaNetlify('briefing', facts, signal);
      return sanitizeBriefing(raw);
    },
    async advisor(input, signal) {
      const raw = o.mode === 'artifact' ? await viaSample(buildAdvisorPrompt(input), !!input.research) : await viaNetlify('advisor', input, signal);
      const a = sanitizeAdvisor(raw, input.fields.map((f) => f.key));
      if (!a.answer && !a.need) throw new AgentError('bad_output');
      return a;
    },
    async boxes(input, signal) {
      const raw = o.mode === 'artifact' ? await viaSample(buildBoxesPrompt(input)) : await viaNetlify('boxes', input, signal);
      const b = sanitizeBoxes(raw);
      if (!b.boxes.length) throw new AgentError('bad_output');
      return b;
    },
    async fcrReview(input, signal) {
      const raw = o.mode === 'artifact' ? await viaSample(buildFcrReviewPrompt(input)) : await viaNetlify('fcr', input, signal);
      const r = sanitizeFcrReview(raw);
      if (!r.pm.text && !r.rm.text) throw new AgentError('bad_output');
      return r;
    },
    async engineer(raw, signal) {
      const inp = engInput(raw);
      if (!inp) throw new AgentError('bad_output');
      const out = o.mode === 'artifact' ? await viaSample(buildEngineerPrompt(inp)) : await viaNetlify('eng', inp, signal);
      const turn = sanitizeEngineerTurn(out, inp.known);
      if (!turn.reply) throw new AgentError('bad_output');
      return turn;
    },
  };
}

/**
 * Picks the mode for this page.
 * - The Claude app's sample capability present -> 'artifact'.
 * - Otherwise, outside the Claude app, ask the server whether the function has a key.
 * <meta name="fbc-ai" content="off|artifact|netlify"> can force a mode.
 */
export async function detectAgent(opts: { sample?: SampleFn | null; endpoint?: string; fetchImpl?: typeof fetch; doc?: Document; inClaude?: boolean; code?: () => string; bearer?: () => Promise<string> | string } = {}): Promise<Agent | null> {
  const doc = opts.doc || (typeof document !== 'undefined' ? document : undefined);
  const forced = doc?.querySelector('meta[name="fbc-ai"]')?.getAttribute('content') || '';
  if (forced === 'off') return null;
  if (opts.sample && forced !== 'netlify') return createAgent({ mode: 'artifact', sample: opts.sample });
  if (forced === 'artifact') return null;
  if (opts.inClaude && forced !== 'netlify') return null;
  const endpoint = opts.endpoint || DEFAULT_ENDPOINT;
  try {
    const f = opts.fetchImpl || fetch;
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 5000);
    const r = await f(endpoint, { method: 'GET', signal: ctl.signal }).finally(() => clearTimeout(tm));
    const b = await r.json().catch(() => null) as { ready?: boolean; code?: boolean; engOpen?: boolean } | null;
    return r.ok && b && b.ready ? createAgent({ mode: 'netlify', endpoint, fetchImpl: opts.fetchImpl, code: opts.code, bearer: opts.bearer, needsCode: b.code === true, engOpen: b.engOpen === true }) : null;
  } catch {
    return null;
  }
}
