/*
 * "Fale com o Engenheiro": the four questions, one at a time, and the draft they build.
 *
 * Two ways to fill the answers, same result:
 * - with AI (artifact or Netlify), Claude reads what the person wrote and fills the fields;
 * - without AI, the guided mode asks fixed questions and the person answers with a text box
 *   (kept word for word), numbers and buttons. Nothing here reads or interprets free text:
 *   the origin of the estimate comes from the button the person pressed.
 */
import {
  ADAPTATIONS, annualQty, computeFinancials, pendingFor, type Adaptation, type ChatMsg, type EstimateOrigin, type IdeaDraft,
} from './ideaModel';

export type EngStep = 'idea' | 'freq' | 'adapt' | 'cost' | 'review';
export const ENG_STEPS: EngStep[] = ['idea', 'freq', 'adapt', 'cost'];
export type OriginChoice = 'guess' | 'unknown' | 'system' | 'quote' | 'history' | '';
export const ORIGIN_CHOICES: Exclude<OriginChoice, ''>[] = ['guess', 'unknown', 'system', 'quote', 'history'];
export const ORIGIN_OF: Record<Exclude<OriginChoice, ''>, EstimateOrigin> = {
  guess: 'Estimativa informal', unknown: 'Estimativa informal', system: 'Referência de sistema', quote: 'Cotação', history: 'Histórico',
};
export const WASTES = ['time', 'part', 'material', 'rework', 'energy', 'other'];
export type Per = 'day' | 'week' | 'month' | 'year' | '';

export interface EngAnswers {
  idea: string; waste: string[];
  freqN: number | null; freqPer: Per; freqWhat: 'times' | 'parts'; freqUnknown: boolean; freqNote: string;
  adapt: Adaptation | ''; investment: number | null; adaptNote: string;
  current: number | null; future: number | null; originChoice: OriginChoice; costNote: string;
  title: string; cur: string;
}

export const emptyAnswers = (cur = 'BRL'): EngAnswers => ({
  idea: '', waste: [], freqN: null, freqPer: 'month', freqWhat: 'parts', freqUnknown: false, freqNote: '',
  adapt: '', investment: null, adaptNote: '', current: null, future: null, originChoice: '', costNote: '', title: '', cur,
});

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '');
const nn = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Cleans answers from the UI or from the AI. Unknown keys are dropped. */
export function sanitizeAnswers(raw: unknown, base: EngAnswers = emptyAnswers()): EngAnswers {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, o = { ...base };
  if ('idea' in r) o.idea = str(r.idea, 2000);
  if (Array.isArray(r.waste)) o.waste = r.waste.filter((x) => WASTES.includes(x as string)).slice(0, 6) as string[];
  if ('freqN' in r) o.freqN = nn(r.freqN);
  if (['day', 'week', 'month', 'year'].includes(r.freqPer as string)) o.freqPer = r.freqPer as Per;
  if (r.freqWhat === 'times' || r.freqWhat === 'parts') o.freqWhat = r.freqWhat;
  if (typeof r.freqUnknown === 'boolean') o.freqUnknown = r.freqUnknown;
  if ('freqNote' in r) o.freqNote = str(r.freqNote, 600);
  if (ADAPTATIONS.includes(r.adapt as Adaptation)) o.adapt = r.adapt as Adaptation;
  if ('investment' in r) o.investment = nn(r.investment);
  if ('adaptNote' in r) o.adaptNote = str(r.adaptNote, 600);
  if ('current' in r) o.current = nn(r.current);
  if ('future' in r) o.future = nn(r.future);
  if (ORIGIN_CHOICES.includes(r.originChoice as Exclude<OriginChoice, ''>)) o.originChoice = r.originChoice as OriginChoice;
  if ('costNote' in r) o.costNote = str(r.costNote, 600);
  if ('title' in r) o.title = str(r.title, 120);
  if (typeof r.cur === 'string' && /^[A-Z]{3}$/.test(r.cur)) o.cur = r.cur;
  if (o.freqUnknown) o.freqN = null;
  return o;
}

/** Whether the guided step has what it needs to move on. */
export function stepDone(step: EngStep, a: EngAnswers): boolean {
  if (step === 'idea') return a.idea.trim().length >= 3;
  if (step === 'freq') return a.freqUnknown || (a.freqN != null && !!a.freqPer);
  if (step === 'adapt') return !!a.adapt;
  if (step === 'cost') return !!a.originChoice;
  return true;
}
export function nextStep(step: EngStep): EngStep {
  const i = ENG_STEPS.indexOf(step);
  return i < 0 || i >= ENG_STEPS.length - 1 ? 'review' : ENG_STEPS[i + 1];
}
/** The first step that still lacks an answer, or 'review'. */
export function firstOpen(a: EngAnswers): EngStep { return ENG_STEPS.find((s) => !stepDone(s, a)) || 'review'; }

/** A short title cut from the person's own words (first sentence, up to 70 characters, at a word). */
export function shortTitle(text: string): string {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  const first = s.split(/(?<=[.!?])\s/)[0] || s;
  if (first.length <= 70) return first.replace(/[.!?]+$/, '');
  const cut = first.slice(0, 70), sp = cut.lastIndexOf(' ');
  return (sp > 30 ? cut.slice(0, sp) : cut).replace(/[,;:.!?]+$/, '') + '…';
}

export const originOf = (a: EngAnswers): EstimateOrigin => (a.originChoice ? ORIGIN_OF[a.originChoice] : 'Estimativa informal');

/** Builds the card the person reviews before sending it. */
export function engDraft(a: EngAnswers, conv: ChatMsg[], lang: 'pt' | 'en'): Omit<IdeaDraft, 'authorName' | 'sector' | 'contact'> {
  const origin = originOf(a), qty = a.freqUnknown ? null : annualQty(a.freqN, a.freqPer);
  const fin = computeFinancials({ cur: a.cur, current: a.current, future: a.future, qty, oneTime: a.adapt === 'none' && a.investment == null ? 0 : a.investment, informal: origin === 'Estimativa informal' });
  const notes = [a.freqNote, a.adaptNote, a.costNote].filter(Boolean);
  return {
    title: a.title.trim() || shortTitle(a.idea), summary: [a.idea.trim()].concat(notes).join('\n\n').slice(0, 2000),
    rawConversation: conv.slice(-40), submissionMode: 'engineer_chat', financials: fin, estimateOrigin: origin,
    validationPending: pendingFor({ origin, current: fin.current, future: fin.future, qty: fin.qty, adapt: a.adapt || 'unknown', oneTime: a.investment }),
    facts: { waste: a.waste, freqN: a.freqUnknown ? null : a.freqN, freqPer: a.freqPer, freqWhat: a.freqWhat, adapt: a.adapt || 'unknown' }, lang,
  };
}
