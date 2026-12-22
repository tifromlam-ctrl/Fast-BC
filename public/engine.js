/* Fast BC engine v2: monthly cash flow with cost lines, ramp-up, working capital, NPV, payback, break-even, verdict, target lock, live sessions. */
(function (root) {
  'use strict';
  const PER = { y: 1, m: 12, w: 52 };
  const MONTH_MS = { '2m': 120000, '1h': 3600000, real: 2629746000 };
  const num = (x) => (isFinite(+x) ? +x : 0);
  const isBiz = (c) => c.tpl === 'biz';

  function mrate(r) { return Math.pow(1 + num(r) / 100, 1 / 12) - 1; }
  function lines(c, k) { const b = c.blocks[k]; return b && b.on && Array.isArray(b.lines) ? b.lines : []; }
  const onSide = (l, s) => l.side === 'both' || l.side === s || !l.side;
  /* Sum of % lines and per-unit lines (taxes, freight, fees) for one side; side null = every line. */
  function adders(c, side) {
    let p = 0, u = 0;
    for (const k of ['tax', 'freight']) for (const l of lines(c, k)) {
      if (side && !onSide(l, side)) continue;
      if (l.kind === 'unit') u += num(l.val); else p += num(l.val) / 100;
    }
    for (const l of opqLines(c)) if (l.kind === 'unit' && (!side || onSide(l, side))) u += num(l.val);
    return { p, u };
  }
  function landed(c, side, base) { const a = adders(c, side); return num(base) * (1 + a.p) + a.u; }
  /* Subcomponents of the part being defined: each has quantity, unit cost and one-off tooling.
     Taxes and logistics either go with the parent part (mode 'pai': the parent's tax and freight lines apply)
     or are set on the subcomponent itself (mode 'sub': own % tax and own logistics per piece). */
  /* V6: both sides can be broken into subcomponents with the same schema: blocks.subs (new option) and blocks.subsA (today's part). */
  function subsOf(c, side) { const b = c.blocks && c.blocks[side === 'a' ? 'subsA' : 'subs']; return b && b.on && Array.isArray(b.items) ? b.items : []; }
  const qOf = (x) => (x.q === '' || x.q == null ? 1 : num(x.q));
  function subCost(c, side) {
    let pai = 0, own = 0;
    for (const x of subsOf(c, side)) {
      const q = qOf(x);
      if (x.mode === 'sub') own += q * (num(x.val) * (1 + num(x.tax) / 100) + num(x.log));
      else pai += q * num(x.val);
    }
    return { pai, own, total: pai + own };
  }
  function subTool(c) { return subsOf(c).reduce((t, x) => t + num(x.tool), 0); }
  /* Cost per unit of the new part with its subcomponents, taxes and freight. */
  /* V6.2: for a part (not the business mode) the final part price and its subcomponents never add up. The case uses the part's
     own price, or the sum of the subcomponents when the person picks it (core.subUse / core.subUseA = 'subs'). */
  function useSubs(c, side) { return !isBiz(c) && subsOf(c, side).length > 0 && (c.core && c.core[side === 'a' ? 'subUseA' : 'subUse']) === 'subs'; }
  function rawUnit(c, side) { if (useSubs(c, side)) return subCost(c, side).total; return num(side === 'a' ? c.core.Ca : c.core.Cp); }
  function landedP(c, base) {
    const s = subCost(c);
    if (isBiz(c)) return landed(c, 'p', num(base) + s.pai) + s.own;
    return useSubs(c, 'p') ? landed(c, 'p', s.pai) + s.own : landed(c, 'p', num(base));
  }
  /* Cost per unit of today's part, with its own subcomponents when it was broken down (tooling of today's part is already paid). */
  function landedA(c, base) { const s = subCost(c, 'a'); return useSubs(c, 'a') ? landed(c, 'a', s.pai) + s.own : landed(c, 'a', num(base == null ? c.core.Ca : base)); }
  function annV(c) {
    const m = c.blocks.market;
    if (isBiz(c) && m && m.on) return num(m.pop) * (num(m.share) / 100) * num(m.freq) * 12;
    return num(c.core.V) * (PER[c.core.per] || 1);
  }
  function capexOwn(c) {
    const b = c.blocks.capex;
    if (!b.on) return 0;
    return Array.isArray(b.items) && b.items.length ? b.items.reduce((s, x) => s + num(x.val), 0) : num(b.I);
  }
  /* Packaging, internal logistics and quality: lines per unit (into the unit cost), per month (with the fixed costs) and one-off (into the investment). */
  const OPQ = ['pack', 'logi', 'qual'];
  function opqLines(c) { return OPQ.reduce((a, k) => a.concat(lines(c, k)), []); }
  function opqInv(c) { return opqLines(c).reduce((s, l) => s + (l.kind === 'inv' ? num(l.val) : 0), 0); }
  function opqMo(c, k) { return opqLines(c).reduce((s, l) => s + (l.kind === 'mo' && (isBiz(c) || onSide(l, k)) ? num(l.val) : 0), 0); }
  /* Total investment at month 0: the investment block, subcomponent tooling and the one-off packaging and quality lines. */
  function capex(c) { return capexOwn(c) + subTool(c) + opqInv(c) + fixInv(c); }
  /* V6.2: fixed costs come in two groups, operating (blocks.fixed) and property and utilities (blocks.prop).
     A line may carry a one-off amount for the project (l.inv: a tool to buy, an installation), paid at month 0. */
  function fixLines(c) { return lines(c, 'fixed').concat(lines(c, 'prop')); }
  function fixInv(c) { return fixLines(c).reduce((s, l) => s + num(l.inv), 0); }
  /* Development and validation: one-off costs that are not depreciated. Development lines (hours x cost per hour, or a fixed value)
     are spread over the development months, from month 1; test lines are paid in the month right after the development.
     The development time is the one typed in, or the hours divided by HPM hours per month. */
  const HPM = 160;
  function devLines(c) { return lines(c, 'dev'); }
  const devCost = (l) => (l.kind === 'hrs' ? num(l.h) * num(l.val) : num(l.val));
  function devHours(c) { return devLines(c).reduce((s, l) => s + (l.kind === 'hrs' ? num(l.h) : 0), 0); }
  function devSum(c, ph) { return devLines(c).reduce((s, l) => s + ((l.ph === 'test') === (ph === 'test') ? devCost(l) : 0), 0); }
  function devTot(c) { return devLines(c).reduce((s, l) => s + devCost(l), 0); }
  function devMonths(c) {
    const b = c.blocks.dev, typed = b ? Math.round(num(b.Dm)) : 0;
    if (typed > 0) return Math.min(120, typed);
    const h = devHours(c);
    return h > 0 ? Math.min(120, Math.ceil(h / HPM)) : 1;
  }
  function devFlows(c, n) {
    const f = new Array(n + 1).fill(0);
    if (!devTot(c)) return f;
    const D = devMonths(c), a = devSum(c, 'dev'), t = devSum(c, 'test');
    for (let m = 1; m <= D; m++) f[Math.min(m, n)] -= a / D;
    f[Math.min(D + 1, n)] -= t;
    return f;
  }
  function fixedSum(c, k) { return fixLines(c).reduce((s, l) => s + num(l[k]), 0) + opqMo(c, k); }
  function lt(c) { return Math.max(0, Math.round(num(c.core.LT))); }
  function ramp(c) { return Math.max(0, Math.round(num(c.core.R))); }
  function horizon(c) { return Math.min(10, Math.max(1, Math.round(num(c.H) || 1))) * 12; }
  function rampK(c, m) { const k = m - lt(c), R = ramp(c); if (k <= 0) return 0; return R > 0 ? Math.min(1, k / R) : 1; }

  /* Business mode unit economics: net price after % fees, cost incl. per-unit fees. */
  function unit(c, o) {
    o = o || {};
    const a = adders(c, null), P = num(c.core.P), sc = subCost(c), Cu = ((o.Cp != null ? num(o.Cp) : num(c.core.Cu)) + sc.total) * (o.cost || 1);
    const net = P * (1 - a.p), cost = Cu + a.u;
    return { P, net, cost, mc: net - cost, fees: P * a.p + a.u };
  }

  /* Monthly result at full volume after start: v = volume-driven part, fx = fixed part. */
  function parts(c, o) {
    o = o || {};
    const b = c.blocks, r = num(c.r) / 100, vol = o.vol == null ? 1 : o.vol;
    const vm = o.V != null ? num(o.V) : (annV(c) / 12) * vol;
    let v = 0, fx = 0;
    if (isBiz(c)) {
      v = unit(c, o).mc * vm;
      fx = -fixedSum(c, 'p') * (o.fix || 1);
      return { v, fx, vm };
    }
    const ca = landedA(c);
    const cp = landedP(c, o.Cp != null ? o.Cp : c.core.Cp) * (o.cost || 1);
    v = (ca - cp) * vm;
    if (b.transit.on) v += ((ca * (num(b.transit.Da) + (o.da || 0)) - cp * (num(b.transit.Dp) + (o.dp || 0))) / 365) * vm * r;
    if (b.margin.on) v += (num(b.margin.Vx) / 12) * vol * (num(b.margin.P) - num(b.margin.Cu));
    fx = fixedSum(c, 'a') - fixedSum(c, 'p') * (o.fix || 1);
    return { v, fx, vm };
  }
  function benefit(c, o) { const p = parts(c, o); return p.v + p.fx; }

  /* Working capital tied up at full volume; the change is paid at start of operation and recovered at the end of the horizon. */
  function wcNeed(c, vol) {
    const w = c.blocks.wc;
    if (!w || !w.on) return 0;
    const vm = (annV(c) / 12) * (vol == null ? 1 : vol);
    if (isBiz(c)) {
      const u = unit(c);
      return ((num(w.Sp) - num(w.Pp)) / 30) * u.cost * vm + (num(w.Rc) / 30) * u.P * vm;
    }
    const ca = landedA(c) * vm, cp = landedP(c, c.core.Cp) * vm;
    return ((num(w.Sp) - num(w.Pp)) / 30) * cp - ((num(w.Sa) - num(w.Pa)) / 30) * ca;
  }
  function wcFlows(c, vol, n) {
    const f = new Array(n + 1).fill(0), sop = lt(c) + 1, d = wcNeed(c, vol);
    if (sop <= n && d) { f[sop] -= d; f[n] += d; }
    return f;
  }

  function detail(c, drop) {
    const n = horizon(c), vol = 1 - (drop || 0), p = parts(c, { vol });
    const inv = new Array(n + 1).fill(0), op = new Array(n + 1).fill(0), wc = wcFlows(c, vol, n), f = new Array(n + 1).fill(0);
    inv[0] = -capex(c);
    const dv = devFlows(c, n);
    for (let m = 1; m <= n; m++) inv[m] += dv[m];
    for (let m = 1; m <= n; m++) { const k = rampK(c, m); if (k > 0) op[m] = p.v * k + p.fx; }
    for (let m = 0; m <= n; m++) f[m] = inv[m] + op[m] + wc[m];
    return { inv, op, wc, f, n };
  }
  function flows(c, drop) { return detail(c, drop).f; }

  /* anyNeg: payback also counts when the cash first goes below zero after month 0 (development paid in later months). */
  function stats(f, r, anyNeg) {
    const i = mrate(r), cum = []; let s = 0, npv = 0, pb = null, neg = f[0] < 0;
    for (let m = 0; m < f.length; m++) {
      s += f[m]; cum.push(s); npv += f[m] / Math.pow(1 + i, m);
      if (anyNeg && s < -1e-6) neg = true;
      if (pb === null && m > 0 && neg && s >= -1e-6) pb = m;
    }
    return { f, cum, npv, pb, net: s };
  }
  function npvTo(f, r, k) { const i = mrate(r); let v = 0; for (let m = 0; m <= k && m < f.length; m++) v += f[m] / Math.pow(1 + i, m); return v; }

  function breakEven(fn) {
    if (fn(0) < 0) return 0;
    if (fn(1) >= 0) return 1;
    let lo = 0, hi = 1;
    for (let k = 0; k < 44; k++) { const mid = (lo + hi) / 2; if (fn(mid) >= 0) lo = mid; else hi = mid; }
    return lo;
  }
  function verdict(npv, be) {
    if (npv < 0) return 'red';
    if (be >= 0.3 - 1e-9) return 'green';
    if (be >= 0.1 - 1e-9) return 'amber';
    return 'red';
  }

  function evalCase(c, drop) {
    const dv = devTot(c) > 0;
    const base = stats(flows(c, 0), c.r, dv);
    const at = drop ? stats(flows(c, drop), c.r, dv) : base;
    const be = breakEven((d) => stats(flows(c, d), c.r).npv);
    const I = capex(c), Dv = devTot(c), ann = benefit(c) * 12, b = c.blocks;
    const dep = b.capex.on && num(b.capex.Nd) > 0 ? I / num(b.capex.Nd) : 0;
    let ros = null, rev = null;
    if (isBiz(c)) rev = num(c.core.P) * annV(c);
    else if (b.sales.on) rev = num(b.sales.P) * num(b.sales.Vp);
    if (rev > 0) ros = (ann - dep) / rev;
    return { base, at, be, v: verdict(base.npv, be), I, Dv, It: I + Dv, Dm: Dv ? devMonths(c) : 0, roi: I + Dv > 0 ? base.net / (I + Dv) : null, ann, monthly: benefit(c, { vol: 1 - (drop || 0) }),
      beV: annV(c) * (1 - be), ros, rev, dep, wc: wcNeed(c), N: horizon(c), LT: lt(c), R: ramp(c), d: detail(c, drop) };
  }

  /* Target lock. */
  const SOLVE = { Cp: { dir: -1 }, Cu: { dir: -1 }, I: { dir: -1 }, P: { dir: 1 }, V: { dir: 1 } };
  function meets(c, lock) {
    const e = evalCase(c);
    switch (lock.kpi) {
      case 'payback': return e.base.pb !== null && e.base.pb <= num(lock.target);
      case 'npv': return e.base.npv >= num(lock.target);
      case 'roi': return e.roi !== null && e.roi * 100 >= num(lock.target);
      default: return e.v === 'green';
    }
  }
  function setSolve(w, k, v) {
    if (k === 'I') { w.blocks.capex.on = true; w.blocks.capex.items = []; w.blocks.capex.I = Math.max(0, v - subTool(w)); }
    else if (k === 'V') { if (w.blocks.market) w.blocks.market.on = false; w.core.per = 'y'; w.core.V = v; }
    else w.core[k] = v;
  }
  function curSolve(c, k) { if (k === 'I') return capex(c); if (k === 'V') return annV(c); return num(c.core[k]); }
  function solve(c, lock) {
    const k = SOLVE[lock.solve] ? lock.solve : 'Cp', dir = SOLVE[k].dir;
    const met = meets(c, lock), w = JSON.parse(JSON.stringify(c)), cur = curSolve(c, k);
    const ok = (v) => { setSolve(w, k, v); return meets(w, lock); };
    let lo = 0, hi, value;
    if (dir > 0) {
      hi = Math.max(cur * 20, k === 'P' ? num(c.core.Cu) * 20 : 1000, 100);
      if (!ok(hi)) return { met, value: null };
      if (ok(0)) return { met, value: 0 };
      for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
      value = k === 'V' ? Math.ceil(hi) : Math.ceil(hi * 100) / 100;
    } else {
      hi = Math.max(cur * 3, k === 'Cp' ? num(c.core.Ca) * 3 : k === 'Cu' ? num(c.core.P) * 3 : 1e6, 1);
      if (!ok(lo)) return { met, value: null };
      if (ok(hi)) return { met, value: hi };
      for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
      value = k === 'I' ? Math.floor(lo / 100) * 100 : Math.floor(lo * 100) / 100;
    }
    return { met, value };
  }

  /* Live sessions. */
  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const EVT = { demand: { w: 3, dur: 4 }, pull: { w: 2, dur: 3 }, raw: { w: 2, dur: 999 }, eff: { w: 2, dur: 999 }, port: { w: 2, dur: 3 } };
  function drawEvent(seed, m, c) {
    if (m < 2) return null;
    const r = rng(seed + m * 7919);
    if (r() > 0.16) return null;
    const keys = Object.keys(EVT).filter((k) => k !== 'port' || (!isBiz(c) && c.blocks.transit.on));
    let tot = 0; keys.forEach((k) => (tot += EVT[k].w));
    let x = r() * tot;
    for (const k of keys) { x -= EVT[k].w; if (x <= 0) return { m, k, dur: EVT[k].dur }; }
    return null;
  }
  function mods(s, c, m) {
    const o = { vol: 1, cost: 1, fix: 1, da: 0, dp: 0 };
    for (const e of s.evs) {
      if (m < e.m || m >= e.m + e.dur) continue;
      if (e.k === 'demand') o.vol *= 0.85;
      if (e.k === 'pull') o.vol *= 1.1;
      if (e.k === 'raw') o.cost *= 1.04;
      if (e.k === 'eff') { if (fixLines(c).length) o.fix *= 0.95; else o.cost *= 0.98; }
      if (e.k === 'port') { if (num(c.blocks.transit.Dp) > 0) o.dp += 15; else o.da += 15; }
    }
    return o;
  }
  function newSession(c, now) {
    const f = flows(c, 0);
    return { cad: 'manual', ev: false, seed: (now % 100000) + 1, N: f.length - 1, f0: f[0], plan: stats(f, c.r).cum, planF: f,
      liveStartedAt: now, pausedAt: now, paused: true, elapsedPausedMs: 0, mm: 0, currentMonth: 0,
      real: {}, drawn: {}, evs: [], act: {}, active: true };
  }
  function liveMonth(s, now) {
    if (s.cad === 'manual') return Math.min(s.N, Math.max(0, s.mm || 0));
    const el = (s.paused ? s.pausedAt : now) - s.liveStartedAt - s.elapsedPausedMs;
    return Math.max(0, Math.min(s.N, Math.floor(el / MONTH_MS[s.cad])));
  }
  function setMonth(s, target, now) {
    target = Math.max(0, Math.min(s.N, Math.round(target)));
    if (s.cad === 'manual') s.mm = target;
    else s.liveStartedAt = (s.paused ? s.pausedAt : now) - s.elapsedPausedMs - target * MONTH_MS[s.cad] - 1;
  }
  function play(s, now) { if (s.paused) { s.elapsedPausedMs += now - s.pausedAt; s.paused = false; } }
  function pause(s, now) { if (!s.paused) { s.paused = true; s.pausedAt = now; } }
  function setCadence(s, cad, now) {
    const cur = liveMonth(s, now);
    s.cad = cad; s.ev = cad === '2m' || cad === '1h';
    if (cad === 'manual') { s.paused = true; s.pausedAt = now; }
    s.elapsedPausedMs = 0;
    if (s.paused) s.pausedAt = now;
    s.liveStartedAt = now;
    setMonth(s, cur, now);
  }
  function msToNext(s, now) {
    if (s.cad === 'manual') return null;
    const d = MONTH_MS[s.cad], el = (s.paused ? s.pausedAt : now) - s.liveStartedAt - s.elapsedPausedMs;
    return d - (el % d);
  }
  /* Operating result of one live month (events, ramp and logged actuals applied). */
  function flowAt(c, s, m, drop) {
    const k = rampK(c, m);
    if (k <= 0) return 0;
    const o = mods(s, c, m), a = s.act[m];
    const p = parts(c, { vol: o.vol * (1 - (drop || 0)), cost: o.cost, fix: o.fix, da: o.da, dp: o.dp, V: a ? a.V : null, Cp: a ? a.Cp : null });
    return (a ? p.v : p.v * k) + p.fx;
  }
  function realize(c, s, upto) {
    for (let m = 1; m <= upto; m++) {
      if (s.real[m] != null) continue;
      if (!s.drawn[m]) { s.drawn[m] = 1; if (s.ev) { const e = drawEvent(s.seed, m, c); if (e) s.evs.push(e); } }
      s.real[m] = flowAt(c, s, m, 0);
    }
  }
  function rewind(s, target) {
    for (const k of Object.keys(s.real)) if (+k > target) delete s.real[k];
    for (const k of Object.keys(s.drawn)) if (+k > target) delete s.drawn[k];
    s.evs = s.evs.filter((e) => e.m <= target);
  }
  function relog(c, s, m) { s.real[m] = flowAt(c, s, m, 0); }
  function liveSeries(c, s, cur, drop) {
    const wc = wcFlows(c, 1, s.N), dv = devFlows(c, s.N), f = new Array(s.N + 1).fill(0);
    f[0] = s.f0;
    for (let m = 1; m <= s.N; m++) f[m] = (m <= cur && s.real[m] != null ? s.real[m] : flowAt(c, s, m, m <= cur ? 0 : drop)) + wc[m] + dv[m];
    return f;
  }
  function liveEval(c, s, cur, drop) {
    const dz = devTot(c) > 0;
    const st = stats(liveSeries(c, s, cur, 0), c.r, dz);
    const at = drop ? stats(liveSeries(c, s, cur, drop), c.r, dz) : st;
    const be = breakEven((d) => stats(liveSeries(c, s, cur, d), c.r).npv);
    const wc = wcFlows(c, 1, s.N), dv = devFlows(c, s.N), inv = dv.slice(); inv[0] = s.f0;
    const op = at.f.map((x, m) => x - inv[m] - wc[m]);
    const Dv = devTot(c);
    return { base: st, at, be, v: verdict(st.npv, be), partial: npvTo(st.f, c.r, cur), N: s.N, LT: lt(c), R: ramp(c), I: -s.f0, Dv, It: -s.f0 + Dv, Dm: Dv ? devMonths(c) : 0, d: { inv, op, wc, f: at.f, n: s.N } };
  }


  /* ---------- V6: estimate quality, reserves, PERT and decision analytics (pure and deterministic) ---------- */
  /* Where each input came from, and the usual spread of that kind of estimate. An input with a value but no origin counts as "not informed". */
  const SRC = { quote: 0.10, hist: 0.20, analog: 0.35, expert: 0.40, ai: 0.30, none: 0.40 };
  const SRCS = ['quote', 'hist', 'analog', 'expert', 'ai'];
  const getP = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  function setP(o, p, v) { const ks = p.split('.'), l = ks.pop(), t = ks.reduce((x, k) => (x == null ? x : x[k]), o); if (t != null) t[l] = v; }
  /* A field of a line keeps its origin on the line itself (src_<field>), so the origin moves with the line; other fields keep it in c.src. */
  function lineOf(c, p) { const m = /^(blocks\.\w+\.(?:items|lines)\.\d+)\.(\w+)$/.exec(p); return m ? { o: getP(c, m[1]), f: m[2] } : null; }
  function srcOf(c, p) { const L = lineOf(c, p), v = L ? L.o && L.o['src_' + L.f] : c.src && c.src[p]; return SRCS.includes(v) ? v : ''; }
  function setSrc(c, p, v) {
    v = SRCS.includes(v) ? v : '';
    const L = lineOf(c, p);
    if (L) { if (L.o) { if (v) L.o['src_' + L.f] = v; else delete L.o['src_' + L.f]; } return; }
    c.src = c.src && typeof c.src === 'object' ? c.src : {};
    if (v) c.src[p] = v; else delete c.src[p];
  }
  const rangeOf = (c, p) => SRC[srcOf(c, p) || 'none'];

  /* Three-point lead time: expected duration (O + 4M + P) / 6. */
  function pertOf(c) { const q = c.core && c.core.pert; return q && q.on ? q : null; }
  function pertExp(c) { const q = pertOf(c); return q ? (num(q.O) + 4 * num(q.M) + num(q.P)) / 6 : lt(c); }

  /* Budget ceiling: the investment (CAPEX plus development) with an optional contingency reserve (known risks) and management reserve (unknown risks), both in % of the base.
     The reserves do not change the NPV; they show the amount to approve. */
  function reserves(c) {
    const r = (c.blocks.capex && c.blocks.capex.res) || {}, on = !!r.on, base = capex(c) + devTot(c);
    const ct = on ? (base * num(r.ct)) / 100 : 0, mr = on ? (base * num(r.mr)) / 100 : 0;
    return { on, capexBase: base, contingencyAmount: ct, managementReserveAmount: mr, capexCeilingTotal: base + ct + mr };
  }

  /* Money inputs with their weight over the horizon (unit costs × yearly volume × years, monthly costs × 12 × years, one-off values as they are). */
  function costItems(c) {
    const B = isBiz(c), Y = horizon(c) / 12, Va = annV(c), out = [], b = c.blocks;
    const add = (p, k, name, v, side) => { v = Math.abs(num(v)); if (v > 0) out.push({ p, k, name: name || '', v, src: srcOf(c, p) || 'none', side: side || 'p' }); };
    if (B) add('core.Cu', 'Cu', '', num(c.core.Cu) * Va * Y, 'p');
    else { add('core.Ca', 'Ca', '', num(c.core.Ca) * Va * Y, 'a'); add('core.Cp', 'Cp', '', num(c.core.Cp) * Va * Y, 'p'); }
    for (const sd of B ? ['p'] : ['a', 'p']) subsOf(c, sd).forEach((x, i) => {
      const p = 'blocks.' + (sd === 'a' ? 'subsA' : 'subs') + '.items.' + i;
      add(p + '.val', 'sub', x.name, qOf(x) * num(x.val) * Va * Y, sd);
      if (sd === 'p') add(p + '.tool', 'tool', x.name, x.tool, 'p');
    });
    const cx = b.capex;
    if (cx.on) { if (Array.isArray(cx.items) && cx.items.length) cx.items.forEach((x, i) => add('blocks.capex.items.' + i + '.val', 'capex', x.name, x.val, 'p')); else add('blocks.capex.I', 'capex', '', cx.I, 'p'); }
    lines(c, 'dev').forEach((l, i) => add('blocks.dev.lines.' + i + '.val', 'dev', l.name, devCost(l), 'p'));
    for (const fk of ['fixed', 'prop']) lines(c, fk).forEach((l, i) => { if (!B) add('blocks.' + fk + '.lines.' + i + '.a', 'fixa', l.name, num(l.a) * 12 * Y, 'a'); add('blocks.' + fk + '.lines.' + i + '.p', 'fixp', l.name, num(l.p) * 12 * Y, 'p'); });
    for (const k of ['tax', 'freight']) lines(c, k).forEach((l, i) => {
      const base = B ? num(c.core.P) : onSide(l, 'a') && l.side !== 'both' ? num(c.core.Ca) : num(c.core.Cp);
      add('blocks.' + k + '.lines.' + i + '.val', k, l.name, (l.kind === 'unit' ? num(l.val) : (base * num(l.val)) / 100) * Va * Y, B ? 'p' : l.side);
    });
    for (const k of OPQ) lines(c, k).forEach((l, i) => add('blocks.' + k + '.lines.' + i + '.val', k, l.name, l.kind === 'unit' ? num(l.val) * Va * Y : l.kind === 'mo' ? num(l.val) * 12 * Y : num(l.val), l.side));
    return out;
  }
  /* Share of the money by origin, overall class (definitive ±10%, budget ±25%, order of magnitude ±50%) and a Pareto list. */
  function estimateQualitySummary(c) {
    const it = costItems(c), tot = it.reduce((s, x) => s + x.v, 0), by = {}, share = {};
    for (const k of SRCS.concat('none')) by[k] = 0;
    let w = 0;
    for (const x of it) { by[x.src] += x.v; w += x.v * SRC[x.src]; }
    for (const k in by) share[k] = tot > 0 ? by[k] / tot : 0;
    const avg = tot > 0 ? w / tot : SRC.none, cls = avg <= 0.15 ? 'def' : avg <= 0.3 ? 'bud' : 'rom';
    let cum = 0;
    const pareto = it.slice().sort((a, b) => b.v - a.v).map((x) => { cum += x.v; return Object.assign({}, x, { r: SRC[x.src], share: tot ? x.v / tot : 0, cum: tot ? cum / tot : 0 }); });
    const other = [['core.V', annV(c)], ['core.LT', lt(c)]].map(([p, v]) => ({ p, v, src: srcOf(c, p) || (v > 0 ? 'none' : ''), pert: p === 'core.LT' && !!pertOf(c) }));
    return { total: tot, by, share, avg, cls, band: { def: 0.1, bud: 0.25, rom: 0.5 }[cls], pareto, other };
  }

  /* Decision metrics on a monthly cash flow. */
  function npvAt(f, im) { let v = 0, d = 1; for (let m = 0; m < f.length; m++) { v += f[m] / d; d *= 1 + im; } return v; }
  /* Yearly IRR by bisection on the monthly rate; null when the NPV does not change sign in the range. */
  function irrAnnual(f) {
    let lo = -0.5, hi = 1, flo = npvAt(f, lo);
    const fhi = npvAt(f, hi);
    if (!isFinite(flo) || !isFinite(fhi) || flo === 0 || flo * fhi > 0) return null;
    for (let k = 0; k < 200 && hi - lo > 1e-12; k++) { const mid = (lo + hi) / 2, fm = npvAt(f, mid); if (fm * flo > 0) { lo = mid; flo = fm; } else hi = mid; }
    return Math.pow(1 + (lo + hi) / 2, 12) - 1;
  }
  /* First month when the discounted cumulative cash turns back to zero or above. */
  function discountedPaybackMonth(f, r, anyNeg) {
    const i = mrate(r); let s = 0, neg = f[0] < 0;
    for (let m = 0; m < f.length; m++) { s += f[m] / Math.pow(1 + i, m); if (anyNeg && s < -1e-6) neg = true; if (m > 0 && neg && s >= -1e-6) return m; }
    return null;
  }
  function profitabilityIndex(npv, inv) { return inv > 0 ? (npv + inv) / inv : null; }
  const npvOf = (w) => stats(flows(w, 0), w.r).npv;

  /* NPV split into parts at present value; the parts add up to the NPV exactly (the flows are a plain sum of these parts). */
  const WF = ['capex', 'dev', 'piece', 'adders', 'mc', 'transit', 'margin', 'fixed', 'wc'];
  function waterfallPV(c) {
    const n = horizon(c), i = mrate(c.r), p = parts(c), B = isBiz(c), b = c.blocks, comp = {};
    const put = (k, m, v) => { if (v) comp[k] = (comp[k] || 0) + v / Math.pow(1 + i, m); };
    put('capex', 0, -capex(c));
    const dv = devFlows(c, n), wc = wcFlows(c, 1, n);
    for (let m = 0; m <= n; m++) { put('dev', m, dv[m]); put('wc', m, wc[m]); }
    let piece = 0, add = 0, tr = 0, mg = 0, mc = 0;
    if (B) mc = p.v;
    else {
      const vm = p.vm, ca = landedA(c), cp = landedP(c, c.core.Cp), rawA = rawUnit(c, 'a'), rawP = rawUnit(c, 'p'), r = num(c.r) / 100;
      piece = (rawA - rawP) * vm; add = (ca - rawA - (cp - rawP)) * vm;
      if (b.transit.on) tr = ((ca * num(b.transit.Da) - cp * num(b.transit.Dp)) / 365) * vm * r;
      if (b.margin.on) mg = (num(b.margin.Vx) / 12) * (num(b.margin.P) - num(b.margin.Cu));
    }
    for (let m = 1; m <= n; m++) { const k = rampK(c, m); if (k > 0) { put('piece', m, piece * k); put('adders', m, add * k); put('mc', m, mc * k); put('transit', m, tr * k); put('margin', m, mg * k); put('fixed', m, p.fx); } }
    const items = WF.filter((k) => comp[k] != null && Math.abs(comp[k]) > 1e-9).map((k) => ({ k, v: comp[k] }));
    const sum = items.reduce((s, x) => s + x.v, 0), npv = npvOf(c);
    return { items, npv, sum, diff: Math.abs(sum - npv) };
  }

  /* Inputs that move the NPV, each with its spread from where it came from. */
  function drivers(c) {
    const B = isBiz(c), b = c.blocks, D = [];
    const val = (p) => num(getP(c, p));
    const wavg = (ps) => { let s = 0, w = 0; for (const p of ps) { const v = Math.abs(val(p)); s += v * rangeOf(c, p); w += v; } return w > 0 ? s / w : SRC.none; };
    const scale = (ps) => (w, f) => { for (const p of ps) setP(w, p, val(p) * f); };
    const grp = (k, ps, base) => { ps = ps.filter((p) => val(p)); if (ps.length) D.push({ k, paths: ps, set: scale(ps), r: wavg(ps), base: base == null ? val(ps[0]) : base }); };
    if (B) { grp('P', ['core.P']); grp('Cu', ['core.Cu']); } else { grp('Ca', ['core.Ca']); grp('Cp', ['core.Cp']); }
    const vp = B && b.market.on ? 'blocks.market.share' : 'core.V';
    if (annV(c) > 0 && val(vp)) D.push({ k: 'V', paths: [vp], set: scale([vp]), r: rangeOf(c, 'core.V'), base: annV(c) });
    const cps = [];
    if (b.capex.on) { if (Array.isArray(b.capex.items) && b.capex.items.length) b.capex.items.forEach((x, i) => cps.push('blocks.capex.items.' + i + '.val')); else cps.push('blocks.capex.I'); }
    subsOf(c).forEach((x, i) => cps.push('blocks.subs.items.' + i + '.tool'));
    grp('capex', cps, capex(c));
    const fpath = (sd) => ['fixed', 'prop'].reduce((a, fk) => a.concat(lines(c, fk).map((l, i) => 'blocks.' + fk + '.lines.' + i + '.' + sd)), []);
    grp('fixp', fpath('p'), fixedSum(c, 'p'));
    if (!B) grp('fixa', fpath('a'), fixedSum(c, 'a'));
    const tf = [];
    for (const k of ['tax', 'freight']) lines(c, k).forEach((l, i) => tf.push('blocks.' + k + '.lines.' + i + '.val'));
    grp('adders', tf, null);
    const q = pertOf(c), L0 = lt(c);
    if (L0 > 0 || q) D.push({ k: 'LT', paths: ['core.LT'], r: rangeOf(c, 'core.LT'), base: L0, pert: q ? { O: num(q.O), M: num(q.M), P: num(q.P) } : null,
      set: (w, f) => { w.core.LT = Math.max(0, Math.round(L0 * f)); } });
    return D;
  }
  /* Up to five inputs, from the widest NPV swing to the narrowest, each moved across its own spread (lead time with PERT moves from O to P). */
  function tornadoDrivers(c, max) {
    const base = npvOf(c), out = [];
    for (const d of drivers(c)) {
      const w = JSON.parse(JSON.stringify(c));
      const at = (f, ltv) => { if (ltv != null) w.core.LT = Math.round(ltv); else d.set(w, f); const v = npvOf(w); d.set(w, 1); if (ltv != null) w.core.LT = c.core.LT; return v; };
      const lo = d.pert ? at(0, d.pert.O) : at(1 - d.r), hi = d.pert ? at(0, d.pert.P) : at(1 + d.r);
      out.push({ k: d.k, r: d.r, base: d.base, lo, hi, low: Math.min(lo, hi), high: Math.max(lo, hi), swing: Math.abs(hi - lo), pert: d.pert });
    }
    return { npv: base, rows: out.filter((x) => x.swing > 1e-6).sort((a, b) => b.swing - a.swing).slice(0, max || 5) };
  }
  /* The value of each critical input that brings the NPV to zero, with every other input held. */
  function switchoverPoints(c) {
    const keys = isBiz(c) ? ['V', 'P', 'Cu', 'capex'] : ['V', 'Cp', 'capex', 'Ca'], base = npvOf(c), out = [];
    for (const d of drivers(c)) {
      if (!keys.includes(d.k)) continue;
      const w = JSON.parse(JSON.stringify(c)), g = (f) => { d.set(w, f); const v = npvOf(w); d.set(w, 1); return v; };
      const grid = [1, 0.9, 0.75, 0.5, 0.25, 0, 1.1, 1.25, 1.5, 2, 3, 5, 10, 20, 50];
      let a = 1, ga = base, bb = null, gb = null;
      for (const f of grid.slice(1)) { const v = g(f); if (v * ga <= 0) { bb = f; gb = v; break; } }
      if (bb == null) { out.push({ k: d.k, base: d.base, value: null, f: null }); continue; }
      for (let k = 0; k < 60; k++) { const m = (a + bb) / 2, v = g(m); if (v * ga > 0) { a = m; ga = v; } else { bb = m; gb = v; } }
      const f = (a + bb) / 2;
      out.push({ k: d.k, base: d.base, value: d.base * f, f, delta: f - 1 });
    }
    return out.sort((x, y) => keys.indexOf(x.k) - keys.indexOf(y.k));
  }

  /* Monte Carlo of the NPV in the browser: triangular draws within each input's spread (PERT O/M/P for the lead time when on),
     a fixed seed so the result does not change between renders. */
  function triU(u, a, m, b) { if (!(b > a)) return m; const fc = (m - a) / (b - a); return u < fc ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m)); }
  function monteCarloNPV(c, o) {
    o = o || {};
    const N = Math.max(10, o.n || 1000), rnd = rng(o.seed || 1234567), items = costItems(c), w = JSON.parse(JSON.stringify(c));
    const base = items.map((x) => num(getP(c, x.p)));
    const vp = isBiz(c) && c.blocks.market.on ? 'blocks.market.share' : 'core.V', v0 = num(getP(c, vp)), rv = rangeOf(c, 'core.V');
    const q = pertOf(c), L0 = lt(c), rl = rangeOf(c, 'core.LT'), out = new Array(N);
    for (let k = 0; k < N; k++) {
      items.forEach((x, j) => { const r = SRC[x.src]; setP(w, x.p, base[j] * triU(rnd(), 1 - r, 1, 1 + r)); });
      setP(w, vp, v0 * triU(rnd(), 1 - rv, 1, 1 + rv));
      w.core.LT = q ? Math.max(0, Math.round(triU(rnd(), num(q.O), num(q.M), num(q.P)))) : Math.max(0, Math.round(L0 * triU(rnd(), 1 - rl, 1, 1 + rl)));
      out[k] = npvOf(w);
    }
    out.sort((a, b) => a - b);
    const pq = (p) => out[Math.round(p * (N - 1))];
    const lo = out[0], hi = out[N - 1], nb = 20, st = (hi - lo) / nb || 1, bins = [];
    for (let i = 0; i < nb; i++) bins.push({ lo: lo + i * st, hi: lo + (i + 1) * st, n: 0 });
    for (const x of out) bins[Math.min(nb - 1, Math.max(0, Math.floor((x - lo) / st)))].n++;
    return { n: N, p10: pq(0.1), p50: pq(0.5), p90: pq(0.9), mean: out.reduce((s, x) => s + x, 0) / N, probPositivePct: (out.filter((x) => x > 0).length / N) * 100, bins, min: lo, max: hi };
  }

  const FBC = { PER, MONTH_MS, num, isBiz, mrate, adders, landed, landedP, subsOf, subCost, subTool, useSubs, rawUnit, fixLines, fixInv, OPQ, opqLines, opqInv, opqMo, HPM, devLines, devCost, devHours, devSum, devTot, devMonths, devFlows, capexOwn, unit, annV, capex, fixedSum, lt, ramp, horizon, rampK, parts, benefit, wcNeed, wcFlows,
    detail, flows, stats, npvTo, breakEven, verdict, evalCase, meets, solve, setSolve, curSolve, SOLVE,
    drawEvent, mods, newSession, liveMonth, setMonth, play, pause, setCadence, msToNext, flowAt, realize, rewind, relog, liveSeries, liveEval,
    landedA, fixedSum, SRC, SRCS, srcOf, setSrc, rangeOf, pertOf, pertExp, reserves, costItems, estimateQualitySummary, npvAt, irrAnnual, discountedPaybackMonth, profitabilityIndex,
    WF, waterfallPV, drivers, tornadoDrivers, switchoverPoints, triU, monteCarloNPV, getP, setP };
  root.FBC = FBC;
  if (typeof module !== 'undefined' && module.exports) module.exports = FBC;
})(typeof self !== 'undefined' ? self : this);
