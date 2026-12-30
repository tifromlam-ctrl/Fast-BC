/*
 * Fast Redução de Custo V7.2: the idea card that the shop floor sends in and the
 * person in charge evaluates (Kanban, statistics, promotion to a full business case).
 *
 * Pure functions only, shared by the browser (public/services.js) and the Netlify
 * function (netlify/functions/ideas.ts). No storage, no network here.
 */

export type IdeaStatus = 'recebida' | 'em_analise' | 'em_teste' | 'implantada' | 'arquivada';
export const STATUSES: IdeaStatus[] = ['recebida', 'em_analise', 'em_teste', 'implantada', 'arquivada'];

export type EstimateOrigin = 'Estimativa informal' | 'Referência de sistema' | 'Cotação' | 'Histórico';
export const ORIGINS: EstimateOrigin[] = ['Estimativa informal', 'Referência de sistema', 'Cotação', 'Histórico'];

export type SubmissionMode = 'engineer_chat' | 'direct_form';
export type Adaptation = 'none' | 'tool' | 'design' | 'unknown';
export const ADAPTATIONS: Adaptation[] = ['none', 'tool', 'design', 'unknown'];

export interface StatusEvent { status: IdeaStatus; date: string; author: string; note: string }
export interface ChatMsg { role: 'user' | 'engineer'; text: string }

export interface IdeaFinancials {
  cur: string;
  /** Cost per time or per part, today and after the idea. */
  current: number | null;
  future: number | null;
  /** Times or parts per year. */
  qty: number | null;
  /** One-time costs (tooling, test, development...). */
  oneTime: number | null;
  annualSaving: number | null;
  paybackMonths: number | null;
  /** Preliminary band shown while the estimate is informal (±30%). */
  range: { low: number; high: number } | null;
  /** True once the person in charge checked the numbers. */
  validated: boolean;
  /** The full Fast Redução de Custo form, when the idea came from it (picture removed). */
  form?: Record<string, unknown> | null;
}

export interface CostReductionIdea {
  id: string;
  protocol: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  summary: string;
  rawConversation: ChatMsg[];
  authorName: string;
  sector: string;
  contact: string;
  submissionMode: SubmissionMode;
  financials: IdeaFinancials;
  estimateOrigin: EstimateOrigin;
  validationPending: string[];
  status: IdeaStatus;
  statusHistory: StatusEvent[];
  /** Guided answers kept for the evaluator (what changes, how often, what it needs). */
  facts: IdeaFacts;
  processTag?: string;
  companyId?: string;
  linkedBusinessCaseId?: string;
  lang: 'pt' | 'en';
}

export interface IdeaFacts { waste: string[]; freqN: number | null; freqPer: string; freqWhat: string; adapt: Adaptation }

/** What a person sends in. The server adds id, protocol, dates and status. */
export interface IdeaDraft {
  title: string; summary: string; rawConversation: ChatMsg[];
  authorName: string; sector: string; contact: string;
  submissionMode: SubmissionMode; financials: IdeaFinancials; estimateOrigin: EstimateOrigin;
  validationPending: string[]; facts: IdeaFacts; lang: 'pt' | 'en';
}

/** What anyone with the protocol can see: no name, no contact, no numbers. */
export interface PublicIdea {
  protocol: string; title: string; status: IdeaStatus; createdAt: string; updatedAt: string;
  statusHistory: { status: IdeaStatus; date: string; author: string; note: string }[];
}

export const ANON = 'Anônimo';
export const LIM = { title: 120, summary: 2000, line: 1200, conv: 40, name: 80, sector: 80, contact: 120, note: 800, pending: 12, body: 60000 } as const;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '');
const fin = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const nn = (v: unknown): number | null => { const n = fin(v); return n == null || n < 0 ? null : n; };
const r2 = (v: number) => Math.round(v * 100) / 100;

export const isStatus = (v: unknown): v is IdeaStatus => STATUSES.includes(v as IdeaStatus);
export const isOrigin = (v: unknown): v is EstimateOrigin => ORIGINS.includes(v as EstimateOrigin);

/** Annual quantity from "N per day/week/month/year". A working year is 220 days or 48 weeks. */
export const PER_YEAR: Record<string, number> = { day: 220, week: 48, month: 12, year: 1 };
export function annualQty(n: number | null, per: string): number | null {
  if (n == null || !Number.isFinite(n) || n < 0) return null;
  const k = PER_YEAR[per];
  return k ? r2(n * k) : null;
}

/** Saving, payback and the informal band, from plain numbers. Nothing is guessed. */
export function computeFinancials(i: { cur?: string; current?: unknown; future?: unknown; qty?: unknown; oneTime?: unknown; informal?: boolean; validated?: boolean; form?: Record<string, unknown> | null }): IdeaFinancials {
  const current = nn(i.current), future = nn(i.future), qty = nn(i.qty), oneTime = nn(i.oneTime);
  let annualSaving: number | null = null, paybackMonths: number | null = null, range: IdeaFinancials['range'] = null;
  if (current != null && future != null && qty != null) {
    annualSaving = r2((current - future) * qty);
    if (annualSaving > 0 && oneTime != null) paybackMonths = r2(oneTime / (annualSaving / 12));
    if (annualSaving > 0 && oneTime == null) paybackMonths = null;
    if (i.informal && annualSaving > 0) range = { low: r2(annualSaving * 0.7), high: r2(annualSaving * 1.3) };
  }
  const cur = str(i.cur, 8).toUpperCase().replace(/[^A-Z]/g, '') || 'BRL';
  return { cur, current, future, qty, oneTime, annualSaving, paybackMonths, range, validated: !!i.validated, form: i.form || null };
}

/**
 * The checks the team still owes, from the person's own answers (chips and numbers),
 * never from reading their text. Keys are translated by the app.
 */
export function pendingFor(o: { origin: EstimateOrigin; current: number | null; future: number | null; qty: number | null; adapt: Adaptation; oneTime: number | null }): string[] {
  const p: string[] = [];
  if (o.qty == null) p.push('val.qty.get'); else if (o.origin === 'Estimativa informal') p.push('val.qty');
  if (o.current == null || o.future == null) p.push('val.cost.get');
  else if (o.origin === 'Estimativa informal') p.push('val.cost');
  else if (o.origin === 'Referência de sistema') p.push('val.sys');
  else if (o.origin === 'Cotação') p.push('val.quote');
  else if (o.origin === 'Histórico') p.push('val.hist');
  if (o.adapt === 'tool') p.push(o.oneTime == null ? 'val.tool.get' : 'val.tool');
  if (o.adapt === 'design') p.push('val.design');
  if (o.adapt === 'unknown') p.push('val.adapt');
  return p;
}

export function formatProtocol(year: number, n: number): string { return `CR-${year}-${String(n).padStart(3, '0')}`; }
/** Accepts "cr 2026 7", "CR-2026-007"... and returns the canonical code, or null. */
export function parseProtocol(v: unknown): string | null {
  const m = /^\s*CR[\s\-_]*(\d{4})[\s\-_]*(\d{1,6})\s*$/i.exec(String(v == null ? '' : v));
  return m ? formatProtocol(+m[1], +m[2]) : null;
}
/** The next free number for the year, from the protocols that exist. */
export function nextProtocol(existing: string[], year: number): string {
  let max = 0;
  for (const p of existing) { const m = /^CR-(\d{4})-(\d+)$/.exec(p); if (m && +m[1] === year) max = Math.max(max, +m[2]); }
  return formatProtocol(year, max + 1);
}

const facts0 = (raw: unknown): IdeaFacts => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const waste = Array.isArray(r.waste) ? r.waste.map((x) => str(x, 20)).filter((x) => /^[a-z]{2,12}$/.test(x)).slice(0, 6) : [];
  return { waste, freqN: nn(r.freqN), freqPer: PER_YEAR[str(r.freqPer, 8)] ? str(r.freqPer, 8) : '', freqWhat: str(r.freqWhat, 12) === 'parts' ? 'parts' : 'times', adapt: ADAPTATIONS.includes(r.adapt as Adaptation) ? (r.adapt as Adaptation) : 'unknown' };
};

/** Keeps only the form fields that matter; drops the picture so cards stay small. */
function cleanForm(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  let s: string;
  try { s = JSON.stringify(raw, (k, v) => (k === 'img' ? undefined : v)); } catch { return null; }
  if (s.length > 20000) return null;
  return JSON.parse(s);
}

/** Rebuilds a clean draft from anything a browser sent. Returns null when there is no idea at all. */
export function sanitizeDraft(raw: unknown): IdeaDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>, f = (r.financials && typeof r.financials === 'object' ? r.financials : {}) as Record<string, unknown>;
  const title = str(r.title, LIM.title), summary = str(r.summary, LIM.summary);
  if (!title && !summary) return null;
  const origin = isOrigin(r.estimateOrigin) ? r.estimateOrigin : 'Estimativa informal';
  const fin0 = computeFinancials({ cur: f.cur as string, current: f.current, future: f.future, qty: f.qty, oneTime: f.oneTime, informal: origin === 'Estimativa informal', form: cleanForm(f.form) });
  const conv: ChatMsg[] = Array.isArray(r.rawConversation)
    ? r.rawConversation.slice(-LIM.conv).map((m) => { const o = (m || {}) as Record<string, unknown>; return { role: o.role === 'engineer' ? 'engineer' : 'user', text: str(o.text, LIM.line) } as ChatMsg; }).filter((m) => m.text)
    : [];
  const pend = Array.isArray(r.validationPending) ? r.validationPending.map((x) => str(x, 160)).filter(Boolean).slice(0, LIM.pending) : [];
  return {
    title: title || summary.slice(0, 60), summary, rawConversation: conv,
    authorName: str(r.authorName, LIM.name) || ANON, sector: str(r.sector, LIM.sector), contact: str(r.contact, LIM.contact),
    submissionMode: r.submissionMode === 'direct_form' ? 'direct_form' : 'engineer_chat',
    financials: fin0, estimateOrigin: origin, validationPending: pend, facts: facts0(r.facts), lang: r.lang === 'en' ? 'en' : 'pt',
  };
}

export function newIdea(d: IdeaDraft, protocol: string, id: string, now: Date = new Date()): CostReductionIdea {
  const iso = now.toISOString();
  return {
    id, protocol, createdAt: iso, updatedAt: iso, title: d.title, summary: d.summary, rawConversation: d.rawConversation,
    authorName: d.authorName || ANON, sector: d.sector, contact: d.contact, submissionMode: d.submissionMode,
    financials: d.financials, estimateOrigin: d.estimateOrigin, validationPending: d.validationPending, facts: d.facts,
    status: 'recebida', statusHistory: [{ status: 'recebida', date: iso, author: '', note: '' }], lang: d.lang,
  };
}

export function publicView(i: CostReductionIdea): PublicIdea {
  return {
    protocol: i.protocol, title: i.title, status: i.status, createdAt: i.createdAt, updatedAt: i.updatedAt,
    statusHistory: i.statusHistory.map((h) => ({ status: h.status, date: h.date, author: h.author, note: h.note })),
  };
}

export interface IdeaPatch {
  status?: IdeaStatus; note?: string;
  title?: string; summary?: string; sector?: string; estimateOrigin?: EstimateOrigin;
  current?: unknown; future?: unknown; qty?: unknown; oneTime?: unknown; cur?: string; validated?: boolean;
  validationPending?: string[]; processTag?: string; companyId?: string; linkedBusinessCaseId?: string;
}

export function sanitizePatch(raw: unknown): IdeaPatch {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, p: IdeaPatch = {};
  if (isStatus(r.status)) p.status = r.status;
  if (typeof r.note === 'string') p.note = str(r.note, LIM.note);
  for (const k of ['title', 'summary', 'sector', 'processTag', 'companyId', 'linkedBusinessCaseId'] as const) if (typeof r[k] === 'string') (p as Record<string, unknown>)[k] = str(r[k], k === 'summary' ? LIM.summary : k === 'title' ? LIM.title : 80);
  if (isOrigin(r.estimateOrigin)) p.estimateOrigin = r.estimateOrigin;
  for (const k of ['current', 'future', 'qty', 'oneTime'] as const) if (k in r) p[k] = r[k];
  if (typeof r.cur === 'string') p.cur = str(r.cur, 8);
  if (typeof r.validated === 'boolean') p.validated = r.validated;
  if (Array.isArray(r.validationPending)) p.validationPending = r.validationPending.map((x) => str(x, 160)).filter(Boolean).slice(0, LIM.pending);
  return p;
}

/** Applies an evaluator's change. A status change or a comment goes into the history the author can read. */
export function applyPatch(i: CostReductionIdea, p: IdeaPatch, author: string, now: Date = new Date()): CostReductionIdea {
  const o: CostReductionIdea = JSON.parse(JSON.stringify(i)), iso = now.toISOString();
  if (p.title !== undefined && p.title) o.title = p.title;
  if (p.summary !== undefined) o.summary = p.summary;
  if (p.sector !== undefined) o.sector = p.sector;
  if (p.processTag !== undefined) o.processTag = p.processTag || undefined;
  if (p.companyId !== undefined) o.companyId = p.companyId || undefined;
  if (p.linkedBusinessCaseId !== undefined) o.linkedBusinessCaseId = p.linkedBusinessCaseId || undefined;
  if (p.estimateOrigin) o.estimateOrigin = p.estimateOrigin;
  if (p.validationPending) o.validationPending = p.validationPending;
  const numsChanged = ['current', 'future', 'qty', 'oneTime', 'cur'].some((k) => k in p) || p.estimateOrigin !== undefined || p.validated !== undefined;
  if (numsChanged) {
    const F = o.financials;
    const pick = (k: 'current' | 'future' | 'qty' | 'oneTime') => (k in p ? p[k] : F[k]);
    o.financials = computeFinancials({ cur: p.cur || F.cur, current: pick('current'), future: pick('future'), qty: pick('qty'), oneTime: pick('oneTime'), informal: o.estimateOrigin === 'Estimativa informal' && !(p.validated ?? F.validated), validated: p.validated ?? F.validated, form: F.form || null });
  }
  const moved = p.status && p.status !== o.status;
  if (moved) o.status = p.status as IdeaStatus;
  if (moved || (p.note && p.note.trim())) o.statusHistory.push({ status: o.status, date: iso, author: str(author, 80), note: p.note || '' });
  o.updatedAt = iso;
  return o;
}

/* ---------- statistics (only from the cards that exist) ---------- */
export interface IdeaStats {
  total: number; inReview: number; implanted: number; archived: number;
  /** Implanted over all ideas received. */
  implRate: number;
  /** In test or implanted over all ideas received. */
  approvalRate: number;
  byStatus: Record<IdeaStatus, number>;
  bySector: { sector: string; n: number }[];
  /** Yearly saving by currency. Validated = numbers checked by the team or idea implanted. Archived ideas count in neither. */
  savingEstimated: Record<string, number>;
  savingValidated: Record<string, number>;
  ranking: { name: string; n: number; implanted: number }[];
}

export function ideaStats(list: CostReductionIdea[], rankBy: 'count' | 'implanted' = 'count'): IdeaStats {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<IdeaStatus, number>;
  const sec = new Map<string, number>(), people = new Map<string, { name: string; n: number; implanted: number }>();
  const est: Record<string, number> = {}, val: Record<string, number> = {};
  for (const i of list) {
    byStatus[i.status] = (byStatus[i.status] || 0) + 1;
    const s = (i.sector || '').trim() || '—';
    sec.set(s, (sec.get(s) || 0) + 1);
    const a = (i.authorName || '').trim();
    if (a && a.toLowerCase() !== ANON.toLowerCase() && a.toLowerCase() !== 'anonimo' && a.toLowerCase() !== 'anonymous') {
      const k = a.toLowerCase(), e = people.get(k) || { name: a, n: 0, implanted: 0 };
      e.n++; if (i.status === 'implantada') e.implanted++; people.set(k, e);
    }
    const sv = i.financials && i.financials.annualSaving;
    if (i.status !== 'arquivada' && sv != null && sv > 0) {
      const tgt = i.status === 'implantada' || i.financials.validated ? val : est, cur = i.financials.cur || 'BRL';
      tgt[cur] = r2((tgt[cur] || 0) + sv);
    }
  }
  const total = list.length;
  const ranking = [...people.values()].filter((p) => (rankBy === 'implanted' ? p.implanted > 0 : true))
    .sort((x, y) => (rankBy === 'implanted' ? y.implanted - x.implanted || y.n - x.n : y.n - x.n || y.implanted - x.implanted) || x.name.localeCompare(y.name)).slice(0, 10);
  return {
    total, inReview: byStatus.em_analise + byStatus.em_teste, implanted: byStatus.implantada, archived: byStatus.arquivada,
    implRate: total ? byStatus.implantada / total : 0, approvalRate: total ? (byStatus.em_teste + byStatus.implantada) / total : 0,
    byStatus, bySector: [...sec.entries()].map(([sector, n]) => ({ sector, n })).sort((a, b) => b.n - a.n || a.sector.localeCompare(b.sector)),
    savingEstimated: est, savingValidated: val, ranking,
  };
}

/** Stub for a future e-mail or WhatsApp notice. It sends nothing; it only logs, so it is easy to find and replace. */
export function notifyStatusChange(idea: CostReductionIdea, ev: StatusEvent): void {
  if (typeof console !== 'undefined' && console.info) console.info('[notifyStatusChange stub]', idea.protocol, ev.status);
}

/* ---------- V8.5: what the company turns on, and the shared panel ---------- */
/** The three doors to the same idea, the shared goal and the monthly list of ideas. Set by the person in charge. */
export interface IdeaCfg {
  doors: { steps: boolean; engineer: boolean; form: boolean };
  /** One bar with the yearly saving of the ideas already implemented, against a target. */
  goalOn: boolean; goal: number | null; goalCur: string;
  /** The ideas of the month, by saving. Ideas, not people; the first name only when showNames is on. */
  rankOn: boolean; showNames: boolean;
}
export const DEFAULT_CFG: IdeaCfg = { doors: { steps: true, engineer: true, form: true }, goalOn: true, goal: null, goalCur: 'BRL', rankOn: true, showNames: true };

export function sanitizeCfg(v: unknown): IdeaCfg {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const d = (o.doors && typeof o.doors === 'object' ? o.doors : {}) as Record<string, unknown>;
  const b = (x: unknown, def: boolean) => (typeof x === 'boolean' ? x : def);
  const doors = { steps: b(d.steps, true), engineer: b(d.engineer, true), form: b(d.form, true) };
  if (!doors.steps && !doors.engineer && !doors.form) doors.form = true; // at least one way in stays open
  const g = typeof o.goal === 'number' ? o.goal : typeof o.goal === 'string' && o.goal.trim() ? Number(o.goal) : NaN;
  const cur = typeof o.goalCur === 'string' && /^[A-Z]{3}$/.test(o.goalCur) ? o.goalCur : 'BRL';
  return {
    doors, goalOn: b(o.goalOn, true), goal: isFinite(g) && g > 0 ? Math.min(r2(g), 1e12) : null, goalCur: cur,
    rankOn: b(o.rankOn, true), showNames: b(o.showNames, true),
  };
}

export interface BoardRow { protocol: string; title: string; sector: string; first: string; saving: number; cur: string; validated: boolean; status: IdeaStatus }
export interface Board {
  cfg: IdeaCfg;
  /** Yearly saving of the implemented ideas this year, in the goal's currency. */
  saved: number; goal: number | null; cur: string;
  /** Ideas received this year and how many are implemented. */
  year: number; nYear: number; nImpl: number;
  /** The ideas received this month (not archived), the biggest yearly saving first, at most 10. */
  month: string; rank: BoardRow[];
}
const firstName = (a: string) => {
  const s = (a || '').trim();
  if (!s || [ANON.toLowerCase(), 'anonimo', 'anonymous'].includes(s.toLowerCase())) return '';
  return s.split(/\s+/)[0].slice(0, 30);
};
/** What everyone may see on the shop floor panel: no contact, no full name, no conversation. */
export function boardView(list: CostReductionIdea[], cfgIn: unknown, now: Date = new Date()): Board {
  const cfg = sanitizeCfg(cfgIn), y = now.getFullYear(), m = `${y}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  let saved = 0, nYear = 0, nImpl = 0;
  const rows: BoardRow[] = [];
  for (const i of list) {
    const c = String(i.createdAt || ''), F = i.financials || ({} as IdeaFinancials), sv = F.annualSaving, cur = F.cur || 'BRL';
    if (c.startsWith(String(y))) { nYear++; if (i.status === 'implantada') nImpl++; }
    if (i.status === 'implantada' && cur === cfg.goalCur && sv != null && sv > 0) {
      const last = [...(i.statusHistory || [])].reverse().find((h) => h.status === 'implantada');
      if (String((last && last.date) || i.updatedAt || c).startsWith(String(y))) saved = r2(saved + sv);
    }
    if (c.startsWith(m) && i.status !== 'arquivada') {
      rows.push({ protocol: i.protocol, title: str(i.title, 120), sector: str(i.sector, 80), first: cfg.showNames ? firstName(i.authorName) : '', saving: sv != null && sv > 0 ? sv : 0, cur, validated: !!F.validated || i.status === 'implantada', status: i.status });
    }
  }
  rows.sort((a, b) => b.saving - a.saving || (a.protocol < b.protocol ? -1 : 1));
  return { cfg, saved, goal: cfg.goal, cur: cfg.goalCur, year: y, nYear, nImpl, month: m, rank: cfg.rankOn ? rows.slice(0, 10) : [] };
}
