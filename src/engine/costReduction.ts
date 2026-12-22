/*
 * Fast Cost Reduction Calculation: a pure, testable function with no UI.
 *
 * Rough business case for one cost reduction idea:
 *  - unit saving = current - future, annual saving = unit saving x affected volume (after take rate);
 *  - one-time cost = R&D + vendor tooling + manufacturing investments + other one-time costs;
 *  - simple payback in months at full run rate (ignores payment timing and the discount rate);
 *  - yearly end-of-period net flows: the first year's saving is prorated by the SoP month
 *    (January = 12/12, July = 6/12, December = 1/12), minus the payments of each year;
 *  - NPV at the chosen yearly rate, base = end of (base year - 1);
 *  - IRR by bisection, only when the flows change sign exactly once;
 *  - a preliminary screening (never an automatic rejection or a final approval).
 * No taxes, no inflation, no residual value.
 */

export type FcrConfidence = '' | 'Low' | 'Med' | 'High';
export type FcrCategory = 'Design' | 'Supplier' | 'Commercial' | 'Manufacturing';
export type FcrRec = 'pending' | 'go' | 'review' | 'nogo';
export type FcrErrorCode = 'required' | 'range' | 'volume' | 'otherDesc' | 'payYear' | 'payTotal' | 'horizon';
export type FcrReason = 'pending' | 'go' | 'go_free' | 'review_pb' | 'review_strat' | 'review_conf' | 'review_noconf' | 'nogo';

export interface FcrVolumeRow { label: string; qty: number | null }
export interface FcrPaymentRow { year: number | null; amount: number | null }

export interface FcrInputs {
  current: number | null;
  future: number | null;
  /** Configurable product / platform / market rows. */
  volumes: FcrVolumeRow[];
  /** The fixed "Other" row and its description (required when its volume is above zero). */
  otherQty: number | null;
  otherDesc: string;
  rd: number | null;
  tool: number | null;
  mfg: number | null;
  other: number | null;
  /** Target start of production, "YYYY-MM". */
  sop: string;
  investmentYear: number | null;
  /** Yearly discount rate in percent (0 to 100). Used only for NPV. */
  rate: number | null;
  /** Last year with benefit (2026 to 2100). */
  end: number | null;
  /** Screening payback limit in months. */
  limit: number | null;
  /** Optional yearly payment plan. Blank amounts (null) mean "not used". */
  payments: FcrPaymentRow[];
  confidence: FcrConfidence;
  strategic: boolean;
  /** Optional: never start the flows after this year, so ideas stay comparable (e.g. 2027). null = off. */
  fixedBaseYear?: number | null;
}

export interface FcrFlow { year: number; saving: number; payment: number; net: number }

export interface FcrResult {
  valid: boolean;
  errors: FcrErrorCode[];
  volume: number;
  unitSaving: number;
  annualSaving: number;
  totalCost: number;
  /** Months; NaN when the annual saving is not positive. */
  payback: number;
  immediate: boolean;
  customPlan: boolean;
  /** Payments by year (the whole cost in the investment year when no plan was typed). */
  payments: Record<number, number>;
  allocated: number;
  remaining: number;
  sopYear: number;
  sopMonth: number;
  baseYear: number;
  end: number;
  rate: number;
  limit: number;
  flows: FcrFlow[];
  npv: number;
  /** Decimal (0.25 = 25%); NaN when not defined. */
  irr: number;
  signChanges: number;
  recommendation: FcrRec;
  reason: FcrReason;
  assumptions: string[];
}

export const FCR_YEAR_MIN = 2026;
export const FCR_YEAR_MAX = 2100;
export const FCR_TOL = 0.01;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isYear = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v >= FCR_YEAR_MIN && v <= FCR_YEAR_MAX;

export function parseSop(s: string): { y: number; m: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]);
  return mo >= 1 && mo <= 12 ? { y, m: mo } : null;
}

/** Present value of end-of-period flows; the first flow is discounted one period. */
export function presentValue(nets: number[], r: number): number {
  return nets.reduce((a, v, i) => a + v / Math.pow(1 + r, i + 1), 0);
}

/** IRR by bisection, only for exactly one sign change and a bracketed root. */
export function irrBisection(nets: number[]): { irr: number; signChanges: number } {
  const signs = nets.filter((v) => Math.abs(v) > 1e-8).map((v) => Math.sign(v));
  const signChanges = signs.slice(1).filter((s, i) => s !== signs[i]).length;
  if (signChanges !== 1) return { irr: NaN, signChanges };
  const pv = (r: number) => presentValue(nets, r);
  let lo = -0.99, hi = 1;
  while (pv(lo) * pv(hi) > 0 && hi < 1024) hi *= 2;
  if (pv(lo) * pv(hi) > 0) return { irr: NaN, signChanges };
  for (let i = 0; i < 100; i++) {
    const m = (lo + hi) / 2;
    if (pv(lo) * pv(m) <= 0) hi = m; else lo = m;
  }
  return { irr: (lo + hi) / 2, signChanges };
}

export function calculateCostReduction(inp: FcrInputs): FcrResult {
  const errors = new Set<FcrErrorCode>();
  const n = (v: number | null | undefined) => (isNum(v) ? v : 0);

  // 1. Required fields and ranges.
  const costs = [inp.rd, inp.tool, inp.mfg, inp.other];
  const required: unknown[] = [inp.current, inp.future, ...costs, inp.rate, inp.end, inp.investmentYear, inp.limit];
  const sop = parseSop(inp.sop);
  if (required.some((v) => !isNum(v)) || !sop) errors.add('required');
  if ([inp.current, inp.future, ...costs].some((v) => isNum(v) && v < 0)) errors.add('range');
  if (isNum(inp.rate) && (inp.rate < 0 || inp.rate > 100)) errors.add('range');
  if ((isNum(inp.end) && !isYear(inp.end)) || (isNum(inp.investmentYear) && !isYear(inp.investmentYear))) errors.add('range');
  if (isNum(inp.limit) && inp.limit <= 0) errors.add('range');
  const rows = (inp.volumes || []).map((r) => r.qty);
  if (rows.concat(inp.otherQty).some((v) => isNum(v) && v < 0)) errors.add('range');

  // 2. Volume and 3. the "Other" description.
  const volume = rows.reduce<number>((a, v) => a + Math.max(0, n(v)), 0) + Math.max(0, n(inp.otherQty));
  if (!(volume > 0)) errors.add('volume');
  if (n(inp.otherQty) > 0 && !String(inp.otherDesc || '').trim()) errors.add('otherDesc');

  const unitSaving = n(inp.current) - n(inp.future);
  const annualSaving = unitSaving * volume;
  const totalCost = costs.reduce<number>((a, v) => a + Math.max(0, n(v)), 0);
  const payback = annualSaving > 0 ? (totalCost / annualSaving) * 12 : NaN;

  // 4. Payment plan.
  const typed = (inp.payments || []).filter((p) => isNum(p.amount));
  const customPlan = typed.length > 0;
  const payments: Record<number, number> = {};
  if (customPlan) {
    for (const p of typed) {
      if (!isYear(p.year)) { errors.add('payYear'); continue; }
      payments[p.year] = (payments[p.year] || 0) + n(p.amount);
      if (n(p.amount) < 0) errors.add('range');
    }
  } else if (isYear(inp.investmentYear)) payments[inp.investmentYear] = totalCost;
  const allocated = customPlan ? typed.reduce<number>((a, p) => a + n(p.amount), 0) : totalCost;
  const remaining = totalCost - allocated;
  if (customPlan && Math.abs(allocated - totalCost) > FCR_TOL) errors.add('payTotal');

  // 5. Horizon.
  const end = n(inp.end), iy = n(inp.investmentYear);
  if (sop && isNum(inp.end) && isNum(inp.investmentYear)) {
    if (!Number.isInteger(sop.y) || sop.y < FCR_YEAR_MIN || sop.y > end || iy > end || Object.entries(payments).some(([y, v]) => Number(y) > end && v > 0)) errors.add('horizon');
  }

  const valid = errors.size === 0;
  const sopYear = sop ? sop.y : NaN, sopMonth = sop ? sop.m : NaN;
  const payYears = Object.keys(payments).map(Number);
  const fixed = isYear(inp.fixedBaseYear) ? [inp.fixedBaseYear] : [];
  const baseYear = valid ? Math.min(sopYear, ...payYears, ...fixed) : NaN;
  const rate = n(inp.rate) / 100, limit = n(inp.limit);

  const flows: FcrFlow[] = [];
  if (valid) {
    for (let y = baseYear; y <= end && y <= FCR_YEAR_MAX; y++) {
      const saving = y < sopYear ? 0 : y === sopYear ? (annualSaving * (13 - sopMonth)) / 12 : annualSaving;
      const payment = payments[y] || 0;
      flows.push({ year: y, saving, payment, net: saving - payment });
    }
  }
  const nets = flows.map((f) => f.net);
  const npv = valid ? presentValue(nets, rate) : NaN;
  const { irr, signChanges } = valid ? irrBisection(nets) : { irr: NaN, signChanges: 0 };

  // Preliminary screening.
  let recommendation: FcrRec = 'pending', reason: FcrReason = 'pending';
  if (valid) {
    if (annualSaving > 0 && payback <= limit) { recommendation = 'go'; reason = totalCost === 0 ? 'go_free' : 'go'; }
    else if (annualSaving > 0) { recommendation = 'review'; reason = 'review_pb'; }
    else if (inp.strategic) { recommendation = 'review'; reason = 'review_strat'; }
    else if (inp.confidence !== 'High') { recommendation = 'review'; reason = inp.confidence ? 'review_conf' : 'review_noconf'; }
    else { recommendation = 'nogo'; reason = 'nogo'; }
  }

  return {
    valid, errors: [...errors], volume, unitSaving, annualSaving, totalCost, payback,
    immediate: valid && annualSaving > 0 && totalCost === 0, customPlan, payments, allocated, remaining,
    sopYear, sopMonth, baseYear, end, rate, limit, flows, npv, irr, signChanges, recommendation, reason,
    assumptions: ['constant_saving', 'first_year_prorated', 'end_of_year_flows', 'no_tax', 'no_inflation', 'no_residual'],
  };
}

/** Defaults for a new idea (blank amounts in the optional plan). */
export function fcrDefaults(): FcrInputs {
  return {
    current: null, future: null, volumes: [{ label: '', qty: 0 }, { label: '', qty: 0 }], otherQty: 0, otherDesc: '',
    rd: 0, tool: 0, mfg: 0, other: 0, sop: '2027-01', investmentYear: 2027, rate: 14, end: 2030, limit: 12,
    payments: [2027, 2028, 2029, 2030].map((year) => ({ year, amount: null })), confidence: '', strategic: false, fixedBaseYear: 2027,
  };
}
