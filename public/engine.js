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
  function subsOf(c) { const b = c.blocks && c.blocks.subs; return b && b.on && Array.isArray(b.items) ? b.items : []; }
  const qOf = (x) => (x.q === '' || x.q == null ? 1 : num(x.q));
  function subCost(c) {
    let pai = 0, own = 0;
    for (const x of subsOf(c)) {
      const q = qOf(x);
      if (x.mode === 'sub') own += q * (num(x.val) * (1 + num(x.tax) / 100) + num(x.log));
      else pai += q * num(x.val);
    }
    return { pai, own, total: pai + own };
  }
  function subTool(c) { return subsOf(c).reduce((t, x) => t + num(x.tool), 0); }
  /* Cost per unit of the new part with its subcomponents, taxes and freight. */
  function landedP(c, base) { const s = subCost(c); return landed(c, 'p', num(base) + s.pai) + s.own; }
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
  function capex(c) { return capexOwn(c) + subTool(c) + opqInv(c); }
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
  function fixedSum(c, k) { return lines(c, 'fixed').reduce((s, l) => s + num(l[k]), 0) + opqMo(c, k); }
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
    const ca = landed(c, 'a', c.core.Ca);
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
    const ca = landed(c, 'a', c.core.Ca) * vm, cp = landedP(c, c.core.Cp) * vm;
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
      if (e.k === 'eff') { if (lines(c, 'fixed').length) o.fix *= 0.95; else o.cost *= 0.98; }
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

  const FBC = { PER, MONTH_MS, num, isBiz, mrate, adders, landed, landedP, subsOf, subCost, subTool, OPQ, opqLines, opqInv, opqMo, HPM, devLines, devCost, devHours, devSum, devTot, devMonths, devFlows, capexOwn, unit, annV, capex, fixedSum, lt, ramp, horizon, rampK, parts, benefit, wcNeed, wcFlows,
    detail, flows, stats, npvTo, breakEven, verdict, evalCase, meets, solve, setSolve, curSolve, SOLVE,
    drawEvent, mods, newSession, liveMonth, setMonth, play, pause, setCadence, msToNext, flowAt, realize, rewind, relog, liveSeries, liveEval };
  root.FBC = FBC;
  if (typeof module !== 'undefined' && module.exports) module.exports = FBC;
})(typeof self !== 'undefined' ? self : this);
