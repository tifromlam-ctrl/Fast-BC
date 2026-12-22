/*
 * Fast BC: cross rules. Deterministic checks between fields (price × cost, volume × CAPEX,
 * lead time × horizon, funnel × fixed cost, stock in transit, OPEX, depreciation, extra
 * revenue, discount rate). Free and instant: no AI here.
 *
 * Each alert has a kind ("advisor" is spoken by the Project Manager / Business Consultant,
 * "risk" by the Risk Manager / Pessimist / Risk Director), a severity, the wizard step where
 * it belongs, the board chair it concerns, and formatted arguments for the i18n text
 * "cr.<id>". The app owns the words; this file owns the thresholds.
 */

export type Sev = 'red' | 'amber' | 'info';
export type Kind = 'advisor' | 'risk';
export type Role = 'eng' | 'ops' | 'fin';

export interface Alert { id: string; kind: Kind; sev: Sev; step: string; role: Role; args: string[] }

/** The subset of the engine (public/engine.js, global FBC) that the rules read. */
export interface Engine {
  num(v: unknown): number;
  isBiz(c: Case): boolean;
  landed(c: Case, side: 'a' | 'p', base: unknown): number;
  landedP?(c: Case, base: unknown): number;
  landedA?(c: Case, base?: unknown): number;
  subsOf?(c: Case, side?: 'a' | 'p'): unknown[];
  subCost?(c: Case, side?: 'a' | 'p'): { total: number };
  unit(c: Case): { P: number; net: number; cost: number; mc: number };
  annV(c: Case): number;
  capex(c: Case): number;
  fixedSum(c: Case, k: 'a' | 'p'): number;
  lt(c: Case): number;
  horizon(c: Case): number;
  wcNeed(c: Case): number;
  evalCase(c: Case): { base: { npv: number; pb: number | null; net: number }; be: number; ann: number };
}

export interface Fmt { money(v: number): string; pct(frac: number): string; n(v: number): string }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Case = any;

type Field = 'name' | 'rate' | 'price' | 'volume' | 'lt' | 'tax' | 'capex' | 'fixed' | 'wc' | 'rev';

/** Wizard step that holds each field, per family. */
export function stepOf(c: Case, f: Field, E: Engine): string {
  const B = E.isBiz(c);
  const m: Record<Field, string> = B
    ? { name: 'bproj', rate: 'bproj', price: 'bprod', volume: 'market', lt: 'bprod', tax: 'btax', capex: 'capex', fixed: 'fixed', wc: 'wc', rev: 'bprod' }
    : { name: 'proj', rate: 'proj', price: 'core', volume: 'core', lt: 'core', tax: 'tax', capex: 'capex', fixed: 'fixed', wc: 'wc', rev: 'rev' };
  return m[f];
}

const SEV_RANK: Record<Sev, number> = { red: 3, amber: 2, info: 1 };
export const worse = (a: Sev | 'green', b: Sev | 'green'): Sev | 'green' => ((a === 'green' ? 0 : SEV_RANK[a]) >= (b === 'green' ? 0 : SEV_RANK[b]) ? a : b);

export function evaluate(c: Case, E: Engine, F: Fmt): Alert[] {
  const out: Alert[] = [];
  const n = E.num, B = E.isBiz(c), b = c.blocks || {}, core = c.core || {};
  const add = (id: string, kind: Kind, sev: Sev, f: Field, role: Role, args: string[] = []) => out.push({ id, kind, sev, step: stepOf(c, f, E), role, args });
  const H = E.horizon(c), LT = E.lt(c), I = E.capex(c), V = E.annV(c);
  const fa = E.fixedSum(c, 'a'), fp = E.fixedSum(c, 'p');
  let ev: ReturnType<Engine['evalCase']> | null = null;
  try { ev = E.evalCase(c); } catch { ev = null; }
  const hasBenefit = !!ev && Math.abs(ev.ann) > 1e-9;

  /* 1. Price × cost */
  let gain = 0; // money gained per unit (margin or saving), used below
  if (B) {
    const u = E.unit(c);
    if (n(core.P) > 0 && (n(core.Cu) > 0 || u.cost > 0)) {
      gain = u.mc;
      if (u.mc <= 0) add('price_cost', 'advisor', 'red', 'price', 'fin', [F.money(u.net), F.money(u.cost)]);
      else if (u.net > 0 && u.mc / u.net < 0.2) add('margin_low', 'advisor', 'amber', 'price', 'fin', [F.pct(u.mc / u.net)]);
    }
  } else if (n(core.Ca) > 0 && n(core.Cp) > 0) {
    const ca = E.landedA ? E.landedA(c, core.Ca) : E.landed(c, 'a', core.Ca), cp = (E.landedP ? E.landedP(c, core.Cp) : E.landed(c, 'p', core.Cp));
    gain = ca - cp;
    const fixedGain = fa - fp;
    if (cp >= ca) {
      if (c.tpl === 'roi' && fixedGain > 0) { /* the gain is in fixed cost, not per unit */ }
      else {
        const wcGain = (b.wc && b.wc.on && E.wcNeed(c) < 0) || (b.transit && b.transit.on && n(b.transit.Da) > n(b.transit.Dp));
        add(wcGain ? 'cost_up_wc' : 'cost_up', 'advisor', wcGain ? 'amber' : 'red', 'price', 'fin', [F.money(cp), F.money(ca)]);
      }
    } else if (ca > 0 && (ca - cp) / ca < 0.05) add('saving_low', 'advisor', 'amber', 'price', 'fin', [F.pct((ca - cp) / ca)]);
  }

  /* 1b. The final part's price and its subcomponents never add up: warn when they disagree, until the person picks one. */
  if (!B && E.subsOf && E.subCost) for (const sd of ['a', 'p'] as const) {
    if (!E.subsOf(c, sd).length) continue;
    const part = n(sd === 'a' ? core.Ca : core.Cp), sum = E.subCost(c, sd).total, picked = core[sd === 'a' ? 'subUseA' : 'subUse'];
    if (part > 0 && sum > 0 && Math.abs(sum - part) / part > 0.02) add('sub_div_' + sd, 'advisor', picked ? 'info' : 'amber', 'price', 'eng', [F.money(sum), F.money(part)]);
  }

  /* 2. Volume × CAPEX × break-even */
  if (I > 0 && V > 0 && gain > 0) {
    /* Only the volume made after the lead time pays off the investment: nothing is produced while the tooling is being built. */
    const opM = Math.max(0, H - LT), vOp = V * (opM / 12);
    const perUnit = vOp > 0 ? I / vOp : Infinity;
    const k = perUnit / gain, args = [F.money(isFinite(perUnit) ? perUnit : I), F.money(gain), F.n(Math.round(vOp)), F.n(opM), F.n(LT)];
    if (k > 1) add('capex_unit', 'risk', 'red', 'capex', 'eng', args);
    else if (k > 0.5) add('capex_unit', 'risk', 'amber', 'capex', 'eng', args);
  }
  if (ev && hasBenefit && ev.base.npv >= 0 && V > 0) {
    if (ev.be < 0.1) add('slack', 'risk', 'red', 'volume', 'ops', [F.pct(ev.be)]);
    else if (ev.be < 0.3) add('slack', 'risk', 'amber', 'volume', 'ops', [F.pct(ev.be)]);
  }
  if (ev && I > 0 && ev.base.net + I > 0 && I / (ev.base.net + I) > 0.6) add('capex_share', 'advisor', 'amber', 'capex', 'fin', [F.pct(I / (ev.base.net + I))]);

  /* 3. Lead time × horizon × payback */
  if (LT > 0) {
    if (LT >= H) add('lt_h', 'risk', 'red', 'lt', 'eng', [F.n(LT), F.n(H)]);
    else if (LT > H * 0.5) add('lt_half', 'risk', 'amber', 'lt', 'eng', [F.n(LT), F.n(H)]);
  }
  if (ev && hasBenefit && (I > 0 || LT > 0) && LT < H) {
    if (ev.base.pb == null) add('pb_none', 'risk', 'red', 'capex', 'fin', [F.n(H)]);
    else if (ev.base.pb > H * 0.8) add('pb_late', 'risk', 'amber', 'capex', 'fin', [F.n(ev.base.pb), F.n(H)]);
  }

  /* 4. Market funnel × fixed cost (open a business) */
  if (B) {
    const m = b.market || {};
    if (m.on && n(m.share) > 0) {
      if (n(m.share) > 20) add('funnel', 'risk', 'red', 'volume', 'ops', [F.n(n(m.share))]);
      else if (n(m.share) > 15) add('funnel', 'risk', 'amber', 'volume', 'ops', [F.n(n(m.share))]);
    }
    if (m.on && n(m.freq) > 30) add('freq', 'advisor', 'amber', 'volume', 'ops', [F.n(n(m.freq))]);
    else if (m.on && n(core.P) >= 500 && n(m.freq) >= 4) add('freq_ticket', 'advisor', 'amber', 'volume', 'ops', [F.n(n(m.freq)), F.money(n(core.P))]);
    if (fp > 0 && gain > 0 && V > 0 && (V / 12) * gain <= fp) {
      const need = Math.ceil(fp / gain);
      add(m.on ? 'base_small' : 'burn', 'risk', 'red', 'fixed', 'fin', [F.n(Math.round(V / 12)), F.n(need)]);
    }
    if (n(core.P) > 0 && fp <= 0) add('fixed_zero', 'advisor', 'amber', 'fixed', 'fin');
  }

  /* 5. Stock in transit */
  if (c.tpl === 'imp' && n(core.Ca) > 0) {
    if (!(b.transit && b.transit.on) || (n(b.transit.Da) === 0 && n(b.transit.Dp) === 0)) add('imp_transit', 'risk', 'amber', 'wc', 'ops');
    const lines = (k: string) => ((b[k] && b[k].on && b[k].lines) || []).filter((l: { val: unknown }) => n(l.val) > 0);
    if (!lines('tax').length) add('imp_tax', 'risk', 'amber', 'tax', 'ops');
    if (!lines('freight').length) add('imp_freight', 'risk', 'amber', 'tax', 'ops');
  }
  if (!B && b.transit && b.transit.on && V > 0 && n(core.Ca) > 0) {
    const days = Math.max(n(b.transit.Da), n(b.transit.Dp));
    const spend = Math.max(E.landedA ? E.landedA(c, core.Ca) : E.landed(c, 'a', core.Ca), (E.landedP ? E.landedP(c, core.Cp) : E.landed(c, 'p', core.Cp))) * V;
    const tied = spend * days / 365, ref = Math.max(ev ? Math.abs(ev.ann) : 0, I);
    if (days > 0 && ref > 0 && tied > ref * 0.5) add('transit_cap', 'risk', 'amber', 'wc', 'ops', [F.money(tied)]);
  }
  if (LT > 0 && fp > 0 && (B || fp > fa)) add('wait_cash', 'advisor', 'info', 'fixed', 'fin', [F.money((B ? fp : fp - fa) * LT), F.n(LT)]);

  /* 6. OPEX */
  if (!B && gain > 0 && V > 0 && fp > fa) {
    const inc = (fp - fa) * 12, gross = gain * V;
    if (inc > gross * 0.5) add('opex_high', 'advisor', 'amber', 'fixed', 'fin', [F.money(inc), F.money(gross)]);
    if (I > 0 && inc / I > 0.2) add('maint', 'advisor', 'amber', 'fixed', 'eng', [F.pct(inc / I)]);
  }

  /* 7. Depreciation */
  if (I > 0 && b.capex && b.capex.on) {
    const Nd = n(b.capex.Nd);
    if (Nd > 0 && (Nd < 2 || Nd > 15)) add('dep_range', 'advisor', 'amber', 'capex', 'eng', [F.n(Nd)]);
    else if (Nd > 0 && Nd * 12 < LT) add('dep_lt', 'advisor', 'amber', 'capex', 'eng', [F.n(Nd)]);
    else if (Nd > 0 && Nd * 12 > H) add('dep_res', 'advisor', 'info', 'capex', 'eng', [F.n(Nd), F.n(H / 12)]);
  }

  /* 8. Extra revenue (ROI, off by default) */
  if (c.tpl === 'roi' && b.margin && b.margin.on) {
    if (n(b.margin.Cu) === 0 && n(b.margin.P) > 0) add('rev_gross', 'advisor', 'amber', 'rev', 'fin');
    add('rev_cap', 'advisor', 'info', 'rev', 'ops');
  }

  /* 9. Discount rate */
  const r = n(c.r);
  if (r > 0 && ((c.cur === 'BRL' && r < 8) || (c.cur !== 'BRL' && r < 4))) add('wacc_low', 'advisor', 'amber', 'rate', 'fin', [F.n(r)]);
  if (ev && ev.base.net > 0 && ev.base.npv < 0) add('npv_neg', 'risk', 'amber', 'rate', 'fin', [F.money(ev.base.net), F.money(ev.base.npv)]);

  return out;
}

/** Worst severity per board chair (eng, ops, fin), "green" when a chair has nothing. */
export function chairStatus(alerts: Alert[]): Record<Role, Sev | 'green'> {
  const s: Record<Role, Sev | 'green'> = { eng: 'green', ops: 'green', fin: 'green' };
  for (const a of alerts) if (a.sev !== 'info') s[a.role] = worse(s[a.role], a.sev);
  return s;
}
