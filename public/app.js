/* Fast BC app v2: game-style menu, career-mode setup, simulation with beginner chart, cash flow table, AI advisor, training, Live Mode and executive report. */
{
  'use strict';
  const E = self.FBC, TT = self.FBC_T, KEY = 'fastbc.v2', OLD = 'fastbc.v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const app = $('#app'), rep = $('#report');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (x) => (isFinite(+x) ? +x : 0);

  let S = null, lastEval = null, prev = {}, pulseSrc = null, dl = null, smp = null, advWeb = false, editAct = null, raf = 0;
  const sim = { m: null, playing: false, speed: 1, t: 0 };
  const ui = { help: {}, tab: 'chart', months: false, adv: null, side: 'p', cmpOpen: false };

  /* ---------- text and numbers ---------- */
  function t(k, ...a) {
    const d = TT[S.lang] || TT.en;
    let s = d[k] != null ? d[k] : TT.en[k] != null ? TT.en[k] : k;
    a.forEach((v, i) => (s = s.split('{' + i + '}').join(v)));
    return s;
  }
  const has = (k) => TT.en[k] != null;
  const loc = () => (S.lang === 'pt' ? 'pt-BR' : 'en-US');
  const minus = (s) => s.replace(/^-/, '−').replace(/(\s)-/, '$1−');
  function money(v, c, full) {
    v = +v || 0;
    const a = Math.abs(v), cur = (c && c.cur) || 'USD';
    const o = full || a < 1000
      ? { style: 'currency', currency: cur, minimumFractionDigits: a < 100 && (full || v % 1) ? 2 : 0, maximumFractionDigits: a < 100 ? 2 : 0 }
      : { style: 'currency', currency: cur, notation: 'compact', maximumFractionDigits: 1 };
    return minus(new Intl.NumberFormat(loc(), o).format(v));
  }
  const nf = (v, d) => minus(new Intl.NumberFormat(loc(), { maximumFractionDigits: d == null ? 0 : d }).format(+v || 0));
  function pct(v, cap) {
    if (v == null) return '—';
    if (cap && v >= 1) return '≥100%';
    return minus(new Intl.NumberFormat(loc(), { style: 'percent', maximumFractionDigits: 1 }).format(v));
  }
  const sgn = (v, c) => (v > 0 ? '+' : '') + money(v, c);
  function sym(cur) {
    const p = new Intl.NumberFormat(loc(), { style: 'currency', currency: cur || 'USD' }).formatToParts(1).find((x) => x.type === 'currency');
    return p ? p.value : cur;
  }
  function pbF(pb) {
    if (pb == null) return t('pb.none');
    if (pb < 12) return t(pb === 1 ? 'n.mo1' : 'n.mos', pb);
    const y = Math.floor(pb / 12), m = pb % 12; // V6: months first, then years and months, as "27m (2a 3m)"
    return m ? t('pb.ym', pb, y, m) : t('pb.y', pb, y);
  }
  const get = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  function set(o, p, v) { const ks = p.split('.'), l = ks.pop(); ks.reduce((x, k) => x[k], o)[l] = v; }
  function nice(x) { const p = Math.pow(10, Math.floor(Math.log10(Math.abs(x) || 1))), f = Math.abs(x) / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

  /* ---------- icons ---------- */
  const sv = (d, f) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"${f ? ' fill="currentColor"' : ' fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
  const ICON = {
    user: sv('<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
    google: sv('<path d="M20 12.2h-7.6v3.1h4.3a4.9 4.9 0 1 1-1.4-5.2l2.2-2.2A8 8 0 1 0 20 12.2z"/>'),
    board: sv('<path d="M4 15h16M7 15v5M17 15v5"/><rect x="5" y="4" width="4" height="5" rx="1.5"/><rect x="10" y="3" width="4" height="5" rx="1.5"/><rect x="15" y="4" width="4" height="5" rx="1.5"/><path d="M5 11.5h14"/>'),
    mic: sv('<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'),
    stopsq: sv('<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>', 1),
    speaker: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    play: sv('<path d="M8 5.5v13l10.5-6.5z"/>', 1),
    pause: sv('<rect x="6.5" y="5.5" width="4" height="13" rx="1"/><rect x="13.5" y="5.5" width="4" height="13" rx="1"/>', 1),
    reset: sv('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'),
    skin: sv('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/>'),
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'),
    next: sv('<path d="M9.5 6l6 6-6 6"/>'),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    trash: sv('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>'),
    send: sv('<path d="M4 12 20 4l-4.5 16-3.5-6.5z"/><path d="M12 13.5 20 4"/>'),
    search: sv('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>'),
    x: sv('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    edit: sv('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    flag: sv('<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>'),
    shop: sv('<path d="M4 10v10h16V10"/><path d="M3 10l2-6h14l2 6c0 1.7-1.3 3-3 3s-3-1.3-3-3c0 1.7-1.3 3-3 3s-3-1.3-3-3c0 1.7-1.3 3-3 3s-3-1.3-3-3z"/><path d="M10 20v-5h4v5"/>'),
    people: sv('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-3.5 2.8-5.5 5.5-5.5s5 2 5.5 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 13.6c2.5 0 4.2 1.8 4.6 4.4"/>'),
    tagi: sv('<path d="M3.5 12.5l8-8H20v8.5l-8 8z"/><circle cx="15.5" cy="8.5" r="1.4"/>'),
    capex: sv('<path d="M4 20h16"/><path d="M6 20V11h4v9M14 20V6h4v14"/><path d="M8 8l4-4 4 4"/>'),
    wc: sv('<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/>'),
    transit: sv('<path d="M3 15.5h18l-2.5 4h-13z"/><path d="M6 15.5V10h5v5.5M11 15.5V8h6v7.5"/>'),
    subs: sv('<rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="8.5" y="3" width="7" height="7" rx="1"/><path d="M12 10v2M6.5 14v-2h11v2"/>'),
    pack: sv('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
    logi: sv('<path d="M3 17h11V7H3zM14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>'),
    dev: sv('<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.1-.6-.6-2.1z"/>'),
    qual: sv('<circle cx="12" cy="10" r="6"/><path d="M9.5 10l1.8 1.8 3.4-3.6M8.5 15.5L7 21l5-2.5 5 2.5-1.5-5.5"/>'),
    tax: sv('<path d="M6 18L18 6"/><circle cx="7.5" cy="7.5" r="2.2"/><circle cx="16.5" cy="16.5" r="2.2"/>'),
    freight: sv('<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
    fixed: sv('<path d="M4.5 20V9l7.5-5 7.5 5v11"/><path d="M9.5 20v-6h5v6"/>'),
    margin: sv('<path d="M4 18l5-5 4 3 7-8"/><path d="M15 8h5v5"/>'),
    sales: sv('<path d="M4 20h16"/><rect x="6" y="12" width="3" height="8"/><rect x="11" y="8" width="3" height="12"/><rect x="16" y="4" width="3" height="16"/>'),
    core: sv('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 15l3-3 2 2 3-4"/>'),
    train: sv('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>'),
    learn: sv('<path d="M4 6.5c3-1.5 5.5-1.5 8 0v13c-2.5-1.5-5-1.5-8 0zM12 6.5c2.5-1.5 5-1.5 8 0v13c-3-1.5-5.5-1.5-8 0z"/>'),
    folder: sv('<path d="M3.5 7.5V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7L10 5H5a1.5 1.5 0 0 0-1.5 1.5z"/>'),
    cont: sv('<circle cx="12" cy="12" r="8.5"/><path d="M10 8.5l5 3.5-5 3.5z" fill="currentColor"/>'),
    chart: sv('<path d="M4 19h16"/><path d="M5 15l4-5 4 3 6-7"/>'),
    table: sv('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M3.5 14.5h17M9 5v14"/>'),
    spark: sv('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    report: sv('<path d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z"/><path d="M13.5 3.5V8H18M9 12.5h6M9 16h6"/>'),
    live: sv('<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4"/>')
  };
  /* figurative art for the mode select screen */
  const ART = {
    biz: '<svg viewBox="0 0 120 90" aria-hidden="true"><rect x="14" y="40" width="92" height="46" rx="4" fill="var(--card2)" stroke="var(--line)"/><path d="M8 40l10-22h84l10 22z" fill="var(--acc)"/><path d="M18 18h14l-4 22H8zM46 18h14v22H42zM74 18h14l6 22H78z" fill="#fff" opacity=".9"/><rect x="24" y="54" width="28" height="32" rx="2" fill="var(--acc2)"/><rect x="62" y="52" width="34" height="20" rx="3" fill="var(--solid)" stroke="var(--line)"/><path d="M70 66c2-6 6-9 9-9s6 3 9 9z" fill="var(--amb)"/><circle cx="96" cy="12" r="6" fill="var(--amb)"/></svg>',
    mob: '<svg viewBox="0 0 120 90" aria-hidden="true"><path d="M8 86V46l18-10v10l18-10v10l18-10v50z" fill="var(--card2)" stroke="var(--line)"/><rect x="62" y="20" width="10" height="66" fill="var(--acc2)"/><path d="M20 62h10v10H20zM38 62h10v10H38z" fill="var(--amb)"/><path d="M80 52h30l-4 18H84z" fill="var(--acc)"/><circle cx="88" cy="78" r="5" fill="var(--ink)"/><circle cx="104" cy="78" r="5" fill="var(--ink)"/><path d="M76 46h6" stroke="var(--acc)" stroke-width="4" stroke-linecap="round"/></svg>',
    imp: '<svg viewBox="0 0 120 90" aria-hidden="true"><circle cx="34" cy="34" r="24" fill="var(--card2)" stroke="var(--acc2)" stroke-width="3"/><path d="M10 34h48M34 10c10 10 10 38 0 48M34 10c-10 10-10 38 0 48" stroke="var(--acc2)" stroke-width="2.5" fill="none"/><path d="M52 66h62l-8 16H60z" fill="var(--acc)"/><rect x="64" y="50" width="14" height="16" fill="var(--amb)"/><rect x="80" y="44" width="14" height="22" fill="var(--cy)"/><rect x="96" y="54" width="10" height="12" fill="var(--acc2)"/></svg>',
    roi: '<svg viewBox="0 0 120 90" aria-hidden="true"><rect x="10" y="66" width="60" height="18" rx="3" fill="var(--card2)" stroke="var(--line)"/><path d="M24 66V44l22-16 12 8" stroke="var(--acc2)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="24" cy="44" r="6" fill="var(--acc)"/><circle cx="46" cy="28" r="6" fill="var(--acc)"/><path d="M58 36l8 4-6 6" stroke="var(--ink)" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M80 80l10-14 8 6 16-26" stroke="var(--pos)" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M104 44h10v10" stroke="var(--pos)" stroke-width="5" fill="none" stroke-linecap="round"/></svg>',
    blank: '<svg viewBox="0 0 120 90" aria-hidden="true"><rect x="24" y="14" width="62" height="70" rx="6" fill="var(--card2)" stroke="var(--line)" stroke-width="2" stroke-dasharray="6 5"/><path d="M55 34v30M40 49h30" stroke="var(--acc)" stroke-width="6" stroke-linecap="round"/><path d="M98 18l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="var(--amb)"/></svg>'
  };

  /* ---------- data ---------- */
  const blocks0 = () => ({ capex: { on: false, I: 0, Nd: 5, items: [], res: { on: false, ct: 0, mr: 0 } }, transit: { on: false, Da: 0, Dp: 0 }, tax: { on: false, lines: [] }, freight: { on: false, lines: [] },
    fixed: { on: false, lines: [] }, prop: { on: false, lines: [] }, wc: { on: false, Sa: 0, Sp: 0, Pa: 0, Pp: 0, Rc: 0 }, margin: { on: false, Vx: 0, P: 0, Cu: 0 }, sales: { on: false, P: 0, Vp: 0 },
    market: { on: false, pop: 0, share: 0, freq: 0 }, subs: { on: false, items: [] }, subsA: { on: false, items: [] },
    pack: { on: false, lines: [] }, logi: { on: false, lines: [] }, qual: { on: false, lines: [] }, dev: { on: false, Dm: '', lines: [] } });
  /* Cases saved by an older version get the blocks added since then. */
  function fillBlocks(c) {
    if (!c || !c.blocks) return c;
    const b0 = blocks0();
    for (const k in b0) if (!c.blocks[k] || typeof c.blocks[k] !== 'object') c.blocks[k] = b0[k];
    for (const k of E.OPQ.concat('dev', 'fixed', 'prop')) if (!Array.isArray(c.blocks[k].lines)) c.blocks[k].lines = [];
    for (const k of ['subs', 'subsA']) if (!Array.isArray(c.blocks[k].items)) c.blocks[k].items = [];
    if (!c.blocks.capex.res || typeof c.blocks.capex.res !== 'object') c.blocks.capex.res = { on: false, ct: 0, mr: 0 };
    if (!c.curA) c.curA = c.cur || 'USD';
    if (c.core && !(num(c.core.fxA) > 0)) c.core.fxA = 1;
    if (c.core && c.core.CaF == null) c.core.CaF = num(c.core.Ca);
    if (c.nmA == null) c.nmA = '';
    if (c.nmP == null) c.nmP = '';
    if (c.core && (!c.core.pert || typeof c.core.pert !== 'object')) c.core.pert = { on: false, O: 0, M: 0, P: 0 };
    return c;
  }
  const cost = (name, kind, val, side) => ({ id: uid(), name, kind, val, side: side || 'a' });
  const fixl = (name, a, p, ty) => (ty ? { id: uid(), name, a, p, ty } : { id: uid(), name, a, p });
  const item = (name, val) => ({ id: uid(), name, val });
  function mk(tpl, core, b, extra) {
    const bb = blocks0();
    for (const k in b) Object.assign(bb[k], b[k]);
    return Object.assign({ id: uid(), tpl, name: '', city: '', cur: S && S.lang === 'pt' ? 'BRL' : 'USD', H: 3, r: 14, example: true, sens: 0, done: false,
      lock: { on: false, kpi: 'green', target: 24, solve: tpl === 'biz' ? 'P' : 'Cp' },
      core: Object.assign({ Ca: 0, Cp: 0, V: 0, per: 'y', LT: 0, R: 0, P: 0, Cu: 0 }, core), blocks: bb }, extra || {});
  }
  const PRESET = {
    biz: () => mk('biz', { P: 7, Cu: 2.2, LT: 2, R: 6, per: 'm' }, {
      market: { on: true, pop: 12000, share: 4, freq: 4 },
      tax: { on: true, lines: [cost(t('pl.simples'), 'pct', 6)] }, freight: { on: true, lines: [cost(t('pl.card'), 'pct', 2.5)] },
      capex: { on: true, Nd: 5, items: [item(t('pl.fryer'), 4500), item(t('pl.case'), 3500), item(t('pl.freezer'), 3000), item(t('pl.reno'), 9000)] },
      fixed: { on: true, lines: [fixl(t('pl.staff'), 0, 2200, 'staff')] }, prop: { on: true, lines: [fixl(t('pl.rent'), 0, 2500, 'rent'), fixl(t('pl.energy'), 0, 600, 'energy')] },
      wc: { on: true, Sp: 5, Pp: 0, Rc: 2 } }, { name: t('ex.biz'), city: t('ex.city') }),
    mob: () => mk('mob', { Ca: 55, Cp: 30, V: 10000, LT: 6 }, { capex: { on: true, items: [item(t('pl.tool'), 350000)] }, fixed: { on: true, lines: [fixl(t('pl.labor'), 0, 4000, 'labor')] } }),
    imp: () => mk('imp', { Ca: 76, Cp: 80, V: 12000, LT: 6 }, { capex: { on: true, items: [item(t('pl.tool'), 350000)] }, transit: { on: true, Da: 60, Dp: 0 },
      tax: { on: true, lines: [cost(t('pl.ii'), 'pct', 15, 'a')] }, freight: { on: true, lines: [cost(t('pl.sea'), 'pct', 10, 'a')] } }),
    roi: () => mk('roi', { Ca: 8, Cp: 5.5, V: 40000, LT: 3 }, { capex: { on: true, items: [item(t('pl.mach'), 300000)] }, fixed: { on: true, lines: [fixl(t('pl.ops'), 20000, 15000)] },
      margin: { Vx: 6000, P: 45, Cu: 25 }, sales: { P: 45, Vp: 40000 } }),
    blank: () => mk('blank', {}, {}, { example: false })
  };
  const CH = [
    { id: 'c1', mk: () => mk('imp', { Ca: 95, Cp: 80, V: 12000, LT: 6 }, { capex: { on: true, I: 350000 }, transit: { on: true, Da: 60, Dp: 0 } }, { cur: 'BRL', example: false, done: true }),
      lev: { 'core.Cp': [70, 90], 'core.V': [10000, 15000], 'blocks.capex.I': [250000, 400000], 'core.LT': [3, 9] }, tog: [] },
    { id: 'c2', mk: () => mk('roi', { Ca: 8, Cp: 5.5, V: 40000, LT: 4 }, { capex: { on: true, I: 480000 }, fixed: { on: true, lines: [fixl(t('pl.ops'), 20000, 16000)] },
      margin: { on: false, Vx: 6000, P: 45, Cu: 25 } }, { cur: 'BRL', example: false, done: true }),
      lev: { 'core.Cp': [5, 6.5], 'blocks.capex.I': [400000, 520000], 'core.LT': [2, 6], 'blocks.fixed.lines.0.p': [12000, 20000],
        'blocks.margin.Vx': [0, 8000], 'blocks.margin.P': [35, 50] }, tog: ['blocks.margin.on'] }
  ];
  const chDef = (id) => CH.find((x) => x.id === id);
  function chState(id) {
    if (!S.ch[id] || !S.ch[id].cur) S.ch[id] = Object.assign({ hints: 0, solved: false }, S.ch[id] || {}, { cur: chDef(id).mk() });
    return S.ch[id];
  }
  const isCh = () => S.view === 'chal';
  const subsBlk = (c) => (c.blocks.subs && Array.isArray(c.blocks.subs.items) ? c.blocks.subs : (c.blocks.subs = { on: false, items: [] }));
  function curCase() {
    if (S.view === 'case' || S.view === 'setup' || S.view === 'agent' || S.view === 'intro' || S.view === 'pmc') { const c = S.cases.find((x) => x.id === S.cid) || null; if (c && c.blocks) { fillBlocks(c); subsBlk(c); } return c; }
    if (S.view === 'chal') return fillBlocks(chState(S.chid).cur);
    return null;
  }
  const sess = (c) => c && S.live[c.id];
  const liveOn = (c) => S.view === 'case' && !!sess(c) && sess(c).active;
  const biz = (c) => E.isBiz(c);
  const cityOf = (c) => String((c && c.city) || '').replace(/[\s,;.]+$/, '').trim();
  function caseName(c) {
    if (c.name) return c.name;
    if (S.view === 'chal') return t(S.chid + '.t');
    return t('tpl.' + c.tpl);
  }
  function coreLabel(c, k) { const key = 'l.' + c.tpl + '.' + k; return has(key) ? t(key) : t('f.' + k); }
  function pathLabel(c, p) {
    if (p === '@capex') return t('sv.I');
    const k = p.split('.');
    if (k[0] === 'core') return coreLabel(c, k[1]);
    if (k[2] === 'on') return t('b.' + k[1]);
    if (k[1] === 'capex' && k[2] === 'I') return t('f.capex.I');
    if (k[2] === 'lines') { const l = get(c, k.slice(0, 4).join('.')); const nm = l && l.name ? l.name : t('b.' + k[1]); return k[4] === 'a' || k[4] === 'p' ? nm + ', ' + t('f.fixed.' + k[4]).toLowerCase() : nm; }
    return t('b.' + k[1]) + ', ' + t('f.' + k[1] + '.' + k[2]).toLowerCase();
  }
  const isMoneyPath = (p) => /core\.(C[apu]|P)$|capex\.I|@capex|(fixed|prop)\.lines\.\d+\.[ap]$|margin\.(P|Cu)$|sales\.P$/.test(p);
  function capexSet(c, v) {
    const b = c.blocks.capex, cur = E.capexOwn(c);
    b.on = true; v = Math.max(0, v - E.subTool(c) - E.opqInv(c));
    if (b.items && b.items.length && cur > 0) { const k = v / cur; b.items.forEach((x) => (x.val = Math.round(num(x.val) * k))); }
    else if (b.items && b.items.length) b.items[0].val = v;
    else b.I = v;
  }
  const pget = (c, p) => (p === '@capex' ? E.capex(c) : get(c, p));
  function pset(c, p, v) { if (p === '@capex') capexSet(c, v); else set(c, p, v); }

  /* ---------- steps ---------- */
  const STEPS = { swap: ['proj', 'core', 'tax', 'opq', 'capex', 'fixed', 'wc', 'rev'], biz: ['bproj', 'market', 'bprod', 'btax', 'opq', 'capex', 'fixed', 'wc'] };
  const STEP_ICON = { proj: 'flag', bproj: 'shop', core: 'core', market: 'people', bprod: 'tagi', tax: 'tax', btax: 'tax', opq: 'pack', capex: 'capex', fixed: 'fixed', wc: 'wc', rev: 'margin' };
  const stepsOf = (c) => STEPS[biz(c) ? 'biz' : 'swap'];
  const ADV = {
    market: ['market.pop', 'market.share', 'market.freq'], bprod: ['core.P', 'core.Cu'], btax: ['tax.add', 'freight.add'],
    core: ['core.Ca', 'core.Cp'], tax: ['tax.add', 'freight.add'], opq: ['pack.unit', 'pack.inv', 'logi.unit', 'logi.mo', 'qual.unit', 'qual.mo', 'qual.inv'], capex: ['capex.add', 'dev.add'], fixed: ['fixed.add'], wc: ['wc.Sp', 'wc.Pp', 'wc.Rc', 'transit.Da']
  };

  /* ---------- persistence ---------- */
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { saveLocal(); if (sync) sync.soon(); }, 200);
  }
  function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage may be off */ } }
  function load() {
    try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.v === 2) { (x.cases || []).forEach(fillBlocks); return x; } } catch (e) { /* ignore */ }
    try { const o = JSON.parse(localStorage.getItem(OLD)); if (o && o.v === 1) return migrate(o); } catch (e) { /* ignore */ }
    return null;
  }
  function migrate(o) {
    const n = fresh();
    S = n;
    n.lang = o.lang || n.lang; n.skin = o.skin === 'studio' ? 'day' : 'night';
    n.cases = (o.cases || []).map((c) => {
      const b = c.blocks || {}, nb = blocks0();
      if (b.capex) Object.assign(nb.capex, { on: b.capex.on, I: b.capex.I, Nd: b.capex.Nd || 5 });
      if (b.transit) Object.assign(nb.transit, b.transit);
      for (const k of ['tax', 'freight']) if (b[k]) nb[k] = { on: b[k].on, lines: b[k].pct ? [cost(t('b.' + k), 'pct', b[k].pct, b[k].side)] : [] };
      if (b.fixed) nb.fixed = { on: b.fixed.on, lines: b.fixed.CFa || b.fixed.CFp ? [fixl(t('b.fixed'), b.fixed.CFa, b.fixed.CFp)] : [] };
      if (b.margin) Object.assign(nb.margin, { on: b.margin.on, Vx: b.margin.Vx, P: b.margin.MCu, Cu: 0 });
      if (b.sales) Object.assign(nb.sales, b.sales);
      return Object.assign(c, { city: '', done: true, blocks: nb, core: Object.assign({ R: 0, P: 0, Cu: 0 }, c.core) });
    });
    n.live = o.live || {};
    for (const id in o.ch || {}) n.ch[id] = { hints: 0, solved: !!o.ch[id].solved };
    return n;
  }

  /* ---------- evaluation ---------- */
  function evalNow(c) {
    const drop = (+c.sens || 0) / 100, s = liveOn(c) ? sess(c) : null;
    const ce = E.evalCase(c, drop);
    if (s) {
      const now = Date.now(), cur = E.liveMonth(s, now);
      if (cur >= s.N && !s.paused) E.pause(s, now);
      E.realize(c, s, cur);
      s.currentMonth = cur;
      const e = E.liveEval(c, s, cur, drop);
      return blank(Object.assign({}, ce, e, { cur, s, beV: E.annV(c) * (1 - e.be) }));
    }
    return blank(ce);
  }
  function blank(e) { if (e.base.f.every((x) => Math.abs(x) < 1e-9)) e.v = 'none'; return e; }
  function vSub(e) {
    if (e.v === 'none') return t('vs.none');
    if (e.v === 'green') return t('vs.green');
    if (e.v === 'amber') return t('vs.amber', pct(e.be, 1));
    return e.base.npv < 0 ? t('vs.red0') : t('vs.red', pct(e.be, 1));
  }

  /* ---------- chart: two panels, built for beginners ---------- */
  function chartSVG(o) {
    const { w, h, N } = o, L = 58, Rm = 14, T = 26, gap = 34, B = 24;
    const iw = w - L - Rm, avail = h - T - B - gap, ht = Math.round(avail * 0.64), hb = avail - ht, tb = T + ht + gap;
    const X = (m) => L + (m / N) * iw, id = o.id, up = o.upto == null ? N : o.upto;
    let mn = 0, mx = 0;
    const scan = (a) => a && a.forEach((x) => { if (x < mn) mn = x; if (x > mx) mx = x; });
    scan(o.cum); scan(o.plan);
    if (o.I > 0) mn = Math.min(mn, -o.I);
    if (mx - mn < 1) { mx = 1; mn = -1; }
    const pd = (mx - mn) * 0.1; mx += pd * 1.4; mn -= pd * (o.I > 0 ? 1.9 : 0.5);
    const Y = (v) => T + ((mx - v) / (mx - mn)) * ht, y0 = Y(0);
    let bm = 0, bx = 0;
    for (let m = 1; m <= N; m++) { const x = o.f[m]; if (x < bm) bm = x; if (x > bx) bx = x; }
    if (bx - bm < 1) { bx = 1; bm = 0; }
    const bp = (bx - bm) * 0.14; bx += bp; if (bm < 0) bm -= bp;
    const Yb = (v) => tb + ((bx - v) / (bx - bm)) * hb, yb0 = Yb(0);
    let g = `<text x="${L}" y="${T - 10}" class="axt">${esc(o.lab.top)}</text><text x="${L}" y="${tb - 10}" class="axt">${esc(o.lab.bot)}</text>`;
    const st = nice((mx - mn) / 4);
    for (let v = Math.ceil(mn / st) * st; v <= mx; v += st) {
      const y = Y(v).toFixed(1);
      g += `<line x1="${L}" x2="${w - Rm}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 6}" y="${+y + 4}" class="ax" text-anchor="end">${esc(o.fmt(Math.abs(v) < st / 1e6 ? 0 : v))}</text>`;
    }
    g += `<text x="${L - 6}" y="${(Yb(bx - bp) + 4).toFixed(1)}" class="ax" text-anchor="end">${esc(o.fmt(bx - bp))}</text>`;
    if (bm < 0) g += `<text x="${L - 6}" y="${(Yb(bm + bp) + 4).toFixed(1)}" class="ax" text-anchor="end">${esc(o.fmt(bm + bp))}</text>`;
    const xs = N <= 24 ? 6 : N <= 60 ? 12 : 24;
    for (let m = 0; m <= N; m += xs) g += `<text x="${X(m).toFixed(1)}" y="${h - 6}" class="ax" text-anchor="middle">${m}</text>`;
    g += `<text x="${w - Rm}" y="${h - 6}" class="axt" text-anchor="end">${esc(o.lab.mo)}</text>`;
    let bands = '';
    if (o.LT > 0) {
      const x1 = X(0), x2 = X(Math.min(o.LT, N)), wd = (x2 - x1).toFixed(1);
      bands += `<rect x="${x1}" y="${T}" width="${wd}" height="${ht}" fill="url(#ht-${id})"/><rect x="${x1}" y="${tb}" width="${wd}" height="${hb}" fill="url(#ht-${id})"/>`;
      if (x2 - x1 > 64) bands += `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${T + 14}" class="bl" text-anchor="middle">${esc(o.lab.lt)}</text>`;
    }
    if (o.R > 0 && o.LT < N) {
      const x1 = X(o.LT), x2 = X(Math.min(N, o.LT + o.R)), wd = (x2 - x1).toFixed(1);
      bands += `<rect x="${x1}" y="${T}" width="${wd}" height="${ht}" class="rampb"/><rect x="${x1}" y="${tb}" width="${wd}" height="${hb}" class="rampb"/>`;
      if (x2 - x1 > 64) bands += `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${T + 14}" class="bl" text-anchor="middle">${esc(o.lab.ramp)}</text>`;
    }
    const zero = `<line x1="${L}" x2="${w - Rm}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="zero"/><line x1="${L}" x2="${w - Rm}" y1="${yb0.toFixed(1)}" y2="${yb0.toFixed(1)}" class="zero"/>`;
    const poly = (arr, a, b) => { const p = []; for (let m = a; m <= b; m++) p.push(X(m).toFixed(1) + ',' + Y(arr[m]).toFixed(1)); return p; };
    let ss = '';
    if (o.plan) ss += `<polyline points="${poly(o.plan, 0, N).join(' ')}" class="plan"/>`;
    if (o.ghost && up < N) ss += `<polyline points="${poly(o.cum, up, N).join(' ')}" class="ghost"/>`;
    if (o.fc && up < N) ss += `<polyline points="${poly(o.cum, up, N).join(' ')}" class="fc"/>`;
    const pts = poly(o.cum, 0, up);
    if (pts.length > 1) {
      const pg = `${X(0).toFixed(1)},${y0.toFixed(1)} ${pts.join(' ')} ${X(up).toFixed(1)},${y0.toFixed(1)}`;
      ss += `<polygon points="${pg}" class="fpos" clip-path="url(#cp-${id})"/><polygon points="${pg}" class="fneg" clip-path="url(#cn-${id})"/><polyline points="${pts.join(' ')}" class="line"/>`;
    }
    let cap = '';
    if (o.I > 0) {
      const yI = Y(-o.I);
      // The label goes under the lowest point of the curve, so it never sits on the line; if there is no room, just above zero.
      let low = yI;
      for (let m = 0; m <= up && m < o.cum.length; m++) low = Math.max(low, Y(o.cum[m]));
      const ly = low + 17 <= T + ht - 4 ? low + 17 : y0 - 7;
      cap = `<line x1="${L}" x2="${L}" y1="${y0.toFixed(1)}" y2="${yI.toFixed(1)}" class="capex"/><text x="${L + 9}" y="${ly.toFixed(1)}" class="capt">${esc(o.lab.inv)}</text>`;
    }
    let pbm = '';
    if (o.pb != null && o.pb <= up) {
      const x = X(o.pb), txt = o.lab.pb, tw = txt.length * 6.4 + 16, end = x + tw > w - Rm, rx = end ? x - tw - 4 : x + 4;
      pbm = `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${T}" y2="${T + ht}" class="pbl"/><circle cx="${x.toFixed(1)}" cy="${y0.toFixed(1)}" r="4.5" class="pbf"/>` +
        `<rect x="${rx.toFixed(1)}" y="${T + 22}" width="${tw.toFixed(1)}" height="21" rx="5" class="pbf"/><text x="${(rx + 8).toFixed(1)}" y="${T + 36.5}" class="pbt">${esc(txt)}</text>`;
    }
    let end = '';
    if (up === N && o.lab.end) {
      const v = o.cum[N], y = Y(v);
      end = `<text x="${w - Rm}" y="${(v >= 0 ? y - 10 : y + 18).toFixed(1)}" class="endt ${v >= 0 ? 'p' : 'm'}" text-anchor="end">${esc(o.lab.end)}</text>`;
    }
    let bars = '';
    const bw = Math.max(1.4, (iw / N) * 0.66);
    for (let m = 1; m <= N; m++) {
      const v = o.f[m];
      if (Math.abs(v) < 1e-9) continue;
      const y = Yb(v), top = Math.min(y, yb0), hh = Math.max(1, Math.abs(y - yb0));
      bars += `<rect x="${(X(m) - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" class="${v >= 0 ? 'bp' : 'bn'}${m > up ? ' bf' : ''}"/>`;
    }
    const ma = [];
    for (let m = 1; m <= N; m++) { const a = Math.max(1, m - 2); let s = 0; for (let k = a; k <= m; k++) s += o.f[k]; ma.push(X(m).toFixed(1) + ',' + Yb(s / (m - a + 1)).toFixed(1)); }
    const mline = ma.length > 1 ? `<polyline points="${ma.join(' ')}" class="ma"/>` : '';
    const evs = (o.evs || []).filter((e) => e.m <= N).map((e) => `<circle cx="${X(e.m).toFixed(1)}" cy="${(tb + hb - 5).toFixed(1)}" r="4" class="evd"/>`).join('');
    let cur = '';
    if (o.cur != null) {
      const x = X(o.cur).toFixed(1);
      cur = `<line x1="${x}" x2="${x}" y1="${T}" y2="${tb + hb}" class="cur"/><circle cx="${x}" cy="${Y(o.cum[o.cur]).toFixed(1)}" r="6" class="dot"/>`;
    }
    const defs = `<defs><pattern id="ht-${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.6" height="7" class="hatch"/></pattern>` +
      `<clipPath id="cp-${id}"><rect x="0" y="0" width="${w}" height="${y0.toFixed(1)}"/></clipPath><clipPath id="cn-${id}"><rect x="0" y="${y0.toFixed(1)}" width="${w}" height="${(T + ht - y0).toFixed(1)}"/></clipPath></defs>`;
    return { svg: `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.aria || '')}">${defs}${g}${bands}${zero}${bars}${mline}${ss}${cap}${pbm}${end}${evs}${cur}<line id="hov-${id}" class="hov" x1="0" x2="0" y1="${T}" y2="${tb + hb}" visibility="hidden"/></svg>`,
      lay: { L, iw, N, w, X } };
  }
  function simMonth(e) { return sim.m == null ? e.N : Math.min(e.N, Math.floor(sim.m)); }
  function chartLabels(c, e, up) {
    const lab = { top: t('ch.top'), bot: t('ch.bot'), mo: t('ch.mo'), lt: t('ch.lt'), ramp: t('ch.ramp'), inv: t('ch.inv', money(-e.I, c)), pb: t('ch.pb', e.at.pb), end: '' };
    if (up === e.N) lab.end = t('ch.end', sgn(e.at.cum[e.N], c));
    return lab;
  }
  function drawChart() {
    const box = $('#chart'), c = curCase(), e = lastEval;
    if (!box || !c || !e) return;
    const w = Math.max(300, box.clientWidth || 340), h = Math.round(Math.min(420, Math.max(300, w * 0.72)));
    let o;
    if (e.s) {
      o = { cum: e.at.cum, f: e.at.f, upto: e.cur, plan: e.s.plan, fc: 1, cur: e.cur, evs: e.s.evs };
    } else {
      const m = simMonth(e);
      o = { cum: e.at.cum, f: e.at.f, upto: m, ghost: 1, cur: sim.m == null ? null : m };
    }
    const r = chartSVG(Object.assign(o, { w, h, N: e.N, LT: e.LT, R: e.R, pb: e.at.pb, I: e.I, id: 'm', fmt: (v) => money(v, c), lab: chartLabels(c, e, o.upto), aria: t('chart.t') }));
    box.innerHTML = r.svg + '<div class="tip" id="tip" hidden></div>';
    box._lay = r.lay;
    if (!box._wired) {
      box._wired = 1;
      box.addEventListener('pointermove', (ev) => { box._hm = monthAt(box, ev); showTip(box); });
      box.addEventListener('pointerdown', (ev) => { box._hm = monthAt(box, ev); showTip(box); });
      box.addEventListener('pointerleave', () => { box._hm = null; showTip(box); });
    }
    showTip(box);
  }
  function monthAt(box, ev) {
    const svg = $('svg', box), lay = box._lay;
    if (!svg || !lay) return null;
    const rc = svg.getBoundingClientRect(), x = ((ev.clientX - rc.left) / rc.width) * lay.w;
    return Math.max(0, Math.min(lay.N, Math.round(((x - lay.L) / lay.iw) * lay.N)));
  }
  function showTip(box) {
    const tip = $('#tip', box), hl = $('#hov-m', box), e = lastEval, c = curCase(), lay = box._lay;
    if (!tip || !e || !c) return;
    const m = box._hm;
    if (m == null) { tip.hidden = true; if (hl) hl.setAttribute('visibility', 'hidden'); return; }
    const x = lay.X(m);
    if (hl) { hl.setAttribute('x1', x); hl.setAttribute('x2', x); hl.setAttribute('visibility', 'visible'); }
    tip.innerHTML = `<b>${esc(t('mo.m', m))}</b><br>${esc(t('tip.f'))}: <span class="n">${esc(sgn(e.at.f[m], c))}</span><br>${esc(t('tip.c'))}: <span class="n">${esc(money(e.at.cum[m], c))}</span>`;
    tip.hidden = false;
    const bw = box.clientWidth, px = (x / lay.w) * bw, tw = tip.offsetWidth || 150;
    tip.style.left = Math.max(0, Math.min(bw - tw, px - tw / 2)) + 'px';
  }
  const ro = new ResizeObserver(() => drawChart());

  /* ---------- small builders ---------- */
  const hid = (k) => 'hp-' + k.replace(/[^a-z0-9]/gi, '-');
  const infoBtn = (k) => `<button class="info" data-a="help" data-v="${k}" aria-expanded="${!!ui.help[k]}" aria-controls="${hid(k)}" aria-label="${esc(t('info'))}"><span>i</span></button>`;
  const helpP = (k) => `<p class="help" id="${hid(k)}"${ui.help[k] ? '' : ' hidden'}>${esc(t(k))}</p>`;
  const tg = (path, on, label) => `<button class="tg" data-a="toggle" data-v="${path}" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}"></button>`;
  const fid = (p) => 'f-' + p.replace(/\./g, '-');
  function suf(u) { return { $: '', $pc: t('u.pc'), $mo: t('u.mo'), yr: t('u.yr'), d: t('u.d'), '%': '%', mos: t('u.mos'), h: 'h', ppl: t('u.ppl'), xmo: t('u.xmo'), pcs: '' }[u] || ''; }
  function fld(c, path, u, label, hk, o) {
    o = o || {};
    const v = get(c, path), id = fid(path), dis = o.dis ? ' disabled' : '';
    let inner;
    if (u === 'txt') inner = `<input id="${id}" type="text" data-k="${path}" value="${esc(v)}" placeholder="${esc(o.ph || '')}"${dis}>`;
    else {
      const pre = u[0] === '$' ? sym(o.cur || c.cur) : '', s = suf(u);
      const per = u === 'pcs' ? `<select id="f-core-per" data-k="core.per" aria-label="${esc(t('per'))}"${dis}>` +
        ['y', 'm', 'w'].map((x) => `<option value="${x}"${c.core.per === x ? ' selected' : ''}>${t('per.' + x)}</option>`).join('') + '</select>' : '';
      const sf = u === 'mos' ? (+v === 1 ? t('u.mo1') : t('u.mos')) : s;
      inner = `${pre ? `<i>${esc(pre)}</i>` : ''}<input id="${id}" data-k="${path}" type="number" inputmode="decimal" step="any" min="0" value="${esc(v)}"${dis}>${sf ? `<i${u === 'mos' ? ' data-mos' : ''}>${esc(sf)}</i>` : ''}${per}`;
    }
    return `<div class="fld${o.wide ? ' wide' : ''}${o.dis ? ' ro' : ''}"><div class="lb"><label for="${id}">${esc(label)}</label>${hk ? infoBtn(hk) : ''}</div><div class="in">${inner}</div>${o.src ? srcSel(c, path) : ''}${hk ? helpP(hk) : ''}${o.note ? `<small>${o.note}</small>` : ''}</div>`;
  }
  /* V6: where a value came from, and the usual spread of that kind of estimate. Optional; blank counts as not informed. */
  function srcSel(c, p) {
    const v = E.srcOf(c, p);
    return `<select class="srcs${v ? ' s-' + v : ''}" data-src="${esc(p)}" aria-label="${esc(t('src.aria'))}"><option value="">${esc(t('src.none'))}</option>` +
      E.SRCS.map((k) => `<option value="${k}"${v === k ? ' selected' : ''}>${esc(t('src.' + k))}</option>`).join('') + '</select>';
  }
  function fsel(c, path, opts, label, hk, o) {
    o = o || {};
    const v = String(get(c, path)), id = fid(path);
    return `<div class="fld"><div class="lb"><label for="${id}">${esc(label)}</label>${hk ? infoBtn(hk) : ''}</div><select class="sel" id="${id}" data-k="${path}" data-s="1"${o.dis ? ' disabled' : ''}>` +
      opts.map(([val, lab]) => `<option value="${esc(val)}"${String(val) === v ? ' selected' : ''}>${esc(lab)}</option>`).join('') + `</select>${hk ? helpP(hk) : ''}</div>`;
  }
  function calc(id, label, value) { return `<div class="calc"><span>${esc(label)}</span><b class="n" id="${id}">${esc(value)}</b></div>`; }

  /* lines editor: costs (tax, freight), fixed costs and equipment items */
  const PRE = {
    tax: { swap: [['ii', 'pct', 14, 'a'], ['icms', 'pct', 18, 'both'], ['ipi', 'pct', 5, 'a'], ['pis', 'pct', 9.25, 'both']], biz: [['simples', 'pct', 6], ['icms', 'pct', 18], ['iss', 'pct', 5]] },
    freight: { swap: [['sea', 'pct', 8, 'a'], ['air', 'pct', 20, 'a'], ['road', 'unit', 1.5, 'p'], ['ins', 'pct', 1, 'a']], biz: [['card', 'pct', 2.5], ['app', 'pct', 27], ['deliv', 'unit', 3]] },
    fixed: { swap: [['labor'], ['eng'], ['dev3'], ['maint']], biz: [['staff'], ['maint'], ['acct'], ['mkt']] },
    prop: { swap: [['energy'], ['water'], ['rent'], ['condo']], biz: [['rent'], ['energy'], ['water'], ['condo']] },
    capex: { swap: [['tool'], ['mach'], ['inst'], ['brk'], ['scrap']], biz: [['fryer'], ['case'], ['freezer'], ['reno']] },
    dev: { swap: [['engown', 'hrs', 'dev'], ['engsup', 'val', 'dev'], ['exttest', 'val', 'test'], ['valid', 'val', 'test']], biz: [['devown', 'hrs', 'dev'], ['devsvc', 'val', 'dev'], ['exttest', 'val', 'test'], ['valid', 'val', 'test']] },
    subs: { swap: [], biz: [] }, subsA: { swap: [], biz: [] },
    pack: { swap: [['packu', 'unit', 0, 'p'], ['packmo', 'mo', 0, 'p'], ['packinv', 'inv', 0, 'p']], biz: [['packu', 'unit', 0], ['packmo', 'mo', 0], ['packinv', 'inv', 0]] },
    logi: { swap: [['recv', 'mo', 0, 'p'], ['asm', 'unit', 0, 'p'], ['move', 'unit', 0, 'p'], ['store', 'mo', 0, 'p'], ['rack', 'inv', 0, 'p']], biz: [['recv', 'mo', 0], ['asm', 'unit', 0], ['store', 'mo', 0], ['rack', 'inv', 0]] },
    qual: { swap: [['insp', 'unit', 0, 'p'], ['qc', 'mo', 0, 'p'], ['qinv', 'inv', 0, 'p']], biz: [['insp', 'unit', 0], ['qc', 'mo', 0], ['qinv', 'inv', 0]] }
  };
  const isOpq = (k) => E.OPQ.includes(k);
  /* Questions of each step (yes/no blocks). A block counts as answered once the user said yes or no, or it holds data. */
  const QB = { core: ['subs'], bprod: ['subs'], market: ['market'], tax: ['freight', 'tax'], btax: ['tax', 'freight'], opq: ['pack', 'logi', 'qual'], capex: ['capex', 'dev'], fixed: ['fixed', 'prop'], wc: ['transit', 'wc'], rev: ['margin', 'sales'] };
  const QB_ALL = ['subs', 'tax', 'freight', 'fixed', 'prop', 'capex', 'dev', 'wc', 'transit', 'pack', 'logi', 'qual', 'market', 'margin', 'sales'];
  function markAns(c, k) { if (c && k && c.blocks && c.blocks[k]) (c.ans = c.ans || {})[k] = true; }
  function gapsOf(c) {
    if (!c || !c.blocks || isCh()) return [];
    fillBlocks(c);
    const out = [], A = c.ans || {}, B = biz(c);
    stepsOf(c).forEach((s, i) => (QB[s] || []).forEach((k) => {
      const b = c.blocks[k];
      if ((k === 'transit' && B) || !b) return;
      if (b.on ? blkData(c, k) : A[k] || (k === 'market' && num(c.core.V) > 0) || (k === 'capex' && num(b.I) > 0)) return;
      out.push({ k, step: i });
    }));
    return out;
  }
  /* true when a block that is on holds at least one value. */
  function blkData(c, k) {
    const b = c.blocks[k], nz = (x) => num(x) > 0;
    if (k === 'capex') return E.capexOwn(c) > 0;
    if (k === 'dev') return E.devTot(c) > 0;
    if (k === 'subs') return subsBlk(c).items.some((x) => nz(x.val) || nz(x.tool));
    if (k === 'market') return (nz(b.pop) && nz(b.share) && nz(b.freq)) || nz(c.core.V);
    if (k === 'wc') return ['Sa', 'Sp', 'Pa', 'Pp', 'Rc'].some((f) => nz(b[f]));
    if (k === 'transit') return nz(b.Da) || nz(b.Dp);
    if (k === 'margin') return nz(b.Vx);
    if (k === 'sales') return nz(b.Vp);
    return Array.isArray(b.lines) && b.lines.some((l) => nz(l.val) || nz(l.a) || nz(l.p));
  }
  const gapName = (c, k) => (biz(c) && has('b.b' + k) ? t('b.b' + k) : t('b.' + k));
  /* V7.4.1: a single shop or restaurant rarely sells more than a few hundred a day. A volume far above that is
     usually a whole city's population typed in "People in the area", or revenue typed as units. Only a check. */
  function mktFull(m) { return !!(m && num(m.pop) > 0 && num(m.share) > 0 && num(m.freq) > 0); }
  function volCheck(c) {
    if (!biz(c)) return null;
    const yr = E.annV(c), day = yr / 365, m = c.blocks.market, pop = m && m.on ? num(m.pop) : 0, u = E.unit(c);
    const mkMo = mktFull(m) ? num(m.pop) * (num(m.share) / 100) * num(m.freq) : 0;
    /* The market answers are filled in but switched off, and the volume in use is a different number. */
    const off = !!(m && !m.on && mkMo > 0 && Math.abs(yr / 12 - mkMo) > Math.max(1, mkMo * 0.1));
    const vol = day > 1000 || pop > 300000, loss = u.cost > 0 && u.cost > u.net;
    if (!vol && !loss && !off) return null;
    return { vol, loss, off, day, mo: yr / 12, pop, mkt: !!(m && m.on), mkMo, m, u };
  }
  function volLines(c, v) {
    const o = [], m = v.m || {};
    if (v.off) o.push(t('vol.w.off', nf(Math.round(v.mo)), nf(num(m.pop)), nf(num(m.share), 1), nf(num(m.freq), 1), nf(Math.round(v.mkMo))));
    else if (v.vol) o.push(v.mkt ? t('vol.w.mkt', nf(Math.round(v.day)), nf(Math.round(v.mo)), nf(num(m.pop)), nf(num(m.share), 1), nf(num(m.freq), 1)) : t('vol.w.v', nf(Math.round(v.day)), nf(Math.round(v.mo))));
    if (v.loss) o.push(t('vol.w.u', money(v.u.cost, c, true), money(v.u.net, c, true)));
    return o;
  }
  function volWarnHTML(c, inStep) {
    const v = volCheck(c), only = inStep ? v && (v.vol || v.off) && Object.assign({}, v, { loss: false }) : v;
    if (!only) return inStep ? '<div class="volw" id="volw" hidden></div>' : '';
    const L = volLines(c, only).map((x) => `<span>${esc(x)}</span>`).join('');
    const useMk = v.off ? `<button class="btn sm" data-a="volmkt">${esc(t('vol.btn.mk'))}</button>` : '';
    if (inStep) return `<div class="volw" id="volw" role="status">${ICON.flag}<div>${L}${useMk ? `<div class="wa-quick">${useMk}</div>` : ''}</div></div>`;
    const sm = stepsOf(c).indexOf('market'), sp = stepsOf(c).indexOf('bprod');
    const btn = (st, k) => (st >= 0 ? `<button class="btn sm" data-a="edit" data-v="${st}">${esc(t(k))}</button>` : '');
    return `<section class="card volw-c" role="status"><h2>${ICON.flag}<span>${esc(t('vol.t'))}</span></h2>${volLines(c, only).map((x) => `<p class="sm">${esc(x)}</p>`).join('')}
      <div class="wa-quick">${useMk}${v.vol || v.off ? btn(sm, 'vol.btn') : ''}${v.loss ? btn(sp, 'vol.btn.u') : ''}</div></section>`;
  }
  function gapsHTML(c, mini) {
    const g = gapsOf(c);
    if (!g.length) return '';
    const chips = g.map((x) => `<button class="chip" data-a="edit" data-v="${x.step}">${esc(gapName(c, x.k))}</button>`).join('');
    return `<section class="${mini ? 'gapsm' : 'card gaps'}" id="${mini ? 'gaps-b' : 'gaps'}" aria-label="${esc(t('gap.t'))}"><h2>${ICON.flag}<span>${esc(t('gap.t'))}</span></h2><p class="sm mut">${esc(t('gap.d'))}</p><div class="wa-quick">${chips}</div></section>`;
  }
  const arrOf = (c, k) => (k === 'capex' ? c.blocks.capex.items : k === 'subs' ? subsBlk(c).items : k === 'subsA' ? c.blocks.subsA.items : c.blocks[k].lines);
  const arrPath = (k) => (k === 'capex' || k === 'subs' || k === 'subsA' ? 'blocks.' + k + '.items' : 'blocks.' + k + '.lines');
  function numIn(c, path, v, u, label, ro) {
    const pre = u[0] === '$' ? sym(c.cur) : '', s = suf(u);
    return `<div class="in${ro ? ' ro' : ''}">${pre ? `<i>${esc(pre)}</i>` : ''}<input data-k="${path}" type="number" inputmode="decimal" step="any" min="0" value="${esc(v)}" aria-label="${esc(label)}"${ro ? ' readonly tabindex="-1"' : ''}>${s ? `<i>${esc(s)}</i>` : ''}</div>`;
  }
  /* ---------- V6.2: details of a fixed cost. Each type opens its own small form; the month value it gives feeds the case.
     The type comes from the button the person pressed (l.ty), never from the words in the name. ---------- */
  const FX_WORK = ['labor', 'eng', 'dev3', 'staff'], FX_TOOL = ['maint'], FX_INST = ['energy', 'water'], FX_RENT = ['rent'];
  function fixD(l, B) {
    l.d = l.d && typeof l.d === 'object' ? l.d : {};
    for (const x of B ? ['p'] : ['a', 'p']) {
      const d = (l.d[x] = l.d[x] && typeof l.d[x] === 'object' ? l.d[x] : {});
      if (FX_RENT.includes(l.ty) && d.r == null) d.r = num(l[x]);
    }
    if (!Array.isArray(l.bx)) l.bx = [];
    return l;
  }
  /* True when the month value of side x is worked out from the details, so its own field is read only. */
  function fixComputed(l, x) {
    const d = (l.d && l.d[x]) || {};
    if (l.bx && l.bx.length) return true;
    if (FX_WORK.includes(l.ty)) return d.m === 'hrs' || d.m === 'emp';
    return FX_RENT.includes(l.ty);
  }
  function fixVal(l, x) {
    const d = (l.d && l.d[x]) || {};
    if (l.bx && l.bx.length) return l.bx.reduce((s2, b) => s2 + (b.k === 'inv' ? 0 : num(b[x])), 0);
    if (FX_WORK.includes(l.ty) && d.m === 'hrs') return num(d.h) * num(d.r) * (d.n === '' || d.n == null ? 1 : num(d.n));
    if (FX_WORK.includes(l.ty) && d.m === 'emp') return num(d.cv) / Math.max(1, num(d.cm) || 1);
    if (FX_RENT.includes(l.ty)) return num(d.r) + num(d.iptu) / 12 + num(d.condo);
    return num(l[x]);
  }
  /* Keeps the month values and the one-off amount (paid at month 0, only with the project) in step with the details. */
  function syncFix(l, B) {
    fixD(l, B);
    for (const x of B ? ['p'] : ['a', 'p']) if (fixComputed(l, x)) l[x] = Math.round(fixVal(l, x) * 100) / 100;
    const d = l.d.p || {};
    let inv = 0;
    if ((FX_TOOL.includes(l.ty) || FX_INST.includes(l.ty)) && d.need === '1') inv += num(d.inv);
    for (const b of l.bx) if (b.k === 'inv') inv += num(b.p);
    if (inv > 0) l.inv = inv; else delete l.inv;
  }
  async function fixBoxes(c, v) {
    const [k, i] = v.split(':'), l = c.blocks[k] && c.blocks[k].lines[+i], key = k + ':' + i, B = biz(c);
    if (!l || !agent || !String(l.name || '').trim() || ui.bxBusy) return;
    ui.bxBusy = key; ui.bxErr = null; render(true);
    try {
      const r = await agent.boxes({ lang: S.lang, title: String(l.name).slice(0, 80), group: k === 'prop' ? 'prop' : 'fixed', name: caseName(c), city: cityOf(c) || '', cur: c.cur, tpl: c.tpl });
      fixD(l, B);
      const a0 = num(l.a), p0 = num(l.p);
      l.bx = r.boxes.map((b) => ({ n: b.label, k: b.kind, h: b.hint, a: 0, p: 0 }));
      const first = l.bx.find((b) => b.k === 'mo');
      if (first) { first.a = a0; first.p = p0; }
      l.bxn = r.note || '';
      syncFix(l, B); save();
    } catch (err) {
      ui.bxErr = key;
      if (err && err.code === 'not_granted' && agent && agent.mode === 'artifact') agent = null;
    }
    ui.bxBusy = null;
    if (curCase() === c) render(true);
  }
  function fixDetHTML(c, k, i, l, sd, B) {
    if (isCh()) return '';
    const p = 'blocks.' + k + '.lines.' + i, sides = B ? ['p'] : sd ? [sd] : ['a', 'p'];
    const lab = (txt, inner) => `<label class="fld"><span class="sm mut">${esc(txt)}</span>${inner}</label>`;
    const sel = (path, v, opts, aria) => `<select class="sel" data-k="${path}" data-s="1" aria-label="${esc(aria)}">${opts.map(([val, tx]) => `<option value="${val}"${String(v || '') === val ? ' selected' : ''}>${esc(tx)}</option>`).join('')}</select>`;
    const sideTag = (x) => (sides.length > 1 ? `<span class="fxs">${esc(x === 'a' ? t('ln.amo') : t('ln.pmo'))}</span>` : '');
    let out = '';
    if (l.bx.length) {
      out = l.bx.map((b, j) => {
        const q = p + '.bx.' + j, vals = (b.k === 'inv' ? ['p'] : sides).filter((x) => B || b.k !== 'inv' || x === 'p').map((x) => lab((b.k === 'inv' ? t('fx.once') : t('fx.mo')) + (sides.length > 1 && b.k !== 'inv' ? ' · ' + (x === 'a' ? t('fx.today') : t('fx.new')) : ''), numIn(c, q + '.' + x, b[x], '$', b.n))).join('');
        return `<div class="fxb"><div class="in nm"><input type="text" data-k="${q}.n" value="${esc(b.n)}" aria-label="${esc(t('fx.bxn'))}"></div>${sel(q + '.k', b.k, [['mo', t('fx.k.mo')], ['inv', t('fx.k.inv')]], t('fx.k'))}${vals}${b.h ? `<small class="mut">${esc(b.h)}</small>` : ''}<button class="x" data-a="fix-bxdel" data-v="${k}:${i}:${j}" aria-label="${esc(t('ln.del', b.n || ''))}">${ICON.x}</button></div>`;
      }).join('') + (l.bxn ? `<p class="sm mut">${esc(l.bxn)}</p>` : '');
    } else if (FX_WORK.includes(l.ty)) {
      out = sides.map((x) => {
        const d = l.d[x], q = p + '.d.' + x, m = d.m || 'mo';
        const f = m === 'hrs' ? lab(t('fx.h'), numIn(c, q + '.h', d.h, 'h', t('fx.h'))) + lab(t('fx.r'), numIn(c, q + '.r', d.r, '$', t('fx.r'))) + lab(t('fx.n'), numIn(c, q + '.n', d.n == null ? 1 : d.n, 'pcs', t('fx.n')))
          : m === 'emp' ? lab(t('fx.cv'), numIn(c, q + '.cv', d.cv, '$', t('fx.cv'))) + lab(t('fx.cm'), numIn(c, q + '.cm', d.cm, 'mos', t('fx.cm'))) : '';
        return `<div class="fxg">${sideTag(x)}${lab(t('fx.m'), sel(q + '.m', m, [['mo', t('fx.m.mo')], ['hrs', t('fx.m.hrs')], ['emp', t('fx.m.emp')]], t('fx.m')))}${f}</div>`;
      }).join('');
    } else if (FX_RENT.includes(l.ty)) {
      out = sides.map((x) => { const d = l.d[x], q = p + '.d.' + x;
        return `<div class="fxg">${sideTag(x)}${lab(t('fx.rent'), numIn(c, q + '.r', d.r, '$', t('fx.rent')))}${lab(t('fx.iptu'), numIn(c, q + '.iptu', d.iptu, '$', t('fx.iptu')))}${lab(t('fx.condo'), numIn(c, q + '.condo', d.condo, '$', t('fx.condo')))}</div>`; }).join('');
    } else if ((FX_TOOL.includes(l.ty) || FX_INST.includes(l.ty)) && sides.includes('p')) {
      const d = l.d.p, q = p + '.d.p', T = FX_TOOL.includes(l.ty);
      out = `<div class="fxg">${lab(t(T ? 'fx.need.t' : 'fx.need.i'), sel(q + '.need', d.need, [['', t(T ? 'fx.no.t' : 'fx.no.i')], ['1', t(T ? 'fx.yes.t' : 'fx.yes.i')]], t(T ? 'fx.need.t' : 'fx.need.i')))}` +
        (d.need === '1' ? lab(t(T ? 'fx.inv.t' : 'fx.inv.i'), numIn(c, q + '.inv', d.inv, '$', t(T ? 'fx.inv.t' : 'fx.inv.i'))) : '') + '</div>' + (d.need === '1' ? `<p class="sm mut">${esc(t('fx.invh'))}</p>` : '');
    }
    const ai = !l.ty && !l.bx.length ? (agent ? `<button class="chip ai" data-a="fix-boxes" data-v="${k}:${i}"${ui.bxBusy === k + ':' + i || !String(l.name || '').trim() ? ' disabled' : ''}>${ICON.spark}<span>${esc(ui.bxBusy === k + ':' + i ? t('fx.ai.busy') : t('fx.ai'))}</span></button>` : `<span class="sm mut">${esc(t('fx.ai.off'))}</span>`) : '';
    const add = !l.ty ? `<button class="chip" data-a="fix-bxadd" data-v="${k}:${i}">${ICON.plus}<span>${esc(t('fx.bxadd'))}</span></button>` : '';
    const err = ui.bxErr === k + ':' + i ? `<p class="sm fxerr" role="status">${esc(t('fx.ai.err'))}</p>` : '';
    return out || ai || add ? `<div class="fxd">${out}${ai || add ? `<div class="adds">${ai}${add}</div>` : ''}${err}</div>` : '';
  }
  function linesHTML(c, k, sd) {
    const arr = arrOf(c, k), p0 = arrPath(k), B = biz(c);
    const shown = (l) => !sd || k === 'fixed' || k === 'prop' || k === 'capex' || k === 'dev' || (isOpq(k) && l.kind === 'inv' ? sd === 'p' : onSd(l, sd));
    const rows = arr.map((l, i) => {
      if (!shown(l)) return '';
      const p = p0 + '.' + i, nm = `<div class="in nm"><input type="text" data-k="${p}.name" value="${esc(l.name)}" placeholder="${esc(t('ln.name'))}" aria-label="${esc(t('ln.name'))}"></div>`;
      let r = '';
      if (k === 'tax' || k === 'freight') {
        r = `<select class="sel" data-k="${p}.kind" data-s="1" aria-label="${esc(t('ln.kind'))}">${['pct', 'unit'].map((x) => `<option value="${x}"${l.kind === x ? ' selected' : ''}>${esc(t('kind.' + x + (B ? '.b' : '')))}</option>`).join('')}</select>` +
          numIn(c, p + '.val', l.val, l.kind === 'unit' ? '$pc' : '%', t('ln.val')) + srcSel(c, p + '.val') +
          (B ? '' : `<select class="sel" data-k="${p}.side" data-s="1" aria-label="${esc(t('ln.side'))}">${['a', 'p', 'both'].map((x) => `<option value="${x}"${l.side === x ? ' selected' : ''}>${esc(coreSide(c, x))}</option>`).join('')}</select>`);
      } else if (isOpq(k)) {
        r = `<select class="sel" data-k="${p}.kind" data-s="1" aria-label="${esc(t('ln.kind'))}">${['unit', 'mo', 'inv'].map((x) => `<option value="${x}"${l.kind === x ? ' selected' : ''}>${esc(t('opk.' + x))}</option>`).join('')}</select>` +
          numIn(c, p + '.val', l.val, l.kind === 'unit' ? '$pc' : l.kind === 'mo' ? '$mo' : '$', t('ln.val')) + srcSel(c, p + '.val') +
          (B || l.kind === 'inv' ? '' : `<select class="sel" data-k="${p}.side" data-s="1" aria-label="${esc(t('ln.side'))}">${['a', 'p', 'both'].map((x) => `<option value="${x}"${l.side === x ? ' selected' : ''}>${esc(coreSide(c, x))}</option>`).join('')}</select>`);
      } else if (k === 'dev') {
        const lab = (x, inner) => `<label class="fld"><span class="sm mut">${esc(x)}</span>${inner}</label>`;
        r = `<select class="sel" data-k="${p}.kind" data-s="1" aria-label="${esc(t('ln.kind'))}">${['hrs', 'val'].map((x) => `<option value="${x}"${l.kind === x ? ' selected' : ''}>${esc(t('dk.' + x))}</option>`).join('')}</select>` +
          `<select class="sel" data-k="${p}.ph" data-s="1" aria-label="${esc(t('ln.ph'))}">${['dev', 'test'].map((x) => `<option value="${x}"${(l.ph || 'dev') === x ? ' selected' : ''}>${esc(t('dph.' + x))}</option>`).join('')}</select>` +
          (l.kind === 'hrs' ? lab(t('ln.hrs'), numIn(c, p + '.h', l.h, 'h', t('ln.hrs'))) + lab(t('ln.rate'), numIn(c, p + '.val', l.val, '$', t('ln.rate'))) : numIn(c, p + '.val', l.val, '$', t('ln.val'))) + srcSel(c, p + '.val');
      } else if (k === 'fixed' || k === 'prop') {
        fixD(l, B);
        const ro = (x) => fixComputed(l, x), vin = (x, lab) => `<label class="fld"><span class="sm mut">${esc(lab)}</span>${numIn(c, p + '.' + x, l[x], '$', lab, ro(x))}${srcSel(c, p + '.' + x)}</label>`;
        r = (B || sd === 'p' ? '' : vin('a', t('ln.amo'))) + (sd === 'a' ? '' : vin('p', B ? t('ln.mo') : t('ln.pmo')));
        return `<div class="ln fxl"><div class="sbw"><div class="lr">${nm}${r}</div>${fixDetHTML(c, k, i, l, sd, B)}</div><button class="x" data-a="ldel" data-v="${k}:${i}" aria-label="${esc(t('ln.del', l.name || ''))}">${ICON.x}</button></div>`;
      } else r = numIn(c, p + '.val', l.val, '$', t('ln.val')) + srcSel(c, p + '.val');
      return `<div class="ln"><div class="lr">${nm}${r}</div><button class="x" data-a="ldel" data-v="${k}:${i}" aria-label="${esc(t('ln.del', l.name || ''))}">${ICON.x}</button></div>`;
    }).join('');
    const pre = PRE[k][B ? 'biz' : 'swap'].map(([key]) => `<button class="chip" data-a="ladd" data-v="${k}:${key}">${ICON.plus}<span>${esc(t('pl.' + key))}</span></button>`).join('');
    const other = sd && !rows && arr.length ? `<p class="mut sm">${esc(t(arr.length === 1 ? 'sd.ln1' : 'sd.lnn', arr.length, sdName(c, sd === 'a' ? 'p' : 'a')))}</p>` : '';
    return `<div class="lines">${rows || other || `<p class="mut sm">${esc(t('ln.none'))}</p>`}</div><div class="adds">${pre}<button class="chip mk" data-a="ladd" data-v="${k}:">${ICON.plus}<span>${esc(t('ln.new'))}</span></button></div>`;
  }
  /* Subcomponents of the part: name, quantity per part, unit cost, one-off tooling, and where taxes and logistics go. */
  function subsHTML(c, side) {
    const A = side === 'a', key = A ? 'subsA' : 'subs', arr = A ? c.blocks.subsA.items : subsBlk(c).items, B = biz(c);
    const lab = (txt, inner) => `<label class="fld"><span class="sm mut">${esc(txt)}</span>${inner}</label>`;
    const rows = arr.map((x, i) => {
      const p = 'blocks.' + key + '.items.' + i, own = x.mode === 'sub';
      const nm = `<div class="in nm"><input type="text" data-k="${p}.name" value="${esc(x.name)}" placeholder="${esc(t('sb.name'))}" aria-label="${esc(t('sb.name'))}"></div>`;
      const mode = `<label class="fld wide"><span class="sm mut">${esc(t('sb.mode'))}</span><select class="sel" data-k="${p}.mode" data-s="1" aria-label="${esc(t('sb.mode'))}">` +
        ['pai', 'sub'].map((m) => `<option value="${m}"${(x.mode || 'pai') === m ? ' selected' : ''}>${esc(t('sb.mode.' + m))}</option>`).join('') + '</select></label>';
      const ownF = own ? lab(t('sb.tax'), numIn(c, p + '.tax', x.tax, '%', t('sb.tax'))) + lab(t('sb.log'), numIn(c, p + '.log', x.log, '$', t('sb.log'))) : '';
      return `<div class="ln sbl"><div class="sbw"><div class="lr">${nm}</div><div class="sbg">${lab(t('sb.q'), numIn(c, p + '.q', x.q, 'pcs', t('sb.q')))}${lab(t('sb.val'), numIn(c, p + '.val', x.val, '$', t('sb.val')) + srcSel(c, p + '.val'))}` +
        `${A ? '' : lab(t('sb.tool'), numIn(c, p + '.tool', x.tool, '$', t('sb.tool')))}${mode}${ownF}</div></div><button class="x" data-a="ldel" data-v="${key}:${i}" aria-label="${esc(t('ln.del', x.name || ''))}">${ICON.x}</button></div>`;
    }).join('');
    const oth = sidesOn(c) ? (A ? subsBlk(c).items : c.blocks.subsA.items) : [];
    const copy = oth.length ? `<button class="chip" data-a="subs-copy" data-v="${A ? 'a' : 'p'}">${ICON.subs}<span>${esc(t('sb.copy'))}</span></button>` : '';
    return `${B ? '' : `<p class="sm mut sbh">${esc(t('sb.nosum'))}</p>`}${arr.length && !A ? `<p class="sm mut sbh">${esc(t('sb.toolh'))}</p>` : ''}${A ? `<p class="sm mut sbh">${esc(t('sb.ah'))}</p>` : ''}<div class="lines">${rows || `<p class="mut sm">${esc(t('sb.none'))}</p>`}</div><div class="adds"><button class="chip mk" data-a="ladd" data-v="${key}:">${ICON.plus}<span>${esc(t('sb.add'))}</span></button>${copy}</div>` +
      (A ? calc('calc-subc-a', t('calc.subs.a'), '') : calc('calc-subc', t(B ? 'calc.subc.b' : 'calc.subs.p'), '') + calc('calc-subt', t('calc.subt'), ''));
  }
  /* With subcomponents, the cost field holds only the other costs, and this line shows the full cost of one unit right under it. */
  const hasSubs = (c, sd) => E.subsOf(c, sd).length > 0;
  function ctotHTML(c, sd) {
    if (!hasSubs(c, sd)) return '';
    if (biz(c)) return `<div class="calc ctot" aria-live="polite"><span>${esc(t('calc.ctot'))}</span><b class="n" id="calc-ctot">${esc(ctotTxt(c, sd))}</b></div>`;
    const x = sd === 'a' ? 'a' : 'p';
    return `<div class="calc ctot" aria-live="polite"><span>${esc(t('calc.cuse'))}</span><b class="n" id="calc-ctot${x === 'a' ? '-a' : ''}">${esc(ctotTxt(c, x))}</b></div><div id="subdiv-${x}">${subDivHTML(c, x)}</div>`;
  }
  function ctotTxt(c, sd) {
    const sc = E.subCost(c, sd);
    if (!biz(c)) return t(E.useSubs(c, sd === 'a' ? 'a' : 'p') ? 'calc.cuse.s' : 'calc.cuse.p', money(E.rawUnit(c, sd === 'a' ? 'a' : 'p'), c, true));
    const own = num(c.core.Cu);
    return t('calc.ctotv', money(own + sc.total, c, true), money(own, c, true), money(sc.total, c, true));
  }
  /* V6.2: the final part and its subcomponents never add up. When they disagree, the Project Manager says so and the person picks
     which one the case uses: the final part (default) or the sum of the subcomponents. */
  function subDivHTML(c, x) {
    const part = num(x === 'a' ? c.core.Ca : c.core.Cp), sum = E.subCost(c, x).total, key = x === 'a' ? 'subUseA' : 'subUse', use = c.core[key] === 'subs' ? 'subs' : 'part';
    if (!(part > 0 && sum > 0 && Math.abs(sum - part) / part > 0.02)) return '';
    const b = (v, lab) => `<button class="chip${use === v ? ' on' : ''}" data-a="subuse" data-v="${x}:${v}" aria-pressed="${use === v}">${esc(lab)}</button>`;
    return `<div class="subdiv r-pm" role="status"><p><b>${esc(t('seat.pm'))}:</b> ${esc(t('sd.div', money(sum, c, true), money(part, c, true)))}</p><div class="wa-quick">${b('part', t('sd.div.part', money(part, c, true)))}${b('subs', t('sd.div.subs', money(sum, c, true)))}</div></div>`;
  }
  /* Packaging, logistics and quality totals: per unit (new option), per month (new option) and one-off. */
  function opqTot(c) {
    let u = 0, m = 0;
    for (const l of E.opqLines(c)) { const on = biz(c) || l.side !== 'a'; if (!on) continue; if (l.kind === 'unit') u += num(l.val); else if (l.kind === 'mo') m += num(l.val); }
    return { u, m, i: E.opqInv(c) };
  }
  function coreSide(c, x) { return x === 'both' ? t('side.both') : t('side.' + x + (has('side.' + x + '.' + c.tpl) ? '.' + c.tpl : '')); }
  function sub(c, k, title, q, body, hk) {
    const on = c.blocks[k].on, dis = isCh();
    return `<section class="sub${on ? '' : ' off'}" id="blk-${k}"><div class="sub-h">${ICON[k] || ICON[k.replace(/A$/, '')] || ''}<h3>${esc(title)}</h3>${hk ? infoBtn(hk) : ''}</div>${hk ? helpP(hk) : ''}
      <p class="q">${esc(q)}</p><div class="yn" role="group" aria-label="${esc(title)}"><button data-a="bon" data-v="${k}:1" aria-pressed="${on}"${dis ? ' disabled' : ''}>${t('yes')}</button><button data-a="bon" data-v="${k}:0" aria-pressed="${!on}"${dis ? ' disabled' : ''}>${t('no')}</button></div>${body}</section>`;
  }

  /* ---------- V6: the two options as tabs. Each tab shows the same steps with that option's values; the new one opens first. ---------- */
  const sidesOn = (c) => !!c && !biz(c) && !isCh();
  const sideOf = (c) => (sidesOn(c) ? (ui.side === 'a' ? 'a' : 'p') : null);
  function sdName(c, x) {
    const nm = String((c && (x === 'a' ? c.nmA : c.nmP)) || '').trim();
    if (nm) return (x === 'a' ? '1. ' : '2. ') + nm;
    const k = 'sd.' + x + '.' + c.tpl; return has(k) ? t(k) : t('sd.' + x);
  }
  /* V6.1: plain name of a part, without the tab number, for the bar chart and the step 1 cards. */
  const ppName = (c, x) => String((x === 'a' ? c.nmA : c.nmP) || '').trim() || t('pp.' + x + (has('pp.' + x + '.' + c.tpl) ? '.' + c.tpl : ''));
  /* Two bars: what each part costs per piece, landed, in the case currency. The higher one is amber. */
  function barsHTML(c, f) {
    f = f || '';
    return `<div class="ppbars" id="${f}ppbars" role="img" aria-label="${esc(t('pp.bars'))}">${['a', 'p'].map((x) => `<div class="ppb" data-x="${x}"><span class="ppl">${esc(ppName(c, x))}</span><span class="ppt"><i id="${f}ppb-${x}"></i></span><b class="n" id="${f}ppv-${x}"></b></div>`).join('')}<p class="sm mut" id="${f}ppb-d"></p></div>`;
  }
  function paintBars(c) { paintBars1(c, ''); paintBars1(c, 'm'); }
  function paintBars1(c, f) {
    const box = document.getElementById(f + 'ppbars');
    if (!box) return;
    const a = sdCost(c, 'a'), p = sdCost(c, 'p'), mx = Math.max(a, p, 1e-9), d = p - a;
    for (const [x, v] of [['a', a], ['p', p]]) {
      const i = document.getElementById(f + 'ppb-' + x), b = document.getElementById(f + 'ppv-' + x);
      if (i) { i.style.width = Math.max(2, (v / mx) * 100) + '%'; i.className = Math.abs(d) < 0.005 ? '' : (x === 'a' ? d < 0 : d > 0) ? 'hi' : 'lo'; }
      if (b) b.textContent = money(v, c, true) + t('u.pc');
    }
    const n = document.getElementById(f + 'ppb-d');
    if (n) n.textContent = Math.abs(d) < 0.005 ? t('pp.eq') : t(d < 0 ? 'pp.cheap' : 'pp.dear', ppName(c, 'p'), money(Math.abs(d), c, true) + t('u.pc'), pct(a > 0 ? Math.abs(d) / a : 0, 1));
  }
  /* Step 1 with both parts: the current one (name, currency, cost) and the new one (name, currency, horizon, cost of capital). */
  function projSides(c, H, curs) {
    const fx = c.curA !== c.cur, tl = (x) => t('pp.h.' + x + (has('pp.h.' + x + '.' + c.tpl) ? '.' + c.tpl : ''));
    const cost = fx
      ? `${fld(c, 'core.CaF', '$pc', coreLabel(c, 'Ca'), 'h.' + c.tpl + '.Ca', { cur: c.curA })}${fld(c, 'core.fxA', 'fx', t('pp.fx', c.curA, c.cur), 'h.pp.fx')}${calc('calc-caconv', t('pp.conv', c.cur), '')}`
      : fld(c, 'core.Ca', '$pc', coreLabel(c, 'Ca'), 'h.' + c.tpl + '.Ca', { src: 1 });
    return `<div class="g2">${fld(c, 'name', 'txt', t('f.name'), 'h.name', { wide: 1, ph: caseName(c) })}</div>
      <div class="pp2"><section class="ppc ppa"><h3><span class="ppn">1</span>${esc(tl('a'))}</h3><div class="g2">${fld(c, 'nmA', 'txt', t('pp.nm'), null, { wide: 1, ph: t('pp.ph.a' + (has('pp.ph.a.' + c.tpl) ? '.' + c.tpl : '')) })}
        ${fsel(c, 'curA', curs, t('f.cur'))}${cost}</div></section>
      <section class="ppc ppp"><h3><span class="ppn">2</span>${esc(tl('p'))}</h3><div class="g2">${fld(c, 'nmP', 'txt', t('pp.nm'), null, { wide: 1, ph: t('pp.ph.p' + (has('pp.ph.p.' + c.tpl) ? '.' + c.tpl : '')) })}
        ${fsel(c, 'cur', curs, t('f.cur'), 'h.cur')}${fsel(c, 'H', H, t('f.H'), 'h.H')}${fld(c, 'r', '%', t('f.r'), 'h.r')}</div></section></div>
      <p class="sm mut ppnote">${esc(t('pp.note'))}</p>`;
  }
  const sdCost = (c, x) => (x === 'a' ? E.landedA(c) : E.landedP(c, c.core.Cp));
  function sideTabsHTML(c) {
    if (!sidesOn(c)) return '';
    const s = sideOf(c), tab = (x) => `<button class="sdt${s === x ? ' on' : ''}" data-a="side" data-v="${x}" aria-pressed="${s === x}"><span>${esc(sdName(c, x))}</span><b class="n" id="sd-${x}">${esc(money(sdCost(c, x), c, true) + t('u.pc'))}</b></button>`;
    return `<div class="sdbar"><div class="sdtabs" role="group" aria-label="${esc(t('sd.aria'))}">${tab('a')}${tab('p')}</div><div class="sdd" id="sdd" aria-live="polite"></div>${barsHTML(c)}</div>`;
  }
  function paintSides(c, e) {
    const d = document.getElementById('sdd');
    paintBars(c);
    if (!d) return;
    const a = sdCost(c, 'a'), p = sdCost(c, 'p'), dl = p - a, pc = a > 0 ? dl / a : 0;
    txt('sd-a', money(a, c, true) + t('u.pc')); txt('sd-p', money(p, c, true) + t('u.pc'));
    d.className = 'sdd' + (dl < -0.005 ? ' pos' : dl > 0.005 ? ' neg' : '');
    d.innerHTML = `<span>Δ <b class="n">${esc((dl > 0 ? '+' : '') + money(dl, c, true) + t('u.pc'))}</b> (${esc((pc > 0 ? '+' : pc < 0 ? '−' : '') + pct(Math.abs(pc), 1))})</span><span>${esc(t('sd.yr'))} <b class="n">${esc(sgn(e.ann, c))}</b></span>` +
      `<span>${esc(t('k.pb'))} <b class="n">${esc(pbF(e.base.pb))}</b></span><button class="chip cmpb" data-a="cmp-open">⇄ <span>${esc(t('sd.cmp'))}</span></button>`;
  }
  const sdNote = (c, key, to) => `<div class="sdnote"><p>${esc(t(key, sdName(c, to || 'p')))}</p>${to ? `<button class="btn sm" data-a="side" data-v="${to}">${esc(t('sd.go', sdName(c, to)))}</button>` : ''}</div>`;
  const sdRef = (c) => `<p class="sdref">${esc(t('sd.ref', sdName(c, 'a'), money(E.landedA(c), c, true) + t('u.pc')))} <button class="lnk" data-a="side" data-v="a">${esc(t('sd.edit'))}</button></p>`;
  function cmpModalHTML(c) {
    if (!ui.cmpOpen || !sidesOn(c)) return '';
    return `<div class="cmpm" id="cmpm" role="dialog" aria-modal="true" aria-label="${esc(t('sd.cmp'))}"><div class="cmpmi"><div class="ch-head"><h2>${esc(t('sd.cmp'))}</h2><button class="btn sm" data-a="cmp-close">${ICON.x}<span>${esc(t('rp.close'))}</span></button></div>
      ${barsHTML(c, 'm')}<p class="mut sm">${esc(t('sd.cmpd'))}</p>${cmpTable(c)}</div></div>`;
  }
  /* Lead time in three points: optimistic, most likely, pessimistic; the expected value (O + 4M + P) / 6 feeds the lead time. */
  function pertHTML(c) {
    const q = c.core.pert || {}, on = !!q.on;
    return `<div class="pert"><div class="qrow tgl"><div class="lb">${esc(t('pert.t'))}${infoBtn('h.pert')}</div>${tg('core.pert.on', on, t('pert.t'))}</div>${helpP('h.pert')}` +
      (on ? `<div class="g3">${fld(c, 'core.pert.O', 'mos', t('pert.O'))}${fld(c, 'core.pert.M', 'mos', t('pert.M'))}${fld(c, 'core.pert.P', 'mos', t('pert.P'))}</div>${calc('calc-pert', t('pert.e'), '')}` : '') + '</div>';
  }
  /* Budget ceiling with reserves: they do not change the NPV, they show the amount to approve. Off and at 0% by default. */
  function resHTML(c) {
    const r = c.blocks.capex.res;
    return `<section class="sub${r.on ? '' : ' off'}" id="blk-res"><div class="sub-h">${ICON.capex}<h3>${esc(t('res.t'))}</h3>${infoBtn('h.res')}</div>${helpP('h.res')}
      <div class="qrow tgl"><div class="lb">${esc(t('res.q'))}</div>${tg('blocks.capex.res.on', r.on, t('res.q'))}</div>` +
      (r.on ? `<div class="g2">${fld(c, 'blocks.capex.res.ct', '%', t('res.ct'), null, { note: esc(t('res.ct.r')) })}${fld(c, 'blocks.capex.res.mr', '%', t('res.mr'), null, { note: esc(t('res.mr.r')) })}</div>${calc('calc-res', t('res.tot'), '')}` : '') + '</section>';
  }
  /* Revisions: Rev. 0 is the base; a counter-offer copies the case into Rev. 1, 2… The active one lives in the case itself, the others keep a copy. */
  const REVF = ['core', 'blocks', 'r', 'H', 'src'];
  const snapC = (c) => clone(REVF.reduce((o, k) => ((o[k] = c[k] == null ? null : c[k]), o), {}));
  const revsOf = (c) => (c && Array.isArray(c.revs) ? c.revs : []);
  function revLabel(c) { const R = revsOf(c); return R.length ? (R[c.rev] || R[0]).n || t('rv.n', c.rev || 0) : t('rv.base'); }
  function revCase(c, i) { if (i === c.rev) return c; const r = revsOf(c)[i]; return r && r.d ? fillBlocks(Object.assign(clone(c), clone(r.d))) : c; }
  function revAdd(c) {
    const R = (c.revs = revsOf(c)), day = new Date().toISOString().slice(0, 10);
    if (!R.length) { R.push({ id: uid(), n: t('rv.base'), d: null, dt: day }); c.rev = 0; }
    R[c.rev].d = snapC(c);
    R.push({ id: uid(), n: t('rv.n', R.length), d: snapC(c), dt: day });
    c.rev = R.length - 1;
  }
  function revGo(c, i) {
    const R = revsOf(c);
    if (!R[i] || i === c.rev || !R[i].d) return;
    R[c.rev].d = snapC(c);
    Object.assign(c, clone(R[i].d)); fillBlocks(c); c.rev = i;
  }
  function revRows(c) {
    return revsOf(c).map((r, i) => {
      const x = revCase(c, i), e = blank(E.evalCase(x)), B = biz(x);
      return { n: r.n || t('rv.n', i), dt: r.dt, I: e.It, a: B ? num(x.core.P) : E.landedA(x), p: B ? num(x.core.Cu) + E.subCost(x).total : E.landedP(x, x.core.Cp), npv: e.base.npv, pb: e.base.pb, v: e.v, cur: i === c.rev };
    });
  }
  function revTable(c, cls) {
    const B = biz(c), R = revRows(c);
    return `<div class="cmpw"><table class="${cls || 'cmpt rvt'}"><thead><tr><th scope="col">${esc(t('rv.h.rev'))}</th><th scope="col">${esc(t('rv.h.I'))}</th><th scope="col">${esc(t(B ? 'rv.h.P' : 'rv.h.a'))}</th><th scope="col">${esc(t(B ? 'rv.h.Cu' : 'rv.h.p'))}</th><th scope="col">${esc(t('k.npv'))}</th><th scope="col">${esc(t('k.pb'))}</th><th scope="col">${esc(t('rv.h.v'))}</th></tr></thead><tbody>` +
      R.map((r) => `<tr class="${r.cur ? 'cur' : ''}"><th scope="row">${esc(r.n)}</th><td>${esc(money(r.I, c))}</td><td>${esc(money(r.a, c, true))}</td><td>${esc(money(r.p, c, true))}</td><td>${esc(money(r.npv, c))}</td><td>${esc(pbF(r.pb))}</td><td class="v-${r.v}">${esc(t('v.' + r.v))}</td></tr>`).join('') + '</tbody></table></div>';
  }
  function revHTML(c, full) {
    if (isCh()) return '';
    const R = revsOf(c);
    const pills = R.map((r, i) => `<button class="rvp${i === c.rev ? ' on' : ''}" data-a="rev-go" data-v="${i}" aria-pressed="${i === c.rev}">${esc(r.n || t('rv.n', i))}</button>`).join('');
    const name = R.length ? `<label class="fld rvn"><span class="sm mut">${esc(t('rv.name'))}</span><div class="in nm"><input type="text" data-k="revs.${c.rev}.n" value="${esc(R[c.rev].n)}" aria-label="${esc(t('rv.name'))}"></div></label>` : '';
    const head = `<div class="rvbar">${pills}<button class="chip mk" data-a="rev-add">${ICON.plus}<span>${esc(t('rv.add'))}</span></button></div>`;
    if (!full) return `<div class="rvw">${head}${name}</div>`;
    return `<section class="card rvc" id="revs"><div class="ch-head"><h2>${esc(t('rv.t'))}</h2></div><p class="mut sm">${esc(t(R.length > 1 ? 'rv.d2' : 'rv.d'))}</p>${head}${name}${R.length > 1 ? revTable(c) : ''}</section>`;
  }

  /* ---------- step bodies ---------- */
  function stepBody(c, id) {
    const B = biz(c), H = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((x) => [x, x + ' ' + t('years')]);
    const curs = ['USD', 'EUR', 'BRL', 'SEK'].map((x) => [x, x]);
    switch (id) {
      case 'proj': case 'bproj':
        if (id === 'proj' && sidesOn(c)) return projSides(c, H, curs);
        return `<div class="g2">${fld(c, 'name', 'txt', B ? t('f.bname') : t('f.name'), B ? 'h.bname' : 'h.name', { wide: 1, ph: caseName(c) })}
          ${B ? fld(c, 'city', 'txt', t('f.city'), 'h.city', { wide: 1, ph: t('ph.city') }) : ''}
          ${fsel(c, 'cur', curs, t('f.cur'), 'h.cur')}${fsel(c, 'H', H, t('f.H'), 'h.H')}${fld(c, 'r', '%', t('f.r'), 'h.r')}</div>`;
      case 'core': {
        const sd = sideOf(c), ltDis = !!(c.core.pert && c.core.pert.on);
        if (sd === 'a') return `<div class="g2">${fld(c, 'core.Ca', '$pc', coreLabel(c, 'Ca'), 'h.' + c.tpl + '.Ca', { src: 1 })}
          ${fld(c, 'core.V', 'pcs', t('f.V'), 'h.V', { src: 1, note: esc(t('sd.shared')) })}</div>${ctotHTML(c, 'a')}
          ${sub(c, 'subsA', t('b.subsA'), t('q.subsA'), subsHTML(c, 'a'), 'h.subsA')}${sdNote(c, 'sd.core.a', 'p')}`;
        if (sd === 'p') return `${sdRef(c)}<div class="g2">${fld(c, 'core.Cp', '$pc', coreLabel(c, 'Cp'), 'h.' + c.tpl + '.Cp', { src: 1 })}
          ${fld(c, 'core.V', 'pcs', t('f.V'), 'h.V', { src: 1, note: esc(t('sd.shared')) })}${fld(c, 'core.LT', 'mos', t('f.LT'), 'h.LT', { src: 1, dis: ltDis })}${fld(c, 'core.R', 'mos', t('f.R'), 'h.R')}</div>${pertHTML(c)}${ctotHTML(c)}
          ${sub(c, 'subs', t('b.subs'), t('q.subs'), subsHTML(c), 'h.subs')}${calc('calc-sav', t('calc.sav'), '')}`;
      }
      // eslint-disable-next-line no-fallthrough
      case 'core0':
        return `<div class="g2">${fld(c, 'core.Ca', '$pc', coreLabel(c, 'Ca'), 'h.' + c.tpl + '.Ca')}${fld(c, 'core.Cp', '$pc', hasSubs(c) ? coreLabel(c, 'Cp') + ' ' + t('f.own') : coreLabel(c, 'Cp'), 'h.' + c.tpl + '.Cp')}
          ${fld(c, 'core.V', 'pcs', t('f.V'), 'h.V')}${fld(c, 'core.LT', 'mos', t('f.LT'), 'h.LT')}${fld(c, 'core.R', 'mos', t('f.R'), 'h.R')}</div>${ctotHTML(c)}
          ${sub(c, 'subs', t('b.subs'), t('q.subs'), subsHTML(c), 'h.subs')}${calc('calc-sav', t('calc.sav'), '')}`;
      case 'market': {
        const m = c.blocks.market;
        return sub(c, 'market', t('b.market'), t('q.market'),
          `<div class="g2">${fld(c, 'blocks.market.pop', 'ppl', t('f.market.pop'), 'h.market.pop')}${fld(c, 'blocks.market.share', '%', t('f.market.share'), 'h.market.share')}
           ${fld(c, 'blocks.market.freq', 'xmo', t('f.market.freq'), 'h.market.freq')}</div>${calc('calc-mkt', t('calc.mkt'), '')}`, 'h.market') +
          (m.on ? '' : `<div class="g2" style="margin-top:14px">${fld(c, 'core.V', 'pcs', t('f.bV'), 'h.bV', { src: 1 })}</div>`) + volWarnHTML(c, true);
      }
      case 'bprod':
        return `<div class="g2">${fld(c, 'core.P', '$pc', t('f.P'), 'h.P', { src: 1 })}${fld(c, 'core.Cu', '$pc', hasSubs(c) ? t('f.Cu.s') : t('f.Cu'), 'h.Cu', { src: 1 })}
          ${fld(c, 'core.LT', 'mos', t('f.bLT'), 'h.bLT', { src: 1, dis: !!(c.core.pert && c.core.pert.on) })}${fld(c, 'core.R', 'mos', t('f.bR'), 'h.bR')}</div>${pertHTML(c)}${ctotHTML(c)}${sub(c, 'subs', t('b.subs'), t('q.bsubs'), subsHTML(c), 'h.bsubs')}${calc('calc-mc', t('calc.mc'), '')}`;
      case 'tax': case 'btax':
        if (B) return sub(c, 'tax', t('b.btax'), t('q.btax'), linesHTML(c, 'tax'), 'h.btax') + sub(c, 'freight', t('b.bfreight'), t('q.bfreight'), linesHTML(c, 'freight'), 'h.bfreight');
        return `<p class="sm mut opqh">${esc(t('sd.tax.' + sideOf(c), sdName(c, sideOf(c))))}</p>` + sub(c, 'freight', t('b.freight'), t('q.freight'), linesHTML(c, 'freight', sideOf(c)), 'h.freight') +
          sub(c, 'tax', t('b.tax'), t('q.tax'), (ui.taxHint === c.id ? `<p class="sm taxh">${esc(t('tax.auto'))}</p>` : '') + linesHTML(c, 'tax', sideOf(c)), 'h.tax') +
          calc('calc-land', t('calc.land'), '');
      case 'opq':
        return `<p class="sm mut opqh">${esc(B ? t('opq.h') : t('sd.opq.' + sideOf(c), sdName(c, sideOf(c))))}</p>` + E.OPQ.map((k) => sub(c, k, t('b.' + k), t((B ? 'q.b' : 'q.') + k), linesHTML(c, k, sideOf(c)), 'h.' + k)).join('') + calc('calc-opq', t('calc.opq'), '');
      case 'capex':
        if (sideOf(c) === 'a') return sdNote(c, 'sd.capex.a', 'p');
        return sub(c, 'capex', t(B ? 'b.bcapex' : 'b.capex'), t(B ? 'q.bcapex' : 'q.capex'),
          (c.blocks.capex.items.length || !c.blocks.capex.I ? linesHTML(c, 'capex') : `<div class="g2">${fld(c, 'blocks.capex.I', '$', t('f.capex.I'), 'h.capex.I', { src: 1 })}</div>`) +
          `<div class="g2" style="margin-top:12px">${fld(c, 'blocks.capex.Nd', 'yr', t('f.capex.Nd'), 'h.capex.Nd')}</div>${calc('calc-cap', t('calc.cap'), '')}${calc('calc-dep', t('calc.dep'), '')}`, 'h.capex') +
          (E.subTool(c) > 0 ? calc('calc-subt2', t('calc.subt2'), money(E.subTool(c), c, true)) : '') +
          (E.opqInv(c) > 0 ? calc('calc-opqi', t('calc.opqi'), money(E.opqInv(c), c, true)) : '') +
          sub(c, 'dev', t(B ? 'b.bdev' : 'b.dev'), t(B ? 'q.bdev' : 'q.dev'), linesHTML(c, 'dev') +
            `<div class="g2" style="margin-top:12px">${fld(c, 'blocks.dev.Dm', 'mos', t('f.dev.Dm'), 'h.dev.Dm')}</div>${calc('calc-dev', t('calc.dev'), '')}<p class="sm devlt" id="calc-devlt" hidden></p>`, 'h.dev') +
          calc('calc-itot', t('calc.itot'), '') + resHTML(c);
      case 'fixed':
        return sub(c, 'fixed', t(B ? 'b.bfixed' : 'b.fixed'), t(B ? 'q.bfixed' : 'q.fixed'), linesHTML(c, 'fixed', sideOf(c)), B ? 'h.bfixed' : 'h.fixed') +
          sub(c, 'prop', t('b.prop'), t(B ? 'q.bprop' : 'q.prop'), linesHTML(c, 'prop', sideOf(c)), 'h.prop') + calc('calc-fix', t(B ? 'calc.bfix' : 'calc.fix'), '') +
          `<div id="wrap-fixi"${E.fixInv(c) > 0 ? '' : ' hidden'}>${calc('calc-fixi', t('calc.fixi'), money(E.fixInv(c), c, true))}</div>`;
      case 'wc':
        if (!B) { const sd = sideOf(c), ow = (x) => !sd || sd === x;
          return sub(c, 'transit', t('b.transit'), t('q.transit'), `<div class="g2">${ow('a') ? fld(c, 'blocks.transit.Da', 'd', t('f.transit.Da'), 'h.transit.Da') : ''}${ow('p') ? fld(c, 'blocks.transit.Dp', 'd', t('f.transit.Dp'), 'h.transit.Dp') : ''}</div>`, 'h.transit') +
            sub(c, 'wc', t('b.wc'), t('q.wc'), `<div class="g2">${ow('a') ? fld(c, 'blocks.wc.Sa', 'd', t('f.wc.Sa'), 'h.wc.Sp') + fld(c, 'blocks.wc.Pa', 'd', t('f.wc.Pa'), 'h.wc.Pp') : ''}${ow('p') ? fld(c, 'blocks.wc.Sp', 'd', t('f.wc.Sp'), 'h.wc.Sp') + fld(c, 'blocks.wc.Pp', 'd', t('f.wc.Pp'), 'h.wc.Pp') : ''}</div>${calc('calc-wc', t('calc.wc'), '')}`, 'h.wc');
        }
        return (B ? '' : sub(c, 'transit', t('b.transit'), t('q.transit'), `<div class="g2">${fld(c, 'blocks.transit.Da', 'd', t('f.transit.Da'), 'h.transit.Da')}${fld(c, 'blocks.transit.Dp', 'd', t('f.transit.Dp'), 'h.transit.Dp')}</div>`, 'h.transit')) +
          sub(c, 'wc', t('b.wc'), t(B ? 'q.bwc' : 'q.wc'), `<div class="g2">${B
            ? fld(c, 'blocks.wc.Sp', 'd', t('f.wc.bSp'), 'h.wc.Sp') + fld(c, 'blocks.wc.Pp', 'd', t('f.wc.bPp'), 'h.wc.Pp') + fld(c, 'blocks.wc.Rc', 'd', t('f.wc.Rc'), 'h.wc.Rc')
            : fld(c, 'blocks.wc.Sa', 'd', t('f.wc.Sa'), 'h.wc.Sp') + fld(c, 'blocks.wc.Sp', 'd', t('f.wc.Sp'), 'h.wc.Sp') + fld(c, 'blocks.wc.Pa', 'd', t('f.wc.Pa'), 'h.wc.Pp') + fld(c, 'blocks.wc.Pp', 'd', t('f.wc.Pp'), 'h.wc.Pp')}</div>${calc('calc-wc', t('calc.wc'), '')}`, 'h.wc');
      case 'rev':
        if (sideOf(c) === 'a') return sdNote(c, 'sd.rev.a', 'p');
        return sub(c, 'margin', t('b.margin'), t('q.margin'), `<div class="g2">${fld(c, 'blocks.margin.Vx', 'pcs', t('f.margin.Vx'), 'h.margin.Vx').replace(/<select[\s\S]*?<\/select>/, `<i>${esc(t('u.pcsyr'))}</i>`)}${fld(c, 'blocks.margin.P', '$pc', t('f.margin.P'), 'h.margin.P')}${fld(c, 'blocks.margin.Cu', '$pc', t('f.margin.Cu'), 'h.margin.Cu')}</div>`, 'h.margin') +
          sub(c, 'sales', t('b.sales'), t('q.sales'), `<div class="g2">${fld(c, 'blocks.sales.P', '$pc', t('f.sales.P'), 'h.sales.P')}${fld(c, 'blocks.sales.Vp', 'pcs', t('f.sales.Vp'), 'h.sales.Vp').replace(/<select[\s\S]*?<\/select>/, `<i>${esc(t('u.pcsyr'))}</i>`)}</div>`, 'h.sales');
    }
    return '';
  }
  function refreshCalcs(c, e) {
    const B = biz(c), vm = E.annV(c) / 12;
    const mk1 = document.getElementById('calc-mkt');
    if (mk1) mk1.innerHTML = `<span class="nw">${esc(nf(vm) + ' ' + t('u.permo'))}</span> · <span class="nw">${esc(t('vol.day', nf(Math.round(vm * 12 / 365))))}</span>`;
    { const vw = document.getElementById('volw'); if (vw) { const h = volWarnHTML(c, true), tmp = document.createElement('div'); tmp.innerHTML = h; const n = tmp.firstElementChild; vw.hidden = n.hidden; vw.innerHTML = n.innerHTML; } }
    if (B) { const u = E.unit(c); txt('calc-mc', `${money(u.net, c, true)} − ${money(u.cost, c, true)} = ${money(u.mc, c, true)}`); }
    else {
      txt('calc-land', `${money(E.landedA(c), c, true)} → ${money(E.landedP(c, c.core.Cp), c, true)}`);
      txt('calc-sav', t('calc.savv', sgn(E.benefit(c), c)));
    }
    { const sc = E.subCost(c), own = num(B ? c.core.Cu : c.core.Cp);
      txt('calc-subc', B ? `${money(own, c, true)} + ${money(sc.total, c, true)} = ${money(own + sc.total, c, true)}` : money(sc.total, c, true));
      if (!B) for (const x of ['a', 'p']) { const w = document.getElementById('subdiv-' + x); if (w) { const h = subDivHTML(c, x); if (w.innerHTML !== h) w.innerHTML = h; } }
      txt('calc-subt', money(E.subTool(c), c, true));
      if (hasSubs(c)) txt('calc-ctot', ctotTxt(c));
      txt('calc-caconv', `${num(c.core.CaF).toLocaleString(S.lang === 'pt' ? 'pt-BR' : 'en-US')} × ${num(c.core.fxA).toLocaleString(S.lang === 'pt' ? 'pt-BR' : 'en-US')} = ${money(c.core.Ca, c, true)}`);
      const sa = E.subCost(c, 'a'); txt('calc-subc-a', money(sa.total, c, true));
      if (hasSubs(c, 'a')) txt('calc-ctot-a', ctotTxt(c, 'a')); }
    if (E.pertOf(c)) { const q = c.core.pert; txt('calc-pert', t('pert.ev', nf(E.pertExp(c), 1), nf(q.O), nf(q.M), nf(q.P))); }
    { const rs = E.reserves(c); if (rs.on) txt('calc-res', `${money(rs.capexBase, c)} + ${money(rs.contingencyAmount, c)} + ${money(rs.managementReserveAmount, c)} = ${money(rs.capexCeilingTotal, c)}`); }
    { const o = opqTot(c); txt('calc-opq', t('calc.opqv', money(o.u, c, true), money(o.m, c), money(o.i, c))); }
    txt('calc-cap', money(E.capex(c), c, true));
    { const D = E.devMonths(c), a = E.devSum(c, 'dev'), ts = E.devSum(c, 'test');
      txt('calc-dev', E.devTot(c) ? t(D === 1 ? 'calc.devv1' : 'calc.devv', money(a, c), D, money(ts, c), D + 1) : '—');
      const w = document.getElementById('calc-devlt');
      if (w) { const late = E.devTot(c) > 0 && D + 1 > E.lt(c); w.hidden = !late; if (late) w.textContent = t('calc.devlt', D + 1, mos(E.lt(c))); }
      txt('calc-itot', money(E.capex(c) + E.devTot(c), c, true)); }
    txt('calc-dep', num(c.blocks.capex.Nd) > 0 ? money(E.capex(c) / num(c.blocks.capex.Nd), c) + ' ' + t('u.peryr2') : '—');
    const fa = E.fixedSum(c, 'a'), fp = E.fixedSum(c, 'p');
    { const wf = document.getElementById('wrap-fixi'); if (wf) { const fi = E.fixInv(c); wf.hidden = !(fi > 0); txt('calc-fixi', money(fi, c, true)); } }
    txt('calc-fix', B ? money(fp, c) + t('u.mo') : `${money(fa, c)} → ${money(fp, c)} (${sgn(fa - fp, c)}${t('u.mo')})`);
    const w = E.wcNeed(c);
    txt('calc-wc', w > 0 ? t('calc.wcin', money(w, c)) : w < 0 ? t('calc.wcout', money(-w, c)) : money(0, c));
  }

  /* ---------- views ---------- */
  function homeHTML() {
    // Continue only when there is a case in progress (a draft or a conversation not finished).
    const open = S.cases.filter((x) => !x.done);
    const last = open.find((x) => x.id === S.cid) || open[0];
    const it = (a, v, ic, b, sm, cls) => `<button class="mi${cls ? ' ' + cls : ''}" data-a="${a}"${v ? ` data-v="${v}"` : ''}><span class="mic">${ICON[ic]}</span><span><b>${b}</b><small>${sm}</small></span>${ICON.next}</button>`;
    return `<section class="title"><span class="kick">${t('home.kick')}</span><h1 class="ttl1">Fast <em>Business</em><br>Case</h1><p class="lead">${t('home.lead')}</p></section>
      <nav class="menu" aria-label="${esc(t('menu'))}">
      ${last ? it('open', last.id, 'cont', t('m.cont'), esc(caseName(last)), 'cont') : ''}
      ${it('board', '', 'board', t('m.board'), t('m.board.d'), 'feat')}
      ${it('new', '', 'flag', t('m.new'), t('m.new.d'))}
      ${it('fcr', '', 'margin', t('m.fcr'), t('m.fcr.d'))}
      ${S.fcr && S.fcr.list && S.fcr.list.length ? it('fcr-ideas', '', 'table', t('fcr.ideas'), t('fcr.ideas.n', S.fcr.list.length)) : ''}
      </nav><p class="mut sm foot">${t('saved')}</p>`;
  }
  function newHTML() {
    const card = (k, feat) => `<button class="mode${feat ? ' feat' : ''}" data-a="tpl" data-v="${k}"><span class="tag${k === 'biz' ? ' new' : ''}">${t('tag.' + k)}</span><span class="art">${ART[k]}</span><span class="tx"><b>${t('tpl.' + k)}</b><span>${t('tpl.' + k + '.d')}</span></span></button>`;
    return `<div class="bar2"><button class="back" data-a="home">${ICON.back}<span>${t('menu')}</span></button></div>
      <section><span class="kick">${t('new.kick')}</span><h1 class="ttl1">${t('new.t')}</h1><p class="lead">${t('new.d')}</p></section>
      <div class="modes">${card('biz', 1)}${['mob', 'imp', 'roi'].map((k) => card(k)).join('')}</div>
      <p class="blank-l"><button class="lnk" data-a="tpl" data-v="blank">${t('new.blank')}</button></p>`;
  }
  function casesHTML() {
    const list = S.cases.map((c) => {
      const e = blank(E.evalCase(c)), live = S.live[c.id] && S.live[c.id].active;
      return `<button class="ci" data-a="open" data-v="${c.id}"><i class="dot v-${e.v}"></i><span><b>${esc(caseName(c))}</b><small>${t('tpl.' + c.tpl)}${live ? ' · ' + t('live') : ''}${c.done ? '' : ' · ' + t('draft')}</small></span><b class="n">${money(e.base.npv, c)}</b></button>`;
    }).join('');
    return `<div class="bar2"><button class="back" data-a="home">${ICON.back}<span>${t('menu')}</span></button></div>
      <section><span class="kick">${t('cases.kick')}</span><h1 class="ttl1">${t('cases.t')}</h1></section>
      <div class="syncr"><button class="btn sm" data-a="sync">${ICON.user}<span>${t('sync.btn')}</span></button>${ui.syncNote ? `<p class="mut sm" role="status">${t('sync.soon')}</p>` : ''}</div>
      ${list ? `<div class="cases">${list}</div>` : `<p class="mut">${t('home.none')}</p><button class="btn pri" data-a="new">${t('m.new')}</button>`}`;
  }
  function trainList() {
    return `<div class="chs">${CH.map((d) => {
        const e = E.evalCase(d.mk()), st = S.ch[d.id];
        return `<button class="chc" data-a="chal" data-v="${d.id}"><span class="tag">${t(d.id + '.s')}</span><b>${t(d.id + '.t')}</b>
          <span class="badge v-${e.v}"><i></i><span>${t('starts', t('v.' + e.v))}</span></span>
          <em class="${st && st.solved ? 'ok' : ''}">${st && st.solved ? ICON.check + t('solved') : t('unsolved')}</em></button>`;
      }).join('')}</div>`;
  }
  function setupHTML(c) {
    const steps = stepsOf(c), i = Math.min(S.step || 0, steps.length - 1), id = steps[i], last = i === steps.length - 1;
    const track = steps.map((s, k) => `<li class="${k < i ? 'done' : ''}${k === i ? ' cur' : ''}"><button data-a="goto" data-v="${k}" aria-current="${k === i ? 'step' : 'false'}" aria-label="${esc(t('step.n', k + 1, steps.length) + ': ' + t('st.' + s + '.t'))}"><span class="nd">${k < i ? ICON.check : k + 1}</span><span class="tl">${esc(t('st.' + s + '.s'))}</span></button></li>`).join('');
    return `<div class="bar2 wz-h"><button class="back" data-a="${c.done ? 'tocase' : 'home'}">${ICON.back}<span>${c.done ? t('wz.toresult') : t('menu')}</span></button><span class="grow"></span>
      ${backTalk(c)}${c.done ? '' : `<button class="btn sm ghost" data-a="finish">${t('wz.skip')}</button>`}</div>
      ${revHTML(c)}
      <ol class="track" style="--n:${steps.length}" aria-label="${esc(t('wz.track'))}">${track}</ol>
      ${c.example ? `<div class="exb"><span>${t('ex')}</span><button class="lnk" data-a="clear">${t('clear')}</button></div>` : ''}
      ${i > 0 ? sideTabsHTML(c) : ''}
      <section class="card stage"><div class="st-h"><span class="sic">${ICON[STEP_ICON[id]]}</span><div><span class="kick">${esc(t('step.n', i + 1, steps.length))}</span><h1>${esc(t('st.' + id + '.t'))}</h1><p class="lead">${esc(t('st.' + id + '.d'))}</p></div></div>
      ${stepBody(c, id)}<div id="advbox"></div></section>
      <nav class="wz-nav"><div class="in2"><div class="xrb" id="xrb" role="status" hidden></div><div class="pv" id="pv"></div><div class="wz-btns">
      <button class="btn" data-a="prev"${i === 0 ? ' disabled' : ''}>${ICON.back}<span>${t('wz.back')}</span></button>
      ${c.done && !last ? `<span class="wz-split"><button class="btn pri" data-a="next"><span>${t('wz.next')}</span>${ICON.next}</button><button class="btn res" data-a="tocase">${ICON.chart}<span>${t('wz.res')}</span></button></span>`
        : `<button class="btn pri" data-a="${last ? 'finish' : 'next'}"><span>${last ? t('wz.go') : t('wz.next')}</span>${ICON.next}</button>`}</div></div></nav>${cmpModalHTML(c)}`;
  }
  function hudHTML() {
    const m = (k, idb, ids, hk) => `<div class="hm" id="${idb}w"><span class="hl"><span class="hlt">${t(k)}</span>${infoBtn(hk)}</span><b class="n" id="${idb}"></b><em id="${ids}"></em></div>`;
    return `<div class="hud" id="hud"><div class="badge" id="h-badge"></div>${m('k.npv', 'h-npv', 'h-npvs', 'h.k.npv')}${m('k.pb', 'h-pb', 'h-pbs', 'h.k.pb')}${m('k.be', 'h-be', 'h-bes', 'h.k.be')}
      ${helpP('h.k.npv')}${helpP('h.k.pb')}${helpP('h.k.be')}</div>`;
  }
  function chartHTML(c, live, N) {
    const s = sess(c);
    const controls = live
      ? `<div class="seg wrap" role="group" aria-label="${t('cad')}">${['manual', '2m', '1h', 'real'].map((k) => `<button data-a="cad" data-v="${k}" aria-pressed="${s.cad === k}">${t('cad.' + k)}</button>`).join('')}</div>
         <div class="pbar">${s.cad !== 'manual' ? '<button class="pp" id="lpp" data-a="lplay"></button>' : ''}<button class="btn sm" data-a="lreset">${ICON.reset}<span>${t('reset')}</span></button>
         <label class="sw"><input type="checkbox" id="evtog"${s.ev ? ' checked' : ''}><span>${t('events')}</span></label></div>`
      : `<div class="pbar"><button class="pp" id="pp" data-a="play"></button><button class="btn sm" data-a="sreset" aria-label="${t('reset')}">${ICON.reset}</button>
         <div class="seg" role="group" aria-label="${t('speed')}"><button data-a="speed" data-v="1" aria-pressed="${sim.speed === 1}">1x</button><button data-a="speed" data-v="3" aria-pressed="${sim.speed === 3}">3x</button></div></div>`;
    const lg = [['', t('lg.cum')], ['bars', t('lg.bars')], ['ma', t('lg.ma')], ['lt', t('lg.lt')]];
    if (live) lg.push(['plan', t('plan')], ['fc', t('fc')]);
    const chartPane = `<div id="chart" class="cv"></div><div class="legend">${lg.map(([k, l]) => `<span><i class="${k}"></i>${esc(l)}</span>`).join('')}</div>
      <input type="range" id="scrub" min="0" max="${N}" step="1" value="${N}" aria-label="${t('month')}">
      <div class="ctr"><div><span>${t('month')}</span><b class="n" id="c-m"></b></div><div><span>${t('cash')}</span><b class="n" id="c-cash"></b></div><div><span>${t(live ? 'npvf' : 'npvp')}</span><b class="n" id="c-npv"></b></div></div>
      ${controls}<p class="sm mut" id="sumline" style="margin:8px 0 0"></p>`;
    return `<section class="card chart"><div class="ch-head"><h2>${t('chart.t')}</h2><div class="tabs" role="group" aria-label="${t('view')}">
      <button data-a="tab" data-v="chart" aria-pressed="${ui.tab === 'chart'}">${ICON.chart}<span>${t('tab.chart')}</span></button><button data-a="tab" data-v="table" aria-pressed="${ui.tab === 'table'}">${ICON.table}<span>${t('tab.table')}</span></button></div></div>
      <div id="pane-chart"${ui.tab === 'chart' ? '' : ' hidden'}>${chartPane}</div><div id="pane-table"${ui.tab === 'table' ? '' : ' hidden'}><div class="tw" id="cft"></div>
      <div class="cfx"><label class="sw"><input type="checkbox" id="cfm"${ui.months ? ' checked' : ''}><span>${t('cf.months')}</span></label><span class="sm mut">${t('cf.note')}</span></div></div>
      <p class="read" id="read"></p></section>`;
  }
  function cashTable(c, e) {
    const d = e.d, N = e.N, per = [];
    if (ui.months) for (let m = 0; m <= N; m++) per.push([t('mo.s', m), m, m]);
    else { per.push([t('cf.start'), 0, 0]); for (let y = 1; y * 12 <= N; y++) per.push([t('cf.y', y), (y - 1) * 12 + 1, y * 12]); }
    const sum = (a, x, y) => { let s = 0; for (let m = x; m <= y; m++) s += a[m] || 0; return s; };
    const cell = (v) => `<td class="${v < -0.5 ? 'neg' : v > 0.5 ? 'pos' : ''}">${Math.abs(v) < 0.5 ? '—' : esc(money(v, c))}</td>`;
    const rows = [[t(biz(c) ? 'cf.bop' : 'cf.op'), d.op], [t('cf.inv'), d.inv]];
    if (d.wc.some((x) => Math.abs(x) > 0.5)) rows.push([t('cf.wc'), d.wc]);
    let h = `<table class="cf"><thead><tr><th></th>${per.map((p) => `<th>${esc(p[0])}</th>`).join('')}</tr></thead><tbody>`;
    for (const [l, a] of rows) h += `<tr><td>${esc(l)}</td>${per.map((p) => cell(sum(a, p[1], p[2]))).join('')}</tr>`;
    h += `<tr class="tot"><td>${esc(t('cf.f'))}</td>${per.map((p) => cell(sum(e.at.f, p[1], p[2]))).join('')}</tr>`;
    h += `<tr class="acc"><td>${esc(t('cf.cum'))}</td>${per.map((p) => cell(e.at.cum[p[2]])).join('')}</tr></tbody></table>`;
    return h;
  }
  function reading(c, e) {
    const out = [];
    if (e.v === 'none') return t('rd.none');
    if (e.I > 0) out.push(t('rd.inv', `<b>${esc(money(e.I, c))}</b>`));
    if (e.Dv > 0) out.push(t('rd.dev', `<b>${esc(money(e.Dv, c))}</b>`, e.Dm + 1));
    if (e.LT > 0) out.push(t((biz(c) ? 'rd.blt' : 'rd.lt') + (e.LT === 1 ? '1' : ''), e.LT));
    const mo = `<b>${esc(money(Math.abs(e.monthly), c))}</b>`;
    if (e.monthly >= 0) out.push(e.R > 0 ? t(biz(c) ? 'rd.bramp' : 'rd.ramp', e.R, mo) : t(biz(c) ? 'rd.bgain' : 'rd.gain', mo));
    else out.push(t(biz(c) ? 'rd.bloss' : 'rd.loss', mo));
    if (e.wc && Math.abs(e.wc) > 0.5) out.push(t(e.wc > 0 ? 'rd.wcin' : 'rd.wcout', `<b>${esc(money(Math.abs(e.wc), c))}</b>`));
    out.push(e.at.pb != null ? t('rd.pb', `<b>${esc(t('mo.m', e.at.pb))}</b>`) : e.I > 0 ? t('rd.nopb') : '');
    out.push(t('rd.end', c.H, `<b>${esc(sgn(e.at.cum[e.N], c))}</b>`, esc(money(e.at.npv, c))));
    return out.filter(Boolean).join(' ');
  }
  function feedCard() {
    return `<section class="card"><div class="ch-head"><h2>${t('feed')}</h2><button class="btn sm" data-a="live-exit">${t('live.exit')}</button></div><ol class="feed" id="feed"></ol></section>`;
  }
  function qlist(c) {
    if (isCh()) { const d = chDef(S.chid); return Object.keys(d.lev).map((p) => ({ p, min: d.lev[p][0], max: d.lev[p][1] })); }
    const r = (p, f) => ({ p, min: 0, max: nice(Math.max(num(pget(c, p)) * 2, f)) }), L = [];
    if (biz(c)) {
      L.push(r('core.P', 10), r('core.Cu', 5));
      L.push(c.blocks.market.on ? { p: 'blocks.market.share', min: 0, max: Math.max(20, Math.ceil(num(c.blocks.market.share) * 3)) } : r('core.V', 1000));
    } else L.push(r('core.Cp', 10), r('core.V', 1000));
    if (c.blocks.capex.on) L.push(r('@capex', 10000));
    L.push({ p: 'core.LT', min: 0, max: Math.max(24, num(c.core.LT)) });
    return L;
  }
  function qStep(q) {
    if (/core\.(V|LT)$|\.Vx$/.test(q.p)) return 1;
    if (/share$/.test(q.p)) return 0.5;
    const span = q.max - q.min;
    if (span <= 200) return span <= 20 ? 0.05 : 0.5;
    return nice(span / 200);
  }
  function qLabel(c, p) { if (p === 'blocks.market.share') return t('f.market.share'); if (p === 'core.V' && biz(c)) return t('f.bV'); if (p === 'core.LT' && biz(c)) return t('f.bLT'); return pathLabel(c, p); }
  function qFmt(c, p, v) {
    if (isMoneyPath(p)) return money(v, c, Math.abs(v) < 1000);
    if (p === 'core.LT') return v + ' ' + t('u.mos');
    if (/share$/.test(p)) return nf(v, 1) + '%';
    if (p === 'core.V') return nf(v) + ' ' + t('per.' + c.core.per);
    return nf(v, 2);
  }
  function quickHTML(c) {
    const ch = isCh(), def = ch && chDef(S.chid);
    const rows = qlist(c).map((q) => `<div class="qrow"><div class="lb"><label for="${fid('q.' + q.p)}">${esc(qLabel(c, q.p))}</label></div><b class="n" id="${fid('qv.' + q.p)}"></b>
      <input type="range" id="${fid('q.' + q.p)}" data-k="${q.p}" min="${q.min}" max="${q.max}" step="${qStep(q)}" value="${esc(pget(c, q.p))}"></div>`).join('');
    const tgs = ch ? def.tog.map((p) => `<div class="qrow tgl"><div class="lb">${esc(t('b.' + p.split('.')[1]))}</div>${tg(p, get(c, p), t('b.' + p.split('.')[1]))}</div>`).join('') : '';
    return `<section class="card${ch ? '' : ' qplay'}">${ch ? '' : `<span class="kick">${esc(t('q.play'))}</span>`}<div class="ch-head"><h2>${t(ch ? 'q.levers' : 'q.t')}</h2>${ch ? '' : infoBtn('h.quick')}</div>${ch ? '' : helpP('h.quick')}<div class="qa">${tgs}${rows}</div></section>`;
  }
  function stressHTML(c) {
    return `<section class="card"><div class="ch-head"><h2>${t('stress')}</h2>${infoBtn('h.stress')}</div>${helpP('h.stress')}
      <div class="sl"><label for="s-drop">${t('drop')}</label><b class="n" id="v-drop"></b></div>
      <div class="chips">${[0, 10, 20, 30].map((v) => `<button data-a="drop" data-v="${v}" aria-pressed="false">${v ? '−' + v + '%' : '0%'}</button>`).join('')}</div>
      <input type="range" id="s-drop" min="0" max="50" step="1" value="${+c.sens || 0}" data-k="sens">
      <div class="sl"><label for="s-r">${t('f.r')}</label><b class="n" id="v-r"></b></div>
      <input type="range" id="s-r" min="0" max="30" step="0.5" value="${c.r}" data-k="r"${isCh() ? ' disabled' : ''}></section>`;
  }
  function tilesHTML(c) {
    const k = [['k-irr', 'k.irr', 'h.k.irr'], ['k-dpb', 'k.dpb', 'h.k.dpb'], ['k-pi', 'k.pi', 'h.k.pi'], ['k-roi', 'k.roi', 'h.k.roi'], ['k-net', 'k.net', 'h.k.net'], ['k-ann', biz(c) ? 'k.bann' : 'k.ann', 'h.k.ann'], ['k-bev', 'k.bev', 'h.k.bev']];
    if (c.blocks.capex.on) k.push(['k-dep', 'k.dep', 'h.k.dep']);
    if (c.blocks.wc.on) k.push(['k-wc', 'k.wc', 'h.k.wc']);
    if (biz(c) || c.blocks.sales.on) k.push(['k-ros', 'k.ros', 'h.k.ros']);
    return `<section class="card"><h2>${t('kpis')}</h2><div style="height:8px"></div><div class="tiles">${k.map(([id, l, hk]) => `<div class="kt"><span class="hl">${t(l)}${infoBtn(hk)}</span><b class="n" id="${id}"></b></div>`).join('')}${k.map(([, , hk]) => helpP(hk)).join('')}</div></section>`;
  }
  function lockHTML(c) {
    const L = c.lock, opts = biz(c) ? ['P', 'Cu', 'I', 'V'] : ['Cp', 'I', 'V'];
    if (!opts.includes(L.solve)) L.solve = opts[0];
    const body = L.on ? `<div class="g2">
        ${fsel(c, 'lock.kpi', ['green', 'payback', 'npv', 'roi'].map((k) => [k, t('lock.' + k)]), t('lock.kpi'))}
        ${L.kpi !== 'green' ? fld(c, 'lock.target', L.kpi === 'npv' ? '$' : L.kpi === 'payback' ? 'mos' : '%', t('lock.target')) : ''}
        ${fsel(c, 'lock.solve', opts.map((k) => [k, t('sv.' + k)]), t('lock.solve'))}</div><div class="lres" id="lres"></div>` : '';
    return `<section class="card lock${L.on ? ' on' : ''}"><div class="bh"><span class="bi">${ICON.lock}</span><div class="bt"><h2>${t('lock')}</h2><p class="mut sm">${t('lock.d')}</p></div>${tg('lock.on', L.on, t('lock'))}</div>${body}</section>`;
  }
  function subSum(c) { const n = E.subsOf(c).length; return n ? ' · ' + t(n === 1 ? 'n.sub' : 'n.subs', n) : ''; }
  function summary(c, id) {
    const b = c.blocks, off = t('off2');
    const cnt = (k) => (b[k].on ? t(b[k].lines.length === 1 ? 'n.line' : 'n.lines', b[k].lines.length) : off);
    switch (id) {
      case 'proj': return `${c.cur} · ${c.H} ${t('years')} · ${t('f.r')} ${c.r}%`;
      case 'bproj': return [cityOf(c), c.cur, c.H + ' ' + t('years')].filter(Boolean).join(' · ');
      case 'core': return `${money(c.core.Ca, c, true)} → ${money(c.core.Cp, c, true)} · ${nf(E.annV(c))} ${t('u.pcsyr')} · ${t('f.LT')} ${mos(c.core.LT)}` + subSum(c);
      case 'market': return b.market.on ? `${nf(b.market.pop)} ${t('u.ppl')} · ${nf(b.market.share, 1)}% · ${nf(b.market.freq, 1)}${t('u.xmo')}` : `${nf(E.annV(c))}\u00a0${t('u.peryr')}`;
      case 'bprod': return `${t('f.P')} ${money(c.core.P, c, true)} · ${t('f.Cu')} ${money(num(c.core.Cu) + E.subCost(c).total, c, true)} · ${t('f.bLT')}: ${mos(c.core.LT)}` + subSum(c);
      case 'tax': case 'btax': return `${t(biz(c) ? 'b.btax' : 'b.tax')}: ${cnt('tax')} · ${t(biz(c) ? 'b.bfreight' : 'b.freight')}: ${cnt('freight')}`;
      case 'opq': { const L = E.opqLines(c); if (!L.length) return off; const o = opqTot(c); return `${plur(L.length, 'n.line', 'n.lines')} · ${money(o.u, c, true)}${t('u.pc')} · ${money(o.m, c)}${t('u.mo')} · ${money(o.i, c)}`; }
      case 'capex': { const dv = E.devTot(c), cx = b.capex.on || E.subTool(c) || E.opqInv(c);
        if (!cx && !dv) return off;
        return (cx ? `${money(E.capex(c), c)} · ${b.capex.Nd} ${t('years')}` : '') + (cx && dv ? ' · ' : '') + (dv ? `${t('b.dev')} ${money(dv, c)}` : ''); }
      case 'fixed': return b.fixed.on || b.prop.on ? `${E.fixLines(c).length} · ${money(E.fixedSum(c, 'p'), c)}${t('u.mo')}` : off;
      case 'wc': return [b.transit.on && !biz(c) ? `${t('b.transit')} ${b.transit.Da}→${b.transit.Dp} ${t('u.d')}` : '', b.wc.on ? t('b.wc') + ' ' + money(E.wcNeed(c), c) : ''].filter(Boolean).join(' · ') || off;
      case 'rev': return [b.margin.on ? t('b.margin') : '', b.sales.on ? t('b.sales') : ''].filter(Boolean).join(' · ') || off;
    }
    return '';
  }
  function garageInner(c) {
    return stepsOf(c).map((s, i) => `<button class="gi" data-a="edit" data-v="${i}"><span class="gn">${ICON[STEP_ICON[s]]}</span><span><b>${esc(t('st.' + s + '.t'))}</b><small>${esc(summary(c, s))}</small></span>${ICON.edit}</button>`).join('');
  }
  function missionHTML(def, st, c) {
    const init = E.evalCase(def.mk());
    const rows = [['k.npv', money(init.base.npv, c), 'm-npv'], ['k.pb', pbF(init.base.pb), 'm-pb'], ['k.be', pct(init.be, 1), 'm-be']];
    const hints = [1, 2, 3].slice(0, st.hints).map((i) => `<li>${t(def.id + '.h' + i)}</li>`).join('');
    return `<section class="mission"><span class="kick">${t('mission')}</span><h1>${t(def.id + '.t')}</h1>
      <p>${t('m.goal', `<b class="v-${init.v}">${t('v.' + init.v)}</b>`)}</p>
      <div class="bvn"><span></span><span>${t('before')}</span><span>${t('now')}</span>${rows.map(([l, v, id]) => `<span>${t(l)}</span><b class="n">${v}</b><b class="n" id="${id}"></b>`).join('')}</div>
      <p class="lockn">${ICON.lock}<span>${t('locked', c.r + '%', E.horizon(c))}</span></p>
      ${hints ? `<ol class="hints">${hints}</ol>` : ''}
      <div class="mrow"><button class="btn" data-a="hint"${st.hints >= 3 ? ' disabled' : ''}>${st.hints >= 3 ? t('hint.out') : `${t('hint')} ${st.hints + 1}/3`}</button><button class="btn ghost" data-a="chreset">${ICON.reset}<span>${t('ch.reset')}</span></button></div></section>
      <section class="win" id="win" hidden><h2>${ICON.check}<span>${t('win')}</span></h2><p>${t('win.d')}</p><ul id="diff"></ul>
      <div class="mrow"><button class="btn pri" data-a="chclone">${t('ch.clone')}</button><button class="btn" data-a="chlive">${t('ch.live')}</button></div></section>`;
  }
  function caseHTML(c) {
    const ch = isCh(), def = ch && chDef(S.chid), st = ch && chState(S.chid);
    const live = !ch && liveOn(c), N = E.horizon(c);
    const bar = ch
      ? `<button class="btn pri" data-a="report">${ICON.report}<span>${t('gen')}</span></button>`
      : `<button class="btn pri" data-a="report">${ICON.report}<span>${t('gen')}</span></button><button class="btn" data-a="${live ? 'live-exit' : 'live'}">${ICON.live}<span>${live ? t('live.exit') : t('live.enter')}</span></button><button class="btn" data-a="clone">${t('clone')}</button><button class="btn ghost" data-a="del">${t('del')}</button>`;
    return `<div class="bar2"><button class="back" data-a="${ch ? 'train' : 'home'}">${ICON.back}<span>${ch ? t('m.train') : t('menu')}</span></button><span class="ttl">${esc(caseName(c))}</span>${live ? `<span class="livepill">${t('live')}</span>` : ''}<span class="grow"></span>
      ${ch ? '' : backTalk(c) + `<button class="btn sm" data-a="edit" data-v="0">${ICON.edit}<span>${t('wz.edit')}</span></button>`}</div>
      ${c.example && !ch ? `<div class="exb"><span>${t('ex')}</span><button class="lnk" data-a="clear">${t('clear')}</button></div>` : ''}
      ${ch ? missionHTML(def, st, c) : ''}${hudHTML()}
      <div class="cols play1" id="play1"><div class="c1">${chartHTML(c, live, N)}${live ? feedCard() : ''}</div><div class="c2">${quickHTML(c)}</div></div>
      <button class="bfcta" data-a="brief">${brandEmblem(30)}<span><b>${t('bf.btn')}</b><small>${t('bf.cta.d')}</small></span>${ICON.play}</button>${ch ? '' : gapsHTML(c)}${ch ? '' : volWarnHTML(c)}
      ${ch ? '' : revHTML(c, true)}<div class="cols"><div class="c1">${tilesHTML(c)}${ch ? '' : robustHTML(c)}${ch ? '' : cmpHTML(c) + findsHTML(c)}</div>
      <div class="c2">${ch ? '' : opinionsHTML(c)}${stressHTML(c)}${ch ? '' : lockHTML(c)}${ch ? '' : `<section class="card"><div class="ch-head"><h2>${t('gar.t')}</h2></div><p class="mut sm" style="margin:0 0 10px">${t('gar.d')}</p><div class="gar" id="gar">${garageInner(c)}</div></section>`}</div></div>
      <nav class="bbar">${bar}</nav>`;
  }

  function render(keep) {
    document.body.dataset.skin = S.skin;
    document.documentElement.lang = S.lang === 'pt' ? 'pt-BR' : 'en';
    $('#skinb').innerHTML = ICON.skin + `<span>${t('skin.' + S.skin)}</span>`;
    paintUser();
    $('#skinb').setAttribute('aria-label', t('skin'));
    $('#langb').textContent = S.lang === 'pt' ? 'PT' : 'EN';
    { const ib = $('#ideasb'), nI = S.fcr && Array.isArray(S.fcr.list) ? S.fcr.list.length : 0; if (ib) { ib.innerHTML = ICON.margin + `<span>${esc(t('fcr.ideas'))}</span>${nI ? `<b class="hbn">${nI}</b>` : ''}`; ib.setAttribute('aria-label', t('fcr.ideas.n', nI)); ib.hidden = !FC; } }
    ro.disconnect();
    const ae = document.activeElement, focusK = keep && ae && ae.dataset && ae.dataset.k, focusF = keep && ae && ae.dataset && ae.dataset.fk, focusI = keep && ae && ae.dataset && (ae.dataset.ek ? ['ek', ae.dataset.ek] : ae.dataset.kk && ae.dataset.kk !== 'st' ? ['kk', ae.dataset.kk] : ae.dataset.ik ? ['ik', ae.dataset.ik] : null);
    let h;
    if (opMode && !OP_VIEWS.includes(S.view)) S.view = 'fcrh';
    if (RESP_VIEWS.includes(S.view) && !resp()) S.view = 'home';
    const gated = IDX && isGated() && S.view !== 'fcrv';
    document.body.dataset.mode = opMode ? 'op' : gated ? 'gate' : 'full';
    { const ub = $('#userb'), ib = $('#ideasb'); if (ub) ub.hidden = opMode || gated; if (ib && (opMode || gated)) ib.hidden = true; }
    if (gated) h = ui.gate === 'resp' ? respHTML() : gateHTML();
    else if (ui.gate === 'resp' && opMode) h = respHTML();
    else if (S.view === 'home') h = homeHTML();
    else if (S.view === 'fcrh') h = fcrhHTML();
    else if (S.view === 'eng') h = engHTML();
    else if (S.view === 'trail') h = trailHTML();
    else if (S.view === 'track') h = trackHTML();
    else if (S.view === 'pnl') h = pnlHTML();
    else if (S.view === 'ideacfg') h = cfgHTML();
    else if (S.view === 'kanban') h = kanbanHTML();
    else if (S.view === 'stats') h = statsHTML();
    else if (S.view === 'new') h = newHTML();
    else if (S.view === 'cases') h = casesHTML();
    else if (S.view === 'learn' || S.view === 'train') { S.view = 'learn'; h = learnHTML(); }
    else if (S.view === 'fcr') h = fcrHTML();
    else if (S.view === 'fcrl') h = fcrListHTML();
    else if (S.view === 'fcrv') h = fcrvHTML();
    else {
      const c = curCase();
      if (!c) { S.view = 'home'; return render(); }
      if (S.view === 'intro' && !(ui.intro && ui.intro.cid === c.id)) S.view = c.done ? 'case' : isBoard(c) ? 'agent' : 'setup';
      h = S.view === 'intro' ? introHTML(c) : S.view === 'pmc' ? pgHTML(c) : S.view === 'setup' ? setupHTML(c) : S.view === 'agent' ? agentHTML(c) : caseHTML(c);
      if (S.view === 'setup' || S.view === 'case') h += fabHTML(c);
    }
    app.className = 'v-' + (gated ? 'gate' : S.view);
    app.innerHTML = h;
    if (S.view === 'case' || S.view === 'chal' || S.view === 'setup') {
      if (!keep) { prev = {}; lastEval = null; }
      update(!!keep);
      const ch = $('#chart');
      if (ch) ro.observe(ch);
      if (S.view === 'setup') { renderAdv(); paintXR(); watchNav(); }
    }
    if (S.view === 'agent') sizeComposer();
    if (S.view === 'fcr' && !gated) paintFcr();
    if (focusF) { const el = $(`[data-fk="${focusF}"]`); if (el && el.focus) el.focus(); }
    if (focusK) { const el = $(`[data-k="${focusK}"]`); if (el && el.focus) el.focus(); }
    if (focusI) { const el = $(`[data-${focusI[0]}="${focusI[1]}"]`); if (el && el.focus) { el.focus(); if (el.setSelectionRange && /^(text|search|)$/.test(el.type || '') && el.value) { try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* number fields */ } } } }
    if (S.view === 'eng') engFocus();
    save();
  }

  /* ---------- live update ---------- */
  function flash(el, cls) {
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.remove('pg', 'pr', 'glow', 'flip', 'snap');
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 1000);
  }
  const txt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  function update(p) {
    const c = curCase();
    if (!c) return;
    const old = lastEval, e = evalNow(c);
    lastEval = e;
    const drop = (+c.sens || 0) / 100;
    if (S.view === 'setup') {
      refreshCalcs(c, e);
      const pv = $('#pv');
      paintSides(c, e);
      if (pv) pv.innerHTML = `<span>${t('pv')}</span><span class="pill badge v-${e.v}" style="background:color-mix(in srgb,currentColor 16%,transparent)">${t('v.' + e.v)}</span><span>${t('k.npv')} <b class="n">${esc(money(e.base.npv, c))}</b></span><span>${t('k.pb')} <b class="n">${esc(pbF(e.base.pb))}</b></span>`;
      return;
    }
    const badge = $('#h-badge');
    if (badge) {
      badge.className = 'badge v-' + e.v;
      badge.innerHTML = `<i></i><b>${t('v.' + e.v)}</b><span>${vSub(e)}</span>`;
      if (old && old.v !== e.v) flash(badge, 'flip');
    }
    txt('h-npv', money(e.at.npv, c)); txt('h-npvs', drop ? t('k.at', pct(drop)) : t('k.today'));
    txt('h-pb', pbF(e.at.pb)); txt('h-pbs', e.at.pb != null ? t('mo.m', e.at.pb) : '');
    txt('h-be', e.v === 'none' ? '—' : pct(e.be, 1)); txt('h-bes', e.base.npv < 0 && !e.be ? t('k.bes0') : t('k.bes', nf(e.beV)));
    txt('k-roi', e.roi == null ? t('noinv') : pct(e.roi)); txt('k-net', money(e.base.net, c)); txt('k-ann', money(e.ann, c));
    txt('k-bev', e.base.npv < 0 && !e.be ? '—' : nf(e.beV) + '\u00a0' + t('u.peryr')); txt('k-ros', e.ros == null ? '—' : pct(e.ros));
    txt('k-dep', money(e.dep, c) + ' ' + t('u.peryr2')); txt('k-wc', money(e.wc, c));
    if (e.base && Array.isArray(e.base.f)) {
      const irr = E.irrAnnual(e.base.f), dpb = E.discountedPaybackMonth(e.base.f, c.r, e.Dv > 0), pi = E.profitabilityIndex(e.base.npv, e.It);
      txt('k-irr', irr == null ? t('na') : pct(irr, 1)); txt('k-dpb', pbF(dpb)); txt('k-pi', pi == null ? t('noinv') : nf(pi, 2));
    }
    paintRobust(c);
    txt('v-drop', drop ? '−' + Math.round(drop * 100) + '%' : '0%'); txt('v-r', c.r + '%');
    $$('[data-a="drop"]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === Math.round(drop * 100))));
    qlist(c).forEach((q) => txt(fid('qv.' + q.p), qFmt(c, q.p, num(pget(c, q.p)))));
    const P = [['h-npv', e.at.npv, 1], ['h-pb', e.at.pb == null ? 9999 : e.at.pb, -1], ['h-be', e.be, 1], ['k-roi', e.roi || 0, 1], ['k-net', e.base.net, 1], ['k-ann', e.ann, 1], ['k-bev', e.beV, -1]];
    for (const [id, val, dir] of P) {
      if (p && prev[id] != null && Math.abs(val - prev[id]) > 1e-6) flash(document.getElementById(id), (val - prev[id]) * dir > 0 ? 'pg' : 'pr');
      prev[id] = val;
    }
    if (p && pulseSrc && old) flash(pulseSrc, e.base.npv >= old.base.npv ? 'pg' : 'pr');
    pulseSrc = null;
    const rd = $('#read');
    if (rd) rd.innerHTML = reading(c, e);
    const cft = $('#cft');
    if (cft && ui.tab === 'table') cft.innerHTML = cashTable(c, e);
    const gar = $('#gar');
    if (gar && !gar.contains(document.activeElement)) gar.innerHTML = garageInner(c);
    if (c.lock && c.lock.on && $('#lres')) lockResult(c);
    if (isCh()) missionUpdate(c, e);
    if (e.s) liveUpdate(c, e);
    updateSim();
    if (e.s) save();
  }
  /* V6: how sure the decision is. Monte Carlo of the NPV (1,000 draws, fixed seed) and the share of the money with a known origin. */
  const mcMemo = { k: '', v: null };
  let robT = 0;
  function mcOf(c) {
    const k = JSON.stringify([c.core, c.blocks, c.r, c.H, c.src || null, c.tpl]);
    if (mcMemo.k !== k) { mcMemo.k = k; mcMemo.v = E.monteCarloNPV(c, { n: 1000, seed: 20261222 }); }
    return mcMemo.v;
  }
  function robustHTML(c) {
    return `<section class="card rob" id="rob"><div class="ch-head"><h2>${esc(t('rb.t'))}</h2>${infoBtn('h.rb')}</div>${helpP('h.rb')}<div class="tiles">
      <div class="kt"><span class="hl">${esc(t('rb.prob'))}</span><b class="n" id="rb-prob"></b></div><div class="kt"><span class="hl">${esc(t('rb.p50'))}</span><b class="n" id="rb-p50"></b></div>
      <div class="kt"><span class="hl">${esc(t('rb.p1090'))}</span><b class="n" id="rb-p1090"></b></div><div class="kt"><span class="hl">${esc(t('rb.cls'))}</span><b class="n" id="rb-cls"></b></div></div><p class="sm mut" id="rb-note"></p></section>`;
  }
  function paintRobust(c) {
    if (!document.getElementById('rob')) return;
    clearTimeout(robT);
    robT = setTimeout(() => {
      const m = mcOf(c), q = E.estimateQualitySummary(c);
      txt('rb-prob', nf(m.probPositivePct) + '%'); txt('rb-p50', money(m.p50, c)); txt('rb-p1090', `${money(m.p10, c)} … ${money(m.p90, c)}`);
      txt('rb-cls', t('q.' + q.cls)); txt('rb-note', t('rb.note', pct(q.share.none || 0), pct((q.share.quote || 0) + (q.share.hist || 0))));
    }, 120);
  }
  function lockResult(c) {
    const r = E.solve(c, c.lock), lab = t('sv.' + c.lock.solve);
    let h;
    if (r.met) h = `<p class="ok">${ICON.check}<span>${t('lock.met')}</span></p>`;
    else if (r.value == null) h = `<p class="no">${t('lock.no', lab.toLowerCase())}</p>`;
    else {
      const op = E.SOLVE[c.lock.solve].dir > 0 ? '≥' : '≤';
      const val = c.lock.solve === 'V' ? nf(r.value) + '\u00a0' + t('u.peryr') : money(r.value, c, true);
      h = `<div class="need"><span>${esc(lab)} ${op}</span><b class="n">${esc(val)}</b><button class="btn gold" data-a="apply" data-v="${r.value}">${t('apply')}</button></div>`;
    }
    $('#lres').innerHTML = h;
  }
  function missionUpdate(c, e) {
    txt('m-npv', money(e.base.npv, c)); txt('m-pb', pbF(e.base.pb)); txt('m-be', pct(e.be, 1));
    const st = chState(S.chid), def = chDef(S.chid), win = $('#win');
    if (!win) return;
    const green = e.v === 'green';
    if (green && !st.solved) { st.solved = true; save(); }
    if (green && win.hidden) flash(win, 'glow');
    win.hidden = !green;
    if (green) {
      const init = def.mk();
      $('#diff').innerHTML = Object.keys(def.lev).concat(def.tog).map((p) => {
        const a = get(init, p), b = get(c, p);
        if (typeof a === 'boolean') return a === b ? '' : `<li>${esc(pathLabel(c, p))}: ${b ? t('on') : t('off')}</li>`;
        const d = (+b || 0) - (+a || 0);
        if (Math.abs(d) < 1e-9) return '';
        const unit = p === 'core.LT' ? ' ' + t('u.mos') : /\.V$|Vx$/.test(p) ? ' ' + t('u.pcs') : '';
        const v = (isMoneyPath(p) ? money(Math.abs(d), c, Math.abs(d) < 1000) : nf(Math.abs(d), 2)) + unit;
        return `<li>${esc(pathLabel(c, p))} <b class="n">${d > 0 ? '+' : '−'}${esc(v)}</b></li>`;
      }).join('');
    }
  }
  function fmtLeft(ms) {
    const s = Math.ceil(ms / 1000);
    if (s < 3600) return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (s < 86400) return Math.floor(s / 3600) + 'h ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm';
    return Math.floor(s / 86400) + 'd ' + Math.floor((s % 86400) / 3600) + 'h';
  }
  function liveUpdate(c, e) {
    const s = e.s, pp = $('#lpp');
    if (pp) pp.innerHTML = s.paused ? ICON.play + `<span>${t('run')}</span>` : ICON.pause + `<span>${t('pause')}</span>`;
    const el = $('#feed');
    if (!el) return;
    const key = [e.cur, s.evs.length, editAct, JSON.stringify(s.act), S.lang, s.cad].join('|');
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    const cur = e.cur, L = E.lt(c), items = [[0, t('fe.capex', money(s.f0, c)), 'cx']];
    if (cur > L) items.push([L + 1, t(biz(c) ? 'fe.bsop' : 'fe.sop'), 'sop']);
    s.evs.forEach((v) => items.push([v.m, t('ev.' + v.k + (biz(c) && has('ev.' + v.k + '.b') ? '.b' : '')), 'ev']));
    const pb = E.stats(E.liveSeries(c, s, cur, 0), c.r, E.devTot(c) > 0).pb;
    if (pb != null && pb <= cur) items.push([pb, t('fe.pb'), 'pb']);
    for (const m in s.act) if (+m <= cur) items.push([+m, t('fe.act', nf(s.act[m].V), money(s.act[m].Cp, c, true)), 'act']);
    items.sort((a, b) => b[0] - a[0]);
    let h = '';
    if (s.cad === 'real') {
      const ck = biz(c) ? 'Cu' : 'Cp';
      for (let m = cur; m > L && m >= 1 && m > cur - 24; m--) {
        const a = s.act[m];
        h += editAct === m
          ? `<li class="fi edit"><b class="n">${t('mo.m', m)}</b><div class="g2"><label class="fld"><span>${t('actV')}</span><div class="in"><input id="act-V" type="number" inputmode="decimal" value="${a ? a.V : Math.round(E.annV(c) / 12)}"><i>${t('u.pcs')}</i></div></label>
             <label class="fld"><span>${t(biz(c) ? 'actCu' : 'actCp')}</span><div class="in"><i>${esc(sym(c.cur))}</i><input id="act-Cp" type="number" inputmode="decimal" step="any" value="${a ? a.Cp : c.core[ck]}"></div></label></div>
             <button class="btn pri" data-a="saveact" data-v="${m}">${t('save')}</button></li>`
          : `<li class="fi mon"><b class="n">${t('mo.m', m)}</b><span class="n">${money(s.real[m] || 0, c)}</span><button class="btn sm" data-a="logact" data-v="${m}">${t('log')}</button></li>`;
      }
    }
    h += items.map(([m, x, k]) => `<li class="fi ${k}"><b class="n">${t('mo.m', m)}</b><span>${esc(x)}</span></li>`).join('');
    el.innerHTML = h;
  }
  function updateSim() {
    const c = curCase(), e = lastEval;
    if (!c || !e || S.view === 'setup') return;
    let m;
    if (e.s) {
      m = e.cur;
      const nx = E.msToNext(e.s, Date.now());
      let line = '';
      if (m >= e.N) line = `${t('end')}: ${t('v.' + e.v).toLowerCase()}. ${vSub(e)}.`;
      else if (e.s.cad !== 'manual') line = e.s.paused ? t('paused') : t('next', fmtLeft(nx));
      txt('sumline', line);
      txt('c-npv', money(e.base.npv, c));
    } else {
      m = simMonth(e);
      txt('sumline', sim.m == null ? t('sim.hint') : m >= e.N ? `${t('end')}: ${t('v.' + e.v).toLowerCase()}. ${vSub(e)}.` : '');
      txt('c-npv', money(E.npvTo(e.at.f, c.r, m), c));
      const pp = $('#pp');
      if (pp) pp.innerHTML = sim.playing ? ICON.pause + `<span>${t('pause')}</span>` : ICON.play + `<span>${t('run')}</span>`;
      $$('[data-a="speed"]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === sim.speed)));
    }
    txt('c-m', `${m} / ${e.N}`);
    txt('c-cash', money(e.at.cum[m], c));
    const sc = $('#scrub');
    if (sc && document.activeElement !== sc) sc.value = m;
    if (ui.tab === 'chart') drawChart();
  }
  function step(ts) {
    if (!sim.playing) return;
    const c = curCase(), e = lastEval;
    if (!c || !e || e.s) { sim.playing = false; return; }
    const before = sim.m;
    sim.m = Math.min(e.N, sim.m + ((ts - sim.t) / 1000) * (sim.speed === 3 ? 12 : 4));
    sim.t = ts;
    const pb = e.at.pb;
    if (pb != null && before < pb && sim.m >= pb) flash($('#h-pbw'), 'glow');
    if (sim.m >= e.N) { sim.playing = false; flash($('#h-badge'), 'flip'); }
    updateSim();
    if (sim.playing) raf = requestAnimationFrame(step);
  }
  function resetSim() { sim.m = null; sim.playing = false; cancelAnimationFrame(raf); }

  /* ---------- AI advisor ---------- */
  function advFieldDesc(c, f) {
    const map = {
      'market.pop': [t('f.market.pop'), t('u.ppl') + ' (people one location really serves: its neighbourhood or catchment, usually thousands or tens of thousands for a shop or restaurant; never the whole city population)'],
      'market.share': [t('f.market.share'), '% (of those people who become customers)'], 'market.freq': [t('f.market.freq'), t('u.xmo') + ' (purchases per customer per month)'],
      'core.P': [t('f.P'), c.cur + ' ' + t('u.pc')], 'core.Cu': [t('f.Cu'), c.cur + ' ' + t('u.pc')], 'core.Ca': [coreLabel(c, 'Ca'), c.cur + ' ' + t('u.pc')], 'core.Cp': [coreLabel(c, 'Cp'), c.cur + ' ' + t('u.pc')],
      'tax.add': [t(biz(c) ? 'b.btax' : 'b.tax'), '% (label = name)'], 'freight.add': [t(biz(c) ? 'b.bfreight' : 'b.freight'), '% (label = name)'],
      'capex.add': [t(biz(c) ? 'b.bcapex' : 'b.capex'), c.cur + ' (label = item)'], 'fixed.add': [t(biz(c) ? 'b.bfixed' : 'b.fixed'), c.cur + ' / month (label = name)'],
      'wc.Sp': [t('f.wc.bSp'), t('u.d')], 'wc.Pp': [t('f.wc.bPp'), t('u.d')], 'wc.Rc': [t('f.wc.Rc'), t('u.d')], 'transit.Da': [t('f.transit.Da'), t('u.d')]
    };
    map['dev.add'] = [t(biz(c) ? 'b.bdev' : 'b.dev') + ', ' + t('dk.val'), c.cur + ' (label = name)'];
    for (const k of E.OPQ) for (const kd of ['unit', 'mo', 'inv']) map[k + '.' + kd] = [t('b.' + k) + ', ' + t('opk.' + kd), (kd === 'unit' ? c.cur + ' ' + t('u.pc') : kd === 'mo' ? c.cur + ' / month' : c.cur) + ' (label = name)'];
    return map[f];
  }
  /* Access code for the Netlify site (FBC_ACCESS_CODE). Asked once and kept in this browser. */
  const CODE_KEY = 'fbc.code';
  function getCode() { try { return localStorage.getItem(CODE_KEY) || ''; } catch (e) { return ''; } }
  function setCode(v) { try { if (v) localStorage.setItem(CODE_KEY, v); else localStorage.removeItem(CODE_KEY); } catch (e) { /* storage off */ } }
  /* true when the AI can be called now; asks for the code first when the site needs one. */
  function ensureCode() {
    if (!agent || !agent.needsCode || getCode() || paidPlan()) return true;
    let v = null;
    try { v = window.prompt(t('code.ask')); } catch (e) { v = null; }
    v = String(v || '').trim().slice(0, 100);
    if (v) setCode(v);
    return !!v;
  }
  function advFields(c, id) { return (ADV[id] || []).filter((f) => (biz(c) ? f !== 'transit.Da' : !/^wc\.Rc$/.test(f))); }
  /* The Project Manager (the Business Consultant for a new business) sits in each step like a director in the board room:
     one question in a chat bubble, ready answers inside it, the user's answer on the right. It looks up market references on request. */
  /* A tap on Perguntar can close the phone keyboard and move the page under the finger, so the same tap
     lands on Próximo. Asking the Advisor never changes the step: a step change right after it is ignored. */
  const finePtr = () => { try { return matchMedia('(hover: hover) and (pointer: fine)').matches; } catch (e) { return true; } };
  function advTouch() { ui.advT = Date.now(); }
  function advGuard() { return !!ui.advT && Date.now() - ui.advT < 900; }
  function renderAdv() {
    const box = $('#advbox'), c = curCase();
    if (!box || !c) return;
    const id = stepsOf(c)[S.step || 0], fields = advFields(c, id), role = advRole(c);
    if (!agent || !fields.length || !persRoles(c).includes(role)) { box.innerHTML = ''; box._qs = []; return; }
    const a = ui.adv && ui.adv.step === id ? ui.adv : null;
    const ctx = { b: caseName(c), city: cityOf(c) || t('adv.anywhere') };
    const qs = [1, 2].map((n) => 'aq.' + id + '.' + n).filter(has).map((k) => t(k, ctx.b, ctx.city));
    const bub = (inner, extra) => contact(role, `<div class="bub ai brd r-${role}" data-role="${role}"><small class="who">${esc(seatName(role))}</small>${inner}${extra || ''}</div>`);
    const me = (x) => `<div class="bub me"><p>${esc(x)}</p></div>`;
    const chips = (list, act, used) => `<div class="bopts"><div class="wa-quick">${list.map((x, i) => `<button class="chip" data-a="${act}" data-v="${i}"${used && used[i] ? ' disabled' : ''}>${x}</button>`).join('')}</div></div>`;
    const idle = !a || (a.err && !a.busy);
    let h = bub(`<p>${esc(t('adv.q'))}</p>`, idle && qs.length ? chips(qs.map(esc), 'advq') : '');
    if (a && a.q0) h += me(a.q0);
    for (const x of (a && a.thread) || []) h += bub(`<p>${esc(x.q)}</p>`) + me(x.a);
    if (a && a.busy) h += contact(role, `<div class="bub ai wa-typing" aria-label="${esc(t('adv.busy'))}"><span></span><span></span><span></span><small>${esc(t('adv.busy'))}</small></div>`);
    else if (a && a.need) h += bub(`<p>${esc(a.need.question)}</p>`, a.need.options.length ? chips(a.need.options.map(esc), 'advans') : '');
    else if (a && a.err) h += bub(`<p>${esc(a.err)}</p>`);
    else if (a && a.res) {
      const r = a.res;
      const sug = r.suggestions.map((sg) => { const d = advFieldDesc(c, sg.field); return (sg.used ? ICON.check : ICON.plus) + `<span>${esc(`${sg.label || (d && d[0])}: ${nf(sg.value, 2)} ${d ? d[1].replace(/\s*\(.*\)/, '') : ''}`.trim())}</span>`; });
      const src = r.sources.length ? `<div class="wa-src">${r.sources.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title || x.url)}</a>`).join('')}</div>` : '';
      h += bub(`<p>${esc(r.answer)}</p>${r.auto ? `<p class="sm advauto">${ICON.check}<span>${esc(t('adv.auto'))}</span></p>` : ''}`, (sug.length ? chips(sug, 'advuse', r.suggestions.map((x) => x.used)) : '') + src + `<div class="bubact">${sayBtn('adv')}</div>`);
    }
    const ph = t(a && a.need ? 'adv.ph2' : 'adv.ph');
    box.innerHTML = `<section class="adv advchat"><div class="wa-list">${h}</div>
      <div class="ask"><div class="in"><input type="text" id="adv-q" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(ui.advq || '')}"></div>${micBtn('adv-q', a && a.busy)}<button class="btn" data-a="advask"${a && a.busy ? ' disabled' : ''}>${t(a && a.need ? 'adv.reply' : 'adv.ask')}</button></div>${micNote('adv-q')}</section>`;
    box._qs = qs;
  }
  function advCtx(c) {
    const b = c.blocks, o = { type: c.tpl, cur: c.cur };
    if (biz(c)) Object.assign(o, { price: c.core.P, unitCost: c.core.Cu }); else Object.assign(o, { [coreLabel(c, 'Ca')]: c.core.Ca, [coreLabel(c, 'Cp')]: c.core.Cp });
    if (c.core.V) o.volume = `${c.core.V} per ${c.core.per}`;
    for (const k of ['tax', 'freight']) if (b[k].on && b[k].lines.length) o[k] = b[k].lines.map((l) => `${l.name} ${l.val}${l.kind === 'pct' ? '%' : ' per unit'}`);
    if (E.subsOf(c).length) o.subcomponents = E.subsOf(c).map((x) => x.name).filter(Boolean);
    for (const k of E.OPQ) if (b[k] && b[k].on && b[k].lines.length) o[k] = b[k].lines.map((l) => `${l.name} ${l.val} ${l.kind === 'unit' ? 'per unit' : l.kind === 'mo' ? 'per month' : 'one-off'}`);
    if (b.dev && b.dev.on && b.dev.lines.length) o.dev = b.dev.lines.map((l) => `${l.name} ${l.kind === 'hrs' ? l.h + ' h x ' + l.val : l.val} ${l.ph === 'test' ? 'test' : 'development'}`);
    return JSON.stringify(o).slice(0, 1200);
  }
  /* q: a new question; ans: the user's answer to the Advisor's own question about a missing detail. */
  async function askAdv(q, ans) {
    const c = curCase();
    if (!c || !agent) return;
    const id = stepsOf(c)[S.step || 0], fields = advFields(c, id);
    const prev = ui.adv && ui.adv.step === id && ui.adv.need ? ui.adv : null;
    let q0, thread;
    if (ans != null && prev) { q0 = prev.q0; thread = prev.thread.concat([{ q: prev.need.question, a: String(ans).slice(0, 300) }]); }
    else { if (!q) return; q0 = q; thread = []; }
    q = q0;
    const canAsk = thread.length < 2;
    ui.adv = { step: id, busy: true, q0, thread };
    ui.advq = '';
    renderAdv();
    const desc = fields.map((f) => { const d = advFieldDesc(c, f); return `- "${f}": ${d[0]} (${d[1]})`; }).join('\n');
    const prompt = `You are the market advisor inside Fast Business Case, an app for simple business cases. Reply in ${S.lang === 'pt' ? 'Brazilian Portuguese' : 'English'}.
Context: business or project: "${caseName(c)}". Location: "${cityOf(c) || 'not given'}". Currency: ${c.cur}. Current step: ${t('st.' + id + '.t')}.
If the business is an app, website or online service, do not assume a physical store, rent or street location unless the user says so; give ranges that fit a digital service.
Case data already in the app: ${advCtx(c)}
Question from the user: "${q}"
${thread.length ? `Details the user already gave you when you asked:\n${thread.map((x) => `- You asked: "${x.q}" The user answered: "${x.a}"`).join('\n')}\n` : ''}Be sharp, like a senior specialist, not a generic chatbot. ${canAsk ? `First check whether a precise answer depends on a detail you do not have, neither in the case data, the question nor the details above. Examples: import duties and taxes depend on the product (what it is, its material, ideally its HS/NCM code), the country of origin, the destination country and the transport mode; freight depends on origin, destination, mode and size or weight of the shipment; rent and salaries depend on the city and the area; a tooling cost depends on the process (injection, stamping, machining) and the part size. If such a detail is missing, do NOT answer yet: return {"need": {"question": one short question about the single most important missing detail, "options": up to 4 short likely answers, max 40 characters each}} and nothing else.` : 'Do not ask anything else now: answer with what you have and say which assumption you made.'}
When you answer: at most 3 short sentences, specific to those details (name the actual rates, ranges or values that apply, e.g. the duty rate for that product from that origin), no generic lists of possibilities, and say they are estimates to check. Then suggest values the user may copy into the app, using only these fields:
${desc}
For an answer return only JSON of this shape: {"answer": string, "suggestions": [{"field": one of the field keys above, "value": number, "label": short name}], "sources": [{"title": string, "url": string}]}. Use at most 5 suggestions. Numbers only in "value", no units.`;
    if (!ensureCode()) { ui.adv = { step: id, q0, thread, err: t('ag.e.need_code') }; renderAdv(); return; }
    void prompt; // the same prompt is built in agentPrompts.buildAdvisorPrompt, shared with the Netlify function
    try {
      const v = await agent.advisor({ role: advRole(c), lang: S.lang, name: caseName(c), city: cityOf(c) || '', cur: c.cur, step: t('st.' + id + '.t'), ctx: advCtx(c), q, thread,
        fields: fields.map((f) => { const d = advFieldDesc(c, f); return { key: f, desc: d[0], unit: d[1] }; }), research: agent.mode === 'netlify' || advWeb });
      const nd = v && v.need && typeof v.need === 'object' ? v.need : null;
      if (canAsk && nd && typeof nd.question === 'string' && nd.question.trim() && !(v.answer && String(v.answer).trim())) {
        const opts = (Array.isArray(nd.options) ? nd.options : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 4).map((x) => x.trim().slice(0, 40));
        ui.adv = { step: id, q0, thread, need: { question: nd.question.trim().slice(0, 260), options: opts } };
        if (S.view === 'setup' && stepsOf(c)[S.step || 0] === id) renderAdv();
        return;
      }
      const r = { answer: String((v && v.answer) || '').slice(0, 600), suggestions: [], sources: [] };
      for (const s of (v && Array.isArray(v.suggestions) ? v.suggestions : []).slice(0, 5)) {
        if (s && fields.includes(s.field) && isFinite(+s.value) && +s.value >= 0) r.suggestions.push({ field: s.field, value: +s.value, label: String(s.label || '').slice(0, 50), stated: s.stated === true });
      }
      for (const s of (v && Array.isArray(v.sources) ? v.sources : []).slice(0, 4)) {
        if (s && typeof s.url === 'string' && /^https:\/\//i.test(s.url)) r.sources.push({ url: s.url, title: String(s.title || '').slice(0, 90) });
      }
      ui.adv = { step: id, res: r, q0, thread };
      /* V7.4.1: a number the user said goes straight into its box; the AI marks it as theirs. */
      const own = r.suggestions.filter((x) => x.stated);
      if (own.length && curCase() === c && S.view === 'setup' && stepsOf(c)[S.step || 0] === id) {
        for (const x of own) { advApply(c, x); x.used = true; }
        r.auto = own.length; c.example = false; render(true); return;
      }
    } catch (err) {
      const code = err && err.code;
      if (code === 'not_granted') { smp = null; if (agent && agent.mode === 'artifact') agent = null; }
      if (code === 'need_code') setCode('');
      ui.adv = { step: id, q0, thread, err: code === 'rate_limited' ? t('adv.rate') : code === 'not_granted' ? t('adv.denied') : code === 'need_code' ? t('ag.e.need_code') : t('adv.err') };
    }
    if (S.view === 'setup' && stepsOf(c)[S.step || 0] === id) renderAdv();
  }
  function advUse(i) {
    const c = curCase(), r = ui.adv && ui.adv.res, s = r && r.suggestions[i];
    if (!c || !s || s.used) return;
    advApply(c, s);
    s.used = true; c.example = false;
    render(true);
  }
  function advApply(c, s) {
    const b = c.blocks, v = s.value, nm = s.label || '';
    const same = (arr) => (nm ? arr.find((x) => String(x.name || '').trim().toLowerCase() === nm.trim().toLowerCase()) : null);
    switch (s.field) {
      case 'market.pop': case 'market.share': case 'market.freq': b.market.on = true; b.market[s.field.split('.')[1]] = v; break;
      case 'core.P': case 'core.Cu': case 'core.Ca': case 'core.Cp': c.core[s.field.split('.')[1]] = v; break;
      case 'tax.add': case 'freight.add': { const k = s.field.split('.')[0], ex = same(b[k].lines); b[k].on = true; if (ex) { ex.kind = 'pct'; ex.val = v; } else b[k].lines.push(cost(nm || t('b.' + k), 'pct', v, 'a')); break; }
      case 'capex.add': { b.capex.on = true; if (!b.capex.items.length && b.capex.I) b.capex.items.push(item(t('b.capex'), b.capex.I)); const ex = same(b.capex.items); if (ex) ex.val = v; else b.capex.items.push(item(nm || t('b.capex'), v)); break; }
      case 'dev.add': { fillBlocks(c); b.dev.on = true; markAns(c, 'dev'); const ex = same(b.dev.lines); if (ex) { ex.kind = 'val'; ex.val = v; } else b.dev.lines.push({ id: uid(), name: nm || t('b.dev'), kind: 'val', ph: 'dev', h: 0, val: v }); break; }
      case 'fixed.add': { b.fixed.on = true; const ex = same(b.fixed.lines); if (ex) ex.p = v; else b.fixed.lines.push(fixl(nm || t('b.fixed'), 0, v)); break; }
      case 'wc.Sp': case 'wc.Pp': case 'wc.Rc': b.wc.on = true; b.wc[s.field.split('.')[1]] = v; break;
      case 'transit.Da': b.transit.on = true; b.transit.Da = v; break;
      default: {
        const [k, kd] = s.field.split('.');
        if (!isOpq(k) || !['unit', 'mo', 'inv'].includes(kd)) break;
        fillBlocks(c); const L = b[k].lines, ex = same(L); b[k].on = true; markAns(c, k);
        if (ex) { ex.kind = kd; ex.val = v; } else L.push(cost(nm || t('b.' + k), kd, v, 'p'));
      }
    }
  }

  /* ---------- brand ---------- */
  let embN = 0;
  function brandEmblem(size, o) {
    o = o || {};
    const id = 'emb' + ++embN, mono = !!o.mono;
    const st = mono ? 'stroke:currentColor' : `stroke:url(#${id}g)`;
    return `<svg class="emblem" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--brand-accent)"/><stop offset="1" style="stop-color:var(--brand-coral)"/></linearGradient></defs>` +
      `<path d="M24 3.5 41.8 13.8v20.4L24 44.5 6.2 34.2V13.8Z" style="fill:${mono ? 'none' : 'var(--brand-surface)'};${st};stroke-width:3;stroke-linejoin:round"/>` +
      `<path d="M24 10.5 35.7 17.3v13.4L24 37.5 12.3 30.7V17.3Z" style="fill:none;stroke:${mono ? 'currentColor' : 'var(--brand-primary)'};stroke-width:1.6;opacity:.75"/>` +
      `<path d="M15.5 29.5 21.5 23.5l4 3.6 7.5-8.1" style="fill:none;${st};stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round"/>` +
      `<path d="M28 19h5v5" style="fill:none;${st};stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round"/></svg>`;
  }

  /* ---------- small text helpers ---------- */
  const plur = (n, one, many) => t(+n === 1 ? one : many, n);
  const mos = (n) => plur(Math.round(+n || 0), 'n.mo1', 'n.mos');
  function pbLong(pb) {
    if (pb == null) return t('pb.none');
    const y = Math.floor(pb / 12), m = pb % 12;
    const ys = y ? plur(y, 'n.yr1', 'n.yrs') : '', ms = m ? mos(m) : '';
    return ys && ms ? t('n.and', ys, ms) : ys || ms || mos(0);
  }

  /* ---------- AI interviewer agent ---------- */
  let agent = null, agentChecked = false, tts = null, briefState = null;
  const TPLS = ['biz', 'mob', 'imp', 'roi'];
  const AG_MAX = (self.FBCAgent && self.FBCAgent.LIMITS && self.FBCAgent.LIMITS.story) || 15000;
  const agentOf = (c) => (c.agent = c.agent || { tplLock: false, missing: [], questions: [], devil: [], assumptions: [], done: false });

  function compactCase(c) {
    const b = c.blocks, o = { tpl: c.tpl, name: c.name, city: c.city, cur: c.cur, H: c.H, r: c.r, sens: c.sens || 0, core: {} };
    if (!biz(c)) { o.subcomponentsUse = { current: E.useSubs(c, 'a') ? 'sum of subcomponents' : 'final part price', proposed: E.useSubs(c, 'p') ? 'sum of subcomponents' : 'final part price' }; o.parts = { current: { name: c.nmA || '', currency: c.curA || c.cur }, proposed: { name: c.nmP || '', currency: c.cur } }; if (c.curA && c.curA !== c.cur) o.parts.current.exchangeRateToCaseCurrency = c.core.fxA; }
    for (const k in c.core) if (c.core[k] && k !== 'per' && k !== 'pert' && k !== 'CaF' && k !== 'fxA') o.core[k] = c.core[k];
    if (c.core.pert && c.core.pert.on) o.core.leadTimeThreePoint = { optimistic: c.core.pert.O, likely: c.core.pert.M, pessimistic: c.core.pert.P };
    if (c.core.V) o.core.per = c.core.per;
    if (b.market.on) o.market = { pop: b.market.pop, share: b.market.share, freq: b.market.freq };
    if (b.capex.on && E.capex(c)) o.capex = { items: b.capex.items.length ? b.capex.items.map((x) => ({ name: x.name, val: x.val })) : [{ name: t('b.capex'), val: b.capex.I }], Nd: b.capex.Nd };
    for (const k of ['tax', 'freight']) if (b[k].on && b[k].lines.length) o[k] = b[k].lines.map((l) => ({ name: l.name, kind: l.kind, val: l.val, side: l.side }));
    if (b.fixed.on && b.fixed.lines.length) o.fixed = b.fixed.lines.map((l) => ({ name: l.name, a: l.a, p: l.p }));
    if (b.wc.on) o.wc = { Sa: b.wc.Sa, Sp: b.wc.Sp, Pa: b.wc.Pa, Pp: b.wc.Pp, Rc: b.wc.Rc };
    if (b.transit.on) o.transit = { Da: b.transit.Da, Dp: b.transit.Dp };
    for (const k of E.OPQ) if (b[k] && b[k].on && b[k].lines.length) o[k] = b[k].lines.map((l) => ({ name: l.name, kind: l.kind, val: l.val, side: l.side }));
    if (b.dev && b.dev.on && b.dev.lines.length) o.dev = { months: b.dev.Dm || null, monthsUsed: E.devMonths(c), items: b.dev.lines.map((l) => (l.kind === 'hrs' ? { name: l.name, phase: l.ph || 'dev', hours: l.h, costPerHour: l.val } : { name: l.name, phase: l.ph || 'dev', val: l.val })) };
    { const A = c.ans || {}, no = Object.keys(A).filter((k) => b[k] && !b[k].on); if (no.length) o.userSaidNone = no;
      const g = gapsOf(c).map((x) => x.k); if (g.length) o.notAnsweredYet = g; }
    if (E.subsOf(c).length) o.subcomponents = E.subsOf(c).map((x) => ({ name: x.name, qty: x.q, unitCost: x.val, tooling: x.tool, taxesAndLogistics: x.mode === 'sub' ? { taxPct: x.tax, logisticsPerPiece: x.log } : 'with parent part' }));
    if (E.subsOf(c, 'a').length) o.todaySubcomponents = E.subsOf(c, 'a').map((x) => ({ name: x.name, qty: x.q, unitCost: x.val, taxesAndLogistics: x.mode === 'sub' ? { taxPct: x.tax, logisticsPerPiece: x.log } : 'with parent part' }));
    return o;
  }
  const sameName = (arr, nm) => arr.findIndex((x) => String(x.name || '').trim().toLowerCase() === String(nm || '').trim().toLowerCase());
  const n0 = (v, lo, hi) => (isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : null);

  /* Applies the AI's extraction. Only whitelisted fields; the engine does all the math. */
  function applyPatch(c, p) {
    const keys = () => E.costItems(c).map((x) => x.p).concat(['core.V', 'core.LT']), before = {};
    for (const k of keys()) before[k] = get(c, k);
    applyPatch0(c, p);
    for (const k of keys()) if (get(c, k) !== before[k] && num(get(c, k)) > 0 && !E.srcOf(c, k)) E.setSrc(c, k, 'ai');
  }
  function applyPatch0(c, p) {
    if (!p || typeof p !== 'object') return;
    const b = c.blocks;
    if (typeof p.name === 'string' && p.name.trim()) c.name = p.name.trim().slice(0, 80);
    if (typeof p.city === 'string') c.city = p.city.replace(/[\s,;.]+$/, '').trim().slice(0, 60);
    if (['USD', 'EUR', 'BRL'].includes(p.cur)) c.cur = p.cur;
    if (n0(p.H, 1, 10) != null) c.H = Math.round(n0(p.H, 1, 10));
    if (n0(p.r, 0, 40) != null) c.r = n0(p.r, 0, 40);
    if (n0(p.sens, 0, 50) != null) c.sens = Math.round(n0(p.sens, 0, 50));
    const core = p.core || {};
    for (const k of ['Ca', 'Cp', 'V', 'P', 'Cu']) if (n0(core[k], 0, 1e12) != null) c.core[k] = n0(core[k], 0, 1e12);
    for (const k of ['LT', 'R']) if (n0(core[k], 0, 60) != null) c.core[k] = Math.round(n0(core[k], 0, 60));
    if (['y', 'm', 'w'].includes(core.per)) c.core.per = core.per;
    if (p.market && typeof p.market === 'object') {
      b.market.on = true;
      for (const k of ['pop', 'share', 'freq']) if (n0(p.market[k], 0, 1e9) != null) b.market[k] = k === 'share' ? Math.min(100, +p.market[k]) : +p.market[k];
    } else if (core.V != null && biz(c) && (c.example || !mktFull(b.market))) b.market.on = false; /* V7.4.2: the user's own market answers keep driving the volume */
    if (p.capex && typeof p.capex === 'object') {
      b.capex.on = true;
      if (!b.capex.items.length && b.capex.I) b.capex.items.push(item(t('b.capex'), b.capex.I));
      b.capex.I = 0;
      for (const x of p.capex.items || []) {
        const i = sameName(b.capex.items, x.name);
        if (x.remove) { if (i >= 0) b.capex.items.splice(i, 1); continue; }
        const v = n0(x.val, 0, 1e12); if (v == null) continue;
        if (i >= 0) b.capex.items[i].val = v; else b.capex.items.push(item(String(x.name).slice(0, 60), v));
      }
      if (n0(p.capex.Nd, 1, 30) != null) b.capex.Nd = Math.round(+p.capex.Nd);
      b.capex.on = b.capex.items.length > 0;
    }
    for (const k of ['tax', 'freight']) {
      if (!Array.isArray(p[k])) continue;
      const L = b[k].lines;
      for (const x of p[k]) {
        const i = sameName(L, x.name);
        if (x.remove) { if (i >= 0) L.splice(i, 1); continue; }
        const kind = x.kind === 'unit' ? 'unit' : 'pct', v = n0(x.val, 0, kind === 'pct' ? 300 : 1e9), side = ['a', 'p', 'both'].includes(x.side) ? x.side : 'a';
        if (v == null) continue;
        if (i >= 0) Object.assign(L[i], { kind, val: v, side }); else L.push(cost(String(x.name).slice(0, 60), kind, v, side));
      }
      b[k].on = L.length > 0;
    }
    if (Array.isArray(p.fixed)) {
      const L = b.fixed.lines;
      for (const x of p.fixed) {
        const i = sameName(L, x.name);
        if (x.remove) { if (i >= 0) L.splice(i, 1); continue; }
        const a = n0(x.a, 0, 1e12) || 0, pp = n0(x.p, 0, 1e12) || 0;
        if (i >= 0) Object.assign(L[i], { a, p: pp }); else L.push(fixl(String(x.name).slice(0, 60), a, pp));
      }
      b.fixed.on = L.length > 0;
    }
    if (Array.isArray(p.subs)) {
      const L = subsBlk(c).items;
      for (const x of p.subs) {
        const i = sameName(L, x.name);
        if (x.remove) { if (i >= 0) L.splice(i, 1); continue; }
        const own = x.mode === 'sub', v = { q: n0(x.q, 0, 1e6) ?? 1, val: n0(x.val, 0, 1e9) || 0, tool: n0(x.tool, 0, 1e12) || 0, mode: own ? 'sub' : 'pai', tax: own ? n0(x.tax, 0, 300) || 0 : 0, log: own ? n0(x.log, 0, 1e9) || 0 : 0 };
        if (i >= 0) Object.assign(L[i], v); else L.push(Object.assign({ id: uid(), name: String(x.name).slice(0, 60) }, v));
      }
      b.subs.on = L.length > 0;
    }
    fillBlocks(c);
    for (const k of E.OPQ) {
      if (!Array.isArray(p[k])) continue;
      const L = b[k].lines;
      for (const x of p[k]) {
        const i = sameName(L, x.name);
        if (x.remove) { if (i >= 0) L.splice(i, 1); continue; }
        const kind = ['unit', 'mo', 'inv'].includes(x.kind) ? x.kind : 'unit', v = n0(x.val, 0, 1e12), side = ['a', 'p', 'both'].includes(x.side) ? x.side : 'p';
        if (v == null) continue;
        if (i >= 0) Object.assign(L[i], { kind, val: v, side }); else L.push(cost(String(x.name).slice(0, 60), kind, v, side));
      }
      b[k].on = L.length > 0; markAns(c, k);
    }
    if (p.dev && typeof p.dev === 'object') {
      const L = b.dev.lines;
      for (const x of Array.isArray(p.dev.items) ? p.dev.items : []) {
        if (!x || !x.name) continue;
        const i = sameName(L, x.name);
        if (x.remove) { if (i >= 0) L.splice(i, 1); continue; }
        const ph = x.phase === 'test' ? 'test' : 'dev', h = n0(x.hours, 0, 1e6), rate = n0(x.costPerHour, 0, 1e9), v = n0(x.val, 0, 1e12);
        const row = h != null && rate != null ? { kind: 'hrs', ph, h, val: rate } : v != null ? { kind: 'val', ph, h: 0, val: v } : null;
        if (!row) continue;
        if (i >= 0) Object.assign(L[i], row); else L.push(Object.assign({ id: uid(), name: String(x.name).slice(0, 60) }, row));
      }
      if (n0(p.dev.months, 1, 120) != null) b.dev.Dm = Math.round(+p.dev.months);
      b.dev.on = L.length > 0; markAns(c, 'dev');
    }
    for (const k of ['tax', 'freight', 'fixed', 'subs']) if (Array.isArray(p[k])) markAns(c, k);
    for (const k of ['capex', 'wc', 'transit', 'market']) if (p[k] && typeof p[k] === 'object') markAns(c, k);
    if (Array.isArray(p.none)) for (const k of p.none) {
      if (!QB_ALL.includes(k) || !b[k]) continue;
      markAns(c, k);
      const L = k === 'capex' || k === 'subs' ? b[k].items : b[k].lines;
      if (!Array.isArray(L) || !L.length) b[k].on = false;
    }
    if (p.wc && typeof p.wc === 'object') { b.wc.on = true; for (const k of ['Sa', 'Sp', 'Pa', 'Pp', 'Rc']) if (n0(p.wc[k], 0, 730) != null) b.wc[k] = +p.wc[k]; }
    if (p.transit && typeof p.transit === 'object') { b.transit.on = true; for (const k of ['Da', 'Dp']) if (n0(p.transit[k], 0, 730) != null) b.transit[k] = +p.transit[k]; }
    c.example = false;
  }

  function engineSnap(c) {
    const e = blank(E.evalCase(c));
    if (e.v === 'none') return null;
    return { verdict: t('v.' + e.v), npv: money(e.base.npv, c), payback: e.base.pb != null ? t('mo.m', e.base.pb) : t('pb.none'), breakEven: pct(e.be, 1) };
  }
  const snapLine = (s) => (s ? t('ag.engine', s.verdict, s.npv, s.payback) : '');

  /* What the app holds right now (deterministic, from the case itself). */
  function capturedRows(c) {
    const b = c.blocks, B = biz(c), r = [];
    const add = (k, v) => r.push([k, v]);
    if (c.name) add(t('f.name'), c.name);
    add(t('ag.kind'), t('tpl.' + c.tpl));
    if (B) {
      if (c.core.P) add(t('f.P'), money(c.core.P, c, true));
      if (c.core.Cu) add(t('f.Cu'), money(c.core.Cu, c, true));
      const vm = E.annV(c) / 12;
      if (vm) add(t('ag.sales'), `${nf(vm)} ${t('u.permo')}`);
    } else {
      if (c.core.Ca) add(coreLabel(c, 'Ca'), money(c.core.Ca, c, true));
      if (c.core.Cp) add(coreLabel(c, 'Cp'), money(c.core.Cp, c, true));
      if (E.annV(c)) add(t('ag.vol'), `${nf(E.annV(c))}\u00a0${t('u.peryr')}`);
    }
    if (E.capex(c)) add(t('b.capex'), money(E.capex(c), c));
    if (E.devTot(c)) add(t(B ? 'b.bdev' : 'b.dev'), money(E.devTot(c), c));
    if (c.core.LT) add(t(B ? 'ag.open' : 'f.LT'), mos(c.core.LT));
    if (B ? E.fixedSum(c, 'p') : E.fixedSum(c, 'a') || E.fixedSum(c, 'p')) add(t('b.fixed'), B ? money(E.fixedSum(c, 'p'), c) + t('u.mo') : `${money(E.fixedSum(c, 'a'), c)} → ${money(E.fixedSum(c, 'p'), c)}${t('u.mo')}`);
    const lines = ['tax', 'freight'].flatMap((k) => (b[k].on ? b[k].lines : [])).map((l) => `${l.name} ${l.kind === 'pct' ? nf(l.val, 1) + '%' : money(l.val, c, true)}`);
    if (lines.length) add(t('ag.extra'), lines.join(' · '));
    if (b.transit.on && !B && b.transit.Da) add(t('b.transit'), `${nf(b.transit.Da)} ${t('u.d')}`);
    if (b.wc.on && E.wcNeed(c)) add(t('b.wc'), money(E.wcNeed(c), c));
    add(t('f.r'), `${nf(c.r, 1)}% ${t('ag.pa')}`);
    add(t('f.H'), `${c.H} ${t('years')}`);
    return r;
  }

  /* V8.2: how far the case is from running. Worked out from the case's own fields, never from the words in the chat:
     the three numbers the engine cannot run without fill the bar up to the mark, the extra blocks of the steps fill the rest. */
  const RD_MARK = 60;
  function readyOf(c) {
    const B = biz(c), e = blank(E.evalCase(c)), pos = (x) => num(x) > 0;
    const ess = B ? [[t('f.P'), pos(c.core.P)], [t('rd.cost'), pos(c.core.Cu) || E.subCost(c).total > 0], [t('rd.vol'), E.annV(c) > 0]]
      : [[coreLabel(c, 'Ca'), pos(c.core.Ca)], [coreLabel(c, 'Cp'), pos(c.core.Cp)], [t('rd.vol'), E.annV(c) > 0]];
    const okN = ess.filter((x) => x[1]).length, ready = okN === ess.length && e.v !== 'none';
    let total = 0;
    stepsOf(c).forEach((st) => (QB[st] || []).forEach((k) => { if (c.blocks[k] && !(k === 'transit' && B)) total++; }));
    const done = Math.max(0, total - gapsOf(c).length);
    const pct = ready ? Math.round(RD_MARK + (100 - RD_MARK) * (total ? done / total : 1)) : Math.round((RD_MARK - 6) * (okN / ess.length));
    return { ready, full: ready && done >= total, okN, pct, miss: ess.filter((x) => !x[1]).map((x) => String(x[0]).toLowerCase()) };
  }
  /* V8.3: no bar. The result button itself fills with colour as the case's numbers come in and is solid once it can run.
     Pressed too early it stays where it is and says what is missing. */
  function genHTML(c, BR, busy) {
    const r = c ? readyOf(c) : { ready: false, okN: 0, pct: 0, miss: [] }, fill = r.ready ? 100 : Math.round(90 * (r.okN / 3));
    const act = r.ready ? (BR ? 'brd-res' : 'ag-chart') : 'gen-no';
    return `<button class="chip res gen${r.ready ? ' go' : ''}" id="gen" data-a="${act}" style="--p:${fill}%" aria-label="${esc(t('gen.aria', t('gen.go'), r.ready ? 100 : r.pct))}"${busy && r.ready ? ' disabled' : ''}><i aria-hidden="true"></i><span>${ICON.chart}${esc(t('gen.go'))}</span></button>`;
  }
  function genNoHTML(c) {
    if (!c || ui.genNo !== c.id) return '';
    const r = readyOf(c);
    if (r.ready) return '';
    return `<p class="wa-note gen-no" id="gen-no" role="status">${esc(t('gen.no'))}${r.miss.length ? ' ' + esc(t('gen.miss', r.miss.join(', '))) : ''}</p>`;
  }

  /* A way back to the conversation from the steps and the result, so a new story can change the numbers. */
  const backTalk = (c) => ((c.chat || []).length && agent ? `<button class="btn sm" data-a="ag-back">${ICON.edit}<span>${esc(t(isBoard(c) ? 'brd.back' : 'ag.back'))}</span></button>` : '');

  /* WhatsApp-style chat: header with the live verdict, messages in the body, composer fixed at the bottom. */
  const lastAiIdx = (chat) => { for (let i = chat.length - 1; i >= 0; i--) if (chat[i].role === 'assistant') return i; return -1; };
  const safeLink = (u) => (typeof u === 'string' && /^https:\/\/[^\s/?#]+/i.test(u) ? u : '');
  function agentHTML(c) {
    const A = agentOf(c), chat = c.chat || [], busy = ui.ag && ui.ag.busy;
    const e = blank(E.evalCase(c)), ready = e.v !== 'none';
    const pill = ready
      ? `<button class="wa-pill badge v-${e.v}" data-a="ag-chart" aria-label="${esc(t('ag.a.chart'))}"><i></i><b>${t('v.' + e.v)}</b><span class="n">${esc(money(e.base.npv, c))}</span></button>`
      : '';
    const readOn = !!S.read;
    const BRD = isBoard(c);
    const head = `<div class="wa-top"><button class="back" data-a="${BRD ? 'home' : 'new'}" aria-label="${esc(t(BRD ? 'menu' : 'm.new'))}">${ICON.back}</button><span class="wa-av">${brandEmblem(30)}</span><span class="wa-id"><b>${esc(chat.length ? caseName(c) : t(BRD ? 'brd.t' : 'ag.t'))}</b><small>${esc(busy ? t(ui.ag.web ? 'ag.busy.web' : 'ag.typing') : t(BRD ? 'brd.who' : 'ag.who'))}</small></span><span class="grow"></span>${pill}<button class="wa-ib${readOn ? ' on' : ''}" data-a="ag-read" aria-pressed="${readOn}" aria-label="${esc(t('say.read'))}" title="${esc(t('say.read'))}">${ICON.speaker}</button></div>`;
    const mesa = BRD ? boardMesa(c) : '';
    if (!agent) {
      return head + mesa + `<section class="wa-list"><div class="bub ai"><p><b>${t('ag.off.t')}</b></p><p>${esc(t(agentChecked ? 'ag.off' : 'ag.checking'))}</p></div><div class="wa-quick">${BRD ? `<button class="chip" data-a="pmc">${esc(t('pg.brd.go'))}</button>` : ''}<button class="chip" data-a="ag-wz">${t('new.wz.t')}</button></div></section>`;
    }
    const hiB = `<div class="bub ai${BRD ? ' brd r-vp" data-role="vp' : ''}">${BRD ? `<small class="who">${esc(seatName('vp'))}</small>` : ''}<p>${esc(t(BRD ? 'brd.hi' : 'ag.hi'))}</p><small class="wa-priv">${esc(t('ag.priv', agent.mode === 'artifact' ? t('ag.m.art') : t('ag.m.net')))}</small></div>`;
    const hi = (BRD ? contact('vp', hiB) : hiB) +
      (chat.length ? '' : `<div class="wa-quick" role="group" aria-label="${esc(t('ag.start'))}">${TPLS.map((k) => `<button class="chip" data-a="ag-start" data-v="${k}"${busy ? ' disabled' : ''}>${esc(t('ag.st.' + k))}</button>`).join('')}</div>`);
    const last = lastAiIdx(chat);
    let lastHand = -1; chat.forEach((m, k) => { if (m.hand) lastHand = k; });
    const bubbles = chat.map((m, i) => {
      if (m.role === 'user') return `<div class="bub me${m.failed ? ' failed' : ''}"><p>${esc(m.text)}</p></div>`;
      const isLast = i === last && !busy;
      const oq = oneQ(m.text, m.q), q = oq.list.length ? `<ol class="agq">${oq.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : '';
      const dev = isLast && m.devil && m.devil.length ? `<div class="wa-dev"><small>${t('ag.devil')}</small><ul>${m.devil.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
      const src = m.src && m.src.length ? `<div class="wa-src"><small>${t('ag.src')} · ${t('ag.src.note')}</small>${m.src.map((s) => safeLink(s.url) ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.url)}</a>` : '').join('')}</div>` : '';
      // Ready answers for each question; a tap fills the reply, and the last one sends it.
      const pk = ui.agPick && ui.agPick.i === i ? ui.agPick.p : {};
      const opts = !isLast ? '' : (m.q || []).map((qq, qi) => {
        const list = (m.opts && m.opts[qi]) || [];
        if (!list.length) return '';
        const lab = m.q.length > 1 ? `<small class="wa-ql">${qi + 1}.</small>` : '';
        return `<div class="wa-quick" role="group" aria-label="${esc(qq)}">${lab}${list.map((o, oi) => `<button class="chip${pk[qi] === o ? ' on' : ''}" data-a="ag-opt" data-v="${i}:${qi}:${oi}" aria-pressed="${pk[qi] === o}">${esc(o)}</button>`).join('')}</div>`;
      }).join('');
      const bub = m.board ? boardBubbles(m, i, sayBtn('ag:' + i), src, dev, i === lastHand, opts ? `<div class="bopts">${opts}</div>` : '') : `<div class="bub ai"><p>${esc(oq.text)}</p>${miniChart(m.chart)}${q}${src}${dev}<div class="bubact">${sayBtn('ag:' + i)}</div></div>`;
      if (!isLast) return bub;
      const sug = m.sug && m.sug.length ? `<div class="wa-quick wa-sug" role="group" aria-label="${esc(t('ag.sug'))}"><small>${t('ag.sug')}</small>${m.sug.map((s, si) => `<button class="chip" data-a="ag-sug" data-v="${i}:${si}">${ICON.plus}${esc(s)}</button>`).join('')}</div>` : '';
      return bub + blkHTML(m, i) + (m.board ? '' : opts) + sug;
    }).join('');
    const typing = busy ? `<div class="bub ai wa-typing" aria-label="${esc(t(ui.ag.web ? 'ag.busy.web' : 'ag.typing'))}"><span></span><span></span><span></span>${ui.ag.web ? `<small>${t('ag.busy.web')}</small>` : ''}</div>` : '';
    const errMsg = ui.ag && ui.ag.err ? `<div class="wa-card err" role="alert"><p>${esc(t('ag.e.' + ui.ag.err))}</p><div class="wa-quick">${ui.ag.err === 'not_granted' ? '' : `<button class="chip" data-a="ag-retry">${t('ag.retry')}</button>`}<button class="chip" data-a="ag-wz">${t('new.wz.t')}</button></div></div>` : '';
    let cards = '';
    const showRes = BRD && ui.showRes === c.id;
    if (chat.length && !busy && !(BRD && !A.done && !showRes)) {
      const rows = capturedRows(c).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd class="n">${esc(v)}</dd></div>`).join('');
      const li = (arr) => arr.map((x) => `<li>${esc(x)}</li>`).join('');
      const types = `<div class="agtype" role="group" aria-label="${esc(t('ag.type'))}"><span class="mut sm">${t('ag.type')}</span>${TPLS.map((k) => `<button class="chip${c.tpl === k ? ' on' : ''}" data-a="ag-tpl" data-v="${k}" aria-pressed="${c.tpl === k}">${t('tag.' + k)}</button>`).join('')}</div>`;
      const und = `<details class="wa-card wa-und"${ui.agUnd ? ' open' : ''}><summary>${ICON.table}<b>${t('ag.und')}</b>${A.missing && A.missing.length ? `<small class="warn">${t('ag.pend')}: ${A.missing.length}</small>` : ''}</summary>${types}<dl class="agdl">${rows}</dl>
        ${A.missing && A.missing.length ? `<h3 class="agh3 warn">${t('ag.pend')}</h3><ul class="agl">${li(A.missing)}</ul>` : ''}
        ${A.assumptions && A.assumptions.length ? `<h3 class="agh3">${t('ag.assumed')}</h3><ul class="agl">${li(A.assumptions)}</ul>` : ''}</details>`;
      const res = !ready && showRes ? `<div class="wa-card" id="brd-resc"><p>${esc(t('brd.res.miss', t('ag.und')))}</p></div>` : ready ? `<div class="wa-card wa-res" id="brd-resc"><div class="wa-resh"><span class="badge v-${e.v}"><i></i><b>${t('v.' + e.v)}</b></span><span class="agk"><small>${t('k.npv')}</small><b class="n">${esc(money(e.base.npv, c))}</b></span><span class="agk"><small>${t('k.pb')}</small><b class="n">${esc(e.base.pb != null ? t('mo.m', e.base.pb) : t('pb.none'))}</b></span></div>
        ${gapsHTML(c, true)}${sensCard(c)}<button class="btn pri big" data-a="brief">${ICON.play}<span>${t('bf.btn')}</span></button>
        <div class="wa-quick"><button class="chip" data-a="ag-chart">${ICON.chart}${t('ag.a.chart')}</button><button class="chip" data-a="ag-review">${ICON.edit}${t('ag.a.review')}</button></div>
        <div class="wa-quick"><small>${t('ag.wi')}</small>${[1, 2, 3].map((n) => `<button class="chip" data-a="ag-wi" data-v="${n}">${esc(t('ag.wi.' + n))}</button>`).join('')}</div></div>` : '';
      const research = !BRD && (c.tpl === 'biz' || !c.tpl) ? `<div class="wa-quick"><button class="chip" data-a="ag-research">${ICON.search}${t('ag.research')}</button></div>` : '';
      cards = und + res + research;
    }
    return head + mesa + `<section class="wa-list" id="agchat" aria-live="polite">${hi}${bubbles}${typing}${errMsg}${cards}</section>` + composerHTML();
  }

  /* Cost in blocks: the chair names the typical blocks of the process; the user adds each one with its value and sends the sum. */
  const blkNum = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : null; };
  const blkFmt = (x) => Number(x).toLocaleString(S.lang === 'pt' ? 'pt-BR' : 'en-US', { maximumFractionDigits: 2 });
  const blkRows = (i) => (ui.blk && ui.blk.i === i ? ui.blk.rows : []);
  const blkTotal = (rows) => rows.reduce((a, r) => a + (blkNum(r.v) || 0), 0);
  function blkHTML(m, i) {
    if (!m.blocks || !m.blocks.length) return '';
    const rows = blkRows(i), used = rows.map((r) => r.n);
    const chips = m.blocks.filter((b) => !used.includes(b)).map((b) => `<button class="chip" data-a="blk-add" data-v="${esc(b)}">${ICON.plus}${esc(b)}</button>`).join('') + `<button class="chip" data-a="blk-add" data-v="">${ICON.plus}${esc(t('blk.other'))}</button>`;
    const list = rows.map((r, k) => `<div class="blkr"><input class="blkn" data-bi="${k}" data-bf="n" value="${esc(r.n)}" placeholder="${esc(t('blk.name'))}" aria-label="${esc(t('blk.name'))}" maxlength="30"><input class="blkv n" data-bi="${k}" data-bf="v" value="${esc(r.v)}" inputmode="decimal" placeholder="0" aria-label="${esc(t('blk.val', r.n || t('blk.other')))}"><button class="wa-ib" data-a="blk-del" data-v="${k}" aria-label="${esc(t('blk.del'))}" title="${esc(t('blk.del'))}">${ICON.trash}</button></div>`).join('');
    const ok = rows.some((r) => blkNum(r.v) != null);
    return `<div class="wa-blk" role="group" aria-label="${esc(t('blk.t'))}"><small>${esc(t('blk.t'))}</small><div class="wa-quick">${chips}</div>${list}${rows.length ? `<div class="blkf"><span>${esc(t('blk.tot'))}</span><b class="n" id="blk-tot">${esc(blkFmt(blkTotal(rows)))}</b><button class="btn pri sm" data-a="blk-send" id="blk-send"${ok ? '' : ' disabled'}>${ICON.send}<span>${esc(t('blk.send'))}</span></button></div>` : ''}</div>`;
  }
  /* A small chart drawn only from the figures the agent quoted from the conversation. */
  function miniChart(ch) {
    if (!ch || !Array.isArray(ch.items) || ch.items.length < 2) return '';
    const items = ch.items.filter((x) => x && isFinite(x.value)).slice(0, 6);
    if (items.length < 2) return '';
    const u = String(ch.unit || ''), fv = (v) => (u === '%' ? blkFmt(v) + '%' : (u ? u + ' ' : '') + blkFmt(v));
    const cap = ch.title ? `<figcaption>${esc(ch.title)}</figcaption>` : '';
    if (ch.kind === 'parts' && items.every((x) => x.value >= 0)) {
      const tot = items.reduce((a, x) => a + x.value, 0) || 1;
      return `<figure class="minic" role="img" aria-label="${esc(ch.title || t('mc.aria'))}">${cap}<div class="mcbar">${items.map((x, k) => `<i class="mc${k}" style="width:${((x.value / tot) * 100).toFixed(1)}%"></i>`).join('')}</div>
        <ul class="mcl">${items.map((x, k) => `<li><i class="mc${k}"></i><span>${esc(x.label)}</span><b class="n">${esc(fv(x.value))}</b><small>${Math.round((x.value / tot) * 100)}%</small></li>`).join('')}</ul></figure>`;
    }
    const mx = Math.max(...items.map((x) => Math.abs(x.value))) || 1;
    return `<figure class="minic" role="img" aria-label="${esc(ch.title || t('mc.aria'))}">${cap}<ul class="mcb">${items.map((x, k) => `<li><span>${esc(x.label)}</span><div class="mct"><i class="mc${k}${x.value < 0 ? ' neg' : ''}" style="width:${Math.max(2, (Math.abs(x.value) / mx) * 100).toFixed(1)}%"></i></div><b class="n">${esc(fv(x.value))}</b></li>`).join('')}</ul></figure>`;
  }
  function blkSend(c) {
    const i = lastAiIdx(c.chat || []), rows = blkRows(i).filter((r) => blkNum(r.v) != null);
    if (!rows.length || ui.ag && ui.ag.busy) return;
    const list = rows.map((r) => `${(r.n || t('blk.other')).trim()} ${blkFmt(blkNum(r.v))}`).join('; ');
    ui.blk = null;
    agentSend(t('blk.msg', list, blkFmt(blkTotal(rows))));
  }

  function composerHTML() {
    const busy = ui.ag && ui.ag.busy, rec = micOn('ag-in');
    const draft = (ui.ag && ui.ag.draft) || '';
    const sheet = micS.sheet ? `<div class="wa-sheet" role="alertdialog" aria-labelledby="wa-sh-t" aria-describedby="wa-sh-d"><b id="wa-sh-t">${ICON.mic}<span>${t('mic.sheet.t')}</span></b><p id="wa-sh-d">${esc(micS.sheet)}</p><button class="btn sm" data-a="mic-sheet-x">${t('mic.sheet.ok')}</button></div>` : '';
    const note = !rec && !micS.sheet && micS.noteFor === 'ag-in' && micS.note ? `<p class="wa-note" role="status">${esc(micS.note)}</p>` : '';
    const ta = `<textarea id="ag-in" maxlength="${AG_MAX}" rows="1" placeholder="${esc(t('ag.ph3'))}" aria-label="${esc(t('ag.in'))}"${busy ? ' disabled' : ''}${rec ? ' hidden' : ''}>${esc(draft)}</textarea>`;
    if (rec) {
      const fin = micS.state === 'finishing';
      return `<div class="wa-comp rec" id="wa-comp">${sheet}<p class="wa-live" id="rec-txt" aria-live="polite">${esc(liveTail() || t(fin ? 'mic.fin' : 'rec.speak'))}</p>
        <div class="wa-rec" role="group" aria-label="${esc(t('rec.on'))}"><button class="wa-ib" data-a="rec-x" aria-label="${esc(t('rec.cancel'))}" title="${esc(t('rec.cancel'))}">${ICON.trash}</button><span class="wa-dot" aria-hidden="true"></span><span class="wa-time n" id="rec-t">${recClock()}</span><span class="wa-wave${micS.lively ? ' lively' : ''}" id="rec-w" aria-hidden="true">${'<i></i>'.repeat(22)}</span><button class="wa-ib" data-a="rec-ok" aria-label="${esc(t('rec.ok'))}" title="${esc(t('rec.ok'))}">${ICON.check}</button><button class="wa-send" data-a="rec-send" aria-label="${esc(t('rec.send'))}" title="${esc(t('rec.send'))}">${ICON.send}</button></div>
        <p class="wa-awake">${t(micS.awake ? 'rec.awake' : 'rec.keep')}</p>${ta}</div>`;
    }
    const off = !(stt && stt.available), cc = curCase();
    const BR = cc && isBoard(cc);
    const vpoff = BR && S.vpOff ? `<div class="wa-vpoff" role="status"><span>${esc(t('vp.offd'))}</span><button class="chip" data-a="vp-on">${esc(t('vp.on'))}</button></div>` : '';
    const meter = cc ? genHTML(cc, BR, busy) : '';
    const backN = (cc && ui.agBack === cc.id ? `<p class="wa-note rd-back" role="status">${esc(t('brd.back.note'))}</p>` : '') + genNoHTML(cc);
    const vpl = vpoff || meter || backN ? `<div class="wa-bar">${vpoff}${meter}</div>${backN}` : '';
    return `<div class="wa-comp${draft.trim() ? ' has' : ''}" id="wa-comp">${vpl}${sheet}${note}<div class="wa-row"><div class="wa-box">${ta}</div>
      <button type="button" class="wa-send s" data-a="ag-send" aria-label="${esc(t('ag.send'))}" title="${esc(t('ag.send'))}"${busy ? ' disabled' : ''}>${ICON.send}</button>
      <button type="button" class="wa-send m${off ? ' off' : ''}" data-a="mic" data-v="ag-in" aria-label="${esc(t('mic.go'))}" title="${esc(t('mic.go'))}"${busy ? ' disabled' : ''}>${ICON.mic}</button></div></div>`;
  }
  function paintComposer() {
    const el = $('#wa-comp');
    if (!el) return;
    const w = document.createElement('div'); w.innerHTML = composerHTML();
    el.replaceWith(w.firstElementChild);
    sizeComposer();
  }
  function sizeComposer() {
    const ta = $('#ag-in');
    if (ta && !ta.hidden) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, Math.round(innerHeight * 0.4)) + 'px'; }
    const el = $('#wa-comp'), hd = document.querySelector('claude-header');
    if (el) document.documentElement.style.setProperty('--wa-h', el.offsetHeight + 'px');
    if (hd) document.documentElement.style.setProperty('--hdr-h', hd.offsetHeight + 'px');
  }
  window.addEventListener('resize', () => { if (S && S.view === 'agent') sizeComposer(); });
  /* The wizard's fixed Back/Next bar grows with its alert and preview lines; the page keeps that much room at the bottom so the last field and its button stay above it. */
  const navRO = typeof ResizeObserver === 'function' ? new ResizeObserver(() => sizeNav()) : null;
  function sizeNav() { const n = $('.wz-nav'); if (n) document.documentElement.style.setProperty('--wz-h', n.offsetHeight + 'px'); }
  function watchNav() { const n = $('.wz-nav'); if (!n) return; sizeNav(); if (navRO) { navRO.disconnect(); navRO.observe(n); } }
  function agentPick(i, qi, oi) {
    const c = curCase(), m = c && c.chat && c.chat[i];
    if (!m || !m.opts || !m.opts[qi] || ui.ag && ui.ag.busy) return;
    const o = m.opts[qi][oi];
    if (!o) return;
    if (!ui.agPick || ui.agPick.i !== i) ui.agPick = { i, p: {} };
    ui.agPick.p[qi] = ui.agPick.p[qi] === o ? undefined : o;
    const need = (m.q || []).map((_, k) => k).filter((k) => m.opts[k] && m.opts[k].length);
    const picks = need.map((k) => ui.agPick.p[k]).filter(Boolean);
    const text = need.length > 1 ? need.map((k) => (ui.agPick.p[k] ? `${k + 1}. ${ui.agPick.p[k]}` : '')).filter(Boolean).join('\n') : picks.join('');
    if (picks.length && picks.length === need.length) { ui.agPick = null; ui.ag = null; agentSend(text); return; }
    ui.ag = Object.assign(ui.ag || {}, { draft: text });
    render(true); scrollChat();
  }

  function agentSend(text, retry) {
    const c = curCase();
    if (!c || !agent || (ui.ag && ui.ag.busy)) return;
    const A = agentOf(c);
    c.chat = c.chat || [];
    let msg = String(text || '').trim().slice(0, AG_MAX);
    if (retry) { const last = c.chat[c.chat.length - 1]; if (!last || last.role !== 'user') return; msg = last.text; last.failed = false; }
    if (!msg) return;
    if (!retry) c.chat.push({ role: 'user', text: msg });
    if (ui.agBack === c.id) ui.agBack = null;
    if (ui.genNo === c.id) ui.genNo = null;
    if (!ensureCode()) { c.chat[c.chat.length - 1].failed = true; ui.ag = { err: 'need_code' }; save(); render(); scrollChat(); return; }
    const readReply = !!(S.read || pendingVoice); pendingVoice = false;
    const history = c.chat.slice(0, -1).slice(-30).map((m) => ({ role: m.role, text: m.role === 'assistant' ? [m.text].concat(m.q || []).join(' ') : m.text }));
    const canWeb = agent.mode === 'netlify' || advWeb;
    const firstTurn = !c.chat.some((m) => m.role === 'assistant');
    const topic = canWeb && A.lookup ? A.lookup : '';
    const research = canWeb && (!!ui.agWeb || !!topic || ((firstTurn || biz(c)) && (!c.core.P && !c.core.Ca || !E.annV(c))));
    if (topic) { A.looked = (A.looked || []).concat([topic]).slice(-8); A.lookup = null; }
    ui.agWeb = false; ui.agPick = null;
    ui.ag = { busy: true, web: research };
    const input = { lang: S.lang, tpl: c.tpl, tplLocked: !!A.tplLock, current: compactCase(c), engine: engineSnap(c), history, message: msg, research, rules: ruleTexts(c) };
    if (topic) input.researchTopic = topic;
    const called = isBoard(c) && ui.call ? ui.call : null; ui.call = null; ui.showRes = null;
    if (isBoard(c)) { input.board = { roles: boardRoles(c) }; if (S.vpOff) input.board.quiet = true; if (called) input.board.call = called; } // one call per round answers for every chair
    const p = agent.interview(input); // called inside the click, so the first-use consent can show
    render(); scrollChat();
    p.then((turn) => {
      if (turn.tpl && !A.tplLock && turn.tpl !== c.tpl && TPLS.includes(turn.tpl)) { c.tpl = turn.tpl; c.lock.solve = turn.tpl === 'biz' ? 'P' : 'Cp'; }
      applyPatch(c, turn.patch);
      Object.assign(A, { missing: turn.missing, questions: turn.questions, devil: turn.devil, assumptions: turn.assumptions, done: turn.done, conf: turn.confidence });
      // The agent may flag one market fact to research next round; at most 4 per case, never the same topic twice.
      if (turn.lookup && (A.looked || []).length < 4 && !(A.looked || []).includes(turn.lookup)) A.lookup = turn.lookup;
      const firstDone = turn.done && !A.briefed;
      const BRD = isBoard(c), seats = BRD ? boardRoles(c) : [];
      const chairs = BRD ? (turn.chairs || []).filter((x) => seats.includes(x.role) && x.role !== 'vp') : [];
      if (BRD) { A.chairs = A.chairs || {}; chairs.forEach((x) => { A.chairs[x.role] = x.status; }); }
      const vpSt = BRD ? boardStatus(c).vp : null;
      // Board: one chair speaks per round, with one question (calm, step by step).
      const q0 = (turn.qby || [])[0], spk = !BRD ? null : turn.done || firstTurn ? 'vp' : seats.includes(q0) ? q0 : ((chairs.find((x) => x.say) || {}).role || 'vp');
      const prevSpk = BRD ? ((c.chat.slice().reverse().find((m) => m.role === 'assistant' && m.spk) || {}).spk || 'vp') : null;
      const hand = BRD && !S.vpOff && !called && spk !== 'vp' && spk !== prevSpk ? (turn.handoff || t('brd.hand', seatName(spk))) : '';
      const spkSay = BRD && !turn.reply ? ((chairs.find((x) => x.role === spk) || {}).say || '') : '';
      c.chat.push({ role: 'assistant', text: turn.reply || spkSay || t('ag.ok'), q: BRD ? (turn.questions || []).slice(0, 1) : turn.questions, opts: BRD ? (turn.options || []).slice(0, 1) : turn.options || [], sug: BRD ? [] : turn.suggest || [], spk: spk || undefined, hand: hand || undefined, src: (turn.sources || []).filter((x) => safeLink(x.url)), devil: BRD ? [] : turn.devil || [], blocks: (turn.blocks || []).length ? turn.blocks.slice(0, 6) : undefined, chart: turn.chart || undefined, snap: snapLine(engineSnap(c)),
        board: BRD || undefined, chairs: BRD ? chairs : undefined, qby: BRD ? turn.qby || [] : undefined, vp: vpSt || undefined });
      if (c.chat.length > 60) c.chat = c.chat.slice(-60);
      ui.ag = null;
      if (S.view === 'agent' && S.cid === c.id) {
        render(); scrollChat();
        if (firstDone && engineSnap(c)) { A.briefed = true; save(); openBrief(false); }
        else if (readReply) say('ag:' + (c.chat.length - 1));
      } else save();
    }).catch((err) => {
      const code = (err && err.code) || 'unavailable';
      const last = c.chat[c.chat.length - 1];
      if (last && last.role === 'user') last.failed = true;
      if (code === 'not_granted') agent = agent && agent.mode === 'artifact' ? null : agent;
      if (code === 'need_code') setCode('');
      ui.ag = { err: ['not_granted', 'rate_limited', 'refused', 'network', 'bad_output', 'need_code'].includes(code) ? code : 'unavailable' };
      if (S.view === 'agent' && S.cid === c.id) { render(); scrollChat(); }
    });
  }
  /* Height covered by the sticky bars (header, chat top and the board table). */
  function stickyOff() {
    let off = 0;
    for (const el of [$('claude-header.top'), $('.wa-top'), $('.v-agent .mesa')]) {
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'sticky' || cs.position === 'fixed') off = Math.max(off, el.getBoundingClientRect().height + (parseFloat(cs.top) || 0));
    }
    return off;
  }
  /* Show the start of the user's last message; when the answer also fits, both stay in view. Never jump to the very end. */
  function scrollChat() {
    sizeComposer();
    const list = $('#agchat');
    if (!list) return;
    const me = $$('.bub.me', list).pop();
    if (!me) { window.scrollTo(0, 0); return; }
    let ai = me.nextElementSibling;
    while (ai && !(ai.matches('.bub.ai') || ai.matches('.brow'))) ai = ai.nextElementSibling;
    const off = stickyOff() + 8, comp = $('#wa-comp'), view = innerHeight - off - (comp ? comp.getBoundingClientRect().height : 0);
    const r = (el) => el.getBoundingClientRect();
    const target = !ai || r(ai).bottom - r(me).top <= view ? me : ai;
    window.scrollTo(0, Math.max(0, r(target).top + window.scrollY - off));
  }
  function agentNew() {
    const n = addCase(mk('biz', {}, {}, { example: false, H: 5, name: '' }));
    n.chat = []; n.agent = { tplLock: false, missing: [], questions: [], devil: [], assumptions: [], done: false };
    S.cid = n.id; ui.ag = null; ui.agPick = null; go('agent');
  }

  /* ---------- voice: microphone in the message box, and read answers aloud ---------- */
  // Real speech only: the platform's dictation and Claude voice inside Claude, the browser's
  // Web Speech outside it, or the Netlify functions. When none is available the app says so.
  const VS = self.FBCSTT;
  const inClaudeV = !!(window.claude && window.claude.use);
  let stt = null, sttNs = null, ttsNs = null, voiceChecked = !inClaudeV, pendingVoice = false, sayKey = null;
  const micS = { for: null, state: 'idle', base: '', orig: '', discard: false, note: null, noteFor: null, voice: {}, sheet: null, t0: 0, awake: false, lively: false, sendAfter: false, sid: 0 };
  let wakeL = null, recTick = 0, livelyT = 0;
  // Keeps the screen on while recording, where the browser allows it (Screen Wake Lock).
  function wakeOn() {
    try {
      if (!navigator.wakeLock || wakeL) return;
      navigator.wakeLock.request('screen').then((l) => {
        if (micS.state === 'idle') { l.release().catch(() => {}); return; }
        wakeL = l; micS.awake = true; paintAwake();
        l.addEventListener('release', () => { wakeL = null; micS.awake = false; paintAwake(); });
      }, () => { micS.awake = false; paintAwake(); });
    } catch (err) { micS.awake = false; }
  }
  function wakeOff() { if (wakeL) { const l = wakeL; wakeL = null; l.release().catch(() => {}); } micS.awake = false; }
  function paintAwake() { const p = $('.wa-awake'); if (p) p.textContent = t(micS.awake ? 'rec.awake' : 'rec.keep'); }
  const recClock = () => { const s2 = micS.t0 ? Math.max(0, Math.floor((Date.now() - micS.t0) / 1000)) : 0; return `${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, '0')}`; };
  function liveTail() { const el = $('#ag-in'); const v = el ? el.value : ''; return v.length > 160 ? '…' + v.slice(-160) : v; }
  function liveBump() {
    const p = $('#rec-txt'); if (p) p.textContent = liveTail() || t('rec.speak');
    const w = $('#rec-w'); micS.lively = true; if (w) w.classList.add('lively');
    clearTimeout(livelyT); livelyT = setTimeout(() => { micS.lively = false; const w2 = $('#rec-w'); if (w2) w2.classList.remove('lively'); }, 900);
  }
  function micSheet(id) {
    const msg = t(!voiceChecked ? 'mic.checking' : inClaudeV ? 'mic.sheet.claude' : 'mic.sheet.web');
    if (id === 'ag-in') { micS.sheet = msg; micS.noteFor = null; micS.note = null; } else { micS.noteFor = id; micS.note = msg; }
  }
  function initVoice() {
    const lang = S && S.lang === 'en' ? 'en' : 'pt';
    if (!VS) { stt = null; return; }
    const mode = VS.pickSTTMode({ native: sttNs, inClaude: inClaudeV, win: window, doc: document });
    stt = VS.createSTT({ mode, native: sttNs, lang });
  }
  function getTTS() {
    if (!tts && self.FBCTTS) {
      const meta = document.querySelector('meta[name="fbc-tts"]');
      const want = S.lang === 'pt' ? /^pt/i : /^en/i;
      let local = false;
      try { local = 'speechSynthesis' in window && !!window.SpeechSynthesisUtterance && speechSynthesis.getVoices().some((v) => want.test(v.lang)); } catch (err) { local = false; }
      const mode = meta && meta.content === 'api' ? 'api' : local || !ttsNs ? 'browser' : 'artifact';
      tts = self.FBCTTS.createTTS({ mode, native: mode === 'artifact' ? ttsNs : null, lang: S.lang === 'pt' ? 'pt' : 'en' });
    }
    return tts;
  }
  const micOn = (id) => micS.for === id && micS.state !== 'idle';
  function micBtn(id, dis) {
    const on = micOn(id), off = !(stt && stt.available);
    return `<button type="button" class="mic${on ? ' on' : ''}${off ? ' off' : ''}" data-a="mic" data-v="${id}" aria-pressed="${on}" aria-label="${esc(t(on ? 'mic.stop' : 'mic.go'))}" title="${esc(t(on ? 'mic.stop' : 'mic.go'))}"${dis && !on ? ' disabled' : ''}>${on ? ICON.stopsq : ICON.mic}</button>`;
  }
  function micNote(id) {
    const live = micOn(id), txt0 = live ? t(micS.state === 'finishing' ? 'mic.fin' : 'mic.live') : micS.noteFor === id ? micS.note : '';
    return `<p class="micnote${live ? ' live' : ''}" id="mn-${id}" role="status" aria-live="polite"${txt0 ? '' : ' hidden'}>${esc(txt0 || '')}</p>`;
  }
  function paintMic() {
    if ($('#wa-comp')) paintComposer();
    $$('[data-a=mic]:not(.wa-send)').forEach((b) => { const w = document.createElement('div'); w.innerHTML = micBtn(b.dataset.v, b.disabled && !micOn(b.dataset.v)); b.replaceWith(w.firstChild); });
    $$('.micnote').forEach((p) => { const w = document.createElement('div'); w.innerHTML = micNote(p.id.slice(3)); p.replaceWith(w.firstChild); });
  }
  const joinTxt = (base, add) => { const a = String(add || ''); if (!a.trim()) return base; if (!base.trim()) return a.trim(); return /\s$/.test(base) || /^\s/.test(a) ? base + a : base + ' ' + a; };
  function syncInput(el) {
    if (el.id === 'ag-in') {
      if (el.value.length > AG_MAX) el.value = el.value.slice(0, AG_MAX);
      ui.ag = Object.assign(ui.ag || {}, { draft: el.value });
      const comp = $('#wa-comp'); if (comp && !micOn('ag-in')) { comp.classList.toggle('has', !!el.value.trim()); sizeComposer(); }
    }
    if (el.id === 'adv-q') ui.advq = el.value;
    if (el.id === 'xr-in' && ui.xr) ui.xr.draft = el.value;
    if (el.id === 'eng-in' && S.eng) { S.eng.draft = el.value; save(); }
  }
  const MIC_ERR = { not_granted: 'mic.denied', rate_limited: 'mic.busy', no_speech: 'mic.nospeech', time_limit: 'mic.limit', upstream_error: 'mic.err', hidden: 'rec.hidden', viewer_stopped: 'rec.hidden' };
  function micReasonNote(id, reason) {
    if (reason === 'unavailable') { stt = VS ? VS.createSTT({ mode: null }) : null; micSheet(id); return; }
    if (MIC_ERR[reason]) { micS.note = t(MIC_ERR[reason]); micS.noteFor = id; }
  }
  function micToggle(id) {
    const el = $('#' + id);
    if (!el) return;
    if (micOn(id)) { if (stt) stt.stop(); return; }
    if (!stt || !stt.available) { micSheet(id); paintMic(); return; }
    if (micS.state !== 'idle') stt.stop();
    const sid = ++micS.sid; // a new recording; anything from an older one is ignored
    const p = stt.start({ // straight from the click: nothing is awaited before it
      onPartial: (tx) => { const e2 = $('#' + micS.for); if (!e2 || micS.discard || sid !== micS.sid) return; e2.value = joinTxt(micS.base, tx ? ' ' + tx : ''); syncInput(e2); liveBump(); },
      onFinal: (tx) => { if (micS.discard || sid !== micS.sid) return; const e2 = $('#' + micS.for); micS.base = joinTxt(micS.base, tx); micS.voice[micS.for] = true; if (e2) { e2.value = micS.base; syncInput(e2); } liveBump(); },
      onState: (st, reason) => {
        const who = micS.for, was = micS.state;
        micS.state = st;
        if (st === 'idle') {
          micS.for = null; micS.discard = false; micS.t0 = 0; clearInterval(recTick); wakeOff();
          if (who) micReasonNote(who, reason);
          const send = micS.sendAfter && who === 'ag-in'; micS.sendAfter = false;
          paintMic();
          if (send) { act('ag-send'); return; }
          const e2 = who && $('#' + who); if (e2 && !micS.note && !micS.sheet && finePtr()) e2.focus();
          return;
        }
        if (st === 'finishing') { paintMic(); return; }
        if (who !== 'ag-in' || !$('#rec-w')) paintMic();
      },
    });
    if (tts) tts.stop(); sayKey = null; paintSay();
    micS.for = id; micS.base = el.value; micS.orig = el.value; micS.discard = false; micS.noteFor = null; micS.note = null; micS.sheet = null; micS.sendAfter = false;
    if (micS.state === 'idle') micS.state = 'starting';
    micS.t0 = Date.now(); clearInterval(recTick);
    recTick = setInterval(() => { const tEl = $('#rec-t'); if (tEl) tEl.textContent = recClock(); }, 500);
    wakeOn();
    paintMic();
    p.catch((err) => {
      const code = err && err.code;
      if (code === 'stopped') return;
      micS.state = 'idle'; micS.for = null; micS.t0 = 0; micS.sendAfter = false; clearInterval(recTick); wakeOff();
      if (code === 'dismissed' || code === 'no_gesture') { paintMic(); return; }
      micReasonNote(id, code === 'invalid_argument' ? 'upstream_error' : code);
      paintMic();
    });
  }
  function micHalt() { if (stt && micS.state !== 'idle') { micS.discard = true; stt.stop(); } }
  /* After a send: stop listening, drop what was heard, and start from an empty box. The mic only comes back on a new tap. */
  function micDrop(id) { if (micS.for === id) { micS.sid++; micHalt(); micS.base = ''; micS.orig = ''; } micS.voice[id] = false; }
  // Read aloud
  function sayBtn(key) {
    const on = sayKey === key;
    return `<span class="sayw"><button type="button" class="spk${on ? ' on' : ''}" data-a="say" data-v="${key}" aria-pressed="${on}">${on ? ICON.stopsq : ICON.speaker}<span>${t(on ? 'say.stop' : 'say.go')}</span></button><small class="saynote" role="status" hidden></small></span>`;
  }
  function paintSay() {
    $$('[data-a=say]').forEach((b) => { const on = b.dataset.v === sayKey; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.innerHTML = (on ? ICON.stopsq : ICON.speaker) + `<span>${t(on ? 'say.stop' : 'say.go')}</span>`; });
  }
  function sayNote(key, msg) {
    // No disclaimer under the bubble: the button says "no voice here" for a moment; the reason stays for screen readers only.
    const b = $$('[data-a=say]').find((x) => x.dataset.v === key);
    if (!b) return;
    b.setAttribute('aria-label', msg); b.classList.add('na');
    b.innerHTML = ICON.speaker + `<span>${t('say.na')}</span>`;
    clearTimeout(b._na); b._na = setTimeout(() => { b.classList.remove('na'); b.removeAttribute('aria-label'); paintSay(); }, 2500);
  }
  function sayTextOf(key) {
    if (key === 'adv') return ui.adv && ui.adv.res ? ui.adv.res.answer : '';
    if (/^eng:/.test(key)) { const m = S.eng && S.eng.msgs && S.eng.msgs[+key.slice(4)]; return m && m.role === 'engineer' ? m.text : ''; }
    const c = curCase(), m = c && c.chat && c.chat[+key.split(':')[1]];
    if (!m) return '';
    return [m.text].concat((m.q || []).map((q, i) => `${i + 1}. ${q}`)).join(' ');
  }
  function say(key) {
    const T = getTTS();
    if (!T) return;
    if (sayKey === key) { T.stop(); sayKey = null; paintSay(); return; }
    micHalt();
    if (T.muted) T.setMuted(false);
    if (!T.canSpeak) { sayNote(key, t(T.mode === 'artifact' ? 'say.denied' : inClaudeV ? 'say.off.claude' : 'say.off.web')); return; }
    const segs = saySegs(key);
    if (segs && segs.length) {
      sayKey = key; paintSay();
      let k = 0;
      const fin = () => { setSpk(null); if (sayKey === key) { sayKey = null; paintSay(); } };
      const next = () => {
        if (sayKey !== key) return;
        if (k >= segs.length) return fin();
        const sg = segs[k++];
        setSpk(sg.role);
        T.speak(sg.text, { voice: VOX[sg.role], onEnd: next, onCancel: fin, onFallback: () => { T.stop(); fin(); sayNote(key, t(T.mode === 'artifact' && !T.canSpeak ? 'say.denied' : 'say.novoice')); } });
      };
      next();
      return;
    }
    const text = sayTextOf(key);
    if (!text) return;
    sayKey = key; paintSay();
    const done = () => { if (sayKey === key) { sayKey = null; paintSay(); } };
    T.speak(text, { onEnd: done, onCancel: done, onFallback: () => { T.stop(); done(); sayNote(key, t(T.mode === 'artifact' && !T.canSpeak ? 'say.denied' : 'say.novoice')); } });
  }
  function readTog() {
    return `<label class="readtog"><input type="checkbox" id="readtog"${S.read ? ' checked' : ''}> ${ICON.speaker}<span>${t('say.read')}</span></label>`;
  }

  /* ---------- narrated briefing ---------- */
  const briefCache = {};
  function mainLever(c, e) {
    if (e.v === 'green') return t('bf.lv.green', pct(e.be, 1));
    const opts = biz(c) ? ['P', 'Cu', 'V', 'I'] : ['Cp', 'V', 'I'];
    let best = null;
    for (const k of opts) {
      if (k === 'I' && !E.capex(c)) continue;
      const r = E.solve(c, { kpi: 'green', solve: k });
      if (r.value == null) continue;
      const cur = E.curSolve(c, k);
      if (!cur) continue;
      const rel = Math.abs(r.value - cur) / cur;
      if (!best || rel < best.rel) best = { k, rel, value: r.value };
    }
    if (!best) return t('bf.lv.none');
    const v = best.k === 'V' ? `${nf(best.value)}\u00a0${t('u.peryr')}` : money(best.value, c, best.value < 1000);
    return t(E.SOLVE[best.k].dir > 0 ? 'bf.lv.up' : 'bf.lv.down', t('sv.' + best.k).toLowerCase(), v);
  }
  function briefFacts(c) {
    const e = blank(E.evalCase(c)), e20 = E.evalCase(c, 0.2).at, e30 = E.evalCase(c, 0.3).at;
    const pb = e.base.pb;
    return {
      lang: S.lang, name: caseName(c), kind: t('tpl.' + c.tpl), verdict: e.v, verdictText: t('v.' + e.v).toUpperCase(),
      npv: money(e.base.npv, c), payback: pb != null ? `${t('bf.month', pb)} (${pbLong(pb)})` : t('bf.nopb'), paybackMonth: pb,
      capex: money(e.I, c), leadTime: mos(e.LT), ramp: mos(e.R), rate: `${nf(c.r, 1)}% ${t('ag.pa')}`, horizon: plur(c.H, 'n.yr1', 'n.yrs'),
      npv20: money(e20.npv, c), npv30: money(e30.npv, c), breakEven: pct(e.be, 1), monthly: money(e.monthly, c) + t('u.mo'),
      lever: e.v === 'none' ? '' : mainLever(c, e), ref: t('bf.ref'),
      speakers: briefSpeakers(c).map((r, i) => `${['verdict', 'invest', 'payback', 'risk', 'action'][i]}: ${seatName(r)}`).join('; '),
    };
  }
  function briefTemplates(f, e) {
    const V = f.verdict;
    const s1 = V === 'none' ? t('bf.t1.none') : t('bf.t1.' + V, f.name, f.verdictText, f.breakEven);
    const s2 = (e.I > 0 ? t('bf.t2', f.capex) : t('bf.t2.0')) + ' ' + (e.LT ? t(e.R ? 'bf.t2.wr' : 'bf.t2.w', f.leadTime, f.ramp) : t(e.R ? 'bf.t2.r' : 'bf.t2.now', f.ramp));
    const s3 = f.paybackMonth != null ? t('bf.t3', f.paybackMonth, pbLong(f.paybackMonth), f.horizon, f.npv) : !(e.I > 0) ? t('bf.t3.ni', f.horizon, f.npv) : t('bf.t3.no', f.horizon, f.npv);
    const s4 = t('bf.t4', f.npv20, f.npv30, f.breakEven);
    const s5 = f.lever ? t(V === 'green' ? 'bf.t5.g' : 'bf.t5', f.lever) : t('bf.t5.none');
    return [s1, s2, s3, s4, s5].map((n, i) => ({ id: ['verdict', 'invest', 'payback', 'risk', 'action'][i], title: t('bf.h' + (i + 1)), narration: n, auto: true }));
  }

  function openBrief(autoplay) {
    const c = curCase();
    if (!c) return;
    const f = briefFacts(c), key = JSON.stringify(f);
    micHalt(); if (tts) tts.stop(); sayKey = null;
    getTTS();
    if (autoplay && tts && tts.mode === 'browser' && 'speechSynthesis' in window && window.SpeechSynthesisUtterance) {
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (err) { /* priming only */ }
    }
    const cached = briefCache[key];
    briefState = { cid: c.id, f, key, slides: withFinds(c, cached || briefTemplates(f, blank(E.evalCase(c)))), i: 0, playing: false, speaking: false, word: -1, loading: !cached && !!agent, fallback: false, open: true };
    paintBrief(true);
    if (!cached && agent) {
      const st = briefState;
      agent.briefing(f).then((s) => {
        const tp = briefTemplates(f, blank(E.evalCase(c)));
        const slides = tp.map((d, i) => {
          const a = s.slides[i];
          return a && a.narration && self.FBCAgent.narrationUsesOnlyFacts(a.narration, f) ? { id: d.id, title: a.title || d.title, narration: a.narration, auto: false } : d;
        });
        briefCache[key] = slides;
        if (briefState !== st) return;
        st.slides = withFinds(c, slides); st.loading = false;
        paintBrief();
        if (autoplay) briefPlay();
      }).catch(() => { if (briefState !== st) return; st.loading = false; paintBrief(); if (autoplay) briefPlay(); });
    } else if (autoplay) briefPlay();
  }
  function closeBrief() {
    if (tts) tts.stop();
    briefState = null;
    const ov = $('#brief'); if (ov) { ov.hidden = true; ov.innerHTML = ''; }
    document.body.classList.remove('rp-open');
  }

  function briefVisual(c, e, f, id) {
    const W = 320, H = 170;
    if (id === 'verdict') {
      return `<div class="bfseal v-${f.verdict}"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" class="sring"/><circle cx="100" cy="100" r="74" class="sfill"/><path d="M100 30 160.6 65v70L100 170 39.4 135V65Z" class="shex"/></svg><b>${esc(f.verdictText)}</b></div>`;
    }
    if (id === 'invest') {
      const Hi = 190, ax = Hi - 52;
      const N = Math.min(e.N, Math.max(12, e.LT + e.R + 6)), X = (m) => 24 + (m / N) * (W - 40);
      const band = e.LT ? `<rect x="${X(0.5)}" y="24" width="${(X(e.LT + 0.5) - X(0.5)).toFixed(1)}" height="${ax - 24}" class="bfband"/><text x="${((X(0.5) + X(e.LT + 0.5)) / 2).toFixed(1)}" y="40" class="bft" text-anchor="middle">${esc(f.leadTime)}</text>` : '';
      const ramp = e.R ? `<rect x="${X(e.LT + 0.5)}" y="24" width="${(X(e.LT + e.R + 0.5) - X(e.LT + 0.5)).toFixed(1)}" height="${ax - 24}" class="bframp"/>` : '';
      return `<svg class="bfsvg" viewBox="0 0 ${W} ${Hi}" role="img" aria-label="${esc(t('bf.h2'))}">${band}${ramp}<line x1="20" x2="${W - 10}" y1="${ax}" y2="${ax}" class="bfax"/>
        <rect x="${X(0) - 9}" y="${ax}" width="18" height="0" class="bfcx"><animate attributeName="height" from="0" to="30" dur=".8s" fill="freeze"/></rect>
        <text x="${X(0) + 16}" y="${ax + 16}" class="bfs bfm0">${esc(t('bf.m0'))}</text><text x="${X(0) + 16}" y="${ax + 36}" class="bft neg bfcap0">${esc(f.capex)}</text></svg>`;
    }
    if (id === 'payback') {
      const cum = e.base.cum, N = e.N;
      let mn = Math.min(0, ...cum), mx = Math.max(0, ...cum); const pd = (mx - mn) * 0.12 || 1; mn -= pd; mx += pd;
      const X = (m) => 16 + (m / N) * (W - 32), Y = (v) => 14 + ((mx - v) / (mx - mn)) * (H - 40);
      const pts = cum.map((v, m) => `${X(m).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
      const pb = e.base.pb, mk2 = pb != null ? `<line x1="${X(pb).toFixed(1)}" x2="${X(pb).toFixed(1)}" y1="12" y2="${H - 22}" class="bfpbl"/><circle cx="${X(pb).toFixed(1)}" cy="${Y(0).toFixed(1)}" r="7" class="bfpbd"/><text x="${Math.min(W - 70, X(pb) + 8).toFixed(1)}" y="${(Y(0) - 12).toFixed(1)}" class="bft pos">${esc(t('bf.month', pb))}</text>` : '';
      return `<svg class="bfsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('bf.h3'))}"><line x1="10" x2="${W - 10}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="bfax"/><polyline points="${pts}" class="bfcurve" pathLength="1"/>${mk2}</svg>`;
    }
    if (id === 'risk') {
      const rows = [[t('rp.base'), e.base.npv], ['−20%', E.evalCase(c, 0.2).at.npv], ['−30%', E.evalCase(c, 0.3).at.npv]];
      const mx = Math.max(1, ...rows.map((r) => Math.abs(r[1]))), mid = W / 2;
      return `<svg class="bfsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('bf.h4'))}"><line x1="${mid}" x2="${mid}" y1="8" y2="${H - 8}" class="bfax"/>${rows.map((r, i) => {
        const w = (Math.abs(r[1]) / mx) * (W / 2 - 70), y = 18 + i * 50, x = r[1] >= 0 ? mid : mid - w;
        return `<text x="8" y="${y + 18}" class="bfs">${esc(r[0])}</text><rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="26" rx="5" class="${r[1] >= 0 ? 'bfpos' : 'bfneg'}" style="animation-delay:${i * 0.25}s"/><text x="${(r[1] >= 0 ? mid + w + 6 : mid - w - 6).toFixed(1)}" y="${y + 18}" class="bft ${r[1] >= 0 ? 'pos' : 'neg'}" text-anchor="${r[1] >= 0 ? 'start' : 'end'}">${esc(money(r[1], c))}</text>`;
      }).join('')}</svg>`;
    }
    return `<div class="bflever">${ICON.spark}<p>${esc(f.lever || t('bf.lv.none'))}</p></div>${findsVisual(c)}<div class="bfx"><button class="btn" data-a="bf-x" data-v="chart">${ICON.chart}<span>${t('bf.x.explore')}</span></button><button class="btn" data-a="bf-x" data-v="live">${ICON.live}<span>${t('bf.x.live')}</span></button><button class="btn" data-a="bf-x" data-v="adjust">${ICON.edit}<span>${t('bf.x.adjust')}</span></button><button class="btn pri" data-a="bf-x" data-v="report">${ICON.report}<span>${t('bf.x.report')}</span></button></div>`;
  }

  function paintBrief(focus) {
    const ov = $('#brief'), B = briefState;
    if (!ov || !B) return;
    const c = S.cases.find((x) => x.id === B.cid);
    if (!c) return closeBrief();
    const e = blank(E.evalCase(c)), s = B.slides[B.i], last = B.i === B.slides.length - 1;
    const words = s.narration.split(/(\s+)/);
    let wi = -1;
    const cap = words.map((w) => (/^\s+$/.test(w) ? w : `<span${++wi === B.word ? ' class="on"' : ''}>${esc(w)}</span>`)).join('');
    const rate = tts ? tts.rate : 1, muted = tts ? tts.muted : false;
    ov.innerHTML = `<div class="bfin" role="dialog" aria-modal="true" aria-labelledby="bf-title">
      <div class="bftop">${brandEmblem(26)}<span class="kick">${t('bf.kick')} · ${B.i + 1}/${B.slides.length}</span><span class="grow"></span><button class="hb" data-a="bf-close" id="bf-close" aria-label="${esc(t('bf.close'))}">✕</button></div>
      <div class="bfdots">${B.slides.map((x, i) => `<button class="${i === B.i ? 'on' : i < B.i ? 'done' : ''}" data-a="bf-go" data-v="${i}" aria-label="${esc(t('bf.h' + (i + 1)))}"></button>`).join('')}</div>
      ${briefChairs(c, B.i)}
      <div class="bfslide s-${s.id}"><span class="bfk">${t('bf.h' + (B.i + 1))} · ${esc(seatName(briefSpeakers(c)[B.i] || 'narr'))}</span><h2 id="bf-title">${esc(s.title || t('bf.h' + (B.i + 1)))}</h2><div class="bfvis">${briefVisual(c, e, B.f, s.id)}</div></div>
      <div class="bfcap" aria-live="off"><p>${B.loading ? `<span class="spin"></span>${t('bf.load')}` : cap}</p><small class="mut">${B.loading ? '' : s.auto ? t('bf.auto') : t('bf.ai')}${B.fallback ? ' · ' + t('bf.novoice') : ''}</small></div>
      <div class="bfctl" role="group" aria-label="${esc(t('bf.controls'))}">
        <button class="hb" data-a="bf-prev"${B.i === 0 ? ' disabled' : ''} aria-label="${esc(t('bf.prev'))}">‹</button>
        <button class="hb play" data-a="bf-play"${B.loading ? ' disabled' : ''} aria-label="${esc(t(B.playing ? 'bf.pause' : 'bf.play'))}">${B.playing ? '❚❚' : '▶'}</button>
        <button class="hb" data-a="bf-next"${last ? ' disabled' : ''} aria-label="${esc(t('bf.next'))}">›</button>
        <button class="hb" data-a="bf-mute" aria-pressed="${muted}" aria-label="${esc(t('bf.mute'))}">${muted ? t('bf.muted') : t('bf.sound')}</button>
        <button class="hb" data-a="bf-rate" aria-label="${esc(t('bf.rate'))}">${String(rate).replace('.', S.lang === 'pt' ? ',' : '.')}x</button>
      </div></div>`;
    ov.hidden = false; B.painted = B.i;
    document.body.classList.add('rp-open');
    if (focus) { const b = $('#bf-close'); if (b) b.focus(); }
  }
  function briefChairs(c, i) {
    const sp = briefSpeakers(c), roles = sp.filter((r, k) => r !== 'narr' && sp.indexOf(r) === k);
    if (!roles.length) return '';
    return `<div class="bfch" aria-hidden="true">${roles.map((r) => `<span class="chair${sp[i] === r ? ' spk' : ''}"><span class="cs">${seatSvg(r)}</span><span class="plate">${esc(seatName(r))}</span></span>`).join('')}</div>`;
  }
  function paintCtl() {
    const B = briefState, ov = $('#brief');
    if (!B || !ov) return;
    const pb = $('[data-a="bf-play"]', ov), mb = $('[data-a="bf-mute"]', ov), rb = $('[data-a="bf-rate"]', ov);
    if (pb) { pb.textContent = B.playing ? '❚❚' : '▶'; pb.setAttribute('aria-label', t(B.playing ? 'bf.pause' : 'bf.play')); }
    if (mb && tts) { mb.textContent = tts.muted ? t('bf.muted') : t('bf.sound'); mb.setAttribute('aria-pressed', String(tts.muted)); }
    if (rb && tts) rb.textContent = String(tts.rate).replace('.', S.lang === 'pt' ? ',' : '.') + 'x';
  }
  function briefSpeak() {
    const B = briefState;
    if (!B || !tts) return;
    const my = B.i, s = B.slides[my];
    const repaint = B.painted !== my;
    B.speaking = true; B.word = -1; B.fallback = false;
    if (repaint) { B.painted = my; paintBrief(); } else { paintCtl(); $$('#brief .bfcap p span').forEach((el) => el.classList.remove('on')); }
    const cc = S.cases.find((x) => x.id === B.cid), who = cc ? briefSpeakers(cc)[my] : 'narr';
    tts.speak(s.narration, {
      voice: VOX[who],
      onBoundary: (ci) => {
        if (!briefState || briefState.i !== my) return;
        const spoken = self.FBCTTS.toSpeech(s.narration, S.lang === 'pt' ? 'pt' : 'en');
        const n = spoken.slice(0, ci).split(/\s+/).filter(Boolean).length;
        B.word = n; $$('#brief .bfcap p span').forEach((el, i) => el.classList.toggle('on', i === n));
      },
      onFallback: () => { if (briefState && briefState.i === my) { B.fallback = !tts.muted; const sm = $('#brief .bfcap small'); if (sm && B.fallback) sm.textContent += ' · ' + t('bf.novoice'); } },
      onEnd: () => {
        if (!briefState || briefState.i !== my) return;
        B.speaking = false; B.word = -1;
        if (B.playing && B.i < B.slides.length - 1) setTimeout(() => { if (briefState === B && B.playing && B.i === my) { B.i++; briefSpeak(); } }, 650);
        else { B.playing = false; paintCtl(); }
      },
    });
  }
  function briefPlay() {
    const B = briefState;
    if (!B || B.loading) return;
    if (!tts) { B.playing = false; paintBrief(); return; }
    if (B.playing) { B.playing = false; tts.pause(); paintCtl(); return; }
    B.playing = true;
    if (B.speaking) { tts.resume(); paintCtl(); } else briefSpeak();
  }
  function briefGo(i) {
    const B = briefState;
    if (!B) return;
    B.i = Math.max(0, Math.min(B.slides.length - 1, i));
    if (tts) tts.stop();
    B.speaking = false; B.word = -1; B.painted = B.i;
    paintBrief();
    if (B.playing) briefSpeak();
  }

  /* ---------- report ---------- */
  /* ---------- V6: decision memo & basis of estimate. Three A4 pages, vector charts from report.js, every section titled by its conclusion. ---------- */
  const SVGR = self.FBCSVG;
  const SRC_COL = { quote: '#0F766E', hist: '#0E7490', analog: '#B45309', expert: '#B91C1C', ai: '#6D28D9', none: '#94A3B8' };
  const confCol = (r) => (r <= 0.1 ? '#0F766E' : r <= 0.25 ? '#334155' : r <= 0.35 ? '#B45309' : '#B91C1C');
  function decisionOf(e, mc) {
    if (e.v === 'none') return 'wait';
    const p = mc ? mc.probPositivePct : 0;
    if (e.v === 'green') return p >= 70 ? 'go' : 'cond';
    if (e.v === 'amber') return 'cond';
    return p >= 30 ? 'wait' : 'no';
  }
  const DEC_COL = { go: 'pos', cond: 'att', wait: 'att', no: 'neg' };
  function l2Of(c) {
    const d = { to: '', from: '', esg: { peo: '', pla: '', pro: '' }, radar: { on: false, v: [0, 0, 0, 0, 0] }, stk: [], cmp: [], raci: [] };
    c.l2 = Object.assign(d, c.l2 || {});
    c.l2.esg = Object.assign({ peo: '', pla: '', pro: '' }, c.l2.esg || {});
    c.l2.radar = Object.assign({ on: false, v: [0, 0, 0, 0, 0] }, c.l2.radar || {});
    for (const k of ['stk', 'cmp', 'raci', 'team', 'acts']) if (!Array.isArray(c.l2[k])) c.l2[k] = [];
    c.l2.own = c.l2.own && typeof c.l2.own === 'object' ? c.l2.own : {};
    if (!Array.isArray(c.l2.apv) || c.l2.apv.length !== 3) c.l2.apv = [0, 1, 2].map((i) => Object.assign({ n: '', st: '', dt: '' }, (Array.isArray(c.l2.apv) && c.l2.apv[i]) || {}));
    return c.l2;
  }
  function itemLabel(c, x) {
    const bk = { sub: 'subs', tool: 'subs', fixa: 'fixed', fixp: 'fixed' }[x.k] || x.k;
    let n = x.k === 'Ca' || x.k === 'Cp' ? coreLabel(c, x.k) : x.k === 'Cu' ? t('f.Cu') : x.name ? x.name : t('b.' + bk);
    if (x.k === 'tool') n = t('sb.tool') + ' · ' + (x.name || t('b.subs'));
    else if (x.k === 'sub' && x.name) n = t('b.subs') + ' · ' + x.name;
    if (!biz(c) && sidesOn(c) && (x.k === 'sub' || x.k === 'fixa' || x.k === 'fixp' || x.k === 'tax' || x.k === 'freight') && x.side !== 'both') n += ' (' + t(x.side === 'a' ? 'mm.sa' : 'mm.sp') + ')';
    return n;
  }
  function drvLabel(c, k) {
    if (k === 'Ca' || k === 'Cp') return coreLabel(c, k);
    return t({ P: 'f.P', Cu: 'f.Cu', V: biz(c) ? 'f.bV' : 'f.V', capex: 'sv.I', LT: biz(c) ? 'f.bLT' : 'f.LT' }[k] || 'mm.dr.' + k);
  }
  function drvVal(c, k, v) {
    if (v == null) return t('mm.sw.none');
    if (k === 'V') return nf(v) + '\u00a0' + t('u.peryr');
    if (k === 'LT') return mos(Math.round(v));
    if (k === 'capex') return money(v, c);
    return money(v, c, true) + (k === 'fixp' || k === 'fixa' ? t('u.mo') : t('u.pc'));
  }
  /* V6.2: the case team. Names live in this case, on this device; the memo shows who answers for each action and who reviewed and approved. */
  const ownSlot = (c, k) => { const m = /^own\.([^.]+)\./.exec(k); if (m) { const o = l2Of(c).own; if (!o[m[1]] || typeof o[m[1]] !== 'object') o[m[1]] = { n: '', dt: '' }; } };
  const teamOf = (c) => l2Of(c).team.filter((x) => String(x.n || '').trim());
  const whoTxt = (c, n) => { const m = teamOf(c).find((x) => x.n === n); return n ? (m && String(m.f || '').trim() ? `${n} (${m.f})` : n) : ''; };
  const dmy = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? (S.lang === 'pt' ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : d) : '');
  function memoData(c) {
    const e = blank(E.evalCase(c)), f = e.base.f, mc = e.v === 'none' ? null : mcOf(c);
    const irr = E.irrAnnual(f), dpb = E.discountedPaybackMonth(f, c.r, e.Dv > 0), pi = E.profitabilityIndex(e.base.npv, e.It);
    const i = Math.pow(1 + num(c.r) / 100, 1 / 12) - 1, disc = [];
    let s = 0;
    f.forEach((v, m) => { s += v / Math.pow(1 + i, m); disc.push(s); });
    return { e, mc, irr, dpb, pi, disc, dec: decisionOf(e, mc), q: E.estimateQualitySummary(c), wf: E.waterfallPV(c), tor: E.tornadoDrivers(c, 5), sw: E.switchoverPoints(c), res: E.reserves(c), pert: E.pertOf(c) };
  }
  const atT = (s) => `<h2 class="at">${esc(s)}</h2>`;
  const orList = (a) => { try { return new Intl.ListFormat(loc(), { type: 'disjunction' }).format(a); } catch (err) { return a.join(', '); } };
  /* Yearly amounts under 2 million stay in thousands, so a column adds up at a glance (R$ 1.140,0 mil next to R$ 960,0 mil). */
  function moneyK(v, c) {
    const a = Math.abs(+v || 0);
    if (a < 1000 || a >= 2e6) return money(v, c);
    return minus(new Intl.NumberFormat(loc(), { style: 'currency', currency: (c && c.cur) || 'USD', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format((+v || 0) / 1000)) + t('u.k');
  }
  /* Who owns each risk in the memo when nobody was named: the area that can act on its theme. */
  const OWN_T = { capex_unit: 'engbuy', lt_h: 'eng', lt_half: 'eng', maint: 'eng', sub_div_a: 'eng', sub_div_p: 'eng', slack: 'sales', funnel: 'sales', freq: 'sales', freq_ticket: 'sales', base_small: 'sales',
    capex_share: 'finbuy', transit_cap: 'finbuy', imp_transit: 'finbuy', wait_cash: 'finbuy', cost_up: 'buy', cost_up_wc: 'buy', saving_low: 'buy', imp_tax: 'buy', imp_freight: 'buy', price_cost: 'buy' };
  const ownTheme = (a) => t('own.' + (OWN_T[a.id] || ({ eng: 'eng', ops: 'ops', fin: 'fin' }[a.role] || 'fin')));
  /* Memo severity: high when the engine already says red, or when the case crosses one of three lines:
     P(NPV < 0) of 30% or more (for the risks about volume and paying off the investment), volume slack of 5% or less, or investment of 65% or more of all the case generates. */
  const NPV_RISKS = ['capex_unit', 'slack', 'npv_neg', 'pb_late', 'pb_none', 'funnel', 'base_small'];
  /* What the NPV simulation really does with the lead time and the transit, so the note on page 3 and the annex on page 4 say the same thing. */
  function ltSim(c) {
    const q = E.pertOf(c);
    if (q) return { pert: true, o: Math.max(0, Math.round(num(q.O))), m: Math.max(0, Math.round(num(q.M))), p: Math.max(0, Math.round(num(q.P))) };
    const L0 = E.lt(c), r = E.rangeOf(c, 'core.LT');
    return { pert: false, r, l0: L0, lo: Math.max(0, Math.round(L0 * (1 - r))), hi: Math.max(0, Math.round(L0 * (1 + r))) };
  }
  function ltRange(c) {
    const s = ltSim(c);
    if (s.pert) return t('mm.au.r3', s.o, s.p);
    return s.lo === s.hi ? t('mm.au.rfx', s.l0) : t('mm.au.rlt', Math.round(s.r * 100), s.lo, s.hi);
  }
  function mcNote(c, n) {
    const s = ltSim(c), tr = !biz(c) && c.blocks.transit && c.blocks.transit.on;
    const lt = s.pert ? t('mm.mc.lt3', s.o, s.m, s.p) : s.lo === s.hi ? t('mm.mc.ltf', s.l0, Math.round(s.r * 100)) : t('mm.mc.ltr', Math.round(s.r * 100), s.lo, s.hi, s.l0);
    return [t('mm.mc.lg', nf(n)), lt, tr ? t('mm.mc.trf') : '', t('mm.mc.ind')].filter(Boolean).join(' ');
  }
  function memoSev(c, a, D) {
    if (a.sev === 'red') return 'hi';
    const pNeg = D.mc ? 100 - D.mc.probPositivePct : null, I = E.capex(c), sh = D.e.base.net + I > 0 ? I / (D.e.base.net + I) : 0;
    if (pNeg != null && pNeg >= 30 && NPV_RISKS.includes(a.id)) return 'hi';
    if (a.id === 'slack' && D.e.be <= 0.05) return 'hi';
    if (a.id === 'capex_share' && sh >= 0.65) return 'hi';
    return 'md';
  }
  const pbMemo = (pb) => (pb == null ? t('pb.none') : `${t('mo.m', pb)} · ${pbF(pb)}`);
  function reportHTML(c) {
    const D = memoData(c), e = D.e, L = l2Of(c), B = biz(c), q = D.q, N = e.N, fmt = (v) => money(v, c);
    const date = new Date().toLocaleDateString(loc(), { day: '2-digit', month: 'long', year: 'numeric' });
    const rev = revLabel(c), cls = t('q.' + q.cls), band = '±' + Math.round(q.band * 100) + '%';
    const decT = t('mm.d.' + D.dec), col = DEC_COL[D.dec];
    /* page 1 */
    const strip = [[t('mm.to'), L.to], [t('mm.from'), L.from], [t('mm.date'), date], [t('mm.base'), `${c.cur} · ${t('f.r')} ${c.r}% · ${c.H} ${t('years')}`], [t('mm.prec'), `${cls} (${band})`]].filter(([, v]) => String(v || '').trim());
    const kp = [[t('k.npv'), money(e.base.npv, c, true), e.base.npv >= 0 ? 'pos' : 'neg'], [t('k.irr'), D.irr == null ? t('na') : pct(D.irr, 1), ''], [t('mm.pbs'), pbMemo(e.base.pb), ''],
      [t('k.dpb'), pbMemo(D.dpb), ''], [t('k.pi'), D.pi == null ? t('noinv') : nf(D.pi, 2), ''], [t('k.be'), e.v === 'none' ? '—' : `${pct(e.be, 1)} · ${nf(e.beV)}\u00a0${t('u.peryr')}`, e.be >= 0.3 ? 'pos' : e.be >= 0.1 ? 'att' : 'neg'],
      [t('mm.capex0'), money(e.It, c, true) + (D.res.on ? ` · ${t('mm.ceil')} ${money(D.res.capexCeilingTotal, c, true)}` : ''), '']];
    const kpis = `<div class="mk">${kp.map(([k, v, cc]) => `<div class="mkc"><span>${esc(k)}</span><b class="${cc}">${esc(v)}</b></div>`).join('')}</div>`;
    let sq = '';
    if (!B) {
      const a = E.landedA(c), p = E.landedP(c, c.core.Cp), V = E.annV(c), r = num(c.r) / 100, tr = c.blocks.transit || {};
      const dA = tr.on ? num(tr.Da) : 0, dP = tr.on ? num(tr.Dp) : 0, stA = (a * V * dA) / 365, stP = (p * V * dP) / 365;
      const fa = E.fixedSum ? E.fixedSum(c, 'a') * 12 : 0, fp = E.fixedSum ? E.fixedSum(c, 'p') * 12 : 0;
      const mg = c.blocks.margin && c.blocks.margin.on ? num(c.blocks.margin.Vx) * (num(c.blocks.margin.P) - num(c.blocks.margin.Cu)) : 0;
      const totA = a * V + stA * r + fa, totP = p * V + stP * r + fp, dfm = (x, y) => moneyK(y - x, c);
      const hasAd = (() => { const x = E.adders(c, 'a'), y = E.adders(c, 'p'); return !!(x.p || x.u || y.p || y.u); })();
      const rows = [[t('mm.sq.pc') + (hasAd ? '\u00b9' : ''), money(a, c, true), money(p, c, true), money(p - a, c, true)], [t('mm.sq.yr2', nf(V)), moneyK(a * V, c), moneyK(p * V, c), dfm(a * V, p * V)]];
      if (tr.on) {
        rows.push([t('mm.sq.tr') + '\u00b2', t('mm.sq.trv', nf(dA), moneyK(stA, c)), t('mm.sq.trv', nf(dP), moneyK(stP, c)), t('mm.sq.trd', (dP - dA > 0 ? '+' : '') + nf(dP - dA))]);
        rows.push([t('mm.sq.trc', pct(r)), moneyK(stA * r, c), moneyK(stP * r, c), dfm(stA * r, stP * r)]);
      }
      if (fa || fp) rows.push([t('mm.sq.fixy'), moneyK(fa, c), moneyK(fp, c), dfm(fa, fp)]);
      rows.push([t('mm.sq.tot'), moneyK(totA, c), moneyK(totP, c), dfm(totA, totP), 'tot']);
      if (mg) rows.push([t('mm.sq.mg'), '', '', (mg > 0 ? '+' : '') + moneyK(mg, c)]);
      rows.push([t('mm.sq.ann'), '', '', (e.ann > 0 ? '+' : '') + moneyK(e.ann, c), 'res']);
      if (e.It) rows.push([t('mm.capex0'), '—', moneyK(e.It, c), moneyK(e.It, c)]);
      const parts = [[a * V - p * V, 'mm.sq.pp'], [(stA - stP) * r, 'mm.sq.pt'], [fa - fp, 'mm.sq.pf'], [mg, 'mm.sq.pm']].filter(([v]) => Math.abs(v) >= 0.5);
      const ad = E.adders(c, 'a'), adP = E.adders(c, 'p'), side = ad.p || ad.u ? ['a', ad, num(c.core.Ca), a] : ['p', adP, num(c.core.Cp), p];
      const fn = [];
      if (!E.useSubs(c, side[0]) && (side[1].p || side[1].u)) fn.push(t('mm.sq.fn1', sdName(c, side[0]), `${money(side[2], c, true)} × (1 + ${pct(side[1].p)})${side[1].u ? ' + ' + money(side[1].u, c, true) : ''} = ${money(side[3], c, true)}`));
      else if (hasAd) fn.push(t('mm.sq.fn1b'));
      if (tr.on) fn.push(t('mm.sq.fn2', pct(r)));
      sq = atT(p < a ? (parts.length > 1 && parts.every(([v]) => v > 0) ? t('mm.sq.at3', money(a - p, c, true), money(Math.abs(e.ann), c), parts.map(([v, k]) => t(k, money(v, c))).join(t('mm.sq.and'))) : t('mm.sq.at', money(a - p, c, true), money(Math.abs(e.ann), c))) : t('mm.sq.at2', money(Math.abs(p - a), c, true), money(Math.abs(e.ann), c))) +
        `<table class="tb mt cmpm"><thead><tr><th></th><th>${esc(sdName(c, 'a'))}</th><th>${esc(sdName(c, 'p'))}</th><th>${esc(t('mm.sq.d'))}</th></tr></thead><tbody>${rows.map((r) => `<tr${r[4] ? ` class="${r[4]}"` : ''}><th>${esc(r[0])}</th>${r.slice(1, 4).map((x, j) => `<td${j === 2 && r[4] === 'res' ? ` class="${e.ann >= 0 ? 'pos' : 'neg'}"` : ''}>${esc(x || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>` +
        (fn.length ? `<p class="mfn">${fn.map(esc).join('<br>')}</p>` : '');
    } else {
      const u = num(c.core.Cu) + E.subCost(c).total, pr = num(c.core.P);
      sq = atT(t('mm.sq.biz', money(pr - u, c, true), pr > 0 ? pct((pr - u) / pr, 1) : '—')) +
        `<table class="tb mt"><tbody><tr><th>${esc(t('f.P'))}</th><td>${esc(money(pr, c, true))}</td></tr><tr><th>${esc(t('f.Cu'))}</th><td>${esc(money(u, c, true))}</td></tr><tr><th>${esc(t('k.bann'))}</th><td>${esc(money(e.ann, c))}</td></tr></tbody></table>`;
    }
    const revs = revsOf(c).length > 1 ? `<div class="mrev">${revTable(c, 'tb mt')}</div>` : '';
    const wfItems = D.wf.items.map((x) => ({ label: t('wf.' + x.k), v: x.v }));
    const big = D.wf.items.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0];
    const wf = wfItems.length ? atT(t('mm.wf.at', money(e.base.npv, c), big ? t('wf.' + big.k) : '')) + SVGR.waterfall({ items: wfItems, total: { label: t('k.npv'), v: e.base.npv }, fmt, aria: t('mm.wf.t') }) : '';
    const cc = atT(e.base.pb != null ? t('mm.cc.at', pbF(e.base.pb), D.dpb != null ? pbF(D.dpb) : t('pb.none')) : t('mm.cc.at0')) +
      SVGR.cumCash({ nom: e.base.cum, disc: D.disc, lt: e.LT, ltLabel: t('mm.lt'), pb: e.base.pb, pbLabel: t('mm.pbs'), dpb: D.dpb, dpbLabel: t('k.dpb'), fmt, xl: (m) => (m ? t('cf.y', m / 12) : 'M0'), aria: t('mm.cc.t') }) +
      `<p class="lg"><i class="k1"></i>${esc(t('mm.nom'))}<i class="k2"></i>${esc(t('mm.disc'))}<i class="k3"></i>${esc(t('mm.lt'))}</p>`;
    const nm = caseName(c), norm = (x) => String(x || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const sub = [t('tpl.' + c.tpl), cityOf(c)].filter((x) => String(x || '').trim() && norm(x) !== norm(nm)).join(' · ');
    const p1 = `<section class="pg p1"><header class="mh"><div class="mhl"><span class="rpe">${brandEmblem(26, { mono: true })}</span><div><p class="rpk"><span class="rpt">${esc(t('mm.title'))}</span><span class="rpv">${esc(rev)}</span></p><h1>${esc(nm)}</h1>
        ${sub ? `<p class="rpm">${esc(sub)}</p>` : ''}</div></div><div class="mseal ${col}" role="img" aria-label="${esc(decT + ' · ' + t('v.' + e.v))}"><b>${esc(decT)}</b></div></header>
      ${strip.length ? `<div class="mstrip">${strip.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
      ${atT(t('mm.at', decT, money(e.base.npv, c), e.base.pb != null ? pbF(e.base.pb) : t('pb.none'), D.mc ? nf(D.mc.probPositivePct) + '%' : '—'))}${kpis}
      <div class="mblk">${sq}${revs}</div><div class="mblk">${wf}</div></section>`;
    /* page 2 */
    const tor = D.tor.rows.length ? `<div class="mblk">${atT(t('mm.tor.at', drvLabel(c, D.tor.rows[0].k), money(D.tor.rows[0].swing, c)))}${SVGR.tornado({ rows: D.tor.rows.map((r) => ({ label: `${drvLabel(c, r.k)} ±${Math.round(r.r * 100)}%`, lo: r.lo, hi: r.hi })), base: e.base.npv, baseL: t('mm.base0'), lowL: t('mm.low'), highL: t('mm.high'), fmt, aria: t('mm.tor.t') })}</div>` : '';
    const sws = D.sw.filter((x) => x.value != null);
    const swT = D.sw.length ? `<div class="mblk">${atT(sws.length ? (() => { const w0 = sws.slice().sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))[0]; return t(w0.delta < 0 ? 'mm.sw.atd' : 'mm.sw.atu', drvLabel(c, w0.k), pct(Math.abs(w0.delta), 1)); })() : t('mm.sw.at0'))}
      <table class="tb mt"><thead><tr><th>${esc(t('mm.sw.item'))}</th><th>${esc(t('mm.sw.base'))}</th><th>${esc(t('mm.sw.zero'))}</th><th>${esc(t('mm.sw.room'))}</th></tr></thead><tbody>${D.sw.map((x) => `<tr><th>${esc(drvLabel(c, x.k))}</th><td>${esc(drvVal(c, x.k, x.base))}</td><td>${esc(drvVal(c, x.k, x.value))}</td><td class="${x.delta == null ? '' : Math.abs(x.delta) < 0.1 ? 'neg' : Math.abs(x.delta) < 0.3 ? 'att' : 'pos'}">${x.delta == null ? '—' : esc((x.delta > 0 ? '+' : '−') + pct(Math.abs(x.delta), 1))}</td></tr>`).join('')}</tbody></table></div>` : '';
    const scn = [[-0.3, '−30%'], [-0.2, '−20%'], [0, t('rp.base')], [0.15, '+15%']].map(([d, l]) => { const x = d ? E.evalCase(c, -d).at : e.base; return [l, money(x.npv, c), x.pb == null ? t('pb.none') : pbF(x.pb), x.npv >= 0 ? t('rp.viable') : t('rp.not'), x.npv >= 0]; });
    const neg = scn.filter((x) => !x[4]).map((x) => x[0]);
    const scT = `<div class="mblk">${atT(neg.length ? t('mm.sc.at', orList(neg)) : t('mm.sc.at0'))}<table class="tb mt"><thead><tr><th>${esc(t('mm.sc.v'))}</th><th>${esc(t('k.npv'))}</th><th>${esc(t('k.pb'))}</th><th>${esc(t('rp.status'))}</th></tr></thead><tbody>${scn.map((x) => `<tr><th>${esc(x[0])}</th><td class="${x[4] ? 'pos' : 'neg'}">${esc(x[1])}</td><td>${esc(x[2])}</td><td>${esc(x[3])}</td></tr>`).join('')}</tbody></table></div>`;
    const I0 = e.It, cone = I0 > 0 ? `<div class="mblk">${atT(t('mm.cone.at', cls, money(I0 * (1 - q.band), c), money(I0 * (1 + q.band), c)))}${SVGR.cone({ stages: [['rom', 0.5], ['bud', 0.25], ['def', 0.1]].map(([k, b]) => ({ label: `${t('q.' + k)} ±${b * 100}%`, lo: I0 * (1 - b), hi: I0 * (1 + b), cur: k === q.cls })), mid: I0, fmt, h: 160, aria: t('mm.cone.t') })}</div>` : '';
    const parts = E.SRCS.concat('none').map((k) => ({ label: t('src.' + k), share: q.share[k] || 0, color: SRC_COL[k] }));
    const qual = q.total > 0 ? `<div class="mblk">${atT(t('mm.q.at', pct((q.share.quote || 0) + (q.share.hist || 0)), pct(q.share.none || 0), cls))}${SVGR.stackBar({ parts, aria: t('mm.q.t') })}
      <h3 class="msub">${esc(t('mm.q.sub'))}</h3>${SVGR.pareto({ items: q.pareto.slice(0, 8).map((x) => ({ label: itemLabel(c, x), v: x.v, color: confCol(x.r), cum: x.cum })), fmt, aria: t('mm.q.p') })}<p class="lg sm">${esc(t('mm.q.lg'))} ${esc(t('mm.q.rg', band, cls, '±' + Math.round(E.SRC.none * 100) + '%'))}</p></div>` : '';
    const mc = D.mc ? `<div class="mblk">${atT(t('mm.mc.at', nf(D.mc.probPositivePct) + '%', money(D.mc.p50, c), money(D.mc.p10, c), money(D.mc.p90, c)))}${SVGR.histogram({ bins: D.mc.bins, p10: D.mc.p10, p50: D.mc.p50, p90: D.mc.p90, fmt, h: 125, aria: t('mm.mc.t') })}<p class="lg sm">${esc(mcNote(c, D.mc.n))}</p></div>` : '';
    const resB = D.res.on ? `<div class="mblk">${atT(t('mm.res.at', money(D.res.capexCeilingTotal, c), money(D.res.capexBase, c)))}${SVGR.waterfall({ items: [{ label: t('mm.res.b'), v: D.res.capexBase, c: '#334155' }, { label: t('res.ct'), v: D.res.contingencyAmount, c: '#B45309' }, { label: t('res.mr'), v: D.res.managementReserveAmount, c: '#B91C1C' }], total: { label: t('mm.ceil'), v: D.res.capexCeilingTotal }, fmt, h: 200, aria: t('res.t') })}</div>` : '';
    const pq = D.pert ? `<div class="mblk">${atT(t('mm.pert.at', nf(E.pertExp(c), 1), nf(D.pert.O), nf(D.pert.P)))}${SVGR.dumbbell({ rows: [{ label: t(B ? 'f.bLT' : 'f.LT'), O: num(D.pert.O), M: num(D.pert.M), P: num(D.pert.P), E: E.pertExp(c) }], unit: ' ' + t('u.mos'), eL: 'E', aria: t('pert.t') })}</div>` : '';
    const p2 = `<section class="pg p2"><div class="mblk">${cc}</div>${tor}<div class="m2c">${swT}${scT}</div>${cone}</section>`;
    /* page 3 */
    const LT = e.LT || 0, ms = [{ label: t('mm.ms.ap'), m: 0, sub: 'M0' }];
    if (!B && LT >= 3) ms.push({ label: t('mm.ms.sup'), m: Math.round(LT * 0.4), sub: t('mo.m', Math.round(LT * 0.4)) });
    if (LT >= 2) ms.push({ label: t('mm.ms.val'), m: LT - 1, sub: t('mo.m', LT - 1) });
    ms.push({ label: t(B ? 'mm.ms.open' : 'mm.ms.sop'), m: LT, sub: t('mo.m', LT), c: '#B45309' });
    if (e.base.pb != null) ms.push({ label: t('mm.pbs'), m: e.base.pb, sub: t('mo.m', e.base.pb), c: '#0F766E' });
    const tl = `<div class="mblk">${atT(e.base.pb != null ? t('mm.tl.at', t('mo.m', LT), t('mo.m', e.base.pb)) : t('mm.tl.at0', t('mo.m', LT)))}${SVGR.timeline({ ms, N: Math.max(N, e.base.pb || 0) })}</div>`;
    const esgK = ['peo', 'pla', 'pro'].filter((k) => String(L.esg[k] || '').trim());
    const esg = esgK.length ? `<div class="mesg">${esgK.map((k) => `<div class="mes ${k}"><b>${esc(t('mm.esg.' + k))}</b><span>${esc(L.esg[k])}</span></div>`).join('')}</div>` : '';
    const al = alertsOf(c).filter((a) => a.sev !== 'info').map((a) => Object.assign({}, a, { ms: memoSev(c, a, D) })).sort((a, b) => (a.ms === 'hi' ? 0 : 1) - (b.ms === 'hi' ? 0 : 1)), PI = { hi: t('mm.pi.hi'), md: t('mm.pi.md') };
    const nHi = al.filter((a) => a.ms === 'hi').length, nMd = al.length - nHi;
    const cnt = [nHi ? t(nHi === 1 ? 'mm.rk.h1' : 'mm.rk.hn', nHi) : '', nMd ? t(nMd === 1 ? 'mm.rk.m1' : 'mm.rk.mn', nMd) : ''].filter(Boolean).join(', ');
    const rk = `<div class="mblk brk">${atT(al.length ? t(al.length === 1 ? 'mm.rk.atc1' : 'mm.rk.atc', al.length, cnt) : t('mm.rk.at0'))}${al.length ? `<table class="tb mt rk"><thead><tr><th>${esc(t('mm.rk.r'))}</th><th>${esc(t('mm.rk.pi'))}</th><th>${esc(t('mm.rk.m'))}</th><th>${esc(t('tm.resp'))}</th></tr></thead><tbody>` +
      al.map((a) => `<tr><td>${esc(alertText(a))}</td><td class="${a.ms === 'hi' ? 'neg' : 'att'}">${esc(PI[a.ms])}</td><td>${esc(has('crm.' + a.id) ? t('crm.' + a.id) : t('crm.def'))}</td><td>${(() => { const o = L.own[a.id] || {}, w = whoTxt(c, o.n); return w ? `<b>${esc(w)}</b>${o.dt ? `<br><span class="mut">${esc(t('tm.by', dmy(o.dt)))}</span>` : ''}` : esc(ownTheme(a)); })()}</td></tr>`).join('') + `</tbody></table><p class="mfn">${esc(t(D.mc ? 'mm.rk.crit' : 'mm.rk.crit0'))}</p>` : ''}</div>`;
    const AX = ['mm.rd.0', 'mm.rd.1', 'mm.rd.2', 'mm.rd.3', 'mm.rd.4'];
    const opt = [];
    if (L.radar.on && L.radar.v.some((v) => num(v) > 0)) opt.push(`<div>${atT(t('mm.rd.at', nf(L.radar.v.reduce((s, v) => s + num(v), 0) / 5, 1)))}${SVGR.radar({ axes: AX.map((k, i) => ({ label: t(k), v: num(L.radar.v[i]) })), max: 5, aria: t('mm.rd.t') })}</div>`);
    const stk = L.stk.filter((x) => String(x.n || '').trim());
    if (stk.length) opt.push(`<div>${atT(t('mm.stk.at', stk.filter((x) => num(x.p) >= 3 && num(x.i) >= 3).length))}${SVGR.matrix2x2({ pts: stk.map((x) => ({ label: x.n, x: num(x.i), y: num(x.p) })), xl: t('mm.stk.i'), yl: t('mm.stk.p'), q: [t('mm.stk.q0'), t('mm.stk.q1'), t('mm.stk.q2'), t('mm.stk.q3')], aria: t('mm.stk.t') })}</div>`);
    const cmp = L.cmp.filter((x) => String(x.n || '').trim());
    if (cmp.length) opt.push(`<div>${atT(t('mm.cmp.at'))}${SVGR.matrix2x2({ pts: cmp.map((x, i) => ({ label: x.n, x: num(x.x), y: num(x.y), c: i === 0 ? '#0F766E' : '#334155' })), xl: t('mm.cmp.x'), yl: t('mm.cmp.y'), q: [t('mm.cmp.q0'), t('mm.cmp.q1'), t('mm.cmp.q2'), t('mm.cmp.q3')], aria: t('mm.cmp.t') })}</div>`);
    const raci = L.raci.filter((x) => String(x.t || '').trim());
    const raT = raci.length ? `<div class="mblk">${atT(t('mm.raci.at', raci.length))}<table class="tb mt"><thead><tr><th>${esc(t('mm.raci.t0'))}</th><th>R</th><th>A</th><th>C</th><th>I</th></tr></thead><tbody>${raci.map((x) => `<tr><th>${esc(x.t)}</th><td>${esc(x.r || '')}</td><td>${esc(x.a || '')}</td><td>${esc(x.c || '')}</td><td>${esc(x.i || '')}</td></tr>`).join('')}</tbody></table></div>` : '';
    /* audit annex */
    const lvl = (s) => (s === 'none' ? t('src.none') : s === 'ai' ? t('src.ai') : t('src.' + s));
    const au = q.pareto.map((x) => [itemLabel(c, x), x.k === 'capex' || x.k === 'tool' || x.k === 'dev' ? money(num(get(c, x.p)), c) : x.k === 'fixa' || x.k === 'fixp' ? money(num(get(c, x.p)), c) + t('u.mo') : x.k === 'tax' || x.k === 'freight' ? (String(get(c, x.p.replace(/\.val$/, '.kind'))) === 'pct' ? nf(get(c, x.p), 2) + '%' : money(num(get(c, x.p)), c, true) + t('u.pc')) : money(num(get(c, x.p)), c, true) + t('u.pc'), x.src]);
    const trB = c.blocks.transit;
    if (!B && trB && trB.on) { const s0 = E.srcOf(c, 'blocks.transit.Da') || 'none'; au.push([t('mm.au.tr'), t('mm.au.trv', nf(num(trB.Da)), nf(num(trB.Dp)), pct(num(c.r) / 100)), s0, t('mm.au.rtr')]); }
    for (const o of q.other) if (o.src) au.push([o.p === 'core.V' ? drvLabel(c, 'V') : drvLabel(c, 'LT'), o.p === 'core.V' ? nf(o.v) + '\u00a0' + t('u.peryr') : mos(o.v) + (o.pert ? ' · PERT' : ''), o.src, o.p === 'core.V' ? '' : ltRange(c)]);
    const auT = `<table class="tb mt au"><thead><tr><th>${esc(t('mm.au.p'))}</th><th>${esc(t('mm.au.v'))}</th><th>${esc(t('mm.au.o'))}</th><th>${esc(t('mm.au.r'))}</th></tr></thead><tbody>${au.map(([a, b, s, rg]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td><td><span class="sb" style="--sc:${SRC_COL[s] || '#94A3B8'}"></span>${esc(s === 'none' ? t('mm.au.none') : lvl(s))}</td><td>${esc(rg || '±' + Math.round((E.SRC[s] || 0.4) * 100) + '%')}</td></tr>`).join('')}</tbody></table>`;
    const m0 = ui.months; ui.months = false;
    const cf = cashTable(c, Object.assign({}, e, { at: e.base, d: E.detail(c, 0) })).replace('class="cf"', 'class="cft"');
    ui.months = m0;
    const ap = `<table class="tb mt apr"><thead><tr><th>${esc(t('mm.ap.role'))}</th><th>${esc(t('mm.ap.name'))}</th><th>${esc(t('mm.ap.date'))}</th><th>${esc(t('tm.st'))}</th><th>${esc(t('mm.ap.sig'))}</th></tr></thead><tbody>${['mm.ap.r0', 'mm.ap.r1', 'mm.ap.r2'].map((k, i) => { const r = L.apv[i]; return `<tr><th>${esc(t(k))}</th><td>${esc(whoTxt(c, r.n))}</td><td>${esc(dmy(r.dt))}</td><td class="${r.st === 'ok' ? 'pos' : r.st === 'chg' ? 'att' : ''}">${esc(r.n ? t('tm.st.' + (r.st || 'wait')) : '')}</td><td></td></tr>`; }).join('')}</tbody></table>`;
    const acts = [...L.acts.filter((x) => String(x.t || '').trim()).map((x) => ({ t: x.t, n: x.n, dt: x.dt })), ...al.filter((a) => L.own[a.id] && L.own[a.id].n).map((a) => ({ t: has('crm.' + a.id) ? t('crm.' + a.id) : t('crm.def'), n: L.own[a.id].n, dt: L.own[a.id].dt }))];
    const acT = acts.length ? `<div class="mblk">${atT(t(acts.length === 1 ? 'tm.at1' : 'tm.at', acts.length, new Set(acts.map((x) => x.n).filter(Boolean)).size))}<table class="tb mt"><thead><tr><th>${esc(t('tm.act'))}</th><th>${esc(t('tm.resp'))}</th><th>${esc(t('tm.due'))}</th></tr></thead><tbody>${acts.map((x) => `<tr><td>${esc(x.t)}</td><td>${esc(whoTxt(c, x.n) || t('tm.none'))}</td><td>${esc(dmy(x.dt))}</td></tr>`).join('')}</tbody></table></div>` : '';
    const vr = (revsOf(c).length ? revsOf(c) : [{ n: t('rv.base'), dt: new Date().toISOString().slice(0, 10) }]).map((r, i) => `<tr><th>${esc(r.n || t('rv.n', i))}</th><td>${esc(r.dt || '')}</td><td>${esc(i === (c.rev || 0) ? t('mm.vc.cur') : '')}</td></tr>`).join('');
    const p3 = `<section class="pg p3">${qual}${mc}${tl}${rk}${resB}${pq}${esg}${opt.length ? `<div class="mblk mopt">${opt.join('')}</div>` : ''}${raT}${acT}</section>`;
    /* annex: may start at the end of page 3 when it fits */
    const ltM = e.LT || 0, ry = num(c.r) / 100, im = Math.pow(1 + ry, 1 / 12) - 1, fl = e.base.f || [];
    let npvY = fl[0] || 0;
    for (let y = 1; y * 12 <= N; y++) { let sy = 0; for (let m = (y - 1) * 12 + 1; m <= y * 12; m++) sy += fl[m] || 0; npvY += sy / Math.pow(1 + ry, y); }
    const meth = t('mm.au.meth', t('mo.m', ltM + 1) + '–' + t('mo.m', N), nf(im * 100, 3) + '%', pct(ry), money(e.base.npv, c), money(npvY, c), t(npvY < e.base.npv ? 'mm.au.lo' : 'mm.au.hi'));
    const pa = `<section class="pg pa"><h2 class="at ann0">${esc(t('mm.au.t'))}</h2>
      <div class="mblk ann"><h3>${esc(t('mm.au.h1'))}</h3>${auT}</div>
      <div class="mblk ann"><h3>${esc(t('mm.au.h2'))}</h3><div class="tw">${cf}</div><p class="mfn">${esc(meth)}</p></div>
      <div class="mblk ann"><h3>${esc(t('mm.au.h3'))}</h3>${ap}</div>
      <div class="mblk ann"><h3>${esc(t('mm.au.h4'))}</h3><table class="tb mt"><thead><tr><th>${esc(t('rv.h.rev'))}</th><th>${esc(t('mm.ap.date'))}</th><th></th></tr></thead><tbody>${vr}</tbody></table></div>
      <footer class="rpf mft">${esc(t('mm.foot'))}</footer></section>`;
    return p1 + p2 + p3 + pa;
  }
  /* Clean text for WhatsApp or e-mail. */
  function reportText(c) {
    const D = memoData(c), e = D.e, al = alertsOf(c).filter((a) => a.sev !== 'info').sort((a, b) => (a.sev === 'red' ? -1 : 0) - (b.sev === 'red' ? -1 : 0));
    const L = [`${t('mm.title')}: ${caseName(c)} (${revLabel(c)})`, `${t('mm.dec')}: ${t('mm.d.' + D.dec)}`, `${t('k.npv')}: ${money(e.base.npv, c, true)}`,
      `${t('k.irr')}: ${D.irr == null ? t('na') : pct(D.irr, 1)}`, `${t('k.pb')}: ${pbMemo(e.base.pb)}`];
    if (D.mc) L.push(`${t('mm.p50')}: ${money(D.mc.p50, c)} · ${t('rb.prob')}: ${nf(D.mc.probPositivePct)}%`);
    if (al.length) L.push(`${t('mm.mrisk')}: ${alertText(al[0])}`);
    L.push(`${t('mm.prec')}: ${t('q.' + D.q.cls)} (±${Math.round(D.q.band * 100)}%)`);
    return L.join('\n');
  }
  /* Optional blocks, edited beside the memo; they never print. */
  function drawerHTML(c) {
    const L = l2Of(c), inp = (k, v, ph, ty) => `<input type="${ty || 'text'}" data-l2="${k}" value="${esc(v == null ? '' : v)}"${ph ? ` placeholder="${esc(ph)}"` : ''}${ty === 'number' ? ' min="0" max="5" step="1" inputmode="numeric"' : ''} aria-label="${esc(ph || k)}">`;
    const list = (k, cols, add) => `<div class="dl">${L[k].map((x, i) => `<div class="dr">${cols.map(([f, ph, ty]) => inp(`${k}.${i}.${f}`, x[f], ph, ty)).join('')}<button class="x" data-a="l2-del" data-v="${k}:${i}" aria-label="${esc(t('ln.del', ''))}">${ICON.x}</button></div>`).join('')}<button class="chip mk" data-a="l2-add" data-v="${k}">${ICON.plus}<span>${esc(t(add))}</span></button></div>`;
    return `<aside class="rdraw" aria-label="${esc(t('mm.dw.t'))}"><details${ui.drawer ? ' open' : ''} id="rdw"><summary>${esc(t('mm.dw.t'))}</summary><p class="sm mut">${esc(t('mm.dw.d'))}</p>
      <h4>${esc(t('mm.dw.h0'))}</h4><div class="dg">${inp('to', L.to, t('mm.to'))}${inp('from', L.from, t('mm.from'))}</div>
      <h4>${esc(t('mm.dw.esg'))}</h4><div class="dg">${['peo', 'pla', 'pro'].map((k) => inp('esg.' + k, L.esg[k], t('mm.esg.' + k))).join('')}</div>
      <h4>${esc(t('mm.rd.t'))}</h4><label class="dck"><input type="checkbox" data-l2="radar.on"${L.radar.on ? ' checked' : ''}> ${esc(t('mm.dw.on'))}</label>${L.radar.on ? `<div class="dg">${[0, 1, 2, 3, 4].map((i) => `<label>${esc(t('mm.rd.' + i))} (0–5)${inp('radar.v.' + i, L.radar.v[i], '', 'number')}</label>`).join('')}</div>` : ''}
      <h4>${esc(t('mm.stk.t'))}</h4>${list('stk', [['n', t('mm.dw.name')], ['p', t('mm.stk.p') + ' 1–5', 'number'], ['i', t('mm.stk.i') + ' 1–5', 'number']], 'mm.dw.add')}
      <h4>${esc(t('mm.cmp.t'))}</h4>${list('cmp', [['n', t('mm.dw.name')], ['x', t('mm.cmp.x') + ' 1–5', 'number'], ['y', t('mm.cmp.y') + ' 1–5', 'number']], 'mm.dw.add')}
      <h4>${esc(t('mm.raci.t'))}</h4>${list('raci', [['t', t('mm.raci.t0')], ['r', 'R'], ['a', 'A'], ['c', 'C'], ['i', 'I']], 'mm.dw.add')}
      ${teamDrawer(c, L, inp, list)}</details></aside>`;
  }
  function teamDrawer(c, L, inp, list) {
    const names = teamOf(c).map((x) => x.n);
    const who = (k, v) => `<select class="sel" data-l2="${k}" aria-label="${esc(t('tm.resp'))}"><option value="">${esc(t('tm.pick'))}</option>${names.map((n) => `<option${n === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    const date = (k, v) => `<input type="date" data-l2="${k}" value="${esc(v || '')}" aria-label="${esc(t('tm.due'))}">`;
    const al = alertsOf(c).filter((a) => a.sev !== 'info');
    const own = al.length && names.length ? `<div class="dl">${al.map((a) => { const o = L.own[a.id] || {}; return `<div class="dr tmr"><span class="sm">${esc(has('crm.' + a.id) ? t('crm.' + a.id) : t('crm.def'))}</span>${who('own.' + a.id + '.n', o.n)}${date('own.' + a.id + '.dt', o.dt)}</div>`; }).join('')}</div>` : `<p class="sm mut">${esc(t(names.length ? 'tm.noal' : 'tm.first'))}</p>`;
    const acts = `<div class="dl">${L.acts.map((x, i) => `<div class="dr tmr">${inp('acts.' + i + '.t', x.t, t('tm.act'))}${who('acts.' + i + '.n', x.n)}${date('acts.' + i + '.dt', x.dt)}<button class="x" data-a="l2-del" data-v="acts:${i}" aria-label="${esc(t('ln.del', x.t || ''))}">${ICON.x}</button></div>`).join('')}<button class="chip mk" data-a="l2-add" data-v="acts">${ICON.plus}<span>${esc(t('tm.addact'))}</span></button></div>`;
    const apv = `<div class="dl">${['mm.ap.r0', 'mm.ap.r1', 'mm.ap.r2'].map((k, i) => { const r = L.apv[i]; return `<div class="dr tmr"><span class="sm"><b>${esc(t(k))}</b></span>${who('apv.' + i + '.n', r.n)}<select class="sel" data-l2="apv.${i}.st" aria-label="${esc(t('tm.st'))}">${['', 'rev', 'ok', 'chg'].map((x) => `<option value="${x}"${(r.st || '') === x ? ' selected' : ''}>${esc(t('tm.st.' + (x || 'wait')))}</option>`).join('')}</select>${date('apv.' + i + '.dt', r.dt)}</div>`; }).join('')}</div>`;
    return `<h4>${esc(t('tm.t'))}</h4>${list('team', [['n', t('mm.dw.name')], ['f', t('tm.fn')]], 'tm.add')}
      <h4>${esc(t('tm.own.t'))}</h4>${own}<h4>${esc(t('tm.acts.t'))}</h4>${acts}<h4>${esc(t('tm.apv.t'))}</h4>${apv}
      <p class="sm mut tmn">${esc(t('tm.note'))}</p><div class="adds"><button class="chip" data-a="tm-ask">${ICON.copy || ICON.plus}<span>${esc(t('tm.ask'))}</span></button><span class="sm mut" id="tm-askd" role="status"></span></div>`;
  }
  /* V6.2: a real PDF file of the memo, one A4 page per memo page, made in the browser and handed to the viewer's save. */
  const PDF_LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'];
  const loadJs = (src) => new Promise((ok, no) => { if ([...document.scripts].some((x) => x.src === src)) return ok(); const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => no(Object.assign(new Error('load'), { code: 'load' })); document.head.appendChild(el); setTimeout(() => no(Object.assign(new Error('load'), { code: 'load' })), 20000); });
  async function memoPdf(c, btn) {
    const note = document.getElementById('rnote'), say = (k, a) => { if (note) { note.hidden = false; note.textContent = t(k, a); } pdfNote(k, a); };
    lastPdf = null; if (btn) btn.disabled = true; say('pdf.busy');
    const box = document.createElement('div');
    try {
      for (const src of PDF_LIBS) await loadJs(src);
      box.style.cssText = 'position:fixed;left:-12000px;top:0;width:794px;background:#fff';
      box.innerHTML = `<article class="rp mm" style="max-width:none;width:794px;margin:0;box-shadow:none">${reportHTML(c)}</article>`;
      document.body.appendChild(box);
      /* Packs the memo's blocks onto A4 pages, the way the print layout does: pages 1 and 2 end where their section ends,
         page 3 and the audit annex flow together, a heading stays with the block after it, and a block never splits unless it is taller than a page. */
      const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), W = 210, H = 297, M = 10, cw = W - 2 * M, ch = H - 2 * M, GAP = 3.5;
      const k = cw / 794, list = [];
      for (const pg of box.querySelectorAll('.pg')) {
        for (const el of pg.children) if (el.offsetHeight > 0) list.push({ el, h: el.offsetHeight * k, keep: /^H[23]$/.test(el.tagName) });
        list.push({ brk: true });
      }
      let y = 0, brk = false;
      const shots = [[]], put = (u, x0, y0, ww, hh) => { pdf.addImage(u, 'JPEG', x0, y0, ww, hh); shots[shots.length - 1].push({ u, x: x0, y: y0, w: ww, h: hh }); };
      const top = () => (y > 0 ? y + GAP : 0), next = () => { pdf.addPage(); shots.push([]); y = 0; brk = false; };
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b.brk) { brk = y > ch * 0.35; continue; } /* a page that only holds a small spill is shared with the next section */
        if (brk) next();
        const need = b.h + (b.keep && list[i + 1] && !list[i + 1].brk ? GAP + Math.min(list[i + 1].h, ch / 2) : 0);
        if (y > 0 && top() + need > ch) next();
        const cv = await window.html2canvas(b.el, { scale: 2, backgroundColor: '#ffffff', windowWidth: 794, logging: false });
        const w = b.el.offsetWidth * k, hh = w * (cv.height / cv.width);
        if (hh <= ch - top()) { put(cv.toDataURL('image/jpeg', 0.92), M, M + top(), w, hh); y = top() + hh; continue; }
        if (y > 0) next();
        const sliceH = Math.floor(cv.width * (ch / w));
        for (let s0 = 0; s0 < cv.height; s0 += sliceH) {
          const part = document.createElement('canvas'); part.width = cv.width; part.height = Math.min(sliceH, cv.height - s0);
          part.getContext('2d').drawImage(cv, 0, s0, cv.width, part.height, 0, 0, cv.width, part.height);
          if (s0 > 0) next();
          const ph = w * (part.height / part.width);
          put(part.toDataURL('image/jpeg', 0.92), M, M, w, ph); y = ph;
        }
      }
      const fname = 'fast-bc-' + (caseName(c).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'memo') + '.pdf';
      lastPdf = { fname, data: pdf.output('blob'), pages: shots, W, H, pdf: true };
      box.remove();
      await fileSave(lastPdf, say);
    } catch (err) { say('pdf.fail2'); }
    box.remove();
    if (btn) btn.disabled = false;
  }
  /* V7.3.1: one way to hand a file to the viewer. Inside Claude it waits for the save capability instead of falling back to a
     link download, which the frame refuses without a word; it says each step in a note that stays on screen, and keeps the
     last PDF so it can be seen here or saved again. */
  let lastPdf = null;
  const dlReady = () => (dl ? Promise.resolve(dl) : !inClaudeV ? Promise.resolve(null)
    : Promise.race([window.claude.use('downloads').then((x) => (dl = x || null), () => null), new Promise((ok) => setTimeout(() => ok(null), 8000))]));
  async function fileSave(P, say) {
    say = say || ((k, a) => pdfNote(k, a, P));
    const d = await dlReady();
    if (d) {
      say('sv.ask');
      try { await d.save({ filename: P.fname, data: P.data }); say('sv.ok', P.fname); }
      catch (err) {
        const code = err && err.code;
        say(code === 'declined' ? 'pdf.decl' : code === 'rate_limited' ? 'pdf.wait' : code === 'bad_request' || code === 'transform_error' || code === 'too_large' ? 'pdf.fail2' : 'sv.host');
      }
      return;
    }
    if (inClaudeV) { say('sv.host'); return; }
    try {
      const url = URL.createObjectURL(P.data instanceof Blob ? P.data : new Blob([P.data], { type: 'text/html' })), a = document.createElement('a');
      a.href = url; a.download = P.fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000); say('sv.ok', P.fname);
    } catch (err) { say('pdf.fail2'); }
  }
  /* A note fixed at the bottom of the screen, so it shows wherever the person scrolled; with a PDF made, it offers to see it here or save again. */
  function pdfNote(k, a, F) {
    let n = document.getElementById('pdft');
    if (!n) { n = document.createElement('div'); n.id = 'pdft'; n.className = 'pdft'; n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'polite'); document.body.appendChild(n); }
    const busy = k === 'pdf.busy' || k === 'fcr.pdf.busy' || k === 'sv.ask', P0 = F || lastPdf, P = P0 && P0.pdf ? P0 : null, noView = k === 'op2.pr.ok' || k === 'op2.pr.nf';
    n.hidden = false;
    n.innerHTML = `<p>${esc(t(k, a))}</p><div class="pdfta">${!busy && P ? `${noView ? '' : `<button type="button" class="p" data-a="pdf-view">${esc(t('pdf.view'))}</button>`}<button type="button"${noView ? ' class="p"' : ''} data-a="pdf-again">${esc(t(noView ? 'op2.file' : 'pdf.again'))}</button>` : ''}${busy ? '' : `<button type="button" data-a="pdf-x">${esc(t('pdf.x'))}</button>`}</div>`;
  }
  /* The PDF's pages drawn from the same images the file holds, for a view where saving a file is not possible. */
  function pdfView() {
    const P = lastPdf;
    if (!P || !(P.pages || P.svg)) return;
    let v = document.getElementById('pdfv');
    if (!v) { v = document.createElement('div'); v.id = 'pdfv'; v.className = 'pdfv'; document.body.appendChild(v); }
    v.hidden = false;
    if (P.svg) {
      v.innerHTML = `<div class="pdfv-h"><b>${esc(t('pdf.vt'))}</b><span class="sm">${esc(P.fname)}</span><span class="grow"></span><button class="btn" data-a="pdf-vx">${esc(t('pdf.x'))}</button><button class="btn pri" data-a="pdf-again">${esc(t('pdf.again'))}</button></div>
        <p class="pdfv-n">${esc(t('pdf.vh'))}</p><div class="pdfv-p op2v" aria-label="${esc(t('pdf.pg', 1))}">${P.svg}</div>`;
      v.scrollTop = 0;
      return;
    }
    v.innerHTML = `<div class="pdfv-h"><b>${esc(t('pdf.vt'))}</b><span class="sm">${esc(P.fname)}</span><span class="grow"></span><button class="btn" data-a="pdf-vx">${esc(t('pdf.x'))}</button><button class="btn pri" data-a="pdf-again">${esc(t('pdf.again'))}</button></div>
      <p class="pdfv-n">${esc(t('pdf.vh'))}</p>${P.pages.filter((pg) => pg.length).map((pg, i) => `<div class="pdfv-p" style="aspect-ratio:${P.W}/${P.H}" aria-label="${esc(t('pdf.pg', i + 1))}">${pg.map((_, j) => `<img alt="" data-i="${i}" data-j="${j}">`).join('')}</div>`).join('')}`;
    const pages = P.pages.filter((pg) => pg.length);
    v.querySelectorAll('img').forEach((im) => {
      const r = pages[+im.dataset.i][+im.dataset.j];
      im.src = r.u; im.style.left = (r.x / P.W * 100) + '%'; im.style.top = (r.y / P.H * 100) + '%'; im.style.width = (r.w / P.W * 100) + '%';
    });
    v.scrollTop = 0;
  }
  function openReport() {
    const c = curCase();
    if (!c) return;
    rep.innerHTML = `<div class="rtool"><button class="btn" data-a="rclose">${t('rp.close')}</button><span class="grow"></span><button class="btn" data-a="rcopy" id="rcopy">${t('mm.copy')}</button>
      <button class="btn" data-a="rdl">${t('rp.dl')}</button>${inClaudeV ? '' : `<button class="btn" data-a="rprint">${t('rp.print')}</button>`}<button class="btn pri" data-a="rpdf" id="rpdf">${t('pdf.btn')}</button></div>
      <p class="rnote" id="rnote" hidden>${t('rp.pnote')}</p>${drawerHTML(c)}<article class="rp mm" id="rp">${reportHTML(c)}</article>`;
    rep.hidden = false;
    document.body.classList.add('rp-open');
    rep.scrollTop = 0;
  }
  let repT = 0;
  function repaintMemo(c, drawer) {
    clearTimeout(repT);
    repT = setTimeout(() => {
      const a = document.getElementById('rp');
      if (a) a.innerHTML = reportHTML(c);
      if (drawer) { const d = rep.querySelector('.rdraw'), f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.l2 : null; if (d) { d.outerHTML = drawerHTML(c); if (f) { const n = rep.querySelector(`[data-l2="${f}"]`); if (n) n.focus(); } } }
    }, drawer ? 0 : 250);
  }
  function closeReport() { rep.hidden = true; rep.innerHTML = ''; document.body.classList.remove('rp-open'); }

  /* ---------- actions ---------- */
  function twoTap(b, key, fn) {
    if (b.dataset.armed) { fn(); return; }
    b.dataset.armed = '1';
    const old = b.innerHTML;
    b.textContent = t(key);
    setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.innerHTML = old; } }, 3000);
  }
  function go(view) { S.view = view; resetSim(); render(); if (view === 'agent') scrollChat(); else if (view === 'pmc') { window.scrollTo(0, 0); pgAfter(); } else window.scrollTo(0, 0); }
  function openCase(id) {
    const c = S.cases.find((x) => x.id === id);
    S.cid = id; editAct = null; resetSim(); ui.side = 'p'; ui.cmpOpen = false;
    if (c && !c.done) { S.step = S.step || 0; go('setup'); } else go('case');
  }
  function addCase(c) { c.id = uid(); S.cases.unshift(c); return c; }
  function stepTo(i) {
    const c = curCase(), n = stepsOf(c).length;
    S.step = Math.max(0, Math.min(n - 1, i)); ui.adv = null;
    render(); window.scrollTo(0, 0);
  }
  function addLine(c, k, key) {
    const B = biz(c), pre = PRE[k][B ? 'biz' : 'swap'].find((x) => x[0] === key), arr = arrOf(c, k), sd = sideOf(c);
    const sdOf = (ps) => (ps === 'both' ? 'both' : sd || ps || 'a');
    c.blocks[k].on = true; markAns(c, k);
    const name = key ? t('pl.' + key) : '';
    if (k === 'capex') { if (!arr.length && c.blocks.capex.I) arr.push(item(t('b.capex'), c.blocks.capex.I)); arr.push(item(name, 0)); }
    else if (k === 'subs' || k === 'subsA') arr.push({ id: uid(), name: '', q: 1, val: 0, tool: 0, mode: 'pai', tax: 0, log: 0 });
    else if (k === 'freight' && !B && (key === 'sea' || key === 'air')) {
      arr.push(cost(name, pre[1], pre[2], sdOf(pre[3])));
      const tb = c.blocks.tax;
      if (!tb.on || !tb.lines.length) { const ii = PRE.tax.swap[0]; tb.on = true; if (!tb.lines.length) tb.lines.push(cost(t('pl.' + ii[0]), ii[1], ii[2], sdOf(pre[3]))); ui.taxHint = c.id; }
      render(true); flash(document.getElementById('blk-tax'), 'snap');
      return;
    }
    else if (k === 'fixed' || k === 'prop') arr.push(fixl(name, 0, 0, key || undefined));
    else if (isOpq(k)) arr.push(cost(name, pre ? pre[1] : 'unit', 0, B ? 'p' : sdOf(pre ? pre[3] : 'p')));
    else if (k === 'dev') arr.push({ id: uid(), name, kind: pre ? pre[1] : 'val', ph: pre ? pre[2] : 'dev', h: 0, val: 0 });
    else arr.push(cost(name, pre ? pre[1] : 'pct', pre ? pre[2] : 0, B ? 'a' : sdOf(pre ? pre[3] : null)));
    render(true);
    const ins = $$(`[data-k^="${arrPath(k)}.${arr.length - 1}."]`).filter((x) => x.type !== 'text' && x.tagName === 'INPUT');
    const target = key ? ins[ins.length - 1] : $(`[data-k="${arrPath(k)}.${arr.length - 1}.name"]`);
    if (target) target.focus();
  }

  /* ---------- V5.10: item by item comparison and findings, on the result ---------- */
  /* The setup stays one field per item. After filling, the result lists each cost of today's part and the new one,
     marks in red where the new one costs more, and a tap on a value goes straight back to that field.
     Findings are notes the person keeps while gathering data; they never enter the calculation. */
  const onSd = (l, s) => !l.side || l.side === 'both' || l.side === s;
  const blkLines = (c, k) => { const b = c.blocks && c.blocks[k]; return b && b.on && Array.isArray(b.lines) ? b.lines : []; };
  function cmpRows(c) {
    const a0 = E.rawUnit(c, 'a'), p0 = num(c.core.Cp), sc = E.subCost(c), sa = E.subCost(c, 'a'), pu = E.rawUnit(c, 'p');
    const pb = E.useSubs(c, 'p') ? sc.pai : p0, ab = E.useSubs(c, 'a') ? sa.pai : a0;
    const pc = [{ n: t('cmp.base'), a: a0, p: pu, ga: 'a|core:core.Ca', gp: 'p|core:core.Cp' }];
    if (sc.total > 0 || sa.total > 0) pc.push({ n: t('cmp.subs'), a: sa.total > 0 ? sa.total : null, p: sc.total > 0 ? sc.total : null, ga: 'a|core:', gp: 'p|core:', info: 1 });
    const add = (k, step, l, i) => {
      const amt = (s2, base) => (onSd(l, s2) ? (l.kind === 'unit' ? num(l.val) : (base * num(l.val)) / 100) : null);
      const g = `${step}:blocks.${k}.lines.${i}.val`;
      pc.push({ n: l.name || t('b.' + k), a: amt('a', ab), p: amt('p', pb), ga: 'a|' + g, gp: 'p|' + g });
    };
    for (const k of ['freight', 'tax']) blkLines(c, k).forEach((l, i) => add(k, 'tax', l, i));
    for (const k of E.OPQ) blkLines(c, k).forEach((l, i) => { if (l.kind === 'unit') add(k, 'opq', l, i); });
    pc.push({ n: t('cmp.tot'), a: E.landedA(c), p: E.landedP(c, p0), tot: 1 });
    const mo = [];
    for (const fk of ['fixed', 'prop']) blkLines(c, fk).forEach((l, i) => mo.push({ n: l.name || t('b.' + fk), a: num(l.a), p: num(l.p), ga: `a|fixed:blocks.${fk}.lines.${i}.a`, gp: `p|fixed:blocks.${fk}.lines.${i}.p` }));
    for (const k of E.OPQ) blkLines(c, k).forEach((l, i) => {
      if (l.kind !== 'mo') return;
      const g = `opq:blocks.${k}.lines.${i}.val`;
      mo.push({ n: l.name || t('b.' + k), a: onSd(l, 'a') ? num(l.val) : null, p: onSd(l, 'p') ? num(l.val) : null, ga: 'a|' + g, gp: 'p|' + g });
    });
    if (mo.length) mo.push({ n: t('cmp.tmo'), a: E.fixedSum(c, 'a'), p: E.fixedSum(c, 'p'), tot: 1 });
    return { pc, mo };
  }
  function cmpHTML(c) {
    if (biz(c)) return '';
    return `<section class="card cmp" id="cmp"><div class="ch-head"><h2>${esc(t('cmp.t'))}</h2></div><p class="mut sm">${esc(t('cmp.d'))}</p>${cmpTable(c)}</section>`;
  }
  function cmpTable(c) {
    const { pc, mo } = cmpRows(c);
    const cell = (v, g) => (v == null ? `<span class="mut">—</span>` : g ? `<button class="cmpv" data-a="cmp-go" data-v="${esc(g)}" aria-label="${esc(t('cmp.edit'))}">${esc(money(v, c, true))}</button>` : `<b>${esc(money(v, c, true))}</b>`);
    const diff = (r) => {
      const d = num(r.p) - num(r.a);
      if (Math.abs(d) < 0.005) return `<td class="cd">${esc(money(0, c, true))}</td>`;
      return `<td class="cd ${d > 0 ? 'neg' : 'pos'}">${d > 0 ? '+' : '−'}${esc(money(Math.abs(d), c, true))}</td>`;
    };
    const row = (r) => `<tr class="${r.tot ? 'tot' : ''}${r.info ? ' info' : ''}"><th scope="row">${esc(r.n)}</th><td>${cell(r.a, r.ga)}</td><td>${cell(r.p, r.gp)}</td>${diff(r)}</tr>`;
    const sec = (x) => `<tr class="sec"><th colspan="4" scope="colgroup">${esc(x)}</th></tr>`;
    return `<div class="cmpw"><table class="cmpt"><thead><tr><th scope="col">${esc(t('cmp.item'))}</th><th scope="col">${esc(sdName(c, 'a'))}</th><th scope="col">${esc(sdName(c, 'p'))}</th><th scope="col">${esc(t('cmp.diff'))}</th></tr></thead>
      <tbody>${sec(t('cmp.pc'))}${pc.map(row).join('')}${mo.length ? sec(t('cmp.mo')) + mo.map(row).join('') : ''}</tbody></table></div>`;
  }
  const FKINDS = ['save', 'warn', 'good'];
  const findsOf = (c) => (Array.isArray(c.finds) ? c.finds : (c.finds = []));
  function findsHTML(c) {
    const F = findsOf(c);
    const rows = F.map((f, i) => `<div class="fnd k-${FKINDS.includes(f.k) ? f.k : 'save'}">
      <select class="sel" data-k="finds.${i}.k" aria-label="${esc(t('fd.kind'))}">${FKINDS.map((x) => `<option value="${x}"${f.k === x ? ' selected' : ''}>${esc(t('fd.k.' + x))}</option>`).join('')}</select>
      <div class="in nm"><input type="text" data-k="finds.${i}.n" value="${esc(f.n || '')}" placeholder="${esc(t('fd.ph'))}" aria-label="${esc(t('fd.ph'))}"></div>
      <label class="fld fv"><span class="sm mut">${esc(t('fd.v'))}</span>${numIn(c, 'finds.' + i + '.v', f.v, '$', t('fd.v'))}</label>
      <button class="x" data-a="find-del" data-v="${i}" aria-label="${esc(t('fd.del'))}">${ICON.x}</button></div>`).join('');
    const sv = F.reduce((x, f) => x + (f.k === 'save' || !f.k ? num(f.v) : 0), 0);
    return `<section class="card finds" id="finds"><div class="ch-head"><h2>${esc(t('fd.t'))}</h2></div><p class="mut sm">${esc(t('fd.d'))}</p>
      <div class="lines">${rows || `<p class="mut sm">${esc(t('fd.none'))}</p>`}</div>
      <div class="adds">${FKINDS.map((x) => `<button class="chip" data-a="find-add" data-v="${x}">${ICON.plus}<span>${esc(t('fd.k.' + x))}</span></button>`).join('')}</div>
      <p class="sm fdt" id="fd-tot"${sv > 0 ? '' : ' hidden'}>${esc(t('fd.tot', money(sv, c)))}</p></section>`;
  }
  function paintFinds(c) {
    const el = document.getElementById('fd-tot');
    if (!el || !c) return;
    const sv = findsOf(c).reduce((x, f) => x + (f.k === 'save' || !f.k ? num(f.v) : 0), 0);
    el.hidden = !(sv > 0); el.textContent = t('fd.tot', money(sv, c));
  }
  function findsLine(c) {
    const F = findsOf(c).filter((f) => String(f.n || '').trim());
    if (!F.length) return '';
    const sv = F.reduce((x, f) => x + (f.k === 'save' || !f.k ? num(f.v) : 0), 0);
    return sv > 0 ? t('bf.fd.v', F.length, money(sv, c)) : t('bf.fd', F.length);
  }
  function withFinds(c, slides) {
    const fl = findsLine(c);
    return fl ? slides.map((x) => (x.id === 'action' ? Object.assign({}, x, { narration: x.narration + ' ' + fl }) : x)) : slides;
  }
  function findsVisual(c) {
    const F = findsOf(c).filter((f) => String(f.n || '').trim()).slice(0, 3);
    return F.length ? `<ul class="bffd">${F.map((f) => `<li class="k-${FKINDS.includes(f.k) ? f.k : 'save'}"><small>${esc(t('fd.k.' + (FKINDS.includes(f.k) ? f.k : 'save')))}</small><span>${esc(f.n)}</span>${num(f.v) > 0 ? `<b>${esc(money(num(f.v), c))}${esc(' ' + t('u.peryr'))}</b>` : ''}</li>`).join('')}</ul>` : '';
  }
  /* ---------- V4: account, menu, learn, board chairs, personas and cross rules ---------- */
  const XR = self.FBCRules, VOX = (self.FBCTTS && self.FBCTTS.VOICES) || {};
  const metaC = (n) => { const m = document.querySelector(`meta[name="${n}"]`); return m ? m.content : ''; };
  const CFG = self.FBC_CFG || {};
  const SB = { on: CFG.auth === 'supabase' || metaC('fbc-auth') === 'supabase', url: CFG.supabaseUrl || metaC('fbc-supabase-url'), anon: CFG.supabaseAnon || metaC('fbc-supabase-anon') };
  let auth = null;
  try { if (self.FBCAuth) auth = self.FBCAuth.createAuth({ mode: SB.on ? 'supabase' : 'local', url: SB.url, anonKey: SB.anon }); } catch (err) { auth = null; }
  const user = () => (auth ? auth.current() : null);
  /* V8 phase 1: cases saved in the cloud for the signed-in person (Supabase mode only). */
  let sync = null, syncSt = { busy: false, at: '', error: null }, syncLook = 0;
  const cloudOn = () => !!(auth && auth.cloud && user() && user().id);
  const termsOk = () => { const u = user(); return !auth || !auth.cloud || !u || !!u.terms; };
  function initSync() {
    if (sync) { sync.reset(); sync = null; }
    syncSt = { busy: false, at: '', error: null };
    const A = self.FBCAuth;
    if (!cloudOn() || !termsOk() || !A || !A.createSync) return;
    const uid = () => (user() || {}).id || '';
    const cloud = A.createCloud({ url: SB.url, anonKey: SB.anon, token: () => auth.token(), uid });
    sync = A.createSync({
      cloud, uid, getCases: () => S.cases,
      setCases: (L) => { L.forEach(fillBlocks); S.cases = L; if (S.cid && !S.cases.find((x) => x.id === S.cid)) { S.cid = null; if (S.view === 'case' || S.view === 'setup' || S.view === 'agent') S.view = 'home'; } saveLocal(); render(true); },
      onState: (st) => { syncSt = st; if (ui.menu || (ui.login && ui.login.tab === 'data')) paintUser(); },
    });
    syncLook = Date.now(); sync.sync();
  }
  function syncLater() { if (sync && Date.now() - syncLook > 30000) { syncLook = Date.now(); sync.sync(); } }
  function syncLine() {
    if (!cloudOn()) return '';
    const e = syncSt.error;
    if (syncSt.busy) return t('um.sync.busy');
    if (e) return t('um.sync.err', t('sy.e.' + e));
    if (syncSt.at) { const d = new Date(syncSt.at); return t('um.sync.on', d.toLocaleTimeString(S.lang === 'pt' ? 'pt-BR' : 'en-US', { hour: '2-digit', minute: '2-digit' })); }
    return t('um.sync.wait');
  }
  const legalA = (f, k) => `<a href="${f}" target="_blank" rel="noopener">${esc(t(k))}</a>`;
  function afterSignIn() {
    if (!termsOk()) { ui.login = { tab: 'terms', err: null, busy: false }; paintUser(); return; }
    initSync(); initBilling(); billReturn();
  }
  /* V8.1 phase 2: plans and subscription. The payment pages belong to the payment company;
     the server sends their address and only checkout.stripe.com / billing.stripe.com are opened. */
  const BIL = self.FBCBilling;
  let bill = null, billInfo = null, myPlan = null, billQ = '';
  try { billQ = new URLSearchParams(location.search).get('billing') || ''; if (billQ) history.replaceState(null, '', location.pathname + location.hash); } catch (err) { billQ = ''; }
  const paidPlan = () => !!(myPlan && myPlan.plan && myPlan.plan !== 'free');
  const bilLim = () => (billInfo && billInfo.limits) || (BIL && BIL.PLAN_LIMITS) || {};
  function initBilling() {
    if (!BIL || !auth || !auth.cloud) return;
    if (!bill) bill = BIL.createBilling({ token: () => auth.token() });
    if (!billInfo) bill.info().then((i) => { billInfo = i; if (ui.login && ui.login.tab === 'plans') paintUser(); });
    myPlan = null;
    if (cloudOn() && termsOk()) refreshPlan();
  }
  function refreshPlan() {
    if (!bill || !cloudOn() || !termsOk()) return Promise.resolve(null);
    return bill.me().then((m) => { myPlan = m; if (ui.menu || (ui.login && ui.login.tab === 'plans')) paintUser(); return m; }, () => null);
  }
  function billReturn() {
    const q = billQ; billQ = '';
    if (!q || !cloudOn()) return;
    openLogin('', 'plans');
    if (q === 'ok') {
      ui.login.ok = t('pl.ok');
      let n = 0;
      const look = () => refreshPlan().then((m) => { if (paidPlan()) { if (ui.login && ui.login.tab === 'plans') { ui.login.ok = t('pl.ok2', planName(m.plan)); paintUser(); } } else if (++n < 8) setTimeout(look, 3000); });
      look();
    } else if (q === 'cancel') ui.login.ok = t('pl.cancel');
    paintUser();
  }
  const planName = (p) => t('pl.n.' + (p || 'free'));
  const fmtDay = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString(S.lang === 'pt' ? 'pt-BR' : 'en-US', { day: '2-digit', month: '2-digit', year: 'numeric' }); };
  const fmtPrice = (p) => { try { return new Intl.NumberFormat(S.lang === 'pt' ? 'pt-BR' : 'en-US', { style: 'currency', currency: String(p.currency || 'brl').toUpperCase() }).format(p.amount / 100); } catch (err) { return String(p.amount / 100); } };
  function planLine() {
    const m = myPlan;
    if (!m) return '';
    if (m.plan === 'free') return t('pl.me.free');
    if (m.status === 'trialing' && m.trialEnd) return t('pl.me.trial', planName(m.plan), fmtDay(m.trialEnd));
    if (m.status === 'past_due') return t('pl.me.due', planName(m.plan));
    if (m.cancelAtEnd && m.periodEnd) return t('pl.me.ends', planName(m.plan), fmtDay(m.periodEnd));
    return m.periodEnd ? t('pl.me.renew', planName(m.plan), fmtDay(m.periodEnd)) : t('pl.me.on', planName(m.plan));
  }
  function plansHTML(head) {
    const L = ui.login, lim = bilLim(), ready = !!(billInfo && billInfo.ready) && cloudOn(), pr = (billInfo && billInfo.prices) || [];
    const pm = pr.find((x) => x.cycle === 'month'), py = pr.find((x) => x.cycle === 'year');
    const cur = myPlan ? myPlan.plan : '';
    const feats = (id) => { const l = lim[id] || {}; return [t('pl.f.cases', l.max_cases || 0), t('pl.f.ai', l.ai_per_day || 0)].concat(t('pl.f.' + id).split('|')).map((x) => `<li>${esc(x)}</li>`).join(''); };
    const busy = L.busy ? ' disabled' : '';
    let proAct = '';
    if (!user()) proAct = `<button class="btn pri" data-a="pl-signin">${t('pl.signin')}</button>`;
    else if (cur === 'pro' || cur === 'team') proAct = cur === 'pro' && myPlan.canManage ? `<button class="btn pri" data-a="pl-manage"${busy}>${t('pl.manage')}</button><p class="sm mut">${t('pl.manage.d')}</p>` : '';
    else if (ready && pm) proAct = `<button class="btn pri" data-a="pl-buy" data-v="month"${busy}>${esc(t('pl.buy.m', fmtPrice(pm)))}</button>${py ? `<button class="btn" data-a="pl-buy" data-v="year"${busy}>${esc(t('pl.buy.y', fmtPrice(py)))}</button>` : ''}`
      + `<p class="sm mut">${esc(t(billInfo.pix ? 'pl.pay.pix' : 'pl.pay.card'))}${billInfo.trialDays && !(myPlan && myPlan.trialUsed) ? ' ' + esc(t('pl.trial', billInfo.trialDays)) : ''}</p>`;
    const price = (p, per) => (p ? `<p class="pl-p"><b>${esc(fmtPrice(p))}</b><span>${esc(per)}</span></p>` : '');
    const card = (id, pp, act) => `<div class="pl-c${cur === id ? ' on' : ''}"><div class="pl-h"><b>${esc(planName(id))}</b>${cur === id ? `<span class="pl-b">${esc(t('pl.cur'))}</span>` : ''}</div>${pp}<ul>${feats(id)}</ul>${act}</div>`;
    const ct = CFG.contact && /^[^\s@<>"']+@[^\s@<>"']+$/.test(CFG.contact) ? CFG.contact : '';
    const teamAct = ct ? `<a class="btn" href="mailto:${esc(ct)}?subject=${encodeURIComponent(t('pl.team.subj'))}">${t('pl.team.go')}</a>` : `<p class="sm mut">${t('pl.team.soon')}</p>`;
    const err = L.perr ? `<p class="lg-err" role="alert">${esc(t('pl.e.' + L.perr))}</p>` : '';
    const ok = L.ok ? `<p class="lg-ok" role="status">${esc(L.ok)}</p>` : '';
    return `${head('pl.t')}<p class="mut sm">${t('pl.d')}</p>
      ${myPlan ? `<p class="pl-me" role="status">${esc(planLine())}</p>` : ''}
      ${ready ? '' : `<p class="sm mut pl-off">${t(auth && auth.cloud ? (user() ? 'pl.off' : 'pl.off.in') : 'pl.off.local')}</p>`}
      ${err}${ok}
      <div class="pl-g">${card('free', `<p class="pl-p"><b>${esc(fmtPrice({ amount: 0, currency: pm ? pm.currency : (S.lang === 'pt' ? 'brl' : 'usd') }))}</b><span>${esc(t('pl.mo'))}</span></p>`, '')}${card('pro', price(pm, t('pl.mo')) + (py ? `<p class="sm mut">${esc(t('pl.or.y', fmtPrice(py)))}</p>` : ''), proAct)}${card('team', `<p class="pl-p"><b>${esc(t('pl.team.p'))}</b></p>`, teamAct)}</div>
      <p class="sm mut lg-legal">${legalA('termos.html', 'lg.tu')} · ${legalA('privacidade.html', 'lg.pp')}</p>`;
  }
  function billGo(fn) {
    const L = ui.login;
    if (!L || L.busy || !bill) return;
    L.busy = true; L.perr = null; L.ok = ''; paintUser();
    fn().then((url) => { L.ok = t('pl.going'); paintUser(); location.assign(url); }, (e) => {
      L.busy = false;
      const c = (e && e.code) || 'server';
      if (c === 'already') { L.ok = t('pl.already'); refreshPlan(); } else L.perr = ['offline', 'auth', 'not_ready'].includes(c) ? c : 'server';
      paintUser();
    });
  }
  const initials = (u) => { const s = (u.name || u.email || '?').trim(); const p = s.split(/[\s@._-]+/).filter(Boolean); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : '')).toUpperCase(); };

  function paintUser() {
    const b = $('#userb');
    if (!b) return;
    const r0 = IDX && !user() ? resp() : null, u = user() || (r0 ? { name: r0.name || t('kb.resp'), email: r0.email || '' } : null);
    b.innerHTML = u ? `<span class="av">${esc(initials(u))}</span>` : `<span class="av guest">${ICON.user}</span>`;
    b.setAttribute('aria-label', t('um.acct'));
    b.setAttribute('aria-expanded', String(!!ui.menu));
    const m = $('#umenu');
    if (m) { m.hidden = !ui.menu; m.innerHTML = ui.menu ? umenuHTML() : ''; }
    const lg = $('#login');
    if (lg) { lg.hidden = !ui.login; lg.innerHTML = ui.login ? loginHTML() : ''; }
  }
  function umenuHTML() {
    const u = user(), r = IDX ? resp() : null, it = (a, ic, b, s) => `<button class="umi" role="menuitem" data-a="${a}">${ICON[ic]}<span><b>${b}</b>${s ? `<small>${s}</small>` : ''}</span></button>`;
    return `<div class="um-h">${!u && r ? `<span class="av">${esc(initials({ name: r.name, email: r.email || '' }))}</span><span><b>${esc(r.name || t('kb.resp'))}</b>${r.email ? `<small>${esc(r.email)}</small>` : ''}</span>` : u ? `<span class="av">${esc(initials(u))}</span><span><b>${esc(u.name || u.email)}</b>${u.name ? `<small>${esc(u.email)}</small>` : ''}</span>` : `<span class="av guest">${ICON.user}</span><span><small>${t('um.guest')}</small></span>`}</div>
      ${u && cloudOn() ? `<p class="um-sy sm mut" role="status">${esc(syncLine())}${syncSt.error === 'quota' ? ` <button class="lnk" data-a="plans">${t('pl.see')}</button>` : ''}</p>` : ''}
      ${u ? '' : it('login', 'user', t('um.login'))}
      ${it('cases', 'folder', t('um.cases', S.cases.length))}
      ${u ? it('mydata', 'user', t('um.data'), t('um.data.d')) : ''}
      ${it('plans', 'tagi', t('um.plans'), myPlan ? planName(myPlan.plan) : t('um.plans.d'))}
      ${it('learn', 'learn', t('um.learn'), t('um.learn.d'))}
      ${r ? it('kanban', 'board', t('m.kanban'), t('m.kanban.d')) + it('stats', 'margin', t('m.stats'), t('m.stats.d')) : ''}
      ${u ? it('logout', 'back', t('um.out'), auth && auth.mode === 'local' ? t('um.local') : '') : r ? it('logout', 'back', t('kb.out')) : ''}`;
  }
  function loginHTML() {
    const L = ui.login, tab = L.tab, up = tab === 'up', cl = !!(auth && auth.cloud);
    const head = (k) => `<div class="lg-h">${brandEmblem(30)}<h2 id="lg-t">${t(k)}</h2><span class="grow"></span>${tab === 'terms' ? '' : `<button class="hb" data-a="lg-x" aria-label="${esc(t('lg.x'))}">${ICON.x}</button>`}</div>`;
    const err = L.err ? `<p class="lg-err" role="alert">${esc(t('lg.e.' + L.err))}</p>` : '';
    const ok = L.ok ? `<p class="lg-ok" role="status">${esc(L.ok)}</p>` : '';
    const go = (k) => `<button class="btn pri big" type="submit" data-a="lg-go"${L.busy ? ' disabled' : ''}>${L.busy ? '<span class="spin"></span>' : ''}<span>${t(k)}</span></button>`;
    const email = `<label class="lgf"><span>${t('lg.email')}</span><input id="lg-e" type="email" inputmode="email" autocomplete="email" required value="${esc(L.e || '')}"></label>`;
    const pw = (n) => `<label class="lgf"><span>${t('lg.pw')}</span><input id="lg-p" type="password" autocomplete="${n ? 'new-password' : 'current-password'}" minlength="8" required></label>`;
    const legal = `<p class="sm mut lg-legal">${legalA('privacidade.html', 'lg.pp')} · ${legalA('termos.html', 'lg.tu')}</p>`;
    const termsBox = `<label class="lg-tc"><input type="checkbox" id="lg-tc"${L.tc ? ' checked' : ''}><span>${esc(t('lg.terms', '\u0001', '\u0002')).replace('\u0001', legalA('termos.html', 'lg.tu.l')).replace('\u0002', legalA('privacidade.html', 'lg.pp.l'))}</span></label>`;
    let body;
    if (tab === 'forgot') {
      body = `${head('lg.fg.t')}<p class="mut sm">${t('lg.fg.d')}</p><form id="lg-form" novalidate>${email}${err}${ok}${L.ok ? '' : go('lg.fg.go')}</form><button class="lnk" data-a="lg-back">${t('lg.sw.in')}</button>`;
    } else if (tab === 'newpw') {
      body = `${head('lg.np.t')}<form id="lg-form" novalidate>${pw(true)}${err}${ok}${L.ok ? '' : go('lg.np.go')}</form>`;
    } else if (tab === 'terms') {
      body = `${head('lg.tm.t')}<p class="mut sm">${t('lg.tm.d')}</p><form id="lg-form" novalidate>${termsBox}${err}${go('lg.tm.go')}</form><button class="lnk" data-a="lg-tmno">${t('lg.tm.no')}</button>`;
    } else if (tab === 'plans') {
      body = plansHTML(head);
    } else if (tab === 'data') {
      const u = user() || {}, n = S.cases.length;
      body = `${head('lg.dt.t')}<p class="mut sm">${t('lg.dt.d')}</p>
      <div class="lg-dt"><small>${t('lg.dt.acct')}</small><b>${esc(u.email || '')}</b><span class="sm mut">${esc(t('lg.dt.n', n))}</span>${cloudOn() ? `<span class="sm mut" role="status">${esc(syncLine())}</span>${syncSt.error === 'quota' ? `<button class="lnk" data-a="plans">${t('pl.see')}</button>` : ''}` : auth && auth.mode === 'local' ? `<span class="sm mut">${t('um.local')}</span>` : ''}</div>
      ${cloudOn() ? `<button class="btn" data-a="lg-sync"${syncSt.busy ? ' disabled' : ''}>${ICON.reset}<span>${t('lg.dt.sync')}</span></button>` : ''}
      <button class="btn" data-a="lg-export">${ICON.report}<span>${t('lg.dt.dl')}</span></button><p class="sm mut lg-n">${t('lg.dt.dl.d')}</p>
      <button class="btn lg-del" data-a="lg-delacct"${L.busy ? ' disabled' : ''}>${ICON.trash}<span>${t('lg.dt.del')}</span></button><p class="sm mut lg-n">${t('lg.dt.del.d')}</p>
      ${err}${ok}${legal}`;
    } else {
      body = `${head(up ? 'lg.up' : 'lg.in')}
      ${L.why === 'sync' ? `<p class="mut sm">${t('lg.sync')}</p>` : ''}
      <form id="lg-form" novalidate>
      ${up ? `<label class="lgf"><span>${t('lg.name')}</span><input id="lg-n" autocomplete="name" maxlength="60" value="${esc(L.n || '')}"></label>` : ''}
      ${email}${pw(up)}${up ? termsBox : ''}${err}${ok}${go(up ? 'lg.up' : 'lg.in')}</form>
      ${!up && cl ? `<button class="lnk" data-a="lg-forgot">${t('lg.forgot')}</button>` : ''}
      <button class="lnk" data-a="lg-tab">${t(up ? 'lg.sw.in' : 'lg.sw.up')}</button>
      <div class="lg-or"><span>${t('lg.or')}</span></div>
      <button class="btn lg-g" data-a="lg-google"${auth && auth.googleReady ? '' : ' disabled'}>${ICON.google}<span>${t('lg.google')}</span></button>
      ${auth && auth.googleReady ? '' : `<p class="mut sm">${t('lg.google.off')}</p>`}
      ${!auth || auth.mode === 'local' ? `<p class="mut sm lg-note">${t('lg.local')}</p>` : ''}${legal}`;
    }
    return `<div class="lgin${tab === 'plans' ? ' lg-pl' : ''}" role="dialog" aria-modal="true" aria-labelledby="lg-t">${body}</div>`;
  }
  function openLogin(why, tab) { ui.menu = false; ui.login = { tab: tab || 'in', why: why || '', err: null, ok: '', busy: false }; paintUser(); const e = $('#lg-e') || $('#lg-p'); if (e) e.focus(); }
  function closeLogin() { if (ui.login && ui.login.tab === 'terms') return; ui.login = null; paintUser(); }
  function loginGo() {
    const L = ui.login;
    if (!L || L.busy) return;
    if (!auth) { L.err = 'unavailable'; paintUser(); return; }
    const e = ($('#lg-e') || {}).value || '', p = ($('#lg-p') || {}).value || '', n = ($('#lg-n') || {}).value || '', tc = !!($('#lg-tc') || {}).checked;
    L.e = e || L.e; L.n = n; L.tc = tc; L.err = null; L.ok = '';
    const tv = (self.FBCAuth && self.FBCAuth.TERMS_VERSION) || '1';
    if ((L.tab === 'up' || L.tab === 'terms') && !tc) { L.err = 'terms'; paintUser(); return; }
    L.busy = true; paintUser();
    const fail = (err) => { L.busy = false; L.err = (err && err.code) || 'unavailable'; paintUser(); const f = $('#lg-p') || $('#lg-e'); if (f) f.focus(); };
    if (L.tab === 'forgot') { auth.recover(e).then(() => { L.busy = false; L.ok = t('lg.fg.ok', e.trim()); paintUser(); }, fail); return; }
    if (L.tab === 'newpw') { auth.setPassword(p).then(() => { L.busy = false; L.ok = t('lg.np.ok'); paintUser(); setTimeout(() => { if (ui.login === L) { ui.login = null; paintUser(); afterSignIn(); } }, 1200); }, fail); return; }
    if (L.tab === 'terms') { auth.acceptTerms(tv).then(() => { ui.login = null; paintUser(); initSync(); initBilling(); billReturn(); render(true); }, fail); return; }
    (L.tab === 'up' ? auth.signUp(e, p, n, tv) : auth.signIn(e, p)).then(() => {
      ui.login = null; paintUser(); afterSignIn(); render(true);
    }, (err) => {
      if (err && err.code === 'confirm' && L.tab === 'up') { L.busy = false; L.tab = 'in'; L.ok = t('lg.cf.ok', e.trim()); paintUser(); return; }
      fail(err);
    });
  }
  function exportMine() {
    const u = user() || {};
    const out = { app: 'Fast BC', exported_at: new Date().toISOString(), account: { email: u.email || '', name: u.name || '', terms: u.terms || '', mode: auth ? auth.mode : 'none' }, cases: S.cases };
    const data = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const L = ui.login;
    fileSave({ fname: 'fast-bc-meus-dados.json', data }, (k, a) => { if (L) { L.ok = t(k === 'sv.host' || k === 'pdf.fail2' ? 'lg.dt.host' : k, a); paintUser(); } });
  }
  async function signOutFlow() {
    if (sync && cloudOn()) {
      await sync.sync();
      if (syncSt.error) { ui.menu = false; ui.login = { tab: 'data', err: null, ok: t('lg.out.keep'), busy: false }; paintUser(); }
      else { const ids = new Set(sync.ownedIds()); S.cases = S.cases.filter((c) => !ids.has(c.id)); if (S.cid && !S.cases.find((x) => x.id === S.cid)) { S.cid = null; S.view = 'home'; } saveLocal(); }
      if (syncSt.error) return false;
    }
    if (sync) { sync.reset(); sync = null; }
    await auth.signOut(); render(true);
    return true;
  }
  async function deleteFlow() {
    const L = ui.login;
    if (!L) return;
    L.busy = true; L.err = null; paintUser();
    try {
      await auth.deleteAccount();
      if (sync) { sync.reset(); sync = null; }
      myPlan = null;
      S.cases = []; S.cid = null; S.view = 'home'; saveLocal();
      ui.login = { tab: 'in', err: null, ok: t('lg.dt.gone'), busy: false }; render(true); paintUser();
    } catch (err) { L.busy = false; L.err = (err && err.code) || 'unavailable'; paintUser(); }
  }

  /* Learn: short guides and the training missions. */
  const GUIDES = ['npv', 'pb', 'slack', 'wacc', 'capex', 'lt', 'wc', 'transit', 'dep'];
  function learnHTML() {
    const tab = ui.learnTab === 'train' ? 'train' : 'guides';
    const tabs = `<div class="seg ltabs" role="tablist">${['guides', 'train'].map((k) => `<button role="tab" data-a="ltab" data-v="${k}" aria-selected="${tab === k}" aria-pressed="${tab === k}">${t('tab.' + k)}</button>`).join('')}</div>`;
    const body = tab === 'guides'
      ? `<div class="guides">${GUIDES.map((g) => `<details class="card guide"><summary><b>${t('g.' + g + '.t')}</b>${ICON.next}</summary><p>${t('g.' + g + '.d')}</p></details>`).join('')}</div>`
      : `<p class="lead">${t('train.d')}</p>${trainList()}`;
    return `<div class="bar2"><button class="back" data-a="home">${ICON.back}<span>${t('menu')}</span></button></div>
      <section><span class="kick">${t('learn.kick')}</span><h1 class="ttl1">${t('learn.t')}</h1></section>${tabs}${body}`;
  }

  /* Chairs. All chairs share the same drawing and color; only the nameplate and status square differ. */
  const CHAIR_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="10" y="3" width="20" height="18" rx="6"/><rect x="6" y="20" width="28" height="8" rx="3.5"/><path d="M11 28v9M29 28v9"/></svg>';
  const HEAD_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="14" r="8"/><path d="M6 37c1.5-8 7-12 14-12s12.5 4 14 12"/></svg>';
  const seatSvg = (role) => (role === 'vp' ? HEAD_SVG : CHAIR_SVG); // the VP is a bust everywhere: table, bar, chat bubble and briefing
  const seatName = (r) => t('seat.' + r);
  const SEVR = { red: 3, amber: 2, green: 1, info: 1, wait: 0 };
  const worst = (a, b) => ((SEVR[a] || 0) >= (SEVR[b] || 0) ? a : b);
  const sqOf = (st) => (st === 'info' ? 'green' : st || 'wait');
  // A chair that can be switched on and off: the blue "i" explains it, the button under the name turns it on or off.
  const RISK_CFG = { ia: 'risk-info', tog: 'risk-tog', i: 'risk.i', tip: 'risk.info', open: () => !!ui.riskInfo };
  function chairHTML(role, st, spk, info, off) {
    // A chair in the talk shows a ticked box in its status color; a chair left out shows an empty box.
    const g = info === true ? RISK_CFG : info || RISK_CFG, d = g.r ? ` data-r="${g.r}"` : '';
    const q = off ? `<button class="sq off" data-a="${g.tog}"${d} role="checkbox" aria-checked="false" aria-label="${esc(t('risk.on') + ': ' + seatName(role))}"></button>`
      : st == null ? '' : `<i class="sq on s-${sqOf(st)}" role="img" aria-label="${esc(t('sq.' + sqOf(st)))}">${ICON.check}</i>`;
    const ib = info ? `<button class="cinfo" data-a="${g.ia}"${d} aria-label="${esc(t(g.i))}" aria-expanded="${!!g.open()}">i<span class="tip" role="tooltip">${esc(t(g.tip))}</span></button>` : '';
    const tog = info ? `<button class="ctog" data-a="${g.tog}"${d}>${esc(t(off ? 'risk.on' : 'risk.off'))}</button>` : '';
    const head = role === 'vp';
    return `<div class="chair r-${role}${head ? ' head' : ''}${spk ? ' spk' : ''}${off ? ' off' : ''}" data-role="${role}"><span class="cs">${seatSvg(role)}${q}${ib}</span><span class="plate">${esc(seatName(role))}</span>${tog}</div>`;
  }
  /* Meeting table seen from above: the VP and the Risk Director at the two heads, the other chairs on the long sides, and the case's verdict on the table. */
  function mesaHTML(roles, stat, extra, mini, infoRole, after, offRoles, center) {
    const spk = ui.spk || null, offs = offRoles || [];
    const ch = (r) => chairHTML(r, stat[r] || 'wait', spk === r, infoRole && typeof infoRole === 'object' ? infoRole[r] || false : r === infoRole, offs.includes(r));
    const tbl = `<div class="mtable" aria-hidden="${center ? 'false' : 'true'}">${center ? `<span class="mtx">${center}</span>` : ''}</div>`;
    if (!mini && roles.includes('vp') && roles.includes('risk')) {
      // Full board: the VP at the left head of the table, the Risk Director at the right head, two directors on each long side.
      const side = roles.filter((r) => r !== 'vp' && r !== 'risk'), nTop = Math.ceil(side.length / 2);
      return `<div class="mesa room${spk ? ' has-spk' : ''}" id="mesa" role="group" aria-label="${esc(t('mesa'))}">
      <div class="mroom"><div class="mend l">${ch('vp')}</div>
      <div class="mrow top n${nTop}">${side.slice(0, nTop).map(ch).join('')}</div>${tbl}
      <div class="mrow bot n${side.length - nTop}">${side.slice(nTop).map(ch).join('')}</div>
      <div class="mend r">${ch('risk')}</div></div>
      ${extra ? `<div class="mtog">${extra}</div>` : ''}${after || ''}</div>`;
    }
    const side = roles.filter((r) => r !== 'vp'), nTop = side.length <= 3 ? side.length : Math.ceil(side.length / 2);
    const top = side.slice(0, nTop), bot = side.slice(nTop);
    return `<div class="mesa${mini ? ' mini' : ''}${spk ? ' has-spk' : ''}" id="mesa" role="group" aria-label="${esc(t('mesa'))}">
      ${roles.includes('vp') ? `<div class="mhead">${ch('vp')}</div>` : ''}
      <div class="mrow top n${top.length}">${top.map(ch).join('')}</div>
      ${mini ? '' : tbl}
      ${bot.length ? `<div class="mrow bot n${bot.length}">${bot.map(ch).join('')}</div>` : ''}
      ${extra ? `<div class="mtog">${extra}</div>` : ''}${after || ''}</div>`;
  }
  function setSpk(role) {
    ui.spk = role || null;
    const m = $('#mesa');
    if (!m) return;
    if (m.classList.contains('mbar')) { if (role) paintBar(m, role); return; }
    m.classList.toggle('has-spk', !!role);
    $$('.chair', m).forEach((el) => el.classList.toggle('spk', el.dataset.role === role));

  }
  let spkT = 0;
  function playSpk(list) {
    clearTimeout(spkT);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !list.length) { setSpk(null); return; }
    let k = 0;
    const tick = () => { if (k >= list.length) { setSpk(null); return; } setSpk(list[k++]); spkT = setTimeout(tick, 1500); };
    tick();
  }

  /* Cross rules (deterministic, free, instant). */
  function alertsOf(c) {
    if (!XR || !c) return [];
    try { return XR.evaluate(c, E, { money: (v) => money(v, c), pct: (f) => pct(f, 1), n: (v) => nf(v, 1) }); } catch (err) { return []; }
  }
  const alertText = (a) => t('cr.' + a.id, ...a.args);
  const ruleTexts = (c) => alertsOf(c).filter((a) => a.sev !== 'info').map(alertText);

  /* Board room. */
  const SEATS = ['eng', 'ops', 'vp', 'fin', 'mkt', 'risk']; // every chair sits at the table; the Risk Director joins the talk once turned on
  const boardRoles = (c) => SEATS.filter((r) => r !== 'risk' || agentOf(c).risk);
  const isBoard = (c) => !!(c && c.room === 'board');
  function boardStatus(c) {
    const A = agentOf(c), ai = A.chairs || {}, out = {}, started = (c.chat || []).some((m) => m.role === 'assistant');
    for (const r of boardRoles(c)) out[r] = ai[r] || 'wait';
    if (started) for (const a of alertsOf(c)) {
      if (a.sev === 'info') continue;
      if (out[a.role] != null) out[a.role] = worst(out[a.role] === 'wait' ? 'green' : out[a.role], a.sev);
      if (a.kind === 'risk' && out.risk != null) out.risk = worst(out.risk === 'wait' ? 'green' : out.risk, a.sev);
    }
    const e = blank(E.evalCase(c));
    out.vp = e.v === 'none' ? 'wait' : e.v;
    return out;
  }
  /* Once the talk starts, the table folds into a slim bar with the chair that speaks; a tap opens the full table again. */
  function lastSpk(c) {
    const ch = c.chat || [];
    for (let i = ch.length - 1; i >= 0; i--) if (ch[i].role === 'assistant' && ch[i].board) return ch[i].spk || 'vp';
    return null;
  }
  function paintBar(m, role) {
    m.className = m.className.replace(/\br-[a-z]+\b/g, '').trim() + ' r-' + role;
    const av = $('.bav', m), nm = $('.mbw b', m);
    if (av) av.innerHTML = seatSvg(role);
    if (nm) nm.textContent = seatName(role);
  }
  function mesaBar(c, role) {
    const e = blank(E.evalCase(c)), st = e.v === 'none' ? '' : `<b class="mv v-${e.v}">${esc(t('v.' + e.v))}</b>`;
    return `<div class="mesa mbar r-${role}" id="mesa" role="group" aria-label="${esc(t('mesa'))}"><span class="bav" aria-hidden="true">${seatSvg(role)}</span><span class="mbw"><small>${esc(t('mesa.spk'))}</small><b>${esc(seatName(role))}</b></span>${st}<button class="chip mbtn" data-a="mesa-open" aria-expanded="false">${esc(t('mesa.open'))}</button></div>`;
  }
  /* V8.6: each chair introduces itself on a clean page, one at a time, when a new case starts. The risk voice
     comes last and asks whether it should join. "Skip" is for those who have seen it. */
  const INTRO = { board: ['vp', 'eng', 'ops', 'fin', 'mkt', 'risk'], pm: ['pm', 'rm'], biz: ['consult', 'pess'] };
  const introKind = (c) => (isBoard(c) ? 'board' : biz(c) ? 'biz' : 'pm');
  const isRiskRole = (r) => r === 'risk' || r === 'rm' || r === 'pess';
  const introSeen = (k) => !!(S.seen && S.seen[k]);
  function introStart(c, next, again) {
    const kind = introKind(c), rk = S.rk && S.rk[kind];
    if (rk != null) { if (kind === 'board') agentOf(c).risk = !!rk; else persOf(c).risk = !!rk; }
    if (introSeen(kind) && !again) { go(next || (kind === 'board' ? 'agent' : 'setup')); return; }
    ui.intro = { cid: c.id, kind, i: 0, next: next || 'setup' };
    go('intro');
  }
  function introSeenSet() { if (ui.intro) { S.seen = Object.assign({}, S.seen || {}, { [ui.intro.kind]: true }); save(); } }
  function introRisk(c, on) {
    const I = ui.intro;
    S.rk = Object.assign({}, S.rk || {}, { [I.kind]: !!on });
    if (I.kind === 'board') agentOf(c).risk = !!on; else persOf(c).risk = !!on;
    ui.xr = null; save();
  }
  function clearCase(c) {
    const B = biz(c), b = c.blocks;
    c.core = { Ca: 0, Cp: 0, V: 0, per: c.core.per, LT: 0, R: 0, P: 0, Cu: 0 };
    for (const k of ['tax', 'freight', 'fixed', 'prop']) if (b[k]) b[k].lines = [];
    b.capex.items = []; b.capex.I = 0; subsBlk(c).items = []; fillBlocks(c);
    for (const k of E.OPQ) b[k].lines = [];
    b.dev.lines = []; b.dev.Dm = '';
    c.ans = {};
    for (const k of ['transit', 'wc', 'margin', 'sales', 'market']) for (const f in b[k]) if (typeof b[k][f] === 'number') b[k][f] = 0;
    if (B) c.city = '';
    c.name = ''; c.example = false; ui.adv = null;
  }
  function introEnd(c, how) {
    introSeenSet();
    const I = ui.intro; ui.intro = null;
    if (!I || I.kind === 'board') { go('agent'); return; }
    if (how === 'talk') { clearCase(c); c.pg = null; ui.pgBack = 'setup'; save(); go('pmc'); return; }
    S.step = 0; go('setup');
  }
  function introAct(a, v) {
    const c = curCase(), I = ui.intro;
    if (!c || !I) { go('home'); return true; }
    const L = INTRO[I.kind];
    switch (a) {
      case 'intro-next': I.i = Math.min(L.length, I.i + 1); render(); window.scrollTo(0, 0); return true;
      case 'intro-risk': introRisk(c, v === '1'); introSeenSet(); if (I.kind === 'board') introEnd(c); else { I.i = L.length; render(); window.scrollTo(0, 0); } return true;
      case 'intro-skip': introSeenSet(); if (I.kind === 'board') introEnd(c); else { I.i = L.length; render(); window.scrollTo(0, 0); } return true;
      case 'intro-go': introEnd(c, v === 'talk' ? 'talk' : 'steps'); return true;
      case 'intro-again': ui.intro = { cid: c.id, kind: introKind(c), i: 0, next: I.next }; render(); return true;
    }
    return false;
  }
  function introHTML(c) {
    const I = ui.intro, L = INTRO[I.kind], n = L.length;
    if (I.kind !== 'board' && I.i >= n) {
      const r = advRole(c);
      return `<section class="intro in-ch"><span class="kick">${esc(t('tpl.' + c.tpl))}</span><h1 class="ttl1">${esc(t('in.ch.t'))}</h1><p class="lead">${esc(t('in.ch.d'))}</p>
        <div class="ways"><button class="way r-${r}" data-a="intro-go" data-v="talk"><span class="in-av" aria-hidden="true">${seatSvg(r)}</span><span><b>${esc(t('in.ch.talk', seatName(r)))}</b><small>${esc(t('in.ch.talk.s'))}</small></span>${ICON.next}</button>
        <button class="way" data-a="intro-go" data-v="steps">${FORM_IC()}<span><b>${esc(t('in.ch.steps'))}</b><small>${esc(t('in.ch.steps.s'))}</small></span>${ICON.next}</button></div>
        <p class="in-again"><button class="lnk" data-a="intro-again">${esc(t('in.again'))}</button></p></section>`;
    }
    const r = L[I.i], rk = isRiskRole(r);
    const dots = `<span class="in-dots" aria-hidden="true">${L.map((x, k) => `<i class="${k === I.i ? 'on' : k < I.i ? 'done' : ''}"></i>`).join('')}</span>`;
    const btns = rk ? `<button class="btn pri big" data-a="intro-risk" data-v="1">${esc(t('in.risk.yes'))}</button><button class="btn big" data-a="intro-risk" data-v="0">${esc(t('in.risk.no'))}</button>`
      : `<button class="btn pri big" data-a="intro-next"><span>${esc(t('in.next'))}</span>${ICON.next}</button>`;
    return `<section class="intro r-${r}"><div class="in-top">${dots}<button class="lnk" data-a="intro-skip">${esc(t('in.skip'))}</button></div>
      <div class="in-seat" aria-hidden="true">${seatSvg(r)}</div><span class="kick">${esc(t('in.n', I.i + 1, n))}</span><h1 class="ttl1">${esc(seatName(r))}</h1>
      <p class="lead in-say">${esc(t('in.' + r))}</p>${rk ? `<p class="in-q">${esc(t('in.risk.q'))}</p>` : ''}<div class="in-btns">${btns}</div></section>`;
  }

  /* V8.6: after the introductions the table no longer sits at the top. The board chat keeps the chairs in one slim row,
     and the case's steps and result get a round button on the right that stays in place while the page scrolls. */
  const MESA_IC = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="15" width="22" height="10" rx="5"/><circle cx="5.5" cy="20" r="3"/><circle cx="34.5" cy="20" r="3"/><circle cx="14" cy="8.5" r="3"/><circle cx="26" cy="8.5" r="3"/><circle cx="14" cy="31.5" r="3"/><circle cx="26" cy="31.5" r="3"/></svg>';
  function boardLine(c) {
    const st = boardStatus(c), on = !!agentOf(c).risk, spk = ui.spk || lastSpk(c);
    const av = (r) => {
      if (r === 'risk' && !on) return `<button class="chair mav off r-risk" data-role="risk" data-a="risk-tog" aria-label="${esc(t('risk.on') + ': ' + seatName('risk'))}" title="${esc(seatName('risk'))}">${seatSvg('risk')}<i class="sq off"></i></button>`;
      const s = sqOf(st[r] || 'wait');
      return `<span class="chair mav r-${r}${spk === r ? ' spk' : ''}" data-role="${r}" role="img" title="${esc(seatName(r))}" aria-label="${esc(seatName(r) + ': ' + t('sq.' + s))}">${seatSvg(r)}<i class="sq s-${s}"></i></span>`;
    };
    return `<div class="mesa mline${spk ? ' has-spk' : ''}" id="mesa" role="group" aria-label="${esc(t('mesa'))}">${SEATS.map(av).join('')}${on ? '' : `<button class="chip sm mrisk" data-a="risk-tog">${esc(t('ml.risk'))}</button>`}</div>`;
  }
  function fabHTML(c) {
    if (!c || isCh()) return '';
    /* V8.7: a short line under the ball says who it calls: "Voltar ao …" once that talk has started, "Falar com …" before. */
    const P = c.pg || {}, began = !!(P.bd || (P.log || []).length);
    if (isBoard(c)) { const lb = t((began || (c.chat || []).length) ? 'fab.lb.brd.b' : 'fab.lb.brd');
      return `<div class="fab"><button class="fabb r-vp" data-a="fab-brd" aria-label="${esc(lb)}" title="${esc(lb)}">${MESA_IC}</button><button class="fabl" data-a="fab-brd" tabindex="-1" aria-hidden="true">${esc(lb)}</button></div>`; }
    const r = advRole(c), s = sqOf(persStatus(c, r)), lb = t('fab.lb.' + r + (began ? '.b' : ''));
    return `<div class="fab"><button class="fabb r-${r}" data-a="pmc" aria-label="${esc(lb)}" title="${esc(lb)}">${seatSvg(r)}<i class="sq s-${s}"></i></button><button class="fabl" data-a="pmc" tabindex="-1" aria-hidden="true">${esc(lb)}</button></div>`;
  }

  /* V8.6: guided talk. A chair asks the case's questions one at a time, in the order of the method's steps, and the
     answers go into the same fields as the steps. Without AI it only asks and takes what is typed in the fields; with AI,
     a briefing or an answer in words fills what it can first. It never reads the words by itself. */
  const pgOf = (c) => (c.pg = c.pg || { bd: false, skip: [], ok: [], yes: [], log: [] });
  const PG_ROLE = { proj: 'vp', bproj: 'vp', core: 'eng', market: 'mkt', bprod: 'fin', tax: 'fin', btax: 'fin', opq: 'ops', capex: 'eng', fixed: 'ops', wc: 'fin', rev: 'mkt' };
  const pgRole = (c, st) => (isBoard(c) ? PG_ROLE[st] || 'vp' : advRole(c));
  const pgHead = (c) => (isBoard(c) ? 'vp' : advRole(c));
  function pgItems(c) {
    const B = biz(c), out = [];
    const F = (step, path, u, label, hk) => out.push({ step, kind: 'f', path, u, label, hk });
    const Q = (step, k, fields) => { if (c.blocks[k]) out.push({ step, kind: 'b', k, fields: fields || null }); };
    for (const st of stepsOf(c)) {
      if (st === 'proj') F(st, 'name', 'txt', t('f.name'), 'h.name');
      else if (st === 'bproj') { F(st, 'name', 'txt', t('f.bname'), 'h.bname'); F(st, 'city', 'txt', t('f.city'), 'h.city'); }
      else if (st === 'core') { F(st, 'core.Ca', '$pc', coreLabel(c, 'Ca'), 'h.' + c.tpl + '.Ca'); F(st, 'core.Cp', '$pc', coreLabel(c, 'Cp'), 'h.' + c.tpl + '.Cp'); F(st, 'core.V', 'pcs', t('f.V'), 'h.V'); F(st, 'core.LT', 'mos', t('f.LT'), 'h.LT'); }
      else if (st === 'market') {
        Q(st, 'market', [['blocks.market.pop', 'ppl', t('f.market.pop'), 'h.market.pop'], ['blocks.market.share', '%', t('f.market.share'), 'h.market.share'], ['blocks.market.freq', 'xmo', t('f.market.freq'), 'h.market.freq']]);
        if ((c.ans || {}).market && !c.blocks.market.on) F(st, 'core.V', 'pcs', t('f.bV'), 'h.bV');
      } else if (st === 'bprod') { F(st, 'core.P', '$pc', t('f.P'), 'h.P'); F(st, 'core.Cu', '$pc', t('f.Cu'), 'h.Cu'); F(st, 'core.LT', 'mos', t('f.bLT'), 'h.bLT'); }
      else if (st === 'tax') { Q(st, 'freight'); Q(st, 'tax'); }
      else if (st === 'btax') { Q(st, 'tax'); Q(st, 'freight'); }
      else if (st === 'opq') { Q(st, 'pack'); Q(st, 'logi'); Q(st, 'qual'); }
      else if (st === 'capex') { Q(st, 'capex', [['blocks.capex.I', '$', t('f.capex.I'), 'h.capex.I']]); Q(st, 'dev'); }
      else if (st === 'fixed') { Q(st, 'fixed'); Q(st, 'prop'); }
      else if (st === 'wc') {
        if (!B) Q(st, 'transit', [['blocks.transit.Da', 'd', t('f.transit.Da'), 'h.transit.Da'], ['blocks.transit.Dp', 'd', t('f.transit.Dp'), 'h.transit.Dp']]);
        Q(st, 'wc', B ? [['blocks.wc.Sp', 'd', t('f.wc.bSp'), 'h.wc.Sp'], ['blocks.wc.Pp', 'd', t('f.wc.bPp'), 'h.wc.Pp'], ['blocks.wc.Rc', 'd', t('f.wc.Rc'), 'h.wc.Rc']]
          : [['blocks.wc.Sa', 'd', t('f.wc.Sa'), 'h.wc.Sp'], ['blocks.wc.Sp', 'd', t('f.wc.Sp'), 'h.wc.Sp'], ['blocks.wc.Pa', 'd', t('f.wc.Pa'), 'h.wc.Pp'], ['blocks.wc.Pp', 'd', t('f.wc.Pp'), 'h.wc.Pp']]);
      } else if (st === 'rev') { Q(st, 'margin'); Q(st, 'sales'); }
    }
    return out;
  }
  const pgKey = (it) => (it.kind === 'f' ? it.path : 'b:' + it.k);
  function pgDone(c, it) {
    const P = pgOf(c), key = pgKey(it);
    if (P.skip.includes(key) || P.ok.includes(key)) return true;
    if (it.kind === 'f') { const v = get(c, it.path); return it.u === 'txt' ? String(v || '').trim() !== '' : num(v) > 0; }
    if (P.yes.includes(key)) return false;
    const b = c.blocks[it.k];
    return ((c.ans || {})[it.k] && !b.on) || blkData(c, it.k);
  }
  const pgQ = (c, k) => (biz(c) && has('q.b' + k) ? t('q.b' + k) : t('q.' + k));
  function pgVal(c, it) {
    const P = pgOf(c), key = pgKey(it);
    if (P.skip.includes(key)) return t('pg.skipped');
    if (it.kind === 'b') {
      if (!c.blocks[it.k].on) return t('no');
      const f = (it.fields || []).filter((x) => num(get(c, x[0])) > 0).map((x) => x[2] + ': ' + nf(num(get(c, x[0])), 1));
      return [t('yes')].concat(f).join(' · ');
    }
    const v = get(c, it.path);
    if (it.u === 'txt') return String(v);
    if (it.u[0] === '$') return money(num(v), c, true);
    if (it.u === 'mos') return mos(num(v));
    if (it.u === 'pcs') return nf(num(v)) + ' ' + t('per.' + (c.core.per || 'y')).toLowerCase();
    return nf(num(v), 1) + (suf(it.u) ? ' ' + suf(it.u) : '');
  }
  /* The app's own checks (from the numbers, never from the words) speak in the chat once their step is done. */
  function pgAlerts(c, st) {
    const B = isBoard(c), P = persOf(c), on = agentOf(c).risk;
    return alertsOf(c).filter((a) => a.step === st && a.sev !== 'info').map((a) => {
      if (B) return a.kind === 'risk' && !on ? null : { role: a.kind === 'risk' ? 'risk' : a.role, text: alertText(a), sev: a.sev };
      if (a.kind === 'risk') return P.risk ? { role: riskRole(c), text: alertText(a), sev: a.sev } : null;
      return { role: advRole(c), text: alertText(a), sev: a.sev };
    }).filter((x) => x && SEATS.concat(['consult', 'pess', 'pm', 'rm']).includes(x.role));
  }
  const pgBub = (r, inner, cls, id) => contact(r, `<div class="bub ai brd r-${r}${cls ? ' ' + cls : ''}" data-role="${r}"${id ? ` id="${id}"` : ''}><small class="who">${esc(seatName(r))}</small>${inner}</div>`);
  function pgCurPart(c, it, k) {
    const P = pgOf(c), key = pgKey(it), r = pgRole(c, it.step), err = ui.pgErr === key ? `<p class="warn sm" role="status">${esc(t('pg.need'))}</p>` : '';
    const skip = `<button class="btn" data-a="pg-skip">${esc(t('pg.skip'))}</button>`, ok = `<button class="btn pri" data-a="pg-ok"><span>${esc(t('pg.ok'))}</span>${ICON.next}</button>`;
    if (it.kind === 'f') return { r, inner: `<div class="pg-f">${fld(c, it.path, it.u, it.label, it.hk, { wide: 1, ph: it.path === 'name' ? caseName(c) : '' })}</div>${err}<div class="pg-btns">${skip}${ok}</div>` };
    if (!P.yes.includes(key)) return { r, inner: `<p>${esc(pgQ(c, it.k))}</p><div class="wa-quick"><button class="chip" data-a="pg-yn" data-v="1">${esc(t('yes'))}</button><button class="chip" data-a="pg-yn" data-v="0">${esc(t('no'))}</button><button class="chip" data-a="pg-skip">${esc(t('pg.unk'))}</button></div>` };
    const body = it.fields ? `<div class="g2 pg-f">${it.fields.map((x) => fld(c, x[0], x[1], x[2], x[3])).join('')}</div>`
      : `<p>${esc(t('pg.step', t('st.' + it.step + '.t')))}</p>`;
    const open = it.fields ? '' : `<button class="btn" data-a="pg-step" data-v="${stepsOf(c).indexOf(it.step)}">${ICON.edit}<span>${esc(t('pg.open'))}</span></button>`;
    return { r, inner: `<p class="pg-l">${esc(gapName(c, it.k))}</p>${body}${err}<div class="pg-btns">${open}${skip}${ok}</div>` };
  }
  /* V8.7: one message at a time. Everything a chair says before the person answers (the check on the step just done,
     the opening of the next step and the question) goes in one balloon, as the AI chats already do. A second chair's
     words inside it carry that chair's name. */
  function pgJoin(parts) {
    let out = '', run = [];
    const sevOf = (p) => (String(p.cls || '').match(/\bs-[a-z]+\b/) || [''])[0];
    const flush = () => {
      if (!run.length) return;
      const last = run[run.length - 1], r = last.r, id = (run.find((p) => p.id) || {}).id;
      const cur = run.some((p) => /\bpg-cur\b/.test(p.cls || ''));
      const inner = run.length === 1 ? last.inner : run.map((p) => { const sv = sevOf(p); return `<div class="pg-pt${sv ? ' al ' + sv : ''}">${p.r !== r ? `<small class="who2">${esc(seatName(p.r))}</small>` : ''}${p.inner}</div>`; }).join('');
      out += pgBub(r, inner, [cur ? 'pg-cur' : '', run.length === 1 ? sevOf(last) : '', run.length > 1 ? 'pg-m' : ''].filter(Boolean).join(' '), id);
      run = [];
    };
    for (const p of parts) { if (p.raw != null) { flush(); out += p.raw; } else run.push(p); }
    flush();
    return out;
  }
  function pgHTML(c) {
    const P = pgOf(c), L = pgItems(c), steps = stepsOf(c), hr = pgHead(c), busy = !!(ui.pg && ui.pg.busy), ai = !!agent;
    const riskR = isBoard(c) ? 'risk' : riskRole(c), riskOn = isBoard(c) ? !!agentOf(c).risk : !!persOf(c).risk;
    const rchip = `<button class="chip sm${riskOn ? ' on' : ''}" data-a="${isBoard(c) ? 'risk-tog' : 'pers-tog'}" data-r="risk" aria-pressed="${riskOn}">${esc(seatName(riskR))}</button>`;
    const head = `<div class="wa-top"><button class="back" data-a="pg-x" aria-label="${esc(t('pg.back'))}">${ICON.back}</button><span class="wa-av r-${hr}"><span class="bav">${seatSvg(hr)}</span></span><span class="wa-id"><b>${esc(seatName(hr))}</b><small>${esc(busy ? t('ag.typing') : caseName(c))}</small></span><span class="grow"></span>${rchip}</div>`;
    const me = (x) => `<div class="bub me"><p>${esc(x)}</p></div>`;
    const parts = [], say = (r, inner, cls, id) => parts.push({ r, inner, cls: cls || '', id }), raw = (x) => parts.push({ raw: x });
    const logAt = (n) => P.log.filter((x) => x.at === n).forEach((x) => (x.me ? raw(me(x.me)) : say(x.who, `<p>${esc(x.text)}</p>`)));
    const alerts = (st) => { for (const a of pgAlerts(c, st)) say(a.role, `<p>${esc(a.text)}</p>`, 's-' + sqOf(a.sev)); };
    say(hr, `<p>${esc(t(ai ? 'pg.hi.ai' : 'pg.hi', seatName(hr), t('tpl.' + c.tpl)))}</p>`); logAt(0);
    if (!P.bd) {
      say(hr, `<p>${esc(t(ai ? 'pg.brief.ai' : 'pg.brief'))}</p><div class="xr-in pg-in"><textarea id="pg-in" rows="3" maxlength="4000" placeholder="${esc(t('pg.brief.ph'))}"${busy ? ' disabled' : ''}></textarea>${micBtn('pg-in', busy)}</div>
        <div class="pg-btns"><button class="btn" data-a="pg-nobrief">${esc(t('pg.nobrief'))}</button><button class="btn pri" data-a="pg-brief"${busy ? ' disabled' : ''}>${busy ? '<span class="spin"></span>' : ICON.send}<span>${esc(t('pg.send'))}</span></button></div>`, 'pg-cur', 'pg-cur');
    } else {
      let lastSt = null, k = 0, cur = null;
      for (; k < L.length; k++) {
        const it = L[k], done = pgDone(c, it);
        if (it.step !== lastSt) {
          if (lastSt) alerts(lastSt);
          lastSt = it.step;
          const si = steps.indexOf(it.step);
          say(pgRole(c, it.step), `<p class="pg-st"><small>${esc(t('step.n', si + 1, steps.length))}</small><b>${esc(t('st.' + it.step + '.t'))}</b></p><p>${esc(t('st.' + it.step + '.d'))}</p>`);
        }
        if (!done) { cur = it; break; }
        raw(`<p class="pg-q">${esc(it.kind === 'f' ? it.label : gapName(c, it.k))}</p>` + me(pgVal(c, it))); logAt(k + 1);
      }
      if (cur) { const x = pgCurPart(c, cur, k); say(x.r, x.inner, 'pg-cur', 'pg-cur'); }
      else {
        if (lastSt) alerts(lastSt);
        const r = readyOf(c);
        say(hr, `<p>${esc(t(r.ready ? 'pg.done' : 'pg.done.miss', r.miss.join(', ')))}</p><div class="pg-btns">${r.ready ? `<button class="btn pri" data-a="pg-res">${ICON.chart}<span>${esc(t('pg.res'))}</span></button>` : ''}<button class="btn" data-a="pg-steps">${esc(t('pg.steps'))}</button></div>`, 'pg-cur', 'pg-cur');
      }
    }
    const errMsg = ui.pg && ui.pg.err ? `<div class="wa-card err" role="alert"><p>${esc(t('ag.e.' + ui.pg.err))}</p></div>` : '';
    const comp = P.bd && ai ? `<div class="pg-say"><small class="mut">${esc(t('pg.say'))}</small><div class="xr-in"><textarea id="pg-in" rows="2" maxlength="4000" placeholder="${esc(t('pg.say.ph'))}"${busy ? ' disabled' : ''}></textarea>${micBtn('pg-in', busy)}<button class="hb send" data-a="pg-send" aria-label="${esc(t('pg.send'))}"${busy ? ' disabled' : ''}>${busy ? '<span class="spin"></span>' : ICON.send}</button></div></div>` : '';
    return head + `<section class="wa-list pg" id="pgchat" aria-live="polite">${pgJoin(parts)}${busy ? `<div class="bub ai wa-typing"><span></span><span></span><span></span></div>` : ''}${errMsg}</section>${comp}`;
  }
  function pgAfter() {
    const q = document.getElementById('pg-cur');
    if (q && q.scrollIntoView) q.scrollIntoView({ block: 'center' });
    const f = q && q.querySelector('input,textarea');
    if (f && !(ui.pg && ui.pg.busy)) try { f.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
  }
  function pgAsk(c, msg, brief) {
    const P = pgOf(c), L = pgItems(c), cur = L.find((it) => !pgDone(c, it)), n = cur ? L.indexOf(cur) : L.length, at = brief ? 0 : n;
    P.log.push({ me: msg, at });
    if (!agent) { if (brief) { c.brief = msg; P.log.push({ who: pgHead(c), text: t('pg.noai'), at: 0 }); P.bd = true; } save(); render(true); pgAfter(); return; }
    if (!ensureCode()) { ui.pg = { err: 'need_code' }; render(true); return; }
    const role = cur ? pgRole(c, cur.step) : pgHead(c);
    ui.pg = { busy: true };
    const p = agent.interview({ lang: S.lang, tpl: c.tpl, tplLocked: true, current: compactCase(c), engine: engineSnap(c), history: [], message: msg, research: false, rules: ruleTexts(c),
      guide: { role, step: cur ? cur.step : '', title: cur ? t('st.' + cur.step + '.t') : '', brief: !!brief } });
    render(true);
    p.then((turn) => {
      applyPatch(c, turn.patch);
      if (brief) { c.brief = msg; P.bd = true; }
      P.log.push({ who: role, text: turn.reply || t('ag.ok'), at });
      if (P.log.length > 80) P.log = P.log.slice(-80);
      ui.pg = null; save();
      if (S.view === 'pmc' && S.cid === c.id) { render(true); pgAfter(); }
    }).catch((err) => {
      const code = (err && err.code) || 'unavailable';
      if (code === 'need_code') setCode('');
      if (code === 'not_granted' && agent && agent.mode === 'artifact') agent = null;
      ui.pg = { err: ['not_granted', 'rate_limited', 'refused', 'network', 'bad_output', 'need_code'].includes(code) ? code : 'unavailable' };
      if (S.view === 'pmc') render(true);
    });
  }
  function pgAct(a, v) {
    const c = curCase();
    if (!c) return false;
    const P = pgOf(c), L = pgItems(c), cur = L.find((it) => !pgDone(c, it)), key = cur ? pgKey(cur) : '';
    const again = () => { ui.pgErr = null; save(); render(true); pgAfter(); };
    switch (a) {
      case 'pmc': ui.pgBack = S.view === 'case' ? 'case' : S.view === 'agent' ? 'agent' : 'setup'; ui.pg = null; ui.pgErr = null; go('pmc'); pgAfter(); return true;
      case 'fab-brd':
        if (agent && (c.chat || []).length) { ui.agBack = c.id; ui.ag = null; ui.agPick = null; ui.showRes = null; go('agent'); return true; }
        ui.pgBack = S.view === 'case' ? 'case' : S.view === 'agent' ? 'agent' : 'setup'; ui.pg = null; go('pmc'); pgAfter(); return true;
      case 'pg-x': ui.pg = null; go(ui.pgBack || (c.done ? 'case' : 'setup')); return true;
      case 'pg-brief': case 'pg-send': { const el = $('#pg-in'), msg = String((el && el.value) || '').trim().slice(0, 4000); if (!msg) { if (el) el.focus(); return true; } if (ui.pg && ui.pg.busy) return true; micHalt(); pgAsk(c, msg, a === 'pg-brief'); return true; }
      case 'pg-nobrief': P.bd = true; again(); return true;
      case 'pg-ok': {
        if (!cur) return true;
        if (cur.kind === 'f') { if (!pgDone(c, cur)) { ui.pgErr = key; render(true); pgAfter(); return true; } again(); return true; }
        if (P.yes.includes(key)) { P.ok.push(key); markAns(c, cur.k); }
        again(); return true;
      }
      case 'pg-skip': if (cur) { P.skip.push(key); if (cur.kind === 'b') markAns(c, cur.k); } again(); return true;
      case 'pg-yn': {
        if (!cur || cur.kind !== 'b') return true;
        const b = c.blocks[cur.k];
        if (v === '1') { b.on = true; markAns(c, cur.k); P.yes.push(key); }
        else { b.on = false; markAns(c, cur.k); }
        again(); return true;
      }
      case 'pg-step': S.step = +v || 0; ui.adv = null; ui.side = 'p'; go('setup'); return true;
      case 'pg-res': c.done = true; go('case'); return true;
      case 'pg-steps': S.step = 0; go('setup'); return true;
    }
    return false;
  }
  function boardMesa(c) { return boardLine(c); }
  function boardNew() {
    const n = addCase(mk('biz', {}, {}, { example: false, H: 3, name: '' }));
    n.room = 'board'; n.chat = []; n.agent = { tplLock: false, missing: [], questions: [], devil: [], assumptions: [], done: false, risk: false, chairs: {} };
    S.cid = n.id; ui.ag = null; ui.agPick = null; ui.spk = null; ui.mesaOpen = false;
    introStart(n, 'agent');
  }
  /* Compact 3-column fire test inside the chat (no wide tables). */
  function sensCard(c) {
    const row = [0, 0.2, 0.3].map((d) => E.evalCase(c, d).at.npv);
    return `<div class="wa-sens" role="table" aria-label="${esc(t('brd.sens'))}"><div role="row"><span role="columnheader">${t('brd.base')}</span><span role="columnheader">−20%</span><span role="columnheader">−30%</span></div>
      <div role="row">${row.map((v) => `<b class="n ${v >= 0 ? 'pos' : 'neg'}" role="cell">${esc(money(v, c))}</b>`).join('')}</div></div>`;
  }
  /* Board answer: the VP speaks first, then each chair that raised a hand; each question sits with the chair that asks it. */
  /* The question is written once: when the chair's words already hold it, it is not shown again. */
  const normQ = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const saysQ = (text, q) => { const n = normQ(q); return !!n && normQ(text).includes(n); };
  /* Same question in other words ("vender?" / "oferecer?"): when the words end on a question and one question card follows, the card is the question, so the words lose their last question. */
  function oneQ(text, list) {
    let l = (list || []).filter((x) => !saysQ(text, x)), tx = String(text || '');
    const s = tx.trim();
    if (l.length === 1 && s.endsWith('?')) {
      const k = Math.max(...['. ', '! ', '? ', '\n'].map((d) => s.lastIndexOf(d, s.length - 2)));
      if (k >= 0) tx = s.slice(0, k + 1).trim(); else l = [];
    }
    return { text: tx, list: l };
  }
  const OPT_SLOT = '<!--opts-->'; // esc() turns any < in text into &lt;, so text cannot fake this slot
  function boardBubbles(m, i, sayB, src, dev, vpBtn, opts) {
    const lab = (r) => `<small class="who">${esc(seatName(r))}</small>`;
    const put = (h) => { const k = h.lastIndexOf(OPT_SLOT); return (k < 0 ? h : h.slice(0, k) + (opts || '') + h.slice(k + OPT_SLOT.length)).split(OPT_SLOT).join(''); };
    if (m.spk) {
      const o1 = oneQ(m.text, m.q && m.q[0] ? [m.q[0]] : []), q = o1.list.length ? `<p class="brd-q">${esc(o1.list[0])}</p>` : '';
      const hand = m.hand && !S.vpOff ? contact('vp', `<div class="bub ai brd r-vp" data-role="vp">${lab('vp')}<p>${esc(m.hand)}</p>${vpBtn ? `<div class="bubact"><button class="vpx" data-a="vp-off">${esc(t('vp.off'))}</button></div>` : ''}</div>`) : '';
      return put(hand + contact(m.spk, `<div class="bub ai brd r-${m.spk}" data-role="${m.spk}">${lab(m.spk)}<p>${esc(o1.text)}</p>${miniChart(m.chart)}${q}${src}${OPT_SLOT}<div class="bubact">${sayB}</div></div>`));
    }
    const qs = {};
    (m.q || []).forEach((q, k) => { const r = (m.qby && m.qby[k]) || 'vp'; const has = r === 'vp' || (m.chairs || []).some((x) => x.role === r && x.say); (qs[has ? r : 'vp'] = qs[has ? r : 'vp'] || []).push(q); });
    const ql = (l) => {
      return !l.length ? '' : l.length === 1 ? `<p class="brd-q">${esc(l[0])}</p>` : `<ol class="agq">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
    };
    const ov = oneQ(m.text, qs.vp);
    let h = contact('vp', `<div class="bub ai brd r-vp" data-role="vp">${lab('vp')}<p>${esc(ov.text)}</p>${miniChart(m.chart)}${ql(ov.list)}${src}${dev}${OPT_SLOT}<div class="bubact">${sayB}</div></div>`);
    for (const x of m.chairs || []) if (x.say) { const ox = oneQ(x.say, qs[x.role]); h += contact(x.role, `<div class="bub ai brd r-${x.role}" data-role="${x.role}">${lab(x.role)}<p>${esc(ox.text)}</p>${ql(ox.list)}${OPT_SLOT}</div>`); }
    return put(h);
  }
  /* A chat row like a contact in a group chat: round photo with the chair drawing, in the chair's color. */
  const contact = (role, bub) => `<div class="brow r-${role}"><span class="bav" aria-hidden="true">${seatSvg(role)}</span>${bub}</div>`;
  function saySegs(key) {
    const c = curCase(), m = /^ag:/.test(key) && c && c.chat && c.chat[+key.split(':')[1]];
    if (!m || !m.board) return null;
    if (m.spk) return [{ role: 'vp', text: S.vpOff ? '' : m.hand || '' }, { role: m.spk, text: m.text }, { role: m.spk, text: (m.q || [])[0] || '' }].filter((x) => x.text);
    const segs = [{ role: 'vp', text: m.text }];
    (m.chairs || []).forEach((x) => { if (x.say) segs.push({ role: x.role, text: x.say }); });
    (m.q || []).forEach((q, k) => segs.push({ role: (m.qby && m.qby[k]) || 'vp', text: q }));
    return segs.filter((s) => s.text);
  }

  /* Wizard personas: Business Consultant (+ The Pessimist) for a new business; Project Manager and Risk Manager for industrial cases. */
  const persOf = (c) => (c.pers = c.pers || { adv: true, risk: false });
  const advRole = (c) => (biz(c) ? 'consult' : 'pm');
  const riskRole = (c) => (biz(c) ? 'pess' : 'rm');
  const roleKind = (r) => (r === 'consult' || r === 'pm' ? 'advisor' : 'risk');
  function persRoles(c) { const P = persOf(c), r = []; if (biz(c) || P.adv) r.push(advRole(c)); if (P.risk) r.push(riskRole(c)); return r; }
  function xrAll(c) {
    const steps = stepsOf(c), i = Math.min(S.step || 0, steps.length - 1);
    return alertsOf(c).filter((a) => { const k = steps.indexOf(a.step); return k >= 0 && k <= i; });
  }
  function persStatus(c, role, list) {
    let s = 'green';
    for (const a of list || xrAll(c)) if (a.kind === roleKind(role) && a.sev !== 'info') s = worst(s, a.sev);
    return s;
  }
  function wzMesa(c) {
    const on = persRoles(c), list = xrAll(c), st = {}, B = biz(c);
    const roles = [advRole(c), riskRole(c)], cfg = {};
    for (const r of on) st[r] = persStatus(c, r, list);
    const mk = (r, k) => ({ ia: 'pers-info', tog: 'pers-tog', r: k, i: 'pers.i.' + r, tip: 'pers.info.' + r, open: () => ui.persInfo === k });
    if (!B) cfg.pm = mk('pm', 'adv');
    cfg[riskRole(c)] = mk(riskRole(c), 'risk');
    const pi = ui.persInfo === 'risk' ? riskRole(c) : ui.persInfo === 'adv' && !B ? 'pm' : '';
    const after = pi ? `<div class="rinfo r-${pi}" role="dialog" aria-label="${esc(t('pers.i.' + pi))}"><p>${esc(t('pers.info.' + pi))}</p><div class="wa-quick"><button class="chip" data-a="pers-info" data-r="${ui.persInfo}">${esc(t('risk.x'))}</button></div></div>` : '';
    return `<div class="pers"><span class="kick">${t('pers.t')}</span>${mesaHTML(roles, st, '', true, cfg, after, roles.filter((r) => !on.includes(r)))}</div>`;
  }
  const xrKey = (a) => a.id + ':' + a.sev;
  function xrVisible(c) {
    const kinds = persRoles(c).map(roleKind), seen = c.xrSeen || [];
    return xrAll(c).filter((a) => kinds.includes(a.kind) && !seen.includes(xrKey(a))).sort((a, b) => SEVR[b.sev] - SEVR[a.sev]);
  }
  function paintXR() {
    const c = curCase(), box = $('#xrb');
    if (!c || !box || S.view !== 'setup') return;
    const list = xrAll(c);
    for (const r of persRoles(c)) { const el = $(`#mesa .chair[data-role="${r}"] .sq`); if (el) { const s = sqOf(persStatus(c, r, list)); el.className = 'sq s-' + s; el.setAttribute('aria-label', t('sq.' + s)); } }
    { const fb = $('.fabb .sq'); if (fb && !isBoard(c)) fb.className = 'sq s-' + sqOf(persStatus(c, advRole(c), list)); }
    const x = ui.xr && ui.xr.cid === c.id ? ui.xr : null;
    const vis = xrVisible(c), a = x && x.open ? x.alert : vis[0];
    if (!a) { box.hidden = true; box.innerHTML = ''; return; }
    const role = a.kind === 'advisor' ? advRole(c) : riskRole(c), open = !!(x && x.open), more = vis.filter((z) => xrKey(z) !== xrKey(a)).length;
    box.hidden = false;
    box.className = 'xrb s-' + sqOf(a.sev);
    box.innerHTML = `<div class="xr-row"><button class="xr-main" data-a="xr-open" aria-expanded="${open}"><span class="cs mini">${CHAIR_SVG}<i class="sq s-${sqOf(a.sev)}"></i></span><span class="xr-tx"><small>${esc(seatName(role))}${more ? ` · ${t('xr.more', more)}` : ''}</small><span>${esc(alertText(a))}</span></span></button>
      <button class="lnk xr-ok" data-a="xr-ok">${t('xr.ok')}</button></div>
      ${open ? `<div class="xr-reply">${x.res ? `<p class="xr-res"><b>${esc(seatName(role))}:</b> ${esc(x.res)}</p>` : ''}${x.err ? `<p class="warn sm">${esc(x.err)}</p>` : ''}
        <div class="xr-in"><textarea id="xr-in" rows="2" maxlength="4000" placeholder="${esc(t('xr.ph'))}"${x.busy ? ' disabled' : ''}>${esc(x.draft || '')}</textarea>${micBtn('xr-in', x.busy)}<button class="hb send" data-a="xr-send" aria-label="${esc(t('xr.send'))}"${x.busy ? ' disabled' : ''}>${x.busy ? '<span class="spin"></span>' : ICON.send}</button></div>
        ${x.busy ? `<small class="mut">${t('xr.busy')}</small>` : ''}</div>` : `<button class="lnk xr-ans" data-a="xr-open">${t('xr.reply')}</button>`}`;
  }
  function xrSend() {
    const c = curCase(), x = ui.xr;
    if (!c || !x || !x.alert || x.busy) return;
    const el = $('#xr-in'), msg = String((el ? el.value : x.draft) || '').trim().slice(0, 4000);
    if (!msg) { if (el) el.focus(); return; }
    micHalt();
    x.draft = msg; x.err = null;
    if (!agent) { x.err = t('xr.noai'); paintXR(); return; }
    if (!ensureCode()) { x.err = t('ag.e.need_code'); paintXR(); return; }
    const a = x.alert, role = a.kind === 'advisor' ? advRole(c) : riskRole(c);
    x.busy = true;
    const p = agent.interview({ lang: S.lang, tpl: c.tpl, tplLocked: true, current: compactCase(c), engine: engineSnap(c), history: [], message: msg, research: false,
      persona: role, step: { id: a.step, title: t('st.' + a.step + '.t'), alert: alertText(a) }, rules: ruleTexts(c) });
    paintXR();
    p.then((turn) => {
      applyPatch(c, turn.patch);
      x.busy = false; x.draft = '';
      x.res = [turn.reply].concat(turn.questions || []).filter(Boolean).join(' ');
      save();
      if (S.view === 'setup' && S.cid === c.id) render(true);
    }).catch((err) => {
      const code = (err && err.code) || 'unavailable';
      if (code === 'need_code') setCode('');
      x.busy = false; x.err = t('ag.e.' + (['not_granted', 'rate_limited', 'refused', 'network', 'bad_output', 'need_code'].includes(code) ? code : 'unavailable'));
      if (code === 'not_granted' && agent && agent.mode === 'artifact') agent = null;
      paintXR();
    });
  }

  /* Board opinions on the result screen. */
  function opinionsHTML(c) {
    const list = alertsOf(c);
    const B = biz(c), who = (a) => (isBoard(c) ? (a.kind === 'risk' && agentOf(c).risk ? 'risk' : a.role) : a.kind === 'advisor' ? (B ? 'consult' : 'pm') : (B ? 'pess' : 'rm'));
    const items = list.map((a) => `<li class="s-${sqOf(a.sev)}"><i class="sq s-${sqOf(a.sev)}"></i><span><small>${esc(seatName(who(a)))}</small>${esc(alertText(a))}</span></li>`).join('');
    return `<section class="card ops"><div class="ch-head"><h2>${t('pa.t')}</h2></div>${items ? `<ul class="opl">${items}</ul>` : `<p class="mut sm">${t('pa.none')}</p>`}</section>`;
  }
  /* Report sections built from the same rules (white, editorial, no chairs). */
  function reportOpinions(c, e) {
    const list = alertsOf(c), ul = (arr) => (arr.length ? `<ul class="rop">${arr.map((a) => `<li><b class="rsv s-${sqOf(a.sev)}">${esc(t('sq.' + sqOf(a.sev)))}</b> ${esc(alertText(a))}</li>`).join('')}</ul>` : `<p class="rop0">${t('rp.noalert')}</p>`);
    const adv = (r) => list.filter((a) => a.kind === 'advisor' && a.role === r);
    const risks = list.filter((a) => a.kind === 'risk');
    const be = e.v !== 'none' ? `<p class="rop0">${esc(t('rp.beline', pct(e.be, 1)))}</p>` : '';
    return `<div class="rgrid rops"><section><h2>${t('rp.tech')}</h2>${ul(adv('eng'))}</section><section><h2>${t('rp.opsp')}</h2>${ul(adv('ops'))}</section>
      <section><h2>${t('rp.finp')}</h2>${ul(adv('fin'))}</section><section><h2>${t('rp.risks')}</h2>${ul(risks)}${be}</section></div>`;
  }
  /* Who speaks each briefing slide. */
  function briefSpeakers(c) {
    if (isBoard(c)) return ['vp', 'eng', 'fin', agentOf(c).risk ? 'risk' : 'mkt', 'vp'];
    const P = persOf(c);
    if (biz(c)) return ['consult', 'consult', 'consult', P.risk ? 'pess' : 'consult', 'consult'];
    if (P.adv || P.risk) { const a = P.adv ? 'pm' : 'narr'; return [a, a, a, P.risk ? 'rm' : a, a]; }
    return ['narr', 'narr', 'narr', 'narr', 'narr'];
  }

  function act(a, v, b) {
    if (a && a.indexOf('fcr-') === 0 && a !== 'fcr-form' && fcrAct(a, v)) return;
    if (a && a.indexOf('fcrv-') === 0 && fcrvAct(a, v)) return;
    if (IDX && ideaAct(a, v, b)) return;
    if (a && (a === 'pmc' || a === 'fab-brd' || a.indexOf('pg-') === 0) && pgAct(a, v)) return;
    if (a && a.indexOf('intro-') === 0 && introAct(a, v)) return;
    const c = curCase(), now = Date.now(), s = c && sess(c);
    switch (a) {
      case 'home': ui.menu = false; go(opMode ? 'fcrh' : 'home'); break;
      case 'new': ui.door = null; go('new'); break;
      case 'cases': ui.menu = false; ui.syncNote = false; go('cases'); break;
      case 'skin': S.skin = S.skin === 'night' ? 'day' : 'night'; render(true); break;
      case 'lang': S.lang = S.lang === 'en' ? 'pt' : 'en'; ui.adv = null; micHalt(); if (tts) tts.stop(); tts = null; sayKey = null; initVoice(); render(true); break;
      case 'help': {
        ui.help[v] = !ui.help[v];
        $$(`[data-a="help"][data-v="${v}"]`).forEach((x) => x.setAttribute('aria-expanded', String(!!ui.help[v])));
        $$('#' + hid(v)).forEach((x) => (x.hidden = !ui.help[v]));
        break;
      }
      case 'tpl': { const n = addCase(PRESET[v]()); S.cid = n.id; S.step = 0; ui.adv = null; ui.side = 'p'; ui.cmpOpen = false; introStart(n, 'setup'); break; }
      case 'side': ui.side = v === 'a' ? 'a' : 'p'; ui.adv = null; render(true); { const tb = $(`.sdt[data-v="${ui.side}"]`); if (tb) tb.focus(); } break;
      case 'cmp-open': ui.cmpOpen = true; render(true); { const x = $('#cmpm [data-a="cmp-close"]'); if (x) x.focus(); } break;
      case 'cmp-close': ui.cmpOpen = false; render(true); break;
      case 'rev-add': revAdd(c); ui.side = 'p'; render(true); { const f = $('.rvn input'); if (f) { f.focus(); if (f.select) f.select(); } } break;
      case 'rev-go': revGo(c, +v); ui.adv = null; resetSim(); render(true); break;
      case 'subs-copy': {
        const toA = v === 'a', from = toA ? subsBlk(c).items : c.blocks.subsA.items, to = toA ? c.blocks.subsA : subsBlk(c);
        to.on = true; markAns(c, toA ? 'subsA' : 'subs');
        from.forEach((x) => to.items.push(Object.assign(clone(x), { id: uid(), tool: toA ? 0 : num(x.tool) })));
        render(true); break;
      }
      case 'open': openCase(v); break;
      case 'train': ui.learnTab = 'train'; go('learn'); break;
      case 'learn': ui.menu = false; ui.learnTab = ui.learnTab || 'guides'; go('learn'); break;
      case 'ltab': ui.learnTab = v; render(true); break;
      case 'board': boardNew(); break;
      case 'fcr': ui.fcrErr = false; go(IDX ? 'fcrh' : 'fcr'); break;
      case 'umenu': ui.menu = !ui.menu; ui.login = null; paintUser(); { const f = ui.menu && $('#umenu .umi'); if (f) f.focus(); } break;
      case 'login': openLogin(''); break;
      case 'logout': ui.menu = false; myPlan = null; if (auth && user()) signOutFlow().then((ok) => { if (ok && IDX) respOut(); }); else if (IDX) respOut(); break;
      case 'mydata': openLogin('', 'data'); break;
      case 'plans': openLogin('', 'plans'); if (auth && auth.cloud) { initBilling(); } break;
      case 'pl-signin': openLogin('', 'in'); break;
      case 'pl-buy': if (bill) billGo(() => bill.checkout(v === 'year' ? 'year' : 'month')); break;
      case 'pl-manage': if (bill) billGo(() => bill.portal()); break;
      case 'lg-forgot': if (ui.login) { const e = ($('#lg-e') || {}).value || ''; openLogin('', 'forgot'); ui.login.e = e; paintUser(); } break;
      case 'lg-back': openLogin('', 'in'); break;
      case 'lg-tmno': ui.login = null; if (auth) signOutFlow(); break;
      case 'lg-sync': if (sync) { syncLook = Date.now(); sync.sync(); paintUser(); } break;
      case 'lg-export': exportMine(); break;
      case 'lg-delacct': twoTap(b, 'lg.dt.del2', () => deleteFlow()); break;
      case 'lg-x': closeLogin(); break;
      case 'lg-tab': if (ui.login) { ui.login.tab = ui.login.tab === 'up' ? 'in' : 'up'; ui.login.err = null; ui.login.ok = ''; paintUser(); } break;
      case 'lg-go': break; // handled by the form's submit
      case 'lg-google': if (auth && auth.googleReady) auth.google().catch(() => {}); break;
      case 'sync': if (!user()) openLogin('sync'); else { ui.syncNote = true; render(true); } break;
      case 'xr-open': {
        const vis = xrVisible(c), cur = ui.xr && ui.xr.cid === c.id && ui.xr.open ? ui.xr : null;
        if (cur) { cur.open = false; ui.xr = null; } else if (vis[0]) ui.xr = { cid: c.id, open: true, alert: vis[0], draft: '', res: null, err: null, busy: false };
        paintXR(); { const ta = $('#xr-in'); if (ta) ta.focus(); } break;
      }
      case 'xr-ok': {
        const a = ui.xr && ui.xr.cid === c.id && ui.xr.open ? ui.xr.alert : xrVisible(c)[0];
        if (a) { c.xrSeen = (c.xrSeen || []).concat(xrKey(a)).slice(-80); }
        if (ui.xr && ui.xr.busy) break;
        ui.xr = null; micHalt(); paintXR(); save(); break;
      }
      case 'xr-send': xrSend(); break;
      case 'chal': S.chid = v; go('chal'); break;
      case 'next': if (advGuard()) break; c.example = c.example; stepTo((S.step || 0) + 1); break;
      case 'prev': stepTo((S.step || 0) - 1); break;
      case 'goto': stepTo(+v); break;
      case 'edit': S.step = +v || 0; ui.adv = null; ui.side = 'p'; ui.cmpOpen = false; go('setup'); break;
      case 'finish': case 'tocase': if (a === 'finish' && advGuard()) break; c.done = true; go('case'); break;
      case 'volmkt': { c.blocks.market.on = true; c.example = false; render(true); break; }
      case 'bon': {
        { const k0 = String(v || '').split(':')[0]; if (k0) markAns(c, k0); } const [k, on] = v.split(':'); if (k === 'subs') subsBlk(c); c.blocks[k].on = on === '1'; render(true); flash(document.getElementById('blk-' + k), 'snap'); break; }
      case 'ladd': { const [k, key] = v.split(':'); addLine(c, k, key); break; }
      case 'subuse': { const [x, u] = v.split(':'); c.core[x === 'a' ? 'subUseA' : 'subUse'] = u === 'subs' ? 'subs' : 'part'; save(); render(true); break; }
      case 'fix-bxadd': { const [k, i] = v.split(':'), l = c.blocks[k].lines[+i]; if (!l) break; fixD(l, biz(c)); l.bx.push({ n: '', k: 'mo', a: 0, p: 0 }); syncFix(l, biz(c)); save(); render(true);
        const ins = $$(`[data-k^="blocks.${k}.lines.${i}.bx."][data-k$=".n"]`); if (ins.length) ins[ins.length - 1].focus(); break; }
      case 'fix-bxdel': { const [k, i, j] = v.split(':'), l = c.blocks[k].lines[+i]; if (!l) break; l.bx.splice(+j, 1); syncFix(l, biz(c)); save(); render(true); break; }
      case 'fix-boxes': fixBoxes(c, v); break;
      case 'cmp-go': {
        if (/^[ap]\|/.test(v)) { ui.side = v[0]; v = v.slice(2); }
        ui.cmpOpen = false;
        const j = v.indexOf(':'), stp = v.slice(0, j), key = v.slice(j + 1), k2 = stepsOf(c).indexOf(stp);
        S.step = k2 >= 0 ? k2 : 0; ui.adv = null; go('setup');
        const f = key && document.querySelector(`[data-k="${key}"]`);
        if (f) { try { f.scrollIntoView({ block: 'center' }); } catch (err) { /* old browsers */ } f.focus(); if (f.select) f.select(); }
        break;
      }
      case 'find-add': { findsOf(c).push({ k: FKINDS.includes(v) ? v : 'save', n: '', v: 0 }); render(true); const ins = $$('.finds [data-k$=".n"]'); if (ins.length) ins[ins.length - 1].focus(); break; }
      case 'find-del': { findsOf(c).splice(+v, 1); render(true); break; }
      case 'ldel': { const [k, i] = v.split(':'); arrOf(c, k).splice(+i, 1); render(true); break; }
      case 'tab': ui.tab = v; $$('[data-a="tab"]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === v))); $('#pane-chart').hidden = v !== 'chart'; $('#pane-table').hidden = v !== 'table'; update(false); break;
      case 'play': {
        const e = lastEval;
        if (sim.playing) { sim.playing = false; cancelAnimationFrame(raf); }
        else { if (sim.m == null || sim.m >= e.N) sim.m = 0; sim.playing = true; sim.t = performance.now(); raf = requestAnimationFrame(step); }
        updateSim(); break;
      }
      case 'sreset': sim.playing = false; cancelAnimationFrame(raf); sim.m = 0; updateSim(); break;
      case 'speed': sim.speed = +v; updateSim(); break;
      case 'drop': c.sens = +v; $('#s-drop').value = v; update(true); save(); break;
      case 'toggle': {
        set(c, v, !get(c, v)); pulseSrc = null;
        const q = c.core && c.core.pert;
        if (v === 'core.pert.on' && q && q.on && !num(q.O) && !num(q.M) && !num(q.P)) { const L = num(c.core.LT); q.O = Math.max(0, Math.round(L * 0.8)); q.M = L; q.P = Math.round(L * 1.5); c.core.LT = Math.round(E.pertExp(c)); }
        render(true); break;
      }
      case 'clear': {
        const B = biz(c), b = c.blocks;
        c.core = { Ca: 0, Cp: 0, V: 0, per: c.core.per, LT: 0, R: 0, P: 0, Cu: 0 };
        for (const k of ['tax', 'freight', 'fixed']) b[k].lines = [];
        b.capex.items = []; b.capex.I = 0; subsBlk(c).items = []; fillBlocks(c);
        for (const k of E.OPQ) b[k].lines = [];
        b.dev.lines = []; b.dev.Dm = '';
        c.ans = {};
        for (const k of ['transit', 'wc', 'margin', 'sales', 'market']) for (const f in b[k]) if (typeof b[k][f] === 'number') b[k][f] = 0;
        if (B) c.city = '';
        c.example = false; ui.adv = null; render(); break;
      }
      case 'clone': { const n = clone(c); n.name = caseName(c) + ' 2'; n.example = false; openCase(addCase(n).id); break; }
      case 'del': twoTap(b, 'del2', () => { S.cases = S.cases.filter((x) => x.id !== c.id); delete S.live[c.id]; if (S.cid === c.id) S.cid = null; go('home'); }); break;
      case 'apply': {
        const val = +v, k = c.lock.solve;
        if (k === 'I') capexSet(c, val); else if (k === 'V') { c.blocks.market.on = false; c.core.per = 'y'; c.core.V = val; } else c.core[k] = val;
        render(true); break;
      }
      case 'report': openReport(); break;
      case 'rclose': closeReport(); break;
      case 'rpdf': memoPdf(c, b); break;
      case 'pdf-view': pdfView(); break;
      case 'pdf-again': if (lastPdf && lastPdf.data) fileSave(lastPdf); else if (lastPdf && lastPdf.lay) opFile(lastPdf.lay, lastPdf.fname, lastPdf.svg).catch(() => pdfNote('pdf.fail2')); break;
      case 'pdf-vx': { const v = document.getElementById('pdfv'); if (v) v.hidden = true; break; }
      case 'pdf-x': { const n = document.getElementById('pdft'); if (n) n.hidden = true; break; }
      case 'rprint': $('#rnote').hidden = false; try { window.print(); } catch (err) { /* blocked in this frame */ } break;
      case 'l2-add': { const L = l2Of(c), row = { stk: { n: '', p: 3, i: 3 }, cmp: { n: '', x: 3, y: 3 }, raci: { t: '', r: '', a: '', c: '', i: '' }, team: { n: '', f: '' }, acts: { t: '', n: '', dt: '' } }[v]; if (row) { L[v].push(row); ui.drawer = true; save(); repaintMemo(c, true); } break; }
      case 'l2-del': { const [k, i] = v.split(':'), L = l2Of(c); if (L[k]) { L[k].splice(+i, 1); ui.drawer = true; save(); repaintMemo(c, true); } break; }
      case 'tm-ask': {
        const L = l2Of(c), rv = L.apv[1].n, ok = L.apv[2].n, msg = [t('tm.ask.h', caseName(c)), '', reportText(c), '', rv || ok ? t('tm.ask.w', [rv, ok].filter(Boolean).join(', ')) : t('tm.ask.f')].join('\n');
        const out = document.getElementById('tm-askd');
        try { navigator.clipboard.writeText(msg).then(() => { if (out) out.textContent = t('tm.ask.ok'); }, () => { if (out) out.textContent = t('tm.ask.no'); }); } catch (err) { if (out) out.textContent = t('tm.ask.no'); }
        break;
      }
      case 'rcopy':
        try { navigator.clipboard.writeText(reportText(c)).then(() => { b.textContent = t('rp.copied'); }, () => {}); } catch (err) { /* refused */ }
        break;
      case 'rdl': {
        const html = `<!DOCTYPE html><html lang="${S.lang === 'pt' ? 'pt-BR' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(caseName(c))}</title>` +
          `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700&display=swap"><style>${$('#rpcss').textContent}body{margin:0;background:#fff}</style></head><body><div id="report"><article class="rp mm">${reportHTML(c)}</article></div></body></html>`;
        const fname = 'fast-bc-' + (caseName(c).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'report') + '.html';
        fileSave({ fname, data: html });
        break;
      }
      case 'live': if (!S.live[c.id]) S.live[c.id] = E.newSession(c, now); else S.live[c.id].active = true; resetSim(); render(); break;
      case 'live-exit': if (s) s.active = false; editAct = null; render(); break;
      case 'cad': E.setCadence(s, v, now); render(true); break;
      case 'lplay': if (s.paused) E.play(s, now); else E.pause(s, now); update(false); save(); break;
      case 'lreset': twoTap(b, 'reset2', () => { const n = E.newSession(c, Date.now()); n.cad = s.cad; n.ev = s.ev; S.live[c.id] = n; editAct = null; render(); }); break;
      case 'logact': editAct = +v; update(false); break;
      case 'saveact': {
        const m = +v, V = +$('#act-V').value, Cp = +$('#act-Cp').value;
        if (isFinite(V) && isFinite(Cp)) { s.act[m] = { V, Cp }; E.relog(c, s, m); }
        editAct = null; update(true); save(); break;
      }
      case 'hint': { const st = chState(S.chid); st.hints = Math.min(3, st.hints + 1); render(true); break; }
      case 'chreset': twoTap(b, 'reset2', () => { const st = chState(S.chid); st.cur = chDef(S.chid).mk(); st.hints = 0; resetSim(); render(); }); break;
      case 'chclone': case 'chlive': {
        const n = clone(c); n.name = t(S.chid + '.t'); n.example = false; n.done = true;
        addCase(n);
        if (a === 'chlive') S.live[n.id] = E.newSession(n, now);
        openCase(n.id); break;
      }
      case 'advq': advTouch(); askAdv(($('#advbox') || {})._qs[+v]); break;
      case 'advask': { advTouch(); const q = ($('#adv-q') || {}).value; if (q && q.trim()) { if (ui.adv && ui.adv.need) askAdv(null, q.trim().slice(0, 300)); else askAdv(q.trim().slice(0, 300)); } break; }
      case 'advans': { advTouch(); const a = ui.adv; if (a && a.need && a.need.options[+v] != null) askAdv(null, a.need.options[+v]); break; }
      case 'advuse': advTouch(); advUse(+v); break;
      case 'door': ui.door = v || null; render(); window.scrollTo(0, 0); break;
      case 'ai-new': if (agent) agentNew(); else { ui.door = 'aioff'; render(); } break;
      case 'ag-send': { const ta = $('#ag-in'); const val = ta ? ta.value : ''; if (val.trim()) { pendingVoice = !!micS.voice['ag-in']; micS.voice['ag-in'] = false; micHalt(); ui.ag = null; ui.agPick = null; agentSend(val); } else if (ta && !ta.hidden) ta.focus(); break; }
      case 'mic': micToggle(v); break;
      case 'mic-sheet-x': micS.sheet = null; paintComposer(); { const ta = $('#ag-in'); if (ta) ta.focus(); } break;
      case 'rec-x': { const orig = micS.orig || ''; micHalt(); const el = $('#ag-in'); if (el) { el.value = orig; syncInput(el); } micS.voice['ag-in'] = false; paintComposer(); break; }
      case 'rec-ok': if (stt && micOn('ag-in')) stt.stop(); break;
      case 'rec-send': if (stt && micOn('ag-in')) { micS.sendAfter = true; stt.stop(); } break;
      case 'ag-read': S.read = !S.read; save(); { const bb = $('[data-a=ag-read]'); if (bb) { bb.classList.toggle('on', S.read); bb.setAttribute('aria-pressed', String(S.read)); } } if (!S.read && tts) { tts.stop(); sayKey = null; paintSay(); } break;
      case 'ag-start': agentSend(t('ag.st.' + v)); break;
      case 'brd-res': { ui.showRes = c.id; render(true); const el = $('#brd-resc'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); break; }
      case 'risk-info': ui.riskInfo = !ui.riskInfo; render(true); break;
      case 'pers-info': ui.persInfo = ui.persInfo === b.dataset.r ? null : b.dataset.r; render(true); break;
      case 'pers-tog': { const P = persOf(c), k = b.dataset.r === 'adv' ? 'adv' : 'risk'; P[k] = !P[k]; ui.xr = null; save(); render(true); break; }
      case 'risk-x': ui.riskInfo = false; render(true); break;
      case 'mesa-open': ui.mesaOpen = true; render(true); break;
      case 'mesa-close': ui.mesaOpen = false; ui.riskInfo = false; render(true); break;
      case 'risk-call': ui.riskInfo = false; agentOf(c).risk = true; save(); ui.call = 'risk'; agentSend(t('risk.call.msg')); break;
      case 'risk-tog': agentOf(c).risk = !agentOf(c).risk; save(); render(true); break;
      case 'vp-off': S.vpOff = true; save(); render(true); paintComposer(); break;
      case 'vp-on': S.vpOff = false; save(); render(true); paintComposer(); break;
      case 'blk-add': {
        const i = lastAiIdx(c.chat || []);
        if (!ui.blk || ui.blk.i !== i) ui.blk = { i, rows: [] };
        if (ui.blk.rows.length < 10) ui.blk.rows.push({ n: String(v || ''), v: '' });
        render(true);
        const k = ui.blk.rows.length - 1, f = $(`[data-bi="${k}"][data-bf="${v ? 'v' : 'n'}"]`);
        if (f) f.focus();
        break;
      }
      case 'blk-del': { if (ui.blk) { ui.blk.rows.splice(+v, 1); render(true); } break; }
      case 'blk-send': blkSend(c); break;
      case 'ag-opt': { const [i, qi, oi] = String(v).split(':').map(Number); agentPick(i, qi, oi); break; }
      case 'ag-sug': { const [i, si] = String(v).split(':').map(Number); const m = c.chat && c.chat[i]; if (m && m.sug && m.sug[si]) agentSend(t('ag.sug.msg', m.sug[si])); break; }
      case 'ag-research': ui.agWeb = true; agentSend(t('ag.research.msg')); break;
      case 'say': say(v); break;
      case 'ag-retry': agentSend('', true); break;
      case 'ag-wz': S.view = 'new'; ui.door = 'wz'; render(); window.scrollTo(0, 0); break;
      case 'ag-tpl': { const A = agentOf(c); A.tplLock = true; c.tpl = v; c.lock.solve = v === 'biz' ? 'P' : 'Cp'; render(true); break; }
      case 'ag-wi': agentSend(t('ag.wi.' + v)); break;
      case 'ag-chart': c.done = true; go('case'); break;
      case 'ag-review': S.step = 0; ui.adv = null; go('setup'); break;
      case 'gen-no': ui.genNo = c.id; render(true); { const n = $('#gen-no'), g = $('#gen'); if (g) { flash(g, 'shake'); g.focus(); } if (n) n.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } break;
      case 'ag-back': ui.agBack = c.id; ui.ag = null; ui.agPick = null; ui.showRes = null; ui.mesaOpen = false; go('agent'); { const f = $('#ag-in'); if (f) f.focus(); } break;
      case 'ag-more': { const ta = $('#ag-in'); if (ta) ta.focus(); break; }
      case 'brief': openBrief(true); break;
      case 'bf-close': closeBrief(); break;
      case 'bf-play': briefPlay(); break;
      case 'bf-prev': if (briefState) briefGo(briefState.i - 1); break;
      case 'bf-next': if (briefState) briefGo(briefState.i + 1); break;
      case 'bf-go': briefGo(+v); break;
      case 'bf-mute': if (tts) { tts.setMuted(!tts.muted); paintCtl(); if (briefState && briefState.playing) briefSpeak(); } break;
      case 'bf-rate': if (tts) { const R = [1, 1.25, 1.5], nx = R[(R.indexOf(tts.rate) + 1) % R.length]; tts.setRate(nx); paintCtl(); if (briefState && briefState.playing) briefSpeak(); } break;
      case 'bf-x': {
        const cid = briefState && briefState.cid; closeBrief();
        if (cid) S.cid = cid;
        if (v === 'adjust') { S.step = 0; ui.adv = null; go('setup'); }
        else { const cc = S.cases.find((x) => x.id === S.cid); if (cc) cc.done = true; go('case'); if (v === 'live') act('live'); else if (v === 'report') openReport(); }
        break;
      }
    }
  }

  document.addEventListener('click', (ev) => {
    if (ui.menu && !ev.target.closest('#umenu') && !ev.target.closest('#userb')) { ui.menu = false; paintUser(); }
    const b = ev.target.closest('[data-a]');
    if (!b || b.disabled) return;
    act(b.dataset.a, b.dataset.v, b);
  });
  app.addEventListener('toggle', (ev) => {
    const el = ev.target;
    if (S && S.view === 'fcr' && el && el.classList) { if (el.classList.contains('fcr-adv')) fcrS().advOpen = el.open; if (el.classList.contains('fcr-more')) fcrS().moreOpen = el.open; if (el.classList.contains('fcr-op')) fcrS().opOpen = el.open; }
  }, true);
  // While the Advisor box has the finger or the keyboard, the step bar stays out of the way (see advGuard).
  app.addEventListener('pointerdown', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('#advbox')) advTouch(); }, true);
  app.addEventListener('focusin', (ev) => { if (ev.target && ev.target.id === 'adv-q' && !finePtr()) document.body.classList.add('advkb'); });
  app.addEventListener('focusout', (ev) => { if (ev.target && ev.target.id === 'adv-q') { advTouch(); document.body.classList.remove('advkb'); } });
  app.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.id === 'adv-q') { ev.preventDefault(); act('advask'); }
    // Enter sends on a computer keyboard; on a phone Enter makes a new line, like WhatsApp.
    if (ev.key === 'Enter' && ev.target.id === 'ag-in' && (ev.ctrlKey || ev.metaKey || (!ev.shiftKey && matchMedia('(hover: hover) and (pointer: fine)').matches))) { ev.preventDefault(); act('ag-send'); }
  });
  document.addEventListener('submit', (ev) => { if (ev.target && ev.target.id === 'lg-form') { ev.preventDefault(); loginGo(); } });
  rep.addEventListener('input', (ev) => {
    const el = ev.target, k = el.dataset && el.dataset.l2, c = curCase();
    if (!k || !c) return;
    l2Of(c); ownSlot(c, k);
    const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, Math.min(5, +el.value || 0)) : el.value;
    set(c.l2, k, v); ui.drawer = true; save();
    repaintMemo(c, el.type === 'checkbox');
  });
  rep.addEventListener('change', (ev) => {
    const el = ev.target, k = el.dataset && el.dataset.l2, c = curCase();
    if (!k || !c) return;
    if (el.tagName === 'SELECT' || el.type === 'date') { ownSlot(c, k); set(l2Of(c), k, el.value); save(); }
    if (/^team\./.test(k) || el.tagName === 'SELECT' || el.type === 'date') { ui.drawer = true; repaintMemo(c, /^team\./.test(k)); }
  });
  rep.addEventListener('toggle', (ev) => { if (ev.target && ev.target.id === 'rdw') ui.drawer = ev.target.open; }, true);
  app.addEventListener('input', (ev) => {
    const el = ev.target, c = curCase();
    if (el.dataset && (el.dataset.ek || el.dataset.kk || el.dataset.ik)) { if (el.tagName !== 'SELECT' && el.type !== 'checkbox') { ideaInput(el, false); paintTrail(); } return; }
    if (el.dataset && el.dataset.ck) { if (el.tagName !== 'SELECT' && el.type !== 'checkbox') cfgInput(el); return; }
    if (el.dataset && el.dataset.fk) {
      if (el.type === 'checkbox' || el.tagName === 'SELECT') return; // handled on change
      fcrSet(el.dataset.fk, el); paintFcr(); save(); return;
    }
    if (el.id === 'fcr-site') { S.site = el.value.trim(); save(); paintOp2(); return; }
    if (el.id === 'xr-in') { syncInput(el); if (micOn(el.id)) micS.base = el.value; return; }
    if (el.id === 'ag-in' || el.id === 'adv-q') { syncInput(el); if (micOn(el.id)) micS.base = el.value; return; }
    if (el.dataset && el.dataset.bf && ui.blk) {
      const r = ui.blk.rows[+el.dataset.bi];
      if (r) r[el.dataset.bf] = el.value;
      const tot = $('#blk-tot'), b = $('#blk-send');
      if (tot) tot.textContent = blkFmt(blkTotal(ui.blk.rows));
      if (b) b.disabled = !ui.blk.rows.some((x) => blkNum(x.v) != null);
      return;
    }
    if (!c) return;
    if (el.id === 'scrub') {
      const target = +el.value, s = liveOn(c) && sess(c);
      if (s) {
        const now = Date.now(), cur = E.liveMonth(s, now);
        if (target < cur) E.rewind(s, target);
        E.setMonth(s, target, now);
        update(false);
      } else { sim.playing = false; cancelAnimationFrame(raf); sim.m = target; updateSim(); }
      return;
    }
    const k = el.dataset.k;
    if (!k || el.tagName === 'SELECT' || el.type === 'checkbox') return;
    let v = el.type === 'number' || el.type === 'range' ? (el.value === '' ? 0 : +el.value) : el.value;
    if (typeof v === 'number' && !isFinite(v)) return;
    const def = isCh() && chDef(S.chid), lev = def && def.lev[k];
    if (lev) v = Math.min(lev[1], Math.max(lev[0], v));
    pset(c, k, v);
    if ((k === 'core.CaF' || k === 'core.fxA') && c.curA !== c.cur) { c.core.Ca = Math.round(num(c.core.CaF) * num(c.core.fxA) * 10000) / 10000; }
    if (k === 'core.Ca' && c.curA !== c.cur && num(c.core.fxA) > 0) { c.core.CaF = Math.round((num(c.core.Ca) / num(c.core.fxA)) * 10000) / 10000; }
    if (k === 'core.Ca' && c.curA === c.cur) c.core.CaF = num(c.core.Ca);
    if (/^core\.pert\.[OMP]$/.test(k)) { c.core.LT = Math.round(E.pertExp(c)); const lt = document.getElementById('f-core-LT'); if (lt) lt.value = c.core.LT; }
    if (k.startsWith('finds.')) paintFinds(c);
    { const m = /^blocks\.(fixed|prop)\.lines\.(\d+)\.(d|bx)\./.exec(k); if (m) { const l = c.blocks[m[1]].lines[+m[2]]; if (l) { syncFix(l, biz(c)); for (const x of ['a', 'p']) { const f = document.querySelector(`[data-k="blocks.${m[1]}.lines.${m[2]}.${x}"]`); if (f) f.value = l[x]; } } } }
    { const m = /^blocks\.(fixed|prop)\.lines\.(\d+)\.name$/.exec(k); if (m) { const b = document.querySelector(`[data-a="fix-boxes"][data-v="${m[1]}:${m[2]}"]`); if (b) b.disabled = !String(v || '').trim() || !!ui.bxBusy; } }
    if (k === 'nmA' || k === 'nmP') { const x = k === 'nmA' ? 'a' : 'p'; $$(`.sdt[data-v="${x}"] > span`).forEach((sp) => (sp.textContent = sdName(c, x))); }
    if (c.example && el.type !== 'text') c.example = c.example;
    $$(`[data-k="${k}"]`).forEach((x) => { if (x !== el && x.type !== 'range') x.value = v; else if (x !== el) x.value = v; });
    const mo = el.parentElement && el.parentElement.querySelector('[data-mos]');
    if (mo) mo.textContent = +v === 1 ? t('u.mo1') : t('u.mos');
    pulseSrc = el.closest('.sub,.qrow');
    update(true);
    save();
  });
  app.addEventListener('toggle', (ev) => { if (ev.target && ev.target.classList && ev.target.classList.contains('wa-und')) ui.agUnd = ev.target.open; }, true);
  app.addEventListener('change', (ev) => {
    const el = ev.target, c = curCase();
    if (el.dataset && (el.dataset.ek || el.dataset.kk || el.dataset.ik)) { ideaInput(el, true); paintTrail(); return; }
    if (el.dataset && el.dataset.ck) { cfgInput(el); if (el.type === 'checkbox') render(true); return; }
    if (el.dataset && el.dataset.fk) {
      const p = el.dataset.fk;
      if (el.type !== 'checkbox' && el.tagName !== 'SELECT' && p !== 'sop') return;
      fcrSet(p, el); save();
      if (p === 'market' || p === 'cur' || p === 'sop') render(true); else paintFcr();
      return;
    }
    if (el.id === 'fcr-img') { fcrImg(el.files && el.files[0]); el.value = ''; return; }
    if (el.id === 'readtog') { S.read = el.checked; save(); return; }
    if (!c) return;
    if (el.id === 'risktog') { agentOf(c).risk = el.checked; save(); render(true); return; }
    if (el.id === 'pers-adv' || el.id === 'pers-risk') { persOf(c)[el.id === 'pers-adv' ? 'adv' : 'risk'] = el.checked; ui.xr = null; save(); render(true); return; }
    if (S.view === 'setup' && el.dataset.k && !(ui.xr && ui.xr.open)) setTimeout(paintXR, 0);
    if (el.id === 'evtog') { const s = sess(c); if (s) { s.ev = el.checked; save(); } return; }
    if (el.id === 'cfm') { ui.months = el.checked; update(false); return; }
    if (el.dataset.src) { E.setSrc(c, el.dataset.src, el.value); el.className = 'srcs' + (el.value ? ' s-' + el.value : ''); save(); if (S.view === 'case') paintRobust(c); return; }
    const k = el.dataset.k;
    if (!k) return;
    if (/^revs\.\d+\.n$/.test(k)) { const i = +k.split('.')[1], pl = $(`.rvp[data-v="${i}"]`); if (pl) pl.textContent = el.value || t('rv.n', i); save(); return; }
    if (el.tagName === 'SELECT') {
      set(c, k, k === 'H' ? +el.value : el.value);
      if (k === 'H') resetSim();
      { const m = /^blocks\.(fixed|prop)\.lines\.(\d+)\./.exec(k); if (m) { const l = c.blocks[m[1]].lines[+m[2]]; if (l) syncFix(l, biz(c)); } }
      if (k === 'curA' || k === 'cur') { if (c.curA === c.cur) { c.core.CaF = num(c.core.Ca); } else { if (!(num(c.core.fxA) > 0)) c.core.fxA = 1; c.core.CaF = Math.round((num(c.core.Ca) / num(c.core.fxA)) * 10000) / 10000; } }
      render(true);
      save();
      return;
    }
    if (el.type === 'number') {
      const def = isCh() && chDef(S.chid), lev = def && def.lev[k];
      if (lev) el.value = get(c, k);
    }
    if (k === 'name') { const tt = $('.bar2 .ttl'); if (tt) tt.textContent = caseName(c); }
    if (k === 'city') { const cv = cityOf(c); if (cv !== c.city) { c.city = cv; el.value = cv; save(); } }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    if (ui.login) { closeLogin(); return; }
    if (ui.menu) { ui.menu = false; paintUser(); const u = $('#userb'); if (u) u.focus(); return; }
    if (ui.cmpOpen) { ui.cmpOpen = false; render(true); return; }
    if (briefState) closeBrief(); else if (!rep.hidden) closeReport();
  });
  setInterval(() => {
    if (S && S.view === 'case' && rep.hidden) {
      const c = curCase(), s = sess(c);
      if (s && s.active && s.cad !== 'manual') update(false);
    }
  }, 1000);

  /* ---------- V7.0: Fast Cost Reduction (quick business case for one cost reduction idea) ----------
     The numbers come from FBCCost.calculateCostReduction (src/engine/costReduction.ts), a pure function.
     The Project Manager and the Risk Manager speak only through the AI (agent.fcrReview); without the AI the
     screen says so and shows the calculation alone. */
  const FC = self.FBCCost;
  const FCR_CURS = ['BRL', 'USD', 'EUR', 'SEK'];
  const FCR_CATS = ['Design', 'Supplier', 'Commercial', 'Manufacturing'];
  const FCR_XK = ['test', 'quality', 'logistics', 'other'];
  const FCR_G = ['safety', 'quality', 'user', 'reg', 'perf', 'mfg', 'env'];
  const FCR_APP_RATE = 14;
  function fcrNew() {
    const d = FC ? FC.fcrDefaults() : {};
    return {
      v: 2, uid: uid(), id: '', title: '', owner: '', category: 'Design', confidence: '', note: '', why: '', part: '', where: '', img: '',
      cur: S && S.lang === 'en' ? 'USD' : 'BRL', current: '', future: '', qty: '',
      dev: { h: '', rate: '', year: '' }, sup: { val: '', year: '' }, tool: { val: '', year: '' }, mfg: { val: '', year: '' }, extra: [],
      sop: d.sop || '2027-01', limit: String(d.limit || 12), hz: '3', fixedBase: true, market: 'app', rate: String(FCR_APP_RATE), strategic: false,
      g: Object.fromEntries(FCR_G.map((k) => [k, ''])), tech: '', supr: '', val: '', risk: '', next: '', date: '', act: '', caseId: null,
      origin: '', volOk: '', snap: null, snapS: '',
    };
  }
  const fNum = (v) => { const s = String(v == null ? '' : v).trim().replace(',', '.'); if (s === '') return null; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
  /* Ideas saved by V7.0 (product rows, one investment year) move to the simpler form: one volume, one-time costs with their own year. */
  function fcrMig(f) {
    if (!f || f.v === 2) return f;
    const n = fcrNew(), q = (Array.isArray(f.rows) ? f.rows : []).reduce((s, x) => s + (fNum(x.qty) || 0), 0) + (fNum(f.otherQty) || 0);
    Object.assign(n, {
      id: f.id || '', title: f.title || '', owner: f.owner || '', category: f.category || 'Design', confidence: f.confidence || '', note: f.note || '', cur: f.cur || n.cur,
      current: f.current || '', future: f.future || '', qty: q ? String(q) : '', sop: f.sop || n.sop, limit: f.limit || n.limit, market: f.market || 'app', rate: f.rate || n.rate,
      strategic: !!f.strategic, fixedBase: f.fixedBase !== false,
    });
    const iy = fNum(f.investmentYear) ? String(fNum(f.investmentYear)) : '';
    if (fNum(f.tool) > 0) n.tool = { val: String(f.tool), year: iy };
    if (fNum(f.mfg) > 0) n.mfg = { val: String(f.mfg), year: iy };
    if (fNum(f.rd) > 0) n.extra.push({ kind: 'other', name: 'P&D', val: String(f.rd), year: iy });
    if (fNum(f.other) > 0) n.extra.push({ kind: 'other', name: '', val: String(f.other), year: iy });
    const sy = parseInt(String(n.sop), 10), e = fNum(f.end);
    if (sy && e >= sy) n.hz = String(Math.min(10, e - sy + 1));
    return n;
  }
  const fcrS = () => {
    const st = (S.fcr = S.fcr || { cur: fcrNew(), list: [], rev: null });
    if (!st.cur || st.cur.v !== 2) st.cur = fcrMig(st.cur) || fcrNew();
    if (!Array.isArray(st.list)) st.list = [];
    if (st.list.some((x) => !x || !x.f || x.f.v !== 2)) st.list = st.list.filter((x) => x && x.f).map((x) => ({ f: fcrMig(x.f), at: x.at || Date.now() }));
    return st;
  };
  const fcrSopY = (f) => { const m = /^(\d{4})-(\d{2})$/.exec(String(f.sop || '')); return m ? +m[1] : null; };
  const c0 = (x) => { const n = fNum(x); return n == null ? 0 : n; };
  /* The one-time costs, each with the year it is paid in (blank = the SoP year). */
  function fcrCosts(f) {
    const sy = fcrSopY(f), yr = (y) => { const n = fNum(y); return n == null ? sy : n; };
    const h = fNum(f.dev.h), rt = fNum(f.dev.rate), dev = h != null && rt != null ? h * rt : 0;
    const L = [{ k: 'dev', v: dev, y: yr(f.dev.year) }, { k: 'sup', v: c0(f.sup.val), y: yr(f.sup.year) }, { k: 'tool', v: c0(f.tool.val), y: yr(f.tool.year) }, { k: 'mfg', v: c0(f.mfg.val), y: yr(f.mfg.year) }]
      .concat(f.extra.map((x, i) => ({ k: 'x', i, kind: x.kind, name: x.name, v: c0(x.val), y: yr(x.year) })));
    const sum = (ls) => ls.reduce((s, x) => s + x.v, 0);
    return { L, dev, sup: L[1].v, tool: L[2].v, mfg: L[3].v, ext: sum(L.slice(4)), total: sum(L) };
  }
  function fcrInputs(f) {
    const c = fcrCosts(f), sy = fcrSopY(f), hz = fNum(f.hz), by = {};
    for (const x of c.L) if (x.v) by[x.y] = (by[x.y] || 0) + x.v;
    return {
      current: fNum(f.current), future: fNum(f.future), volumes: [{ label: f.where || '', qty: fNum(f.qty) }], otherQty: 0, otherDesc: '',
      rd: c.dev + c.sup, tool: c.tool, mfg: c.mfg, other: c.ext, sop: f.sop, investmentYear: sy, rate: fNum(f.rate),
      end: sy != null && Number.isInteger(hz) && hz >= 1 && hz <= 10 ? sy + hz - 1 : null, limit: fNum(f.limit),
      payments: Object.keys(by).map((y) => ({ year: Number(y), amount: by[y] })), confidence: f.confidence, strategic: !!f.strategic, fixedBaseYear: f.fixedBase ? 2027 : null,
    };
  }
  const fcrCalc = (f) => FC.calculateCostReduction(fcrInputs(f));
  const fLoc = () => (S.lang === 'pt' ? 'pt-BR' : 'en-GB');
  const fx = (v, d) => (Number.isFinite(v) ? v.toLocaleString(fLoc(), { minimumFractionDigits: d, maximumFractionDigits: d }) : 'N/A');
  const fMo = (v, f) => (Number.isFinite(v) ? money(v, { cur: f.cur }) : '—');
  const FCR_REC_COL = { go: '#226343', review: '#8a5c13', nogo: '#a52d32', pending: '#475569' };
  const fcrKey = (f) => f.uid + '|' + JSON.stringify(fcrInputs(f)) + '|' + [f.note, f.title, f.owner, f.category, f.cur, f.why, f.where, f.risk, f.val, f.tech, f.supr].join('|');
  const fcrPb = (r) => (!r.valid ? '—' : Number.isFinite(r.payback) ? fx(r.payback, 1) : 'N/A');
  const fcrName = (f) => (f.title || f.id || t('fcr.untitled'));
  /* Horizon totals for the one page and the list. */
  function fcrTot(r) {
    const sav = r.flows.reduce((s, x) => s + x.saving, 0), net = sav - r.totalCost;
    return { sav, net, roi: r.totalCost > 0 ? net / r.totalCost : null, years: r.valid ? r.end - r.sopYear + 1 : 0 };
  }

  function fcrField(k, label, val, o) {
    o = o || {};
    const inp = o.sel
      ? `<select class="sel" data-fk="${k}" aria-label="${esc(label)}">${o.sel.map(([v, tx]) => `<option value="${esc(v)}"${String(val) === String(v) ? ' selected' : ''}>${esc(tx)}</option>`).join('')}</select>`
      : o.area ? `<textarea class="fcr-ta" data-fk="${k}" rows="${o.rows || 2}" aria-label="${esc(label)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>${esc(val)}</textarea>`
      : `<div class="in"><input type="${o.type || 'number'}" data-fk="${k}" value="${esc(val)}"${o.type && o.type !== 'number' ? '' : ` inputmode="decimal" step="${o.step || 'any'}" min="${o.min == null ? 0 : o.min}"${o.max != null ? ` max="${o.max}"` : ''}`}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.ro ? ' readonly' : ''} aria-label="${esc(label)}">${o.unit ? `<span class="u">${esc(o.unit)}</span>` : ''}</div>`;
    return `<label class="fld${o.cls ? ' ' + o.cls : ''}"><span class="sm mut">${esc(label)}${o.req ? ' *' : ''}</span>${inp}${o.hint ? `<small class="mut">${esc(o.hint)}</small>` : ''}</label>`;
  }
  const fcrBack = () => `<div class="bar2"><button class="back" data-a="${IDX ? 'fcr' : 'home'}">${ICON.back}<span>${t(IDX ? 'fcr.h1' : 'menu')}</span></button><span class="grow"></span><button class="chip" data-a="fcr-ideas">${ICON.table}<span>${esc(t('fcr.ideas.n', fcrS().list.length))}</span></button></div>`;
  function fcrHTML() {
    if (!FC) return `<div class="bar2"><button class="back" data-a="home">${ICON.back}<span>${t('menu')}</span></button></div><p class="mut">${t('fcr.noeng')}</p>`;
    const st = fcrS(), f = st.cur, cu = f.cur, sy = fcrSopY(f), yph = sy ? String(sy) : '';
    const advOpen = st.advOpen === true || (st.advOpen !== false && !!(f.why || f.img || f.extra.length));
    const yrF = (k, v, lab) => fcrField(k, t('fcr.pay.y'), v, { min: 2026, max: 2100, step: 1, ph: yph, cls: 'fcr-yr', hint: lab });
    const costRow = (k, label, extra) => `<div class="fcr-cr"><span class="fcr-cn">${esc(label)}</span>${fcrField(k + '.val', t('fcr.c.val', cu), f[k].val, { unit: cu })}${yrF(k + '.year', f[k].year)}${extra || ''}</div>`;
    const c = fcrCosts(f);
    const xs = f.extra.map((x, i) => `<div class="fcr-cr x">
      ${fcrField('extra.' + i + '.kind', t('fcr.x.kind'), x.kind, { sel: FCR_XK.map((k) => [k, t('fcr.xk.' + k)]) })}
      ${fcrField('extra.' + i + '.name', t('fcr.x.name'), x.name, { type: 'text', ph: t('fcr.x.nph') })}
      ${fcrField('extra.' + i + '.val', t('fcr.c.val', cu), x.val, { unit: cu })}${yrF('extra.' + i + '.year', x.year)}
      <button class="ib" data-a="fcr-xdel" data-v="${i}" aria-label="${esc(t('fcr.x.del', x.name || t('fcr.xk.' + x.kind)))}">${ICON.trash}</button></div>`).join('');
    const g = (k) => fcrField('g.' + k, t('fcr.g.' + k), f.g[k], { sel: [['', '—'], ['no', t('fcr.no')], ['yes', t('fcr.yes')]] });
    const lmh = (k, lab) => fcrField(k, lab, f[k], { sel: [['', t('fcr.conf.ph')], ['Low', t('fcr.conf.Low')], ['Med', t('fcr.conf.Med')], ['High', t('fcr.conf.High')]] });
    const left = `<div class="fcr-col">
      <section class="card fcr-b"><h2 class="fcr-h"><span>01</span>${t('fcr.s1')}</h2><div class="fcr-g2">
        ${fcrField('id', t('fcr.id'), f.id, { type: 'text' })}${fcrField('title', t('fcr.title'), f.title, { type: 'text' })}
        ${fcrField('owner', t('fcr.owner'), f.owner, { type: 'text' })}
        ${fcrField('category', t('fcr.cat'), f.category, { sel: FCR_CATS.map((k) => [k, t('fcr.cat.' + k)]) })}
        ${fcrField('confidence', t('fcr.conf'), f.confidence, { sel: [['', t('fcr.conf.ph')], ['Low', t('fcr.conf.Low')], ['Med', t('fcr.conf.Med')], ['High', t('fcr.conf.High')]] })}
        ${fcrField('origin', t('fcr.orig'), f.origin || '', { sel: [['', t('fcr.conf.ph')]].concat(FCR_ORIG.map((k) => [k, t('fcr.orig.' + k)])) })}
        ${fcrField('volOk', t('fcr.volok'), f.volOk || '', { sel: [['', '—'], ['no', t('fcr.no')], ['yes', t('fcr.yes')]] })}
        ${fcrField('part', t('fcr.part'), f.part, { type: 'text', ph: t('fcr.part.ph') })}</div>
        ${fcrField('note', t('fcr.note'), f.note, { area: 1, ph: t('fcr.note.ph') })}
        </section>
      <section class="card fcr-b"><h2 class="fcr-h"><span>02</span>${t('fcr.s2')}</h2><div class="fcr-g2">
        ${fcrField('current', t('fcr.cur', cu), f.current, { req: 1, unit: cu })}${fcrField('future', t('fcr.fut', cu), f.future, { req: 1, unit: cu })}
        ${fcrField('qty', t('fcr.qty'), f.qty, { req: 1, unit: t('fcr.qty.u') })}${fcrField('cur', t('fcr.ccy'), cu, { sel: FCR_CURS.map((k) => [k, k]) })}</div>
        ${fcrField('where', t('fcr.where'), f.where, { type: 'text', ph: t('fcr.where.ph') })}
        <p class="sm mut">${t('fcr.s2.h')}</p></section>
      <section class="card fcr-b"><h2 class="fcr-h"><span>03</span>${t('fcr.s3')}</h2>
        <div class="fcr-cr"><span class="fcr-cn">${t('fcr.c.dev')}</span>${fcrField('dev.h', t('fcr.c.h'), f.dev.h, { unit: 'h' })}${fcrField('dev.rate', t('fcr.c.rate', cu), f.dev.rate, { unit: cu + '/h' })}
          <div class="fld"><span class="sm mut">${t('fcr.c.tot')}</span><b class="fcr-dt" id="fcr-dt">${esc(fMo(c.dev, f))}</b></div>${yrF('dev.year', f.dev.year)}</div>
        ${costRow('sup', t('fcr.c.sup'))}${costRow('tool', t('fcr.c.tool'))}${costRow('mfg', t('fcr.c.mfg'))}
        <p class="sm mut">${f.extra.length ? t('fcr.adv.x', f.extra.length) : t('fcr.adv.x0')}</p>
        <p class="fcr-tot" id="fcr-tot"></p>
        <div class="fcr-g2">${fcrField('sop', t('fcr.sop'), f.sop, { type: 'month', req: 1 })}</div>
        <p class="sm mut">${t('fcr.s3.h')}</p></section>
      <details class="card fcr-b fcr-adv"${advOpen ? ' open' : ''}><summary>${t('fcr.adv')}</summary><p class="sm mut">${t('fcr.adv.h')}</p>
        <h3 class="fcr-h3">${t('fcr.adv.why')}</h3>
        ${fcrField('why', t('fcr.why'), f.why, { area: 1, ph: t('fcr.why.ph') })}
        <div class="fcr-img">${f.img ? `<img src="${esc(f.img)}" alt="${esc(t('fcr.img.alt'))}"><button class="btn sm ghost" data-a="fcr-imgdel">${ICON.trash}<span>${t('fcr.img.del')}</span></button>` : ''}
          <label class="btn sm"><input type="file" id="fcr-img" accept="image/*" hidden>${ICON.plus}<span>${t(f.img ? 'fcr.img.chg' : 'fcr.img.add')}</span></label><small class="mut">${t('fcr.img.h')}</small></div>
        <h3 class="fcr-h3">${t('fcr.adv.xt')}</h3>${xs}
        <button class="btn sm" data-a="fcr-xadd">${ICON.plus}<span>${t('fcr.x.add')}</span></button>
        <h3 class="fcr-h3">${t('fcr.pa')}</h3><div class="fcr-g2">
        ${fcrField('limit', t('fcr.limit'), f.limit, { req: 1, min: 1, step: 1, unit: t('fcr.mo') })}${fcrField('hz', t('fcr.hz'), f.hz, { sel: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [String(n), t(n === 1 ? 'fcr.hz.1' : 'fcr.hz.n', n)]) })}
        ${fcrField('market', t('fcr.mkt'), f.market, { sel: [['app', t('fcr.mkt.app', FCR_APP_RATE)], ['custom', t('fcr.mkt.cus')]] })}
        ${fcrField('rate', t('fcr.rate'), f.rate, { req: 1, min: 0, max: 100, step: 0.1, unit: t('fcr.pa.yr'), ro: f.market === 'app' })}</div>
        <p class="sm mut">${t('fcr.rate.h')}</p>
        <label class="fcr-ck"><input type="checkbox" data-fk="fixedBase"${f.fixedBase ? ' checked' : ''}><span>${t('fcr.fixb')}</span></label>
        <h3 class="fcr-h3">${t('fcr.pay.t', cu)}</h3><div id="fcr-plan"></div><p class="sm mut">${t('fcr.pay.h')}</p>
        <p class="sm mut fcr-as">${t('fcr.as')}</p></details>
      <details class="card fcr-b fcr-op"${st.opOpen ? ' open' : ''}><summary>${t('fcr.s4')}</summary><p class="sm mut">${t('fcr.s4.h')}</p>
        <h3 class="fcr-h3">${t('fcr.g.t')}</h3><div class="fcr-g2">${FCR_G.map(g).join('')}</div>
        <h3 class="fcr-h3">${t('fcr.ev.t')}</h3><div class="fcr-g2">${lmh('tech', t('fcr.tech'))}${lmh('supr', t('fcr.supr'))}</div>
        ${fcrField('val', t('fcr.val'), f.val, { type: 'text', ph: t('fcr.val.ph') })}${fcrField('risk', t('fcr.risk'), f.risk, { area: 1, ph: t('fcr.risk.ph') })}
        <h3 class="fcr-h3">${t('fcr.tm.t')}</h3><div class="fcr-g2">${fcrField('next', t('fcr.next'), f.next, { type: 'text' })}${fcrField('date', t('fcr.date'), f.date, { type: 'text', ph: t('fcr.date.ph') })}${fcrField('act', t('fcr.act'), f.act, { type: 'text' })}</div></details></div>`;
    const right = `<div class="fcr-col">
      <div id="fcr-out"></div>
      <section class="card fcr-b"><h2 class="fcr-h">${t('op2.pv.t')}</h2><p class="sm mut">${t('op2.pv.h')}</p><div class="op2w" id="fcr-op2"></div>
        <button class="btn pri" data-a="fcr-pdf" id="fcr-pdfb2">${ICON.report}<span>${t('op2.btn')}</span></button>
        ${inClaudeV ? `<label class="fld"><span class="sm mut">${t('op2.site')}</span><div class="in"><input type="url" id="fcr-site" value="${esc(S.site || '')}" placeholder="https://seu-site.netlify.app" aria-label="${esc(t('op2.site'))}"></div><small class="mut">${t('op2.site.h')}</small></label>` : ''}
        <p class="sm mut" id="fcr-lkn">${esc(fcrLinkNote())}</p>${fcrFbHTML(f)}</section>
      <section class="card fcr-b"><h2 class="fcr-h">${t('fcr.rv.t')}</h2><p class="sm mut">${t('fcr.rv.d')}</p><div id="fcr-rv"></div></section>
      <section class="card fcr-b"><h2 class="fcr-h">${t('fcr.act.t')}</h2><div class="fcr-acts">
        <button class="btn pri" data-a="fcr-save">${ICON.check}<span>${t('fcr.save')}</span></button>
        <button class="btn" data-a="fcr-pdf" id="fcr-pdfb">${ICON.report}<span>${t('op2.btn')}</span></button>
        ${IDX && repo ? `<button class="btn" data-a="fcr-send">${ICON.send}<span>${t('fcr.send')}</span></button>` : ''}
        ${opMode ? '' : `<button class="btn" data-a="fcr-case" data-v="mob">${ICON.flow || ICON.table}<span>${t('fcr.tocase')}</span></button>
        <button class="btn" data-a="fcr-case" data-v="board">${ICON.board}<span>${t('fcr.toboard')}</span></button>`}
        <button class="btn ghost" data-a="fcr-new">${ICON.plus}<span>${t('fcr.new')}</span></button></div>
        <p class="sm mut" id="fcr-actn" role="status"></p><p class="sm mut">${t('fcr.act.h')}</p></section></div>`;
    return `${fcrBack()}
      <section class="fcr-top"><span class="kick">${t('fcr.kick')}</span><h1 class="ttl1">${t('fcr.h1')}</h1><p class="lead">${t('fcr.lead')}</p></section>
      <div class="fcr">${left}${right}</div>`;
  }
  /* Saved ideas: every idea stays here, finished or not, and opens again in the form. */
  function fcrListHTML() {
    if (!FC) return fcrHTML();
    const st = fcrS(), L = st.list;
    const rows = L.map((x, i) => {
      const r = fcrCalc(x.f), d = new Date(x.at || Date.now());
      return `<article class="card fcr-li"><div class="fcr-lt"><b>${esc(fcrName(x.f))}</b><small class="mut">${esc([x.f.id, x.f.owner, d.toLocaleDateString(fLoc())].filter(Boolean).join(' · '))}</small>
        <span class="fcr-badge sm" style="background:${FCR_REC_COL[r.recommendation]}">${esc(t('fcr.rec.' + r.recommendation))}</span>
        <small>${r.valid ? esc(t('fcr.li.k', fMo(r.annualSaving, x.f), fcrPb(r))) : esc(t('fcr.li.inc'))}</small></div>
        <div class="fcr-la"><button class="btn sm" data-a="fcr-load" data-v="${i}">${t('fcr.open')}</button><button class="btn sm" data-a="fcr-lpdf" data-v="${i}">${ICON.report}<span>PDF</span></button>
        <button class="ib" data-a="fcr-del" data-v="${i}" aria-label="${esc(t('fcr.del', fcrName(x.f)))}">${ICON.trash}</button></div></article>`;
    }).join('');
    return `<div class="bar2"><button class="back" data-a="fcr">${ICON.back}<span>${t('fcr.h1')}</span></button></div>
      <section class="fcr-top"><span class="kick">${t('fcr.h1')}</span><h1 class="ttl1">${t('fcr.ideas')}</h1><p class="lead">${t('fcr.ideas.lead')}</p></section>
      <div class="fcr-acts"><button class="btn pri" data-a="fcr-new">${ICON.plus}<span>${t('fcr.new')}</span></button></div>
      <p class="sm mut" id="fcr-actn" role="status"></p>
      <div class="fcr-list">${rows || `<p class="mut">${t('fcr.ideas.none')}</p>`}</div>`;
  }
  /* Repaints the results only, so typing never loses focus. */
  function paintFcr() {
    const out = $('#fcr-out');
    if (!out || !FC) return;
    const st = fcrS(), f = st.cur, r = fcrCalc(f), cu = f.cur, v = r.valid, c = fcrCosts(f), tt = fcrTot(r);
    const dt = $('#fcr-dt'); if (dt) dt.textContent = fMo(c.dev, f);
    const tot = $('#fcr-tot'); if (tot) tot.textContent = t('fcr.c.all', fMo(c.total, f));
    const plan = $('#fcr-plan');
    if (plan) { const ys = Object.keys(r.payments).filter((y) => r.payments[y]).sort(); plan.innerHTML = ys.length ? `<table class="tb fcr-ft"><tbody>${ys.map((y) => `<tr><th>${esc(y)}</th><td>${esc(fMo(r.payments[y], f))}</td></tr>`).join('')}</tbody></table>` : `<p class="sm">${t('fcr.pay.none')}</p>`; }
    const kp = (lab, val, big) => `<div class="fcr-k${big ? ' big' : ''}"><span class="sm mut">${esc(lab)}</span><b>${esc(val)}</b></div>`;
    const errs = r.errors.map((e) => `<li>${esc(t('fcr.e.' + e))}</li>`).join('');
    const reason = t('fcr.why.' + r.reason, fcrPb(r), fx(r.limit, 0));
    const flows = v ? `<table class="tb fcr-ft"><thead><tr><th>${t('fcr.ft.y')}</th><th>${t('fcr.ft.s')}</th><th>${t('fcr.ft.p')}</th><th>${t('fcr.ft.n')}</th></tr></thead><tbody>${r.flows.map((x) => `<tr><th>${x.year}</th><td>${esc(fMo(x.saving, f))}</td><td>${x.payment ? esc(fMo(-x.payment, f)) : '—'}</td><td class="${x.net < 0 ? 'neg' : ''}">${esc(fMo(x.net, f))}</td></tr>`).join('')}</tbody></table><p class="sm mut">${t('fcr.ft.h', r.baseYear - 1)}</p>` : '';
    out.innerHTML = `<section class="card fcr-b"><h2 class="fcr-h">${t('fcr.pv.t')}</h2>
      ${kp(t('fcr.k.unit2'), v ? minus(new Intl.NumberFormat(loc(), { style: 'currency', currency: cu, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(r.unitSaving)) : '—', 1)}
      <div class="fcr-ks">${kp(t('fcr.k.ann'), v ? fMo(r.annualSaving, f) : '—')}${kp(t('fcr.k.cost'), v ? fMo(r.totalCost, f) : '—')}${kp(t('fcr.k.pb'), v ? fcrPb(r) + (Number.isFinite(r.payback) ? ' ' + t('fcr.mo') : '') : '—')}</div>
      ${r.immediate ? `<p class="sm mut">${t('fcr.k.pb0')}</p>` : ''}<p class="sm mut">${t('fcr.k.simp')}</p>
      <details class="fcr-more"${st.moreOpen ? ' open' : ''}><summary>${t('fcr.more')}</summary>
        <div class="fcr-ks">${kp(t('fcr.k.hz', tt.years), v ? fMo(tt.sav, f) : '—')}${kp(t('fcr.k.net'), v ? fMo(tt.net, f) : '—')}${kp(t('fcr.k.npv', fx(num(f.rate), 1)), v ? fMo(r.npv, f) : '—')}${kp(t('fcr.k.irr'), v ? (Number.isFinite(r.irr) ? fx(r.irr * 100, 1) + '%' : 'N/A') : '—')}</div>
        ${v && !Number.isFinite(r.irr) ? `<p class="sm mut">${t(r.signChanges === 1 ? 'fcr.irr.nb' : r.signChanges === 0 ? 'fcr.irr.n0' : 'fcr.irr.na', r.signChanges)}</p>` : ''}${flows}</details></section>
      <section class="card fcr-b fcr-tr"><h2 class="fcr-h">${t('fcr.tr.t')}</h2>
        <span class="fcr-badge" style="background:${FCR_REC_COL[r.recommendation]}">${esc(t('fcr.rec.' + r.recommendation))}</span>
        <p class="fcr-why">${esc(reason)}</p>${errs ? `<ul class="fcr-err" role="alert">${errs}</ul>` : ''}
        <label class="fcr-ck"><input type="checkbox" data-fk="strategic"${f.strategic ? ' checked' : ''}><span>${t('fcr.strat')}</span></label>
        <p class="sm mut">${t('fcr.tr.h')}</p></section>`;
    paintFcrRev();
    paintOp2();
  }
  function paintOp2() {
    const box = $('#fcr-op2');
    if (!box || !OP) return;
    const f = fcrS().cur;
    try { box.innerHTML = fcrSvgHTML(fcrLay(f, fcrLink(f)), fcrName(f)); } catch (e) { box.textContent = ''; }
    const n = $('#fcr-lkn'); if (n) n.textContent = fcrLinkNote();
  }
  function fcrLinkNote() {
    if (!fcrBase()) return t(inClaudeV ? 'op2.ln.site' : 'op2.ln.none');
    return t(repo && repo.mode === 'netlify' ? 'op2.ln.net' : 'op2.ln.loc');
  }
  /* Feedback left on the frozen copies of this idea (newest revision first). */
  function fcrFbHTML(f) {
    if (!f.snap) return '';
    const fb = ui.fcrFb && ui.fcrFb.uid === f.uid ? ui.fcrFb : null;
    const list = fb && fb.list ? (fb.list.length ? `<ul class="op2-fb">${fb.list.map((x) => `<li><b>${esc(t('op2.fb.' + x.kind))}</b>${x.name ? ' · ' + esc(x.name) : ''}${x.text ? ': ' + esc(x.text) : ''} <small class="mut">${esc(new Date(x.at).toLocaleDateString(fLoc()))}</small></li>`).join('')}</ul>` : `<p class="sm mut">${t('op2.fb.none')}</p>`) : fb && fb.err ? `<p class="sm mut">${t('op2.fb.err')}</p>` : '';
    return `<button class="btn sm" data-a="fcr-fbload">${t('op2.fb.load', f.snap.rev)}</button>${list}`;
  }
  async function fcrFbLoad() {
    const f = fcrS().cur;
    if (!f.snap || !repo || !repo.snapGet) return;
    try { const x = await repo.snapGet(f.snap.id || fcrSnapId(f), f.snap.rev, f.snapS); ui.fcrFb = { uid: f.uid, list: x ? (x.feedback || []).slice().reverse() : [] }; }
    catch (e) { ui.fcrFb = { uid: f.uid, err: true }; }
    if (S.view === 'fcr') render(true);
  }
  const fcrRev = (f) => { const rv = fcrS().rev; return rv && rv.key === fcrKey(f) ? rv.a : null; };
  function paintFcrRev() {
    const box = $('#fcr-rv');
    if (!box) return;
    const st = fcrS(), rv = st.rev && st.rev.uid === st.cur.uid ? st.rev : null, stale = rv && rv.key !== fcrKey(st.cur), r = fcrCalc(st.cur);
    const seat = (role) => {
      const a = rv && rv.a && rv.a[role];
      return `<div class="fcr-seat">${chairHTML(role, a ? a.status : 'wait', ui.fcrBusy, false, false)}<div class="fcr-say">${a ? `<p>${esc(a.text)}</p>${a.question ? `<p class="fcr-q">${esc(a.question)}</p>` : ''}` : `<p class="mut sm">${esc(t(ui.fcrBusy ? 'fcr.rv.busy' : 'fcr.rv.wait'))}</p>`}</div></div>`;
    };
    const canAsk = !!agent && r.valid && !ui.fcrBusy;
    const why = !r.valid ? t('fcr.rv.inv') : !agentChecked ? t('fcr.rv.chk') : !agent ? t('fcr.rv.off') : '';
    box.innerHTML = `<div class="mesa fcrm">${seat('pm')}${seat('rm')}</div>
      ${stale ? `<p class="sm fcr-stale">${t('fcr.rv.stale')}</p>` : ''}${ui.fcrErr ? `<p class="sm fcr-stale" role="alert">${t('fcr.rv.err')}</p>` : ''}
      <button class="btn" data-a="fcr-ask"${canAsk ? '' : ' disabled'}>${ICON.board}<span>${t(rv ? 'fcr.rv.again' : 'fcr.rv.ask')}</span></button>${why ? `<p class="sm mut">${why}</p>` : ''}`;
  }
  async function fcrAsk() {
    const st = fcrS(), f = st.cur, r = fcrCalc(f), c = fcrCosts(f);
    if (!agent || !r.valid || ui.fcrBusy || !ensureCode()) return;
    ui.fcrBusy = true; ui.fcrErr = false; paintFcrRev();
    const key = fcrKey(f), id = f.uid;
    try {
      const a = await agent.fcrReview({
        lang: S.lang, cur: f.cur, title: f.title, owner: f.owner, category: f.category, confidence: f.confidence, strategic: !!f.strategic,
        note: [f.note, f.why && t('fcr.why') + ': ' + f.why, f.part && t('fcr.part') + ': ' + f.part, f.val && t('fcr.val') + ': ' + f.val, f.risk && t('fcr.risk') + ': ' + f.risk].filter(Boolean).join('\n'),
        current: fNum(f.current), future: fNum(f.future), rows: [{ label: f.where || t('fcr.qty'), qty: fNum(f.qty) || 0 }], otherDesc: '',
        costs: { rd: c.dev + c.sup, tool: c.tool, mfg: c.mfg, other: c.ext }, sop: f.sop, investmentYear: fcrSopY(f), end: r.end, rate: fNum(f.rate), limit: r.limit,
        unitSaving: r.unitSaving, annualSaving: r.annualSaving, totalCost: r.totalCost, payback: Number.isFinite(r.payback) ? r.payback : null, npv: r.npv, irr: Number.isFinite(r.irr) ? r.irr : null,
        recommendation: t('fcr.rec.' + r.recommendation), flows: r.flows.map((x) => ({ year: x.year, net: x.net })), payments: Object.entries(r.payments).map(([y, v]) => ({ year: +y, amount: v })),
      });
      st.rev = { uid: id, key, a, at: Date.now() };
    } catch (err) {
      ui.fcrErr = true;
      if (err && err.code === 'not_granted' && agent && agent.mode === 'artifact') agent = null;
    }
    ui.fcrBusy = false; save();
    if (S.view === 'fcr') paintFcrRev();
  }
  /* V7.4: the one page of an idea, in four bands (title and saving, four pillars, cash flow and KPIs, link and QR).
     self.FBCOnePage lays it out in vector form; here the numbers are only formatted. Nothing is calculated again. */
  const OP = self.FBCOnePage;
  const FCR_TONE = { go: 'teal', review: 'amber', nogo: 'coral', pending: 'slate' };
  const FCR_ORIG = ['quote', 'hist', 'informal'];
  const PT_MO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], EN_MO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  /* A month typed in any of the usual ways (2027-03, 03/2027, "março de 2027", "Mar 2027"); a year alone counts as its January. */
  function fcrMonth(s) {
    const x = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let m = /(\d{4})-(\d{1,2})/.exec(x); if (m) return { y: +m[1], m: +m[2] };
    m = /(\d{1,2})\s*\/\s*(\d{4})/.exec(x); if (m) return { y: +m[2], m: +m[1] };
    const y = /(20\d{2})/.exec(x);
    if (!y) return null;
    for (let i = 0; i < 12; i++) if (new RegExp('\\b(' + PT_MO[i] + '|' + EN_MO[i] + ')').test(x)) return { y: +y[1], m: i + 1 };
    return { y: +y[1], m: 1 };
  }
  const fcrMoTx = (p) => (p ? new Date(p.y, p.m - 1, 1).toLocaleDateString(fLoc(), { month: 'short', year: 'numeric' }) : '—');
  const fcrAfter = (p, sop) => !!(p && sop && (p.y > sop.y || (p.y === sop.y && p.m > sop.m)));
  const cur2 = (v, f) => (Number.isFinite(v) ? minus(new Intl.NumberFormat(loc(), { style: 'currency', currency: f.cur, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)) : '—');
  const fcrYears = (ys) => (ys.length < 2 ? String(ys[0] || '') : ys.slice(0, -1).join(', ') + ' ' + t('op2.and') + ' ' + ys[ys.length - 1]);
  /* The address the link and the QR code open: this site, or the one typed in the form when the app runs inside Claude. */
  function fcrBase() {
    if (!inClaudeV) { try { if (/^https?:$/.test(location.protocol)) return location.href.split(/[?#]/)[0]; } catch (e) { /* no location */ } }
    const s = String(S.site || '').trim();
    if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s?#]*)?$/i.test(s)) return '';
    return s.replace(/\/?$/, '/');
  }
  const fcrSnapId = (f) => { const x = String(f.id || '').trim().replace(/\s+/g, '-').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40); return /^[A-Za-z0-9]/.test(x) ? x : 'FCR-' + String(f.uid || '').replace(/[^a-z0-9]/gi, '').slice(0, 6); };
  const fcrDataKey = (f) => { const g = clone(f); delete g.snap; delete g.snapS; delete g.caseId; delete g.uid; return JSON.stringify(g); };
  const rnd = () => Array.from({ length: 10 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
  /* Every printed revision is a frozen copy: same data, same revision; any change, the next one. */
  function fcrLink(f) {
    if (!f.snapS) f.snapS = rnd();
    const base = fcrBase(), key = fcrDataKey(f), sn = f.snap, rev = sn ? (sn.key === key ? sn.rev : sn.rev + 1) : 0, id = fcrSnapId(f);
    return { id, rev, s: f.snapS, key, url: base ? `${base}?modo=ideia&id=${encodeURIComponent(id)}&rev=${rev}&s=${f.snapS}` : '' };
  }
  async function fcrSnapSave(f) {
    const L = fcrLink(f);
    if (f.snap && f.snap.key === L.key) return L;
    if (!repo || !repo.snapPut) return L;
    const form = clone(f); delete form.snap; delete form.snapS; delete form.caseId;
    try { await repo.snapPut({ id: L.id, rev: L.rev, s: L.s, title: fcrName(f), form }); } catch (e) { return Object.assign(L, { failed: true }); }
    f.snap = { rev: L.rev, key: L.key, id: L.id };
    const st = fcrS();
    for (const x of st.list) if (x.f.uid === f.uid) { x.f.snap = clone(f.snap); x.f.snapS = f.snapS; }
    if (st.cur && st.cur.uid === f.uid && st.cur !== f) { st.cur.snap = clone(f.snap); st.cur.snapS = f.snapS; }
    save();
    return L;
  }
  function fcrVal(f) {
    const o = [
      ['orig', f.origin ? t('op2.v.orig', t('fcr.orig.' + f.origin)) : t('op2.v.orig0'), f.origin === 'quote' || f.origin === 'hist'],
      ['conf', f.confidence ? t('op2.v.conf', t('fcr.conf.' + f.confidence)) : t('op2.v.conf0'), f.confidence === 'High' || f.confidence === 'Med'],
      ['vol', t(f.volOk === 'yes' ? 'op2.v.vol1' : 'op2.v.vol0'), f.volOk === 'yes'],
      ['str', t(String(f.why || '').trim() || f.strategic ? 'op2.v.str1' : 'op2.v.str0'), !!(String(f.why || '').trim() || f.strategic)],
      ['risk', t(String(f.risk || '').trim() ? 'op2.v.risk1' : 'op2.v.risk0'), !!String(f.risk || '').trim()],
    ];
    return o.map(([k, tx, ok]) => ({ k, t: tx, ok }));
  }
  function fcrModel(f, r, rev, link) {
    const v = r.valid, c = fcrCosts(f), tt = fcrTot(r), qty = fNum(f.qty), sop = fcrMonth(f.sop), sopTx = fcrMoTx(sop);
    const pays = Object.keys(r.payments || {}).filter((y) => r.payments[y]).map(Number).sort((a, b) => a - b);
    const imm = !!(v && r.unitSaving > 0 && (r.immediate || !c.total)), pbOk = v && !imm && Number.isFinite(r.payback) && r.payback <= fcrTot(r).years * 12;
    const pbTx = pbOk ? fx(r.payback, 1) + ' ' + t('fcr.mo') : '';
    const d1 = !v ? t('op2.d1.inv') : r.unitSaving <= 0 ? t('op2.d1.neg', cur2(Math.abs(r.unitSaving), f)) : imm ? t('op2.d1.0', cur2(r.unitSaving, f), fx(qty, 0))
      : pbTx ? t('op2.d1', cur2(r.unitSaving, f), fx(qty, 0), fMo(c.total, f), pbTx) : t('op2.d1.n', cur2(r.unitSaving, f), fx(qty, 0), fMo(c.total, f));
    const d2 = [f.owner && t('op2.own', f.owner), t('fcr.cat.' + f.category), f.where, new Date().toLocaleDateString(fLoc())].filter(Boolean).join(' · ');
    const val = fcrVal(f), nOk = val.filter((x) => x.ok).length, pend = val.find((x) => !x.ok);
    const tool = c.L.find((x) => x.k === 'tool' && x.v) || c.L.find((x) => x.k === 'x' && x.kind === 'test' && x.v);
    const m1 = fcrMonth(f.date), w1 = fcrAfter(m1, sop), w2 = !!(tool && sop && tool.y > sop.y);
    const cum = []; (r.flows || []).reduce((s, x) => { cum.push(s + x.net); return s + x.net; }, 0);
    const irrTx = v && Number.isFinite(r.irr) ? fx(r.irr * 100, 1) + '%' : t('op2.na');
    const next = [f.next, f.date, f.act].map((x) => String(x || '').trim()).filter(Boolean).join(' · ');
    const pm = rev && rev.pm && rev.pm.text ? t('seat.pm') + ': ' + rev.pm.text : '';
    return {
      code: String(f.id || '').trim() || t('op2.nocode'),
      badge: { text: t('op2.b.' + r.recommendation), tone: FCR_TONE[r.recommendation] },
      title: fcrName(f), desc: [d1, d2],
      saving: { label: t('op2.sav'), big: v ? fMo(r.annualSaving, f) + '/' + t('fcr.yr') : '—', sub: v ? t('op2.sav.sub', cur2(r.unitSaving, f), fx(qty, 0)) : t('op2.sav.inv'), tone: !v || !r.annualSaving ? 'gray' : r.annualSaving < 0 ? 'coral' : 'teal' },
      p: [
        { label: t('op2.p1'), text: String(f.note || '').trim() || String(f.why || '').trim() || t('op2.p1.none'), img: f.img || '', tag: [t('fcr.cat.' + f.category), [f.where, f.part && t('op2.part', f.part)].filter(Boolean).join(' · ')] },
        { label: t('op2.p2'), items: val, foot: t('op2.v.n', nOk, val.length) },
        { label: t('op2.p3'), rows: [[t('op2.c.rd'), fMo(c.dev + c.sup, f)], [t('fcr.c.tool'), fMo(c.tool, f)], [t('op2.c.mfg'), fMo(c.mfg, f)], [t('op2.c.oth'), fMo(c.ext, f)]],
          total: [t('op2.c.tot'), fMo(c.total, f)], unit: v ? [t('op2.c.unit', cur2(fNum(f.current), f), cur2(fNum(f.future), f), cur2(r.unitSaving, f)), t('op2.c.vol', fx(qty, 0))] : [] },
        { label: t('op2.p4'), lines: [t('op2.i.sop', sopTx), pays.length ? t(pays.length === 1 ? 'op2.i.pay1' : 'op2.i.payn', fcrYears(pays)) : t('op2.i.pay0')],
          steps: [{ lab: t('op2.i.s1'), date: String(f.date || '').trim() || '—', warn: w1 }, { lab: t('op2.i.s2'), date: tool ? String(tool.y) : '—', warn: w2 }, { lab: 'SOP', date: sopTx }],
          alert: w1 || w2 ? t('op2.i.alert') : null, ok: f.act || f.owner ? t('op2.i.who', f.act || f.owner) : null },
      ],
      chart: { title: t('op2.ch.t'), years: v ? r.flows.map((x) => String(x.year)) : [], net: v ? r.flows.map((x) => x.net) : [], cum: v ? cum : [], fmt: (x) => fMo(x, f), pbLabel: 'PAYBACK',
        pb: pbOk,
        sub: !v ? '' : imm ? t('op2.ch.s0') : pbTx ? t('op2.ch.s', fx(r.payback, 1)) : t('op2.ch.sn', tt.years), empty: v ? '' : t('op2.ch.e') },
      kpis: [
        { lab: t('op2.k.npv'), val: v ? fMo(r.npv, f) : '—', sub: t('op2.k.npvs', fx(num(f.rate), 1), irrTx), tone: v ? (r.npv < 0 ? 'coral' : 'teal') : null },
        { lab: 'ROI', val: v && tt.roi != null ? fx(tt.roi * 100, 0) + '%' : '—', sub: t('op2.k.rois', tt.years) },
        { lab: 'Payback', val: !v ? '—' : imm ? t('op2.k.pb0') : pbTx || t('op2.k.pbn'), sub: t('op2.k.pbs') },
        { lab: t('op2.k.cost'), val: fMo(c.total, f), sub: pays.length ? t('op2.k.costs', fcrYears(pays)) : t('op2.i.pay0') },
      ],
      strip: { tone: FCR_TONE[r.recommendation], title: t('op2.s.t', t('fcr.rec.' + r.recommendation)),
        lines: [t('fcr.why.' + r.reason, fcrPb(r), fx(r.limit, 0)), pend ? t('op2.s.pend', t('op2.pd.' + pend.k + (pend.k === 'orig' && !f.origin ? '0' : ''))) : t('op2.s.pend0'), pm || (next ? t('op2.s.next', next) : '')].filter(Boolean) },
      foot: { note: t('op2.f.note', fx(num(f.rate), 1), v ? '31/12/' + (r.baseYear - 1) : '—'), sign: 'Fast Business Case · Base Tech' },
      link: link && link.url ? { url: link.url, label: t('op2.l'), sub: t('op2.l.sub', link.rev) } : null,
      linkHint: t('op2.l.hint'), qrCap: 'QR',
    };
  }
  /* The SVG with an HTML link laid over the link and the QR code, so they open on screen and stay links when printed. */
  function fcrSvgHTML(L, label) {
    const a = L.items.filter((x) => x.t === 'link').map((x) => `<a class="op2-a" href="${esc(x.url)}" target="_blank" rel="noopener" style="left:${x.x / L.W * 100}%;top:${x.y / L.H * 100}%;width:${x.w / L.W * 100}%;height:${x.h / L.H * 100}%" aria-label="${esc(t('op2.l'))}"></a>`).join('');
    return `<div class="op2">${OP.svg(L, { label })}${a}</div>`;
  }
  const fcrLay = (f, link) => OP.layout(fcrModel(f, fcrCalc(f), fcrRev(f), link));
  const fcrFname = (f) => (S.lang === 'pt' ? 'fast-reducao-custo-' : 'fast-cost-reduction-') + (fcrName(f).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ideia') + '.pdf';
  /* The browser's own print of the SVG: A4 landscape, 10 mm margins, selectable text and real links. */
  function opPrint(L, label) {
    let b = document.getElementById('op2p');
    if (!b) { b = document.createElement('div'); b.id = 'op2p'; document.body.appendChild(b); }
    b.innerHTML = fcrSvgHTML(L, label);
    document.body.classList.add('op2-print');
    const done = () => { document.body.classList.remove('op2-print'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    try { window.print(); } catch (e) { done(); return false; }
    setTimeout(done, 60000);
    return true;
  }
  /* The same page as a vector PDF file (jsPDF), for inside Claude where printing is blocked, and as a direct download elsewhere. */
  async function opFile(L, fname, svgHtml, say) {
    await loadJs(PDF_LIBS[1]);
    const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    pdf.setProperties({ title: fname.replace(/\.pdf$/, ''), creator: 'Fast Business Case' });
    OP.pdf(pdf, L, 10, 10);
    lastPdf = { fname, data: pdf.output('blob'), svg: svgHtml, pdf: true };
    await fileSave(lastPdf, say);
  }
  async function fcrPdf(f, btn, mode) {
    const note = $('#fcr-actn'), say = (k, a) => { if (note) note.textContent = t(k, a); pdfNote(k, a); };
    if (!OP) { say('pdf.fail2'); return; }
    lastPdf = null; if (btn) btn.disabled = true; say('fcr.pdf.busy');
    try {
      const link = await fcrSnapSave(f), L = fcrLay(f, link), label = fcrName(f), fname = fcrFname(f);
      if (!inClaudeV && mode !== 'file' && typeof window.print === 'function') {
        lastPdf = { fname, svg: fcrSvgHTML(L, label), pdf: true, lay: L };
        if (opPrint(L, label)) say(link.failed ? 'op2.pr.nf' : 'op2.pr.ok'); else await opFile(L, fname, lastPdf.svg, say);
      } else await opFile(L, fname, fcrSvgHTML(L, label), say);
    } catch (err) { say('pdf.fail2'); }
    if (btn) btn.disabled = false;
  }
  /* The read-only copy behind a one page's link: nobody can change its numbers from here. */
  async function snapLoad() {
    const e = snapEntry;
    if (!e) return;
    if (!repo || !repo.snapGet) { ui.snapV = { state: 'err' }; if (S && S.view === 'fcrv') render(true); return; }
    try { const x = await repo.snapGet(e.id, e.rev, e.s); ui.snapV = x ? { state: 'ok', x } : { state: 'none' }; }
    catch (err) { ui.snapV = { state: err && err.code === 'bad_protocol' ? 'none' : 'err' }; }
    if (S && S.view === 'fcrv') render(true);
  }
  function fcrvForm() { const x = ui.snapV && ui.snapV.x; return x ? fcrMig(Object.assign(fcrNew(), clone(x.form), { uid: 'snap-' + x.s })) : null; }
  function fcrvHTML() {
    const V = ui.snapV || { state: 'wait' }, top = `<div class="bar2"><span class="kick">${esc(t('op2.v.kick'))}</span></div>`;
    if (V.state !== 'ok') return `${top}<section class="fcr-top"><h1 class="ttl1">${esc(t('op2.v.h.' + V.state))}</h1><p class="lead">${esc(t('op2.v.p.' + V.state))}</p></section>
      <div class="fcr-acts"><button class="btn" data-a="fcrv-home">${t('op2.v.home')}</button></div>`;
    const x = V.x, f = fcrvForm(), r = fcrCalc(f), url = fcrBase() ? `${fcrBase()}?modo=ideia&id=${encodeURIComponent(x.id)}&rev=${x.rev}&s=${x.s}` : '';
    const L = OP ? OP.layout(fcrModel(f, r, null, url ? { url, rev: x.rev } : null)) : null;
    const kinds = ['ok', 'adjust', 'question'], fbS = ui.snapFb || {};
    const fbl = (x.feedback || []).slice().reverse().map((q) => `<li><b>${esc(t('op2.fb.' + q.kind))}</b>${q.name ? ' · ' + esc(q.name) : ''}${q.text ? ': ' + esc(q.text) : ''} <small class="mut">${esc(new Date(q.at).toLocaleDateString(fLoc()))}</small></li>`).join('');
    return `${top}<section class="fcr-top"><span class="kick">${esc(t('op2.v.rev', x.id, x.rev))}</span><h1 class="ttl1">${esc(x.title || fcrName(f))}</h1><p class="lead">${esc(t('op2.v.lead'))}</p></section>
      ${repo && repo.mode === 'local' ? `<p class="sm mut op2-demo">${esc(t('op2.v.demo'))}</p>` : ''}
      <div class="op2w">${L ? fcrSvgHTML(L, x.title || fcrName(f)) : ''}</div>
      <div class="fcr-acts"><button class="btn pri" data-a="fcrv-pdf" id="fcrv-pdfb">${ICON.report}<span>${t('op2.btn')}</span></button>
        <button class="btn" data-a="fcrv-dup">${ICON.plus}<span>${t('op2.v.dup')}</span></button></div>
      <p class="sm mut" id="fcr-actn" role="status">${esc(t('op2.v.duph'))}</p>
      <section class="card fcr-b"><h2 class="fcr-h">${t('op2.v.fbt')}</h2><p class="sm mut">${t('op2.v.fbh')}</p>
        <div class="op2-k" role="radiogroup" aria-label="${esc(t('op2.v.fbt'))}">${kinds.map((k) => `<button class="chip${fbS.kind === k ? ' on' : ''}" role="radio" aria-checked="${fbS.kind === k}" data-a="fcrv-kind" data-v="${k}">${esc(t('op2.fb.' + k))}</button>`).join('')}</div>
        <label class="fld"><span class="sm mut">${t('op2.v.name')}</span><div class="in"><input type="text" id="fcrv-name" maxlength="80" value="${esc(fbS.name || '')}"></div></label>
        <label class="fld"><span class="sm mut">${t('op2.v.text')}</span><textarea class="fcr-ta" id="fcrv-text" rows="3" maxlength="600">${esc(fbS.text || '')}</textarea></label>
        <button class="btn pri" data-a="fcrv-send"${fbS.busy ? ' disabled' : ''}>${ICON.send}<span>${t('op2.v.send')}</span></button>
        <p class="sm mut" role="status">${fbS.msg ? esc(t(fbS.msg)) : ''}</p>
        ${fbl ? `<h3 class="fcr-h3">${t('op2.v.fbl')}</h3><ul class="op2-fb">${fbl}</ul>` : ''}</section>`;
  }
  async function fcrvSend() {
    const e = snapEntry, fbS = (ui.snapFb = ui.snapFb || {});
    const name = ($('#fcrv-name') || {}).value || '', text = ($('#fcrv-text') || {}).value || '';
    Object.assign(fbS, { name, text });
    if (!fbS.kind) { fbS.msg = 'op2.v.pick'; render(true); return; }
    if (!text.trim() && fbS.kind !== 'ok') { fbS.msg = 'op2.v.need'; render(true); return; }
    fbS.busy = true; fbS.msg = 'op2.v.sending'; render(true);
    try { const x = await repo.snapFeedback(e.id, e.rev, e.s, { kind: fbS.kind, name, text }); ui.snapV = { state: 'ok', x }; ui.snapFb = { msg: 'op2.v.sent', name }; }
    catch (err) { fbS.busy = false; fbS.msg = 'op2.v.fail'; }
    render(true);
  }
  function fcrvAct(a, v) {
    switch (a) {
      case 'fcrv-kind': (ui.snapFb = ui.snapFb || {}).kind = v; ui.snapFb.name = ($('#fcrv-name') || {}).value || ''; ui.snapFb.text = ($('#fcrv-text') || {}).value || ''; ui.snapFb.msg = ''; render(true); return true;
      case 'fcrv-send': fcrvSend(); return true;
      case 'fcrv-pdf': { const f = fcrvForm(), x = ui.snapV && ui.snapV.x; if (!f || !x) return true; const L = fcrBase() ? { url: `${fcrBase()}?modo=ideia&id=${encodeURIComponent(x.id)}&rev=${x.rev}&s=${x.s}`, rev: x.rev } : null;
        const say = (k, q) => { const n = $('#fcr-actn'); if (n) n.textContent = t(k, q); pdfNote(k, q); }, lay = OP.layout(fcrModel(f, fcrCalc(f), null, L)), fname = fcrFname(f), sv = fcrSvgHTML(lay, x.title);
        lastPdf = { fname, svg: sv, pdf: true, lay };
        if (!inClaudeV && typeof window.print === 'function' && opPrint(lay, x.title)) say('op2.pr.ok'); else opFile(lay, fname, sv, say).catch(() => say('pdf.fail2'));
        return true; }
      case 'fcrv-dup': { const f = fcrvForm(); if (!f) return true; const st = fcrS(); const n = Object.assign(f, { uid: uid(), id: '', snap: null, snapS: '', caseId: null });
        st.cur = n; if (IDX && isGated()) setOp(true); try { history.replaceState(null, '', location.pathname); } catch (e) { /* stays */ } ui.snapV = null; go('fcr'); save(); return true; }
      case 'fcrv-home': try { history.replaceState(null, '', location.pathname); } catch (e) { /* stays */ } ui.snapV = null; go('home'); return true;
      default: return false;
    }
  }
  /* Opens the idea as a business case (Make or Buy) or in the board room, with its numbers already filled in. */
  function fcrToCase(mode) {
    const st = fcrS(), f = st.cur, c = fcrCosts(f), sy = fcrSopY(f);
    const n = fcrCase(f, fcrName(f));
    f.caseId = n.id;
    const i = st.list.findIndex((x) => x.f.uid === f.uid);
    if (i >= 0) st.list[i] = { f: clone(f), at: Date.now() }; else st.list.unshift({ f: clone(f), at: Date.now() });
    S.cid = n.id;
    if (mode === 'board') { const r = fcrCalc(f); n.room = 'board'; n.chat = [{ role: 'assistant', text: t('fcr.brd.hi', fcrName(f), r.valid ? fMo(r.annualSaving, f) : '—', fMo(c.total, f)), q: [], opts: [], sug: [], spk: 'vp', src: [], devil: [], board: true }]; n.agent = { tplLock: true, missing: [], questions: [], devil: [], assumptions: [], done: false, risk: false, chairs: {} }; ui.ag = null; ui.agPick = null; ui.spk = null; ui.mesaOpen = false; introStart(n, 'agent'); }
    else { S.step = 0; ui.adv = null; ui.side = 'p'; ui.cmpOpen = false; go('setup'); }
    return sy;
  }
  /* The idea's numbers as a Make or Buy case (also used when the person in charge promotes a protocol). */
  function fcrCase(f, name) {
    const c = fcrCosts(f), m = /^(\d{4})-(\d{2})$/.exec(f.sop || ''), now = new Date();
    const lt = m ? Math.max(0, (+m[1] - now.getFullYear()) * 12 + (+m[2] - 1 - now.getMonth())) : 0;
    const items = [['tool', t('fcr.c.tool')], ['mfg', t('fcr.c.mfg')]].filter(([k]) => c[k] > 0).map(([k, n]) => item(n, c[k]))
      .concat(c.L.filter((x) => x.k === 'x' && x.v > 0 && x.kind !== 'test').map((x) => item(x.name || t('fcr.xk.' + x.kind), x.v)));
    const dev = [];
    if (c.dev > 0) dev.push({ id: uid(), name: t('fcr.c.dev'), kind: 'hrs', ph: 'dev', h: fNum(f.dev.h), val: fNum(f.dev.rate) });
    if (c.sup > 0) dev.push({ id: uid(), name: t('fcr.c.sup'), kind: 'val', ph: 'dev', h: 0, val: c.sup });
    for (const x of c.L) if (x.k === 'x' && x.v > 0 && x.kind === 'test') dev.push({ id: uid(), name: x.name || t('fcr.xk.test'), kind: 'val', ph: 'test', h: 0, val: x.v });
    const n = addCase(mk('mob', { Ca: c0(f.current), Cp: c0(f.future), V: c0(f.qty), per: 'y', LT: lt }, { capex: { on: items.length > 0, items }, dev: { on: dev.length > 0, Dm: '', lines: dev } },
      { example: false, name, cur: f.cur, r: c0(f.rate) || FCR_APP_RATE, H: Math.min(10, Math.max(1, Math.round(c0(f.hz)) || 3)) }));
    return n;
  }
  /* The form, as a draft protocol: the same summary card as the Engenheiro, then the sender's sector. */
  function fcrDraft(f) {
    const c = fcrCosts(f), form = clone(f);
    delete form.img;
    const fin = IDX.computeFinancials({ cur: f.cur, current: fNum(f.current), future: fNum(f.future), qty: fNum(f.qty), oneTime: c.total, informal: true, form });
    return {
      title: fcrName(f), summary: [f.why, f.note].map((x) => String(x || '').trim()).filter(Boolean).join('\n\n'), rawConversation: [],
      submissionMode: 'direct_form', financials: fin, estimateOrigin: 'Estimativa informal',
      validationPending: IDX.pendingFor({ origin: 'Estimativa informal', current: fin.current, future: fin.future, qty: fin.qty, adapt: c.total > 0 ? 'tool' : 'none', oneTime: c.total }).map((k) => t('eng.' + k)),
      facts: { waste: [], freqN: null, freqPer: 'year', freqWhat: 'parts', adapt: c.total > 0 ? 'tool' : 'none' }, lang: S.lang, fromUid: f.uid,
    };
  }
  /* A picture of the part or the concept, shrunk so the saved idea stays small. */
  function fcrImg(file) {
    if (!file || !/^image\//.test(file.type)) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        try {
          const k = Math.min(1, 900 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
          cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
          fcrS().cur.img = cv.toDataURL('image/jpeg', 0.8);
        } catch (e) { fcrS().cur.img = String(rd.result).length < 400000 ? String(rd.result) : ''; }
        save(); render(true);
      };
      im.src = String(rd.result);
    };
    rd.readAsDataURL(file);
  }
  /* Typing: store the raw text (blank stays blank) and repaint the results. */
  function fcrSet(path, el) {
    const f = fcrS().cur, ks = path.split('.');
    let o = f;
    for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    const k = ks[ks.length - 1];
    o[k] = el.type === 'checkbox' ? el.checked : el.value;
    if (path === 'market') { f.rate = f.market === 'app' ? String(FCR_APP_RATE) : ''; }
    return k;
  }
  const fcrHas = (f) => !!(f.title || f.id || f.current || f.future || f.qty || f.note);
  function fcrKeep(st) {
    const f = st.cur, i = st.list.findIndex((x) => x.f.uid === f.uid), item = { f: clone(f), at: Date.now() };
    if (i >= 0) st.list[i] = item; else st.list.unshift(item);
    return i >= 0;
  }
  function fcrAct(a, v) {
    const st = fcrS(), f = st.cur;
    const refocus = (sel) => { const el = $(sel); if (el) el.focus(); };
    switch (a) {
      case 'fcr-xadd': fcrS().advOpen = true; f.extra.push({ kind: 'test', name: '', val: '', year: '' }); render(true); refocus(`[data-fk="extra.${f.extra.length - 1}.val"]`); break;
      case 'fcr-xdel': f.extra.splice(+v, 1); render(true); refocus('[data-a="fcr-xadd"]'); break;
      case 'fcr-imgdel': f.img = ''; render(true); break;
      case 'fcr-ask': fcrAsk(); break;
      case 'fcr-pdf': fcrPdf(f, $('#fcr-pdfb')); break;
      case 'fcr-fbload': fcrFbLoad(); break;
      case 'fcr-lpdf': { const x = st.list[+v]; if (x) fcrPdf(x.f, null); break; }
      case 'fcr-case': if (opMode) break; fcrToCase(v === 'board' ? 'board' : 'mob'); break;
      case 'fcr-send': if (!IDX || !repo) break; if (!fcrHas(f)) { ui.fcrErr = true; render(true); break; } fcrKeep(st); { const E2 = engReset(fcrDraft(f)); E2.id.name = f.owner || ''; } go('eng'); break;
      case 'fcr-ideas': go('fcrl'); break;
      case 'fcr-save': { const upd = fcrKeep(st); render(true); { const n = $('#fcr-actn'); if (n) n.textContent = t(upd ? 'fcr.saved2' : 'fcr.saved'); } break; }
      case 'fcr-load': { const x = st.list[+v]; if (x) { st.cur = fcrMig(clone(x.f)); go('fcr'); window.scrollTo(0, 0); } break; }
      case 'fcr-del': st.list.splice(+v, 1); render(true); break;
      case 'fcr-new': if (S.view === 'fcr' && fcrHas(f)) fcrKeep(st); st.cur = fcrNew(); if (S.view === 'fcr') render(); else go('fcr'); window.scrollTo(0, 0); break;
      default: return false;
    }
    save();
    return true;
  }

  /* ---------- V7.2: shop floor door, "Fale com o Engenheiro", Kanban and statistics ---------- */
  const IDX = self.FBCIdeas;
  let repo = IDX ? IDX.createLocalRepo() : null;
  const OP_VIEWS = ['fcrh', 'eng', 'trail', 'track', 'pnl', 'fcr', 'fcrl', 'fcrv'], RESP_VIEWS = ['kanban', 'stats', 'ideacfg'];
  const MODE_KEY = 'fbc.mode';
  const ses = {
    get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  // The factory QR code opens /ideias (Netlify redirect), ?modo=ideias or #ideias.
  const qrEntry = (() => { try { return /(^|\/)ideias\/?$/i.test(location.pathname) || /[?&]modo=ideias(&|$)/i.test(location.search) || /^#\/?ideias$/i.test(location.hash); } catch (e) { return false; } })();
  /* V7.4: the link in a one page's footer opens a frozen read-only copy: ?modo=ideia&id=CR-001&rev=0&s=<key>. */
  const snapEntry = (() => { try { const q = new URLSearchParams(location.search); if ((q.get('modo') || '').toLowerCase() !== 'ideia') return null; return { id: q.get('id') || '', rev: Number(q.get('rev')), s: q.get('s') || '' }; } catch (e) { return null; } })();
  let opMode = qrEntry || ses.get(MODE_KEY) === 'op', opLock = qrEntry || ses.get(MODE_KEY + '.lock') === '1';
  if (qrEntry) { ses.set(MODE_KEY, 'op'); ses.set(MODE_KEY + '.lock', '1'); }
  function setOp(on) {
    opMode = !!on;
    if (!on) { opLock = false; ses.set(MODE_KEY + '.lock', null); }
    ses.set(MODE_KEY, on ? 'op' : null);
  }
  const gateOn = () => metaC('fbc-gate') !== 'off';
  /** The person in charge: the server session on Netlify, the app's own sign-in in the local demo. */
  function resp() {
    if (repo && repo.mode === 'netlify') return repo.session();
    const u = user();
    return u ? { name: u.name || '', email: u.email, role: 'admin' } : null;
  }
  const respName = () => { const r = resp(); return r ? (r.name || t('kb.resp')) : t('kb.resp'); };
  const isGated = () => !opMode && gateOn() && !resp();
  /* V8.5: the Engineer's hat is back as the face of "Fale com o Engenheiro"; the helms are gone. */
  const HAT = (cls) => `<svg viewBox="0 0 64 64" class="hat${cls ? ' ' + cls : ''}" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="var(--card2)" stroke="var(--line)" stroke-width="2"/><path d="M15 37c0-10 7.6-18 17-18s17 8 17 18z" fill="var(--acc)"/><rect x="29" y="16" width="6" height="12" rx="2" fill="var(--acc3)"/><rect x="10" y="36" width="44" height="6" rx="3" fill="var(--acc)"/><circle cx="25.5" cy="47.5" r="2" fill="var(--ink)"/><circle cx="38.5" cy="47.5" r="2" fill="var(--ink)"/><path d="M25 52.5c4 3 10 3 14 0" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  /* The step-by-step door and the full form door: plain icons in the same circle. */
  const STEPS_IC = (cls) => `<svg viewBox="0 0 64 64" class="hat${cls ? ' ' + cls : ''}" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="var(--card2)" stroke="var(--line)" stroke-width="2"/><rect x="15" y="38" width="7" height="10" rx="2" fill="var(--acc)"/><rect x="24.5" y="31" width="7" height="17" rx="2" fill="var(--acc)"/><rect x="34" y="24" width="7" height="24" rx="2" fill="var(--acc)"/><rect x="43.5" y="17" width="7" height="31" rx="2" fill="var(--line)"/></svg>`;
  const FORM_IC = (cls) => `<svg viewBox="0 0 64 64" class="hat${cls ? ' ' + cls : ''}" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="var(--card2)" stroke="var(--line)" stroke-width="2"/><rect x="19" y="14" width="26" height="36" rx="3" fill="none" stroke="var(--acc)" stroke-width="3"/><path d="M25 24h14M25 31h14M25 38h9" stroke="var(--ink)" stroke-width="2.6" stroke-linecap="round"/></svg>`;
  /* V8.5: what the company turned on (doors, shared goal, ideas of the month). */
  let icfg = IDX ? IDX.sanitizeCfg(null) : null;
  function cfgLoad() {
    if (!repo || !repo.getCfg) return;
    repo.getCfg().then((c) => { icfg = c; if (S && OP_VIEWS.includes(S.view)) render(true); }, () => {});
  }
  const doorOn = (k) => !icfg || !!icfg.doors[k];
  const stLabel = (s) => t('st.' + s);
  const orgLabel = (o) => t('org.' + Math.max(0, IDX ? IDX.ORIGINS.indexOf(o) : 0));
  const dt = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(fLoc()) + ' ' + d.toLocaleTimeString(fLoc(), { hour: '2-digit', minute: '2-digit' }); };
  const moneyI = (v, cur) => (v == null || !isFinite(v) ? '—' : money(v, { cur: cur || 'BRL' }, Math.abs(v) < 1000));
  const repoNote = () => `<p class="sm mut op-note">${t(repo && repo.mode === 'netlify' ? 'idea.n.srv' : repo && repo.cfg === 'missing' ? 'idea.n.cfg' : 'idea.n.local')}</p>`;

  /* The entrance: two doors. */
  function gateHTML() {
    const door = (a, ic, b, s) => `<button class="mi door" data-a="${a}"><span class="mic">${ic}</span><span><b>${b}</b><small>${s}</small></span>${ICON.next}</button>`;
    return `<section class="title"><span class="kick">${t('gate.kick')}</span><h1 class="ttl1">Fast <em>Business</em><br>Case</h1><p class="lead">${t('gate.lead')}</p></section>
      <nav class="menu doors" aria-label="${esc(t('gate.kick'))}">
      ${door('door-op', HAT('sm'), esc(t('m.fcr')), esc(t('gate.op.d')))}
      ${door('door-resp', ICON.user, esc(t('gate.resp')), esc(t('gate.resp.d')))}
      </nav>`;
  }
  function respHTML() {
    const net = repo && repo.mode === 'netlify', loc = !net && auth && auth.mode === 'local';
    const R = ui.resp || (ui.resp = { tab: loc && !auth.hasAccounts() ? 'up' : 'in', err: '', busy: false, e: '', n: '' });
    const up = loc && R.tab === 'up';
    const note = net ? 'resp.n.net' : repo && repo.cfg === 'missing' ? 'resp.n.cfg' : !auth ? 'resp.n.none' : auth.mode === 'local' ? 'resp.n.local' : 'resp.n.sb';
    return `<div class="bar2"><button class="back" data-a="resp-back">${ICON.back}<span>${t('gate.back')}</span></button></div>
      <section class="fcr-top"><span class="kick">${t('gate.resp')}</span><h1 class="ttl1">${t(up ? 'resp.up' : 'resp.in')}</h1><p class="lead">${t('resp.lead')}</p></section>
      <form id="resp-form" class="card resp-f" novalidate>
        ${up ? `<label class="lgf"><span>${t('lg.name')}</span><input id="rs-n" autocomplete="name" maxlength="60" value="${esc(R.n)}"></label>` : ''}
        <label class="lgf"><span>${t('lg.email')}</span><input id="rs-e" type="email" inputmode="email" autocomplete="username" required value="${esc(R.e)}"></label>
        <label class="lgf"><span>${t('lg.pw')}</span><input id="rs-p" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="8" required></label>
        ${R.err ? `<p class="lg-err" role="alert">${esc(t('resp.e.' + R.err))}</p>` : ''}
        <button class="btn pri big" type="submit"${R.busy ? ' disabled' : ''}>${R.busy ? '<span class="spin"></span>' : ''}<span>${t(up ? 'resp.up.b' : 'resp.in.b')}</span></button>
      </form>
      ${loc ? `<button class="lnk" data-a="resp-tab">${t(up ? 'resp.sw.in' : 'resp.sw.up')}</button>` : ''}
      <p class="mut sm lg-note">${t(note)}</p>`;
  }
  function respGo() {
    const R = ui.resp;
    if (!R || R.busy) return;
    const val = (s) => (($(s) || {}).value || '');
    const e = val('#rs-e'), p = val('#rs-p'), n = val('#rs-n');
    R.e = e; R.n = n; R.busy = true; R.err = ''; render(true);
    const net = repo && repo.mode === 'netlify';
    const pr = net ? repo.login(e, p) : !auth ? Promise.reject({ code: 'unavailable' }) : R.tab === 'up' && auth.mode === 'local' ? auth.signUp(e, p, n) : auth.signIn(e, p);
    pr.then(() => {
      ui.resp = null; ui.gate = null; setOp(false);
      if (!RESP_VIEWS.includes(S.view) && (OP_VIEWS.includes(S.view) || S.view === 'home')) S.view = 'home';
      render();
    }, (err) => { R.busy = false; R.err = (err && err.code) || 'unavailable'; if (!has('resp.e.' + R.err)) R.err = 'unavailable'; render(true); const f = $('#rs-p'); if (f) f.focus(); });
  }
  function respOut() {
    if (repo) repo.logout();
    ui.kb = null; ui.resp = null; ui.gate = null; ui.menu = false;
    const done = () => { S.view = 'home'; render(); };
    if (auth && auth.current()) auth.signOut().then(done, done); else done();
  }

  /* The Fast Redução de Custo landing (V8.5): three doors to the same idea, then the shared panel. */
  function fcrhHTML() {
    const nI = fcrS().list.length;
    const way = (a, ic, b, sm) => `<button class="way" data-a="${a}">${ic}<span><b>${esc(b)}</b><small>${esc(sm)}</small></span>${ICON.next}</button>`;
    const E2 = S.eng && S.eng.ans && S.eng.phase !== 'sent' && !S.eng.pre ? S.eng : null, started = !!(E2 && (E2.ans.idea || E2.ph > 1));
    const doors = [
      doorOn('steps') ? way('trail', STEPS_IC(), started ? t('tr.door.c', trPh(E2)) : t('tr.door'), t('tr.door.s')) : '',
      doorOn('engineer') ? way('eng', HAT(), t('eng.t'), t('eng.sub')) : '',
      doorOn('form') ? way('fcr-form', FORM_IC(), t('way.form'), t('way.form.s')) : '',
    ].join('');
    return `<div class="bar2">${opMode ? '' : `<button class="back" data-a="home">${ICON.back}<span>${t('menu')}</span></button>`}<span class="grow"></span>${nI ? `<button class="chip" data-a="fcr-ideas">${ICON.table}<span>${esc(t('fcr.ideas.n', nI))}</span></button>` : ''}</div>
      <section class="fcr-top"><span class="kick">${t('fcrh.kick')}</span><h1 class="ttl1">${t('fcr.h1')}</h1><p class="lead">${t('fcrh.lead')}</p></section>
      <p class="sm mut way-h">${t('way.h')}</p>
      <div class="fcrh ways">${doors}</div>
      ${panelMiniHTML()}
      <div class="fcrh"><button class="lnk fcrh-t" data-a="track">${t('trk.t')}</button></div>
      ${opMode ? `<p class="opfoot sm"><button class="lnk" data-a="door-resp">${t('gate.resp')}</button>${opLock ? '' : ` · <button class="lnk" data-a="door-exit">${t('gate.exit')}</button>`}</p>` : ''}`;
  }

  /* ---------- V8.5: the shared panel (goal of everyone, ideas of the month) ---------- */
  const bdS = () => ui.pnl || (ui.pnl = { data: null, busy: false, err: '', at: 0 });
  function bdLoad(force) {
    const B = bdS();
    if (!repo || !repo.board || B.busy || (!force && (B.data || B.err) && Date.now() - B.at < 60000)) return;
    B.busy = true; B.err = '';
    repo.board().then((d) => { B.data = d; if (d && d.cfg) icfg = d.cfg; }, () => { B.err = t('pn.fail'); })
      .then(() => { B.at = Date.now(); })
      .then(() => { B.busy = false; if (S && (S.view === 'fcrh' || S.view === 'pnl')) render(true); });
  }
  function goalHTML(d) {
    if (!d || !icfg || !icfg.goalOn) return '';
    const yr = d.year, g = d.goal, f = g ? Math.min(1, d.saved / g) : 0;
    const head = g ? t('pn.goal.s', moneyI(d.saved, d.cur), moneyI(g, d.cur)) : t('pn.goal.none', moneyI(d.saved, d.cur));
    return `<section class="card pn-goal" aria-labelledby="pn-gt"><h2 id="pn-gt">${t('pn.goal')}</h2><p class="pn-gv">${esc(head)}</p>
      ${g ? `<div class="pn-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(f * 100)}" aria-label="${esc(t('pn.goal'))}"><i style="width:${(f * 100).toFixed(1)}%"></i></div>` : ''}
      <p class="sm mut">${esc(t('pn.goal.n', d.nYear, yr, d.nImpl))}</p></section>`;
  }
  function panelMiniHTML() {
    if (!icfg || (!icfg.goalOn && !icfg.rankOn)) return '';
    const B = bdS(); bdLoad(false);
    const d = B.data;
    if (!d) return B.err ? `<p class="sm mut">${esc(B.err)}</p>` : `<p class="sm mut"><span class="spin"></span>${t('pn.load')}</p>`;
    return `${goalHTML(d)}${icfg.rankOn ? `<button class="btn pn-rb" data-a="pnl">${ICON.table}<span>${esc(t('pn.rank.b', d.rank.length))}</span></button>` : ''}`;
  }
  function pnlHTML() {
    const B = bdS(); bdLoad(false);
    const d = B.data, top = `<div class="bar2"><button class="back" data-a="fcr">${ICON.back}<span>${t('fcr.h1')}</span></button><span class="grow"></span><button class="chip" data-a="bd-reload">${t('kb.reload')}</button></div>`;
    const head = `<section class="fcr-top"><span class="kick">${t('fcrh.kick')}</span><h1 class="ttl1">${t('pn.rank')}</h1><p class="lead">${t('pn.rank.s')}</p></section>`;
    if (!d) return top + head + (B.err ? `<p class="lg-err" role="alert">${esc(B.err)}</p>` : `<p class="mut"><span class="spin"></span>${t('pn.load')}</p>`);
    const rows = d.rank.map((r, i) => `<li class="pn-row"><span class="pn-i">${i + 1}</span><div class="pn-tx"><b>${esc(r.title)}</b><small class="mut">${esc([r.sector, r.first].filter(Boolean).join(' · ') || r.protocol)}</small></div>
        <div class="pn-v"><b>${r.saving > 0 ? (r.validated ? '' : '≈ ') + esc(moneyI(r.saving, r.cur)) + esc(t('kb.peryr')) : esc(t('pn.val'))}</b><span class="kbs s-${r.status}">${esc(stLabel(r.status))}</span></div></li>`).join('');
    const list = icfg && !icfg.rankOn ? '' : rows ? `<ol class="pn-list">${rows}</ol>` : `<p class="mut">${t('pn.rank.none')}</p>`;
    return top + head + goalHTML(d) + `<section class="card">${list}<p class="sm mut pn-note">${t('pn.note')}</p></section>`;
  }
  /* The path of one idea through the stages of the Kanban. */
  const PATH = ['recebida', 'em_analise', 'em_teste', 'implantada'];
  function pathHTML(status) {
    if (status === 'arquivada') return `<p class="sm mut pn-arch">${t('path.arch')}</p>`;
    const k = Math.max(0, PATH.indexOf(status));
    return `<ol class="path" aria-label="${esc(t('path.t'))}">${PATH.map((st, i) => `<li class="${i < k ? 'd' : i === k ? 'on' : ''}"${i === k ? ' aria-current="step"' : ''}><i aria-hidden="true">${i < k ? ICON.check : i + 1}</i><span>${esc(stLabel(st))}</span></li>`).join('')}</ol>`;
  }

  /* ---------- V8.5: Ajustes (person in charge): doors, goal and monthly list ---------- */
  function cfgHTML() {
    const C = ui.cfgE || (ui.cfgE = { v: JSON.parse(JSON.stringify(icfg || IDX.sanitizeCfg(null))), msg: '', err: '', busy: false, loaded: false });
    if (!C.loaded && repo && repo.getCfg) { C.loaded = true; repo.getCfg().then((c) => { icfg = c; if (!C.dirty) C.v = JSON.parse(JSON.stringify(c)); if (S.view === 'ideacfg') render(true); }, () => {}); }
    const v = C.v, net = repo && repo.mode === 'netlify', r = resp(), admin = !net || (r && r.role === 'admin');
    const tg = (k, on, lab) => `<label class="cf-t"><input type="checkbox" data-ck="${k}"${on ? ' checked' : ''}${admin ? '' : ' disabled'}><span>${esc(lab)}</span></label>`;
    const nDoors = ['steps', 'engineer', 'form'].filter((k) => v.doors[k]).length;
    return `${kbTabs()}
      <section class="fcr-top"><span class="kick">${t('gate.resp')}</span><h1 class="ttl1">${t('cf.t')}</h1><p class="lead">${t('cf.lead')}</p></section>
      ${admin ? '' : `<p class="wa-note">${t('cf.role')}</p>`}
      <section class="card cf"><h2>${t('cf.doors')}</h2>${tg('doors.steps', v.doors.steps, t('tr.door'))}${tg('doors.engineer', v.doors.engineer, t('eng.t'))}${tg('doors.form', v.doors.form, t('way.form'))}
        <p class="sm ${nDoors ? 'mut' : 'cf-warn'}">${t('cf.d.min')}</p></section>
      <section class="card cf"><h2>${t('cf.goal')}</h2>${tg('goalOn', v.goalOn, t('cf.goal.on'))}
        <div class="eng-g3"><label class="fld"><span class="sm mut">${t('cf.goal.v')}</span><div class="in"><input type="number" inputmode="decimal" min="0" step="any" data-ck="goal" value="${v.goal == null ? '' : esc(v.goal)}"${admin ? '' : ' disabled'}></div></label>
        <label class="fld"><span class="sm mut">${t('fcr.ccy')}</span><select class="sel" data-ck="goalCur"${admin ? '' : ' disabled'}>${FCR_CURS.map((k) => `<option value="${k}"${v.goalCur === k ? ' selected' : ''}>${k}</option>`).join('')}</select></label></div>
        <p class="sm mut">${t('cf.goal.h')}</p></section>
      <section class="card cf"><h2>${t('pn.rank')}</h2>${tg('rankOn', v.rankOn, t('cf.rank.on'))}${tg('showNames', v.showNames, t('cf.names'))}<p class="sm mut">${t('cf.rank.h')}</p></section>
      ${C.err ? `<p class="lg-err" role="alert">${esc(C.err)}</p>` : ''}${C.msg ? `<p class="wa-note" role="status">${esc(C.msg)}</p>` : ''}
      ${admin ? `<button class="btn pri big" data-a="cf-save"${C.busy || !nDoors ? ' disabled' : ''}>${C.busy ? '<span class="spin"></span>' : ''}<span>${t('cf.save')}</span></button>` : ''}`;
  }
  function cfgInput(el) {
    const C = ui.cfgE; if (!C) return;
    const k = el.dataset.ck, v = el.type === 'checkbox' ? el.checked : el.value;
    C.dirty = true; C.msg = ''; C.err = '';
    if (k.indexOf('doors.') === 0) C.v.doors[k.slice(6)] = !!v;
    else if (k === 'goal') C.v.goal = v === '' ? null : Number(v);
    else C.v[k] = v;
  }
  function cfgSave() {
    const C = ui.cfgE; if (!C || C.busy || !repo) return;
    C.busy = true; C.err = ''; C.msg = ''; render(true);
    repo.setCfg(C.v).then((c) => { icfg = c; C.v = JSON.parse(JSON.stringify(c)); C.dirty = false; C.msg = t('cf.saved'); bdS().at = 0; }, (e) => { C.err = t(e && e.code === 'role' ? 'cf.role' : 'cf.e'); if (e && e.code === 'auth') respOut(); })
      .then(() => { C.busy = false; if (S.view === 'ideacfg') render(true); });
  }

  /* ---------- Fale com o Engenheiro ---------- */
  const curDef = () => (S.lang === 'pt' ? 'BRL' : 'USD');
  const engAI = () => !!(agent && agent.engineer && (agent.engOpen || getCode() || paidPlan()));
  function engReset(pre) {
    const ai = !pre && engAI();
    S.eng = { ans: IDX.emptyAnswers(curDef()), msgs: [], step: 'idea', ai, phase: pre ? 'review' : 'chat', draft: '', id: { name: '', sector: '', contact: '' }, receipt: null, pre: pre || null, err: '', fixing: false };
    if (!pre) {
      S.eng.msgs.push({ role: 'engineer', text: t(ai ? 'eng.hi.ai' : 'eng.hi') });
      if (!ai) S.eng.msgs.push({ role: 'engineer', text: t('eng.q.idea') });
    }
    ui.engFix = false; ui.engCopied = false;
    return S.eng;
  }
  function engS() { if (!S.eng || !S.eng.ans || !Array.isArray(S.eng.msgs)) engReset(); return S.eng; }
  function engDraftNow() {
    const E2 = engS();
    if (E2.pre) return E2.pre;
    const d = IDX.engDraft(E2.ans, E2.msgs.map((m) => ({ role: m.role, text: m.text })), S.lang);
    d.validationPending = d.validationPending.map((k) => t('eng.' + k));
    return d;
  }
  function engEcho(st, a) {
    const cu = { cur: a.cur };
    if (st === 'idea') return a.idea + (a.waste.length ? '\n(' + a.waste.map((w) => t('eng.w.' + w)).join(', ') + ')' : '');
    const note = (x) => (x ? '\n' + x : '');
    if (st === 'freq') return (a.freqUnknown ? t('eng.f.unk') : t('eng.f.echo', nf(a.freqN, 2), t('eng.what.' + a.freqWhat), t('eng.per.' + a.freqPer))) + note(a.freqNote);
    if (st === 'adapt') return t('eng.ad.' + a.adapt) + (a.investment != null ? ' · ' + moneyI(a.investment, a.cur) : '') + note(a.adaptNote);
    const p = [];
    if (a.current != null) p.push(t('eng.e.now', money(a.current, cu, true)));
    if (a.future != null) p.push(t('eng.e.after', money(a.future, cu, true)));
    p.push(t('eng.or.' + a.originChoice));
    return p.join(' · ') + note(a.costNote);
  }
  const NOTE_OF = { freq: 'freqNote', adapt: 'adaptNote', cost: 'costNote' };
  function engAsk(E2, st) {
    E2.step = st;
    if (st === 'review') { E2.phase = 'review'; E2.msgs.push({ role: 'engineer', text: t('eng.done') }); return; }
    E2.draft = st === 'idea' ? E2.ans.idea : E2.ans[NOTE_OF[st]] || '';
    E2.msgs.push({ role: 'engineer', text: t('eng.q.' + st) });
  }
  /* Guided mode: store the answer as given and ask the next fixed question. */
  function engNext() {
    const E2 = engS(), a = E2.ans, st = E2.step, txt = String(E2.draft || '').trim();
    if (st === 'idea') a.idea = txt; else if (NOTE_OF[st]) a[NOTE_OF[st]] = txt;
    if (!IDX.stepDone(st, a)) { E2.err = t('eng.need.' + st); render(true); return; }
    micDrop('eng-in'); E2.err = ''; E2.draft = '';
    E2.msgs.push({ role: 'user', text: engEcho(st, a) });
    if (E2.fixing) { E2.fixing = false; const nx = IDX.firstOpen(a); if (nx === 'review') { E2.phase = 'review'; E2.step = 'review'; E2.msgs.push({ role: 'engineer', text: t('eng.done2') }); } else engAsk(E2, nx); }
    else { const nx = IDX.firstOpen(a); if (nx !== 'review') E2.msgs.push({ role: 'engineer', text: t('eng.ack') }); engAsk(E2, nx); }
    save(); render(true); engFocus(); engAutoSay();
  }
  /* AI mode: Claude reads the message and fills the same fields; on any failure the guided questions take over. */
  let engCtl = null;
  async function engSendAI() {
    const E2 = engS(), txt = String(E2.draft || '').trim();
    if (!txt || ui.engBusy) { if (!txt) { E2.err = t('eng.need.idea'); render(true); } return; }
    micDrop('eng-in'); E2.err = ''; E2.msgs.push({ role: 'user', text: txt }); E2.draft = ''; ui.engBusy = true; render(true);
    try {
      engCtl = new AbortController();
      const turn = await agent.engineer({ lang: S.lang, cur: E2.ans.cur, history: E2.msgs.slice(0, -1).slice(-24), message: txt, known: E2.ans }, engCtl.signal);
      E2.ans = Object.assign(turn.answers, { cur: turn.answers.cur || E2.ans.cur });
      E2.msgs.push({ role: 'engineer', text: turn.reply });
      E2.step = turn.step;
      if (turn.step === 'review') E2.phase = 'review';
    } catch (err) {
      E2.ai = false;
      if (!E2.ans.idea && E2.step === 'idea') E2.ans.idea = txt; // their own words, as typed
      E2.msgs.push({ role: 'engineer', text: t('eng.ai.off') });
      engAsk(E2, IDX.firstOpen(E2.ans));
    }
    ui.engBusy = false; engCtl = null; save();
    if (S.view === 'eng') { render(true); engFocus(); engAutoSay(); }
  }
  function engFocus() { const l = $('#eng-log'); if (l) l.scrollTop = l.scrollHeight; }
  /* "Ouvir respostas": off unless they turn it on; reads the Engineer's newest message, and stays quiet where there is no voice. */
  function engAutoSay() {
    if (!S.engRead || S.view !== 'eng') return;
    const E2 = engS(), T = getTTS();
    if (!T || !T.canSpeak || (micS.state !== 'idle' && !micS.discard)) return;
    let i = E2.msgs.length - 1; while (i >= 0 && E2.msgs[i].role !== 'engineer') i--;
    if (i < 0 || sayKey === 'eng:' + i) return;
    try { say('eng:' + i); } catch (err) { /* no voice: stay quiet */ }
  }
  function engSetOrigin(o) {
    const E2 = engS();
    if (!IDX.ORIGINS.includes(o)) return;
    if (E2.pre) {
      const F = E2.pre.financials;
      E2.pre.estimateOrigin = o;
      E2.pre.financials = IDX.computeFinancials({ cur: F.cur, current: F.current, future: F.future, qty: F.qty, oneTime: F.oneTime, informal: o === 'Estimativa informal', form: F.form });
      E2.pre.validationPending = IDX.pendingFor({ origin: o, current: F.current, future: F.future, qty: F.qty, adapt: E2.pre.facts.adapt, oneTime: F.oneTime }).map((k) => t('eng.' + k));
      return;
    }
    const back = { 'Estimativa informal': E2.ans.originChoice === 'unknown' ? 'unknown' : 'guess', 'Referência de sistema': 'system', 'Cotação': 'quote', 'Histórico': 'history' };
    E2.ans.originChoice = back[o];
  }
  async function engSubmit() {
    const E2 = engS();
    if (ui.engBusy) return;
    const d = Object.assign({}, engDraftNow(), { authorName: E2.id.name.trim() || IDX.ANON, sector: E2.id.sector.trim(), contact: E2.id.contact.trim() });
    delete d.fromUid;
    if (!d.sector) { E2.err = t('eng.need.sector'); render(true); const f = $('[data-ek="id.sector"]'); if (f) f.focus(); return; }
    E2.err = ''; ui.engBusy = true; render(true);
    try {
      const p = await repo.submit(d);
      E2.receipt = { protocol: p.protocol, title: p.title }; E2.phase = 'sent';
      S.mine = [{ p: p.protocol, title: p.title, at: Date.now() }].concat((S.mine || []).filter((x) => x.p !== p.protocol)).slice(0, 20);
      if (E2.pre && E2.pre.fromUid) { const it = fcrS().list.find((x) => x.f.uid === E2.pre.fromUid); if (it) it.f.protocol = p.protocol; }
    } catch (err) {
      const c = (err && err.code) || 'unavailable';
      E2.err = t(has('eng.err.' + c) ? 'eng.err.' + c : 'eng.err.unavailable');
    }
    ui.engBusy = false; save(); render(true);
  }
  function engInputHTML(E2) {
    const a = E2.ans, st = E2.step, cu = a.cur;
    const ta = (ph) => `<div class="eng-ta"><textarea id="eng-in" data-ek="draft" rows="3" maxlength="2000" placeholder="${esc(ph)}" aria-label="${esc(ph)}">${esc(E2.draft || '')}</textarea>${micBtn('eng-in', ui.engBusy)}</div>${micNote('eng-in')}`;
    const chip = (act2, v, on, lab) => `<button type="button" class="chip${on ? ' on' : ''}" data-a="${act2}" data-v="${v}" aria-pressed="${on}">${esc(lab)}</button>`;
    const numF = (k, lab, unit) => `<label class="fld"><span class="sm mut">${esc(lab)}</span><div class="in"><input type="number" inputmode="decimal" min="0" step="any" data-ek="${k}" value="${a[k] == null ? '' : esc(a[k])}" aria-label="${esc(lab)}">${unit ? `<span class="u">${esc(unit)}</span>` : ''}</div></label>`;
    const selF = (k, lab, opts) => `<label class="fld"><span class="sm mut">${esc(lab)}</span><select class="sel" data-ek="${k}" aria-label="${esc(lab)}">${opts.map(([v, tx]) => `<option value="${v}"${a[k] === v ? ' selected' : ''}>${esc(tx)}</option>`).join('')}</select></label>`;
    const err = E2.err ? `<p class="lg-err" role="alert">${esc(E2.err)}</p>` : '';
    if (E2.ai) {
      return `<div class="eng-in">${ta(t('eng.ph.ai'))}${err}<div class="eng-acts"><button class="btn pri" data-a="eng-send"${ui.engBusy ? ' disabled' : ''}>${ui.engBusy ? '<span class="spin"></span>' : ''}<span>${t('eng.send')}</span></button><button class="lnk" data-a="eng-guided">${t('eng.toguided')}</button></div></div>`;
    }
    let body = '';
    if (st === 'idea') body = ta(t('eng.ph.idea')) + `<p class="sm mut">${t('eng.waste')}</p><div class="chips">${IDX.WASTES.map((w) => chip('eng-waste', w, a.waste.includes(w), t('eng.w.' + w))).join('')}</div>`;
    else if (st === 'freq') {
      body = `<div class="eng-g3">${numF('freqN', t('eng.f.n'))}${selF('freqWhat', t('eng.f.what'), [['parts', t('eng.what.parts')], ['times', t('eng.what.times')]])}${selF('freqPer', t('eng.f.per'), ['day', 'week', 'month', 'year'].map((x) => [x, t('eng.per.' + x)]))}</div>
        <div class="chips">${chip('eng-unk', '', a.freqUnknown, t('eng.f.unk'))}</div>${ta(t('eng.ph.more'))}`;
    } else if (st === 'adapt') {
      body = `<div class="eng-opts">${['none', 'tool', 'design', 'unknown'].map((x) => chip('eng-adapt', x, a.adapt === x, t('eng.ad.' + x))).join('')}</div>
        ${a.adapt === 'tool' || a.adapt === 'design' ? numF('investment', t('eng.inv'), cu) : ''}${ta(t('eng.ph.more'))}`;
    } else if (st === 'cost') {
      body = `<div class="eng-g3">${numF('current', t('eng.c.now'), cu)}${numF('future', t('eng.c.after'), cu)}${selF('cur', t('fcr.ccy'), FCR_CURS.map((k) => [k, k]))}</div><p class="sm mut">${t('eng.c.h')}</p>
        <p class="eng-oq"><b>${t('eng.orig.q')}</b></p><div class="eng-opts">${IDX.ORIGIN_CHOICES.map((o) => chip('eng-orig', o, a.originChoice === o, t('eng.or.' + o))).join('')}</div>${ta(t('eng.ph.more'))}`;
    }
    return `<div class="eng-in">${body}${err}<div class="eng-acts"><button class="btn pri" data-a="eng-next">${t('eng.next')}</button><span class="sm mut">${t('eng.stepn', Math.max(1, IDX.ENG_STEPS.indexOf(st) + 1), 4)}</span></div></div>`;
  }
  function engImpact(d) {
    const F = d.financials, cu = F.cur, out = [];
    if (F.annualSaving == null) out.push(t('eng.imp.none'));
    else if (F.annualSaving <= 0) out.push(t('eng.imp.neg'));
    else {
      out.push(F.range ? t('eng.imp.range', moneyI(F.range.low, cu), moneyI(F.range.high, cu)) : t('eng.imp.pt', moneyI(F.annualSaving, cu)));
      if (F.paybackMonths === 0) out.push(t('eng.imp.pb0'));
      else if (F.paybackMonths != null) out.push(t('eng.imp.pb', nf(Math.max(1, Math.round(F.paybackMonths)))));
    }
    if (d.facts && (d.facts.freqPer === 'day' || d.facts.freqPer === 'week') && F.qty != null) out.push(t('eng.imp.days'));
    return out.join(' ');
  }
  function engReviewHTML(E2) {
    const d = engDraftNow();
    return `<section class="card eng-rv" aria-labelledby="eng-rvt"><h2 id="eng-rvt">${t('eng.rv.t')}</h2>
      <label class="fld"><span class="sm mut">${t('eng.rv.title')}</span><div class="in"><input type="text" data-ek="title" maxlength="120" value="${esc(d.title)}" aria-label="${esc(t('eng.rv.title'))}"></div></label>
      <dl class="eng-dl"><dt>${t('eng.rv.what')}</dt><dd class="pre">${esc(d.summary || '—')}</dd>
        <dt>${t('eng.rv.imp')}</dt><dd>${esc(engImpact(d))}</dd>
        <dt>${t('eng.rv.orig')}</dt><dd><select class="sel" data-ek="origin" aria-label="${esc(t('eng.rv.orig'))}">${IDX.ORIGINS.map((o) => `<option value="${esc(o)}"${o === d.estimateOrigin ? ' selected' : ''}>${esc(orgLabel(o))}</option>`).join('')}</select></dd>
        <dt>${t('eng.rv.val')}</dt><dd>${d.validationPending.length ? `<ul>${d.validationPending.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(t('eng.rv.val0'))}</dd></dl>
      <p class="eng-ask"><b>${t('eng.rv.ask')}</b></p>
      <div class="eng-acts"><button class="btn pri" data-a="eng-ok">${ICON.check}<span>${t('eng.ok')}</span></button><button class="btn" data-a="eng-fix">${t('eng.fix')}</button></div>
      ${ui.engFix && !E2.ai && !E2.pre ? `<div class="chips" role="group" aria-label="${esc(t('eng.fix'))}">${IDX.ENG_STEPS.map((s) => `<button class="chip" data-a="eng-fixs" data-v="${s}">${esc(t('eng.s.' + s))}</button>`).join('')}</div>` : ''}</section>`;
  }
  function engIdentHTML(E2) {
    const f = (k, lab, ph, ac, req) => `<label class="fld"><span class="sm mut">${esc(lab)}${req ? ' *' : ''}</span><div class="in"><input type="text" data-ek="id.${k}" maxlength="${k === 'contact' ? 120 : 80}" value="${esc(E2.id[k])}" placeholder="${esc(ph)}" autocomplete="${ac}" aria-label="${esc(lab)}"></div></label>`;
    return `<section class="card eng-id"><h2>${t('eng.id.t')}</h2><p class="sm mut">${t('eng.id.d')}</p>
      ${f('name', t('eng.id.name'), t('eng.id.name.ph'), 'name')}${f('sector', t('eng.id.sector'), t('eng.id.sector.ph'), 'organization-title', 1)}${f('contact', t('eng.id.contact'), t('eng.id.contact.ph'), 'email')}
      ${E2.err ? `<p class="lg-err" role="alert">${esc(E2.err)}</p>` : ''}
      <div class="eng-acts"><button class="btn pri" data-a="eng-submit"${ui.engBusy ? ' disabled' : ''}>${ui.engBusy ? '<span class="spin"></span>' : ''}<span>${t('eng.submit')}</span></button><button class="btn ghost" data-a="eng-rv">${ICON.back}<span>${t('eng.rv.back')}</span></button></div>
      <p class="sm mut">${t('eng.id.priv')}</p></section>`;
  }
  function engSentHTML(E2) {
    const r = E2.receipt || {};
    return `<section class="card eng-ok" role="status"><div class="eng-okh">${HAT('sm')}<h2>${t('eng.sent.t')}</h2></div><p>${t('eng.sent.d')}</p>
      <p class="eng-code"><b id="eng-code">${esc(r.protocol || '')}</b><button class="btn sm" data-a="eng-copy">${ICON.check}<span>${t(ui.engCopied ? 'eng.copied' : 'eng.copy')}</span></button></p>
      <p class="sm mut">${esc(r.title || '')}</p>${pathHTML(r.status || 'recebida')}
      <div class="eng-acts"><button class="btn" data-a="track" data-v="${esc(r.protocol || '')}">${t('trk.t')}</button><button class="btn ghost" data-a="eng-new">${ICON.plus}<span>${t('eng.again')}</span></button></div>
      ${repoNote()}</section>`;
  }
  /* ---------- Passo a passo (V8.4 trail, V8.5 without the helms) ----------
     Five short phases over the same answers the Engineer keeps (S.eng.ans), so the steps, the chat and the
     Kanban never disagree. Each phase shows how many of its questions are answered. */
  const TR_STEP = ['idea', 'freq', 'adapt', 'cost'];
  function trPieces(ph, E2) {
    const a = E2.ans, has = (x) => String(x || '').trim().length > 0;
    if (ph === 1) return [IDX.stepDone('idea', a), a.waste.length > 0, has(E2.id && E2.id.sector)];
    if (ph === 2) return [a.freqUnknown || a.freqN != null, has(a.freqNote)];
    if (ph === 3) return [!!a.adapt, !!a.adapt && (a.adapt === 'none' || a.adapt === 'unknown' || a.investment != null || !!E2.invUnk), has(a.adaptNote)];
    if (ph === 4) { const u = a.originChoice === 'unknown'; return [u || a.current != null, u || a.future != null, !!a.originChoice]; }
    return TR_STEP.map((s2) => IDX.stepDone(s2, a));
  }
  /* The green check beside each question, in the order the questions are shown. */
  function trOks(ph, E2) {
    const P = trPieces(ph, E2), a = E2.ans;
    if (ph === 3) return a.adapt === 'tool' || a.adapt === 'design' ? P : [P[0], P[2]];
    if (ph === 4) return [P[0] && P[1], P[2], String(a.costNote || '').trim().length > 0];
    return P;
  }
  const trDone = (ph, E2) => (ph <= 4 ? IDX.stepDone(TR_STEP[ph - 1], E2.ans) : TR_STEP.every((s2) => IDX.stepDone(s2, E2.ans)));
  function trFirst(E2) { const i = TR_STEP.findIndex((s2) => !IDX.stepDone(s2, E2.ans)); return i < 0 ? 5 : i + 1; }
  function trPh(E2) { const n = +E2.ph; return n >= 1 && n <= 5 ? n : trFirst(E2); }
  function trBarHTML(ph) {
    return `<ol class="tr-seg" aria-label="${esc(t('tr.ph', ph))}">${[1, 2, 3, 4, 5].map((n) => `<li class="${n < ph ? 'd' : n === ph ? 'on' : ''}"><button data-a="tr-go" data-v="${n}" aria-label="${esc(t('tr.t' + n))}"${n === ph ? ' aria-current="step"' : ''}></button></li>`).join('')}</ol>`;
  }
  /* How many of the phase's questions are answered: one thin bar and a line of text. */
  function trProgHTML(ph, E2) {
    const p = ph === 5 ? trPieces(5, E2) : trPieces(ph, E2), n = p.filter(Boolean).length, all = n === p.length;
    const lab = t(ph === 5 ? 'tr.pcs5' : 'tr.pcs', n, p.length);
    return `<div class="tr-prog" id="tr-prog"><div class="pn-bar sm${all ? ' ok' : ''}" aria-hidden="true"><i style="width:${Math.round((n / p.length) * 100)}%"></i></div><p class="tr-pcs${all ? ' ok' : ''}" role="status">${esc(lab)}</p></div>`;
  }
  function trFieldsHTML(ph, E2) {
    const a = E2.ans, cu = a.cur;
    const chip = (act2, v, on, lab) => `<button type="button" class="chip${on ? ' on' : ''}" data-a="${act2}" data-v="${v}" aria-pressed="${on}">${esc(lab)}</button>`;
    let qi = 0;
    const q = (lab, body, ok) => `<div class="tr-q${ok ? ' ok' : ''}" data-i="${qi++}"><p class="tr-ql">${esc(lab)}<span class="tr-ok" role="img" aria-label="${esc(t('tr.okf'))}"${ok ? '' : ' hidden'}>${ICON.check}</span></p>${body}</div>`;
    const area = (k, id, ph2, val, max) => `<div class="eng-ta tr-ta"><textarea id="${id}" data-ek="${k}" rows="2" maxlength="${max || 600}" placeholder="${esc(ph2)}" aria-label="${esc(ph2)}">${esc(val || '')}</textarea>${micBtn(id, false)}</div>${micNote(id)}`;
    const numF = (k, lab, unit) => `<label class="fld"><span class="sm mut">${esc(lab)}</span><div class="in"><input type="number" inputmode="decimal" min="0" step="any" data-ek="${k}" value="${a[k] == null ? '' : esc(a[k])}" aria-label="${esc(lab)}">${unit ? `<span class="u">${esc(unit)}</span>` : ''}</div></label>`;
    const selF = (k, lab, opts) => `<label class="fld"><span class="sm mut">${esc(lab)}</span><select class="sel" data-ek="${k}" aria-label="${esc(lab)}">${opts.map(([v, tx]) => `<option value="${v}"${a[k] === v ? ' selected' : ''}>${esc(tx)}</option>`).join('')}</select></label>`;
    const P = trPieces(ph, E2);
    if (ph === 1) return q(t('tr.q.idea'), area('idea', 'tr-idea', t('tr.ph.write'), a.idea, 2000), P[0])
      + q(t('tr.q.waste'), `<div class="chips">${IDX.WASTES.map((w) => chip('eng-waste', w, a.waste.includes(w), t('eng.w.' + w))).join('')}</div>`, P[1])
      + q(t('tr.q.where'), `<div class="eng-ta tr-ta"><input type="text" id="tr-where" data-ek="id.sector" maxlength="80" value="${esc(E2.id.sector || '')}" placeholder="${esc(t('tr.ph.where'))}" aria-label="${esc(t('tr.q.where'))}">${micBtn('tr-where', false)}</div>${micNote('tr-where')}`, P[2]);
    if (ph === 2) return q(t('tr.q.freq'), `<div class="eng-g3">${a.freqUnknown ? '' : numF('freqN', t('eng.f.n'))}${selF('freqWhat', t('eng.f.what'), [['parts', t('eng.what.parts')], ['times', t('eng.what.times')]])}${selF('freqPer', t('eng.f.per'), ['day', 'week', 'month', 'year'].map((x) => [x, t('eng.per.' + x)]))}</div><div class="chips">${chip('eng-unk', '', a.freqUnknown, t('eng.f.unk'))}</div>`, P[0])
      + q(t('tr.q.how'), area('freqNote', 'tr-fn', t('tr.ph.opt'), a.freqNote), P[1]);
    if (ph === 3) return q(t('tr.q.adapt'), `<div class="eng-opts">${['none', 'tool', 'design', 'unknown'].map((x) => chip('eng-adapt', x, a.adapt === x, t('eng.ad.' + x))).join('')}</div>`, P[0])
      + (a.adapt === 'tool' || a.adapt === 'design' ? q(t('tr.q.inv'), `${E2.invUnk ? '' : numF('investment', t('eng.inv'), cu)}<div class="chips">${chip('tr-invunk', '', !!E2.invUnk, t('tr.inv.unk'))}</div>`, P[1]) : '')
      + q(t('tr.q.anote'), area('adaptNote', 'tr-an', t('tr.ph.opt'), a.adaptNote), P[2]);
    return q(t('tr.q.cost'), `<div class="eng-g3">${numF('current', t('eng.c.now'), cu)}${numF('future', t('eng.c.after'), cu)}${selF('cur', t('fcr.ccy'), FCR_CURS.map((k) => [k, k]))}</div><p class="sm mut">${t('eng.c.h')}</p>`, P[0] && P[1])
      + q(t('eng.orig.q'), `<div class="eng-opts">${IDX.ORIGIN_CHOICES.map((o) => chip('eng-orig', o, a.originChoice === o, t('eng.or.' + o))).join('')}</div>`, P[2])
      + q(t('tr.q.cnote'), area('costNote', 'tr-cn', t('tr.ph.opt'), a.costNote), String(a.costNote || '').trim().length > 0);
  }
  function trChatCard() {
    if (!doorOn('engineer')) return '';
    return `<button class="tr-chat" data-a="tr-chat">${HAT('sm')}<span><b>${t('tr.chat.t')}</b><small>${t('tr.chat.s')}</small></span></button>`;
  }
  function trPhaseHTML(ph, E2) {
    const ok = trDone(ph, E2), err = E2.err ? `<p class="lg-err" role="alert" id="tr-err">${esc(E2.err)}</p>` : '';
    return `<section class="tr-ph"><p class="tr-n">${esc(t('tr.ph', ph))}</p><h1 class="tr-t">${esc(t('tr.t' + ph))}</h1>${trProgHTML(ph, E2)}
      <div class="tr-f">${trFieldsHTML(ph, E2)}</div>${err}
      <button class="btn pri tr-next${ok ? '' : ' wait'}" id="tr-next" data-a="tr-next">${esc(t(ph === 4 ? 'tr.gen' : 'tr.next'))}</button>
      ${ph > 1 ? `<button class="lnk tr-prev" data-a="tr-go" data-v="${ph - 1}">${ICON.back}<span>${esc(t('tr.prev'))}</span></button>` : ''}
      ${trChatCard()}</section>`;
  }
  function trMasterHTML(E2) {
    if (E2.phase === 'ident') return `<section class="tr-ph"><p class="tr-n">${esc(t('tr.ph', 5))}</p><h1 class="tr-t">${esc(t('tr.t5'))}</h1></section>${engIdentHTML(E2)}`;
    const P = trPieces(5, E2), n = P.filter(Boolean).length, all = n === 4;
    const miss = TR_STEP.map((s2, i) => (P[i] ? '' : `<button class="chip" data-a="tr-go" data-v="${i + 1}">${esc(t('tr.t' + (i + 1)))}</button>`)).join('');
    const d = all ? engDraftNow() : null;
    const res = all ? `<section class="card tr-res" aria-labelledby="tr-rt"><h2 id="tr-rt">${esc(t('tr.res'))}</h2><p class="tr-imp">${esc(engImpact(d))}</p>
        <label class="fld"><span class="sm mut">${t('eng.rv.title')}</span><div class="in"><input type="text" data-ek="title" maxlength="120" value="${esc(d.title)}" aria-label="${esc(t('eng.rv.title'))}"></div></label>
        <dl class="eng-dl"><dt>${t('eng.rv.what')}</dt><dd class="pre">${esc(d.summary || '—')}</dd>
          <dt>${t('eng.rv.orig')}</dt><dd>${esc(orgLabel(d.estimateOrigin))}</dd>
          <dt>${t('eng.rv.val')}</dt><dd>${d.validationPending.length ? `<ul>${d.validationPending.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(t('eng.rv.val0'))}</dd></dl>
        ${E2.err ? `<p class="lg-err" role="alert">${esc(E2.err)}</p>` : ''}
        <div class="eng-acts"><button class="btn pri" data-a="eng-ok">${ICON.check}<span>${t('tr.send')}</span></button></div>
        <p class="sm mut">${esc(t('tr.fix'))}</p><div class="chips">${[1, 2, 3, 4].map((i) => `<button class="chip" data-a="tr-go" data-v="${i}">${esc(t('tr.t' + i))}</button>`).join('')}</div></section>`
      : `<p class="tr-miss" role="status">${esc(t('tr.miss'))}</p><div class="chips">${miss}</div>`;
    return `<section class="tr-ph"><p class="tr-n">${esc(t('tr.ph', 5))}</p><h1 class="tr-t">${esc(t('tr.t5'))}</h1>${trProgHTML(5, E2)}</section>${res}${all ? '' : trChatCard()}`;
  }
  function trMapHTML(E2) {
    const cur = trPh(E2);
    const li = [1, 2, 3, 4, 5].map((n) => {
      const done = n < 5 ? trDone(n, E2) : E2.phase === 'sent', st = n === cur ? 'here' : done ? 'done' : 'todo';
      return `<li class="tr-node ${st}"><button data-a="tr-go" data-v="${n}"><i class="tr-num" aria-hidden="true">${done ? ICON.check : n}</i><span><b>${esc(t('tr.t' + n))}</b><small>${esc(t('tr.s' + n))}</small></span><em>${esc(t('tr.st.' + st))}</em></button></li>`;
    }).join('');
    return `<section class="tr-map"><h1 class="tr-t">${esc(t('tr.map'))}</h1><ol class="tr-path">${li}</ol>${trChatCard()}</section>`;
  }
  function trailHTML() {
    if (!IDX || !repo) return `${fcrBackH()}<p class="mut">${t('fcr.noeng')}</p>`;
    const E2 = engS(), ph = trPh(E2);
    const top = `<div class="bar2"><button class="back" data-a="fcr">${ICON.back}<span>${t('fcr.h1')}</span></button><span class="grow"></span>${E2.phase !== 'sent' ? `${ui.trMap ? '' : `<button class="chip" data-a="tr-map">${esc(t('tr.mapb'))}</button>`}<button class="chip" data-a="tr-new">${t('eng.restart')}</button>` : ''}</div>`;
    if (E2.phase === 'sent') return top + `<div class="eng tr">${engSentHTML(E2)}</div>`;
    if (ui.trMap) return top + `<div class="tr">${trMapHTML(E2)}</div>`;
    return top + `<div class="tr">${trBarHTML(ph)}${ph === 5 ? trMasterHTML(E2) : trPhaseHTML(ph, E2)}</div>`;
  }
  /* Repaints the helm and the "next" button while typing, so the field keeps focus. */
  function paintTrail() {
    if (S.view !== 'trail' || ui.trMap) return;
    const E2 = engS(), ph = trPh(E2);
    if (ph > 4) return;
    const h = $('#tr-prog'); if (h) h.outerHTML = trProgHTML(ph, E2);
    const nb = $('#tr-next'); if (nb) nb.classList.toggle('wait', !trDone(ph, E2));
    trOks(ph, E2).forEach((ok, i) => { const qd = $(`.tr-q[data-i="${i}"]`); if (!qd) return; qd.classList.toggle('ok', !!ok); const m = qd.querySelector('.tr-ok'); if (m) m.hidden = !ok; });
    if (E2.err && trDone(ph, E2)) { E2.err = ''; const e = $('#tr-err'); if (e) e.remove(); }
  }
  function trGo(n) {
    const E2 = engS(); E2.ph = Math.max(1, Math.min(5, n)); E2.err = ''; ui.trMap = false;
    if (E2.ph < 5 && (E2.phase === 'review' || E2.phase === 'ident')) E2.phase = 'chat';
    if (S.view !== 'trail') go('trail'); else { render(); window.scrollTo(0, 0); }
  }
  function trNext() {
    const E2 = engS(), ph = trPh(E2);
    if (!trDone(ph, E2)) { E2.err = t('eng.need.' + TR_STEP[ph - 1]); render(true); const b = $('#tr-next'); if (b) { flash(b, 'shake'); b.focus(); } return; }
    micDrop('tr-idea'); micDrop('tr-where');
    trGo(ph + 1);
  }
  /* From the trail to the chat: the chat picks up at the first open question, with what the trail already has. */
  function trToChat() {
    const E2 = engS();
    if (E2.phase === 'ident') E2.phase = 'review';
    if (!E2.ai && E2.phase === 'chat') { const nx = IDX.firstOpen(E2.ans); if (nx !== E2.step) engAsk(E2, nx); }
    save(); go('eng'); engFocus();
  }
  function engHTML() {
    if (!IDX || !repo) return `${fcrBackH()}<p class="mut">${t('fcr.noeng')}</p>`;
    const E2 = engS();
    const log = `<div class="eng-log" id="eng-log" aria-live="polite">${E2.msgs.map((m, i) => m.role === 'engineer' ? `<div class="eng-m e">${HAT('xs')}<div class="eng-mt"><p>${esc(m.text)}</p>${sayBtn('eng:' + i)}</div></div>` : `<div class="eng-m u"><p>${esc(m.text)}</p></div>`).join('')}${ui.engBusy && E2.phase === 'chat' ? `<div class="eng-m e">${HAT('xs')}<p><span class="spin"></span>${t('eng.think')}</p></div>` : ''}</div>`;
    const body = E2.phase === 'sent' ? engSentHTML(E2) : E2.phase === 'ident' ? engReviewMini(E2) + engIdentHTML(E2) : E2.phase === 'review' ? (E2.msgs.length ? log : '') + engReviewHTML(E2) : log + engReadyHTML(E2) + engInputHTML(E2);
    return `<div class="bar2"><button class="back" data-a="fcr">${ICON.back}<span>${t('fcr.h1')}</span></button><span class="grow"></span>${E2.phase !== 'sent' && !E2.pre && doorOn('steps') ? `<button class="chip" data-a="tr-back">${esc(t('tr.mapb'))}</button>` : ''}${E2.phase !== 'sent' ? `<button class="chip" data-a="eng-new">${t('eng.restart')}</button>` : ''}</div>
      <section class="eng-hd">${HAT()}<div class="grow"><h1 class="ttl1">${t('eng.t')}</h1><p class="sm mut">${E2.pre ? t('eng.m.form') : t(E2.ai ? 'eng.m.ai' : 'eng.m.guided')}</p></div>${E2.phase === 'sent' ? '' : `<button class="chip eng-rd${S.engRead ? ' on' : ''}" data-a="eng-read" aria-pressed="${!!S.engRead}">${ICON.speaker}<span>${t('eng.read')}</span></button>`}</section>
      <div class="eng">${body}</div>`;
  }
  /* V8.2: the four things the Engineer asks, filled from the answers the app holds. The idea alone is enough to send. */
  function engReadyHTML(E2) {
    const a = E2.ans, st = IDX.ENG_STEPS.map((s) => IDX.stepDone(s, a)), n = st.filter(Boolean).length, ok = st[0];
    const fill = ok ? 100 : Math.round(90 * (n / st.length));
    const no = !ok && ui.engNo ? `<p class="wa-note gen-no" id="eng-no" role="status">${esc(t('eng.gen.no'))}</p>` : '';
    return `<div class="eng-gen" id="eng-rd"><button class="chip res gen${ok ? ' go' : ''}" id="eng-gen" data-a="${ok ? 'eng-rv' : 'eng-no'}" style="--p:${fill}%" aria-label="${esc(t('gen.aria', t('eng.rd.go'), Math.round((n / st.length) * 100)))}"${ui.engBusy && ok ? ' disabled' : ''}><i aria-hidden="true"></i><span>${ICON.check}${esc(t('eng.rd.go'))}</span></button>${no}</div>`;
  }

  function engReviewMini(E2) {
    const d = engDraftNow();
    return `<section class="card eng-mini"><b>${esc(d.title)}</b><p class="sm">${esc(engImpact(d))}</p><p class="sm mut">${esc(orgLabel(d.estimateOrigin))}</p></section>`;
  }
  const fcrBackH = () => `<div class="bar2"><button class="back" data-a="fcr">${ICON.back}<span>${t('fcr.h1')}</span></button></div>`;

  /* ---------- Acompanhar minha ideia: status and comments by protocol, no login ---------- */
  function trackHTML() {
    const T = ui.trk || (ui.trk = { code: '', res: null, err: '', busy: false });
    const mine = (S.mine || []).slice(0, 8);
    const R = T.res;
    const res = R ? `<section class="card trk-r" aria-labelledby="trk-rt"><div class="trk-h"><b id="trk-rt">${esc(R.protocol)}</b><span class="kbs s-${R.status}">${esc(stLabel(R.status))}</span></div><p>${esc(R.title)}</p>${pathHTML(R.status)}
        <ol class="trk-tl">${R.statusHistory.slice().reverse().map((h) => `<li><span class="kbs s-${h.status}">${esc(stLabel(h.status))}</span><small class="mut">${esc(dt(h.date))}${h.author ? ' · ' + esc(h.author) : ''}</small>${h.note ? `<p>${esc(h.note)}</p>` : ''}</li>`).join('')}</ol></section>` : '';
    return `<div class="bar2"><button class="back" data-a="fcr">${ICON.back}<span>${t('fcr.h1')}</span></button></div>
      <section class="fcr-top"><span class="kick">${esc(t('m.fcr'))}</span><h1 class="ttl1">${t('trk.t')}</h1><p class="lead">${t('trk.lead')}</p></section>
      <form id="trk-form" class="card trk-f" novalidate><label class="fld"><span class="sm mut">${t('trk.code')}</span><div class="in"><input id="trk-in" data-ik="code" autocapitalize="characters" autocomplete="off" placeholder="CR-${new Date().getFullYear()}-001" value="${esc(T.code)}" aria-label="${esc(t('trk.code'))}"></div></label>
        <button class="btn pri" type="submit"${T.busy ? ' disabled' : ''}>${T.busy ? '<span class="spin"></span>' : ''}<span>${t('trk.go')}</span></button>
        ${T.err ? `<p class="lg-err" role="alert">${esc(T.err)}</p>` : ''}</form>
      ${res}
      ${mine.length ? `<p class="sm mut">${t('trk.mine')}</p><div class="chips">${mine.map((x) => `<button class="chip" data-a="trk-pick" data-v="${esc(x.p)}">${esc(x.p)}</button>`).join('')}</div>` : ''}
      ${repoNote()}`;
  }
  async function trkGo(code) {
    const T = ui.trk || (ui.trk = { code: '', res: null, err: '', busy: false });
    if (code != null) T.code = code;
    const p = IDX.parseProtocol(T.code);
    if (!p) { T.err = t('trk.bad'); T.res = null; render(true); return; }
    T.code = p; T.busy = true; T.err = ''; render(true);
    try { const r = await repo.lookup(p); T.res = r; if (!r) T.err = t('trk.none', p); } catch (err) { T.res = null; T.err = t('trk.fail'); }
    T.busy = false; if (S.view === 'track') render(true);
  }

  /* ---------- Kanban de Ideias (person in charge only) ---------- */
  const kbS = () => ui.kb || (ui.kb = { list: null, busy: false, err: '', open: null, edit: null, msg: '' });
  const kbFind = (p) => (kbS().list || []).find((x) => x.protocol === p);
  function kbLoad() {
    const K = kbS();
    if (!repo) return;
    K.busy = true; K.err = '';
    repo.list().then((L) => { K.list = Array.isArray(L) ? L : []; }, (err) => { K.err = t(err && err.code === 'auth' ? 'kb.e.auth' : 'kb.e.load'); if (err && err.code === 'auth') { respOut(); } })
      .then(() => { K.busy = false; if (RESP_VIEWS.includes(S.view)) render(true); });
  }
  function kbTabs() {
    const tab = (v, lab) => `<button class="sdt${S.view === v ? ' on' : ''}" data-a="${v}" aria-current="${S.view === v ? 'page' : 'false'}">${lab}</button>`;
    return `<div class="bar2"><button class="back" data-a="home">${ICON.back}<span>${t('menu')}</span></button><span class="grow"></span><button class="chip" data-a="kb-reload">${t('kb.reload')}</button><button class="chip" data-a="logout">${t('kb.out')}</button></div>
      <div class="kbtabs" role="navigation">${tab('kanban', t('kb.t'))}${tab('stats', t('stt.t'))}${tab('ideacfg', t('cf.tab'))}</div>`;
  }
  function kbCard(i) {
    const F = i.financials || {};
    const sv = F.annualSaving != null && F.annualSaving > 0 ? (F.validated || i.status === 'implantada' ? '' : '≈ ') + moneyI(F.annualSaving, F.cur) + t('kb.peryr') : t('kb.val');
    return `<article class="kbc" draggable="true" data-p="${esc(i.protocol)}">
      <div class="kbc-h"><b class="kbc-p">${esc(i.protocol)}</b><span class="kbc-b ${i.submissionMode === 'direct_form' ? 'f' : 'e'}">${t(i.submissionMode === 'direct_form' ? 'kb.b.form' : 'kb.b.eng')}</span></div>
      <button class="kbc-t" data-a="kb-open" data-v="${esc(i.protocol)}">${esc(i.title)}</button>
      <small class="mut">${esc([i.sector || '—', i.authorName || IDX.ANON].join(' · '))}</small>
      <span class="kbc-o${i.estimateOrigin === 'Estimativa informal' && !F.validated ? ' inf' : ''}">${esc(orgLabel(i.estimateOrigin))}${F.validated ? ' · ' + t('kb.ok') : ''}</span>
      <b class="kbc-s">${esc(sv)}</b>
      <label class="kbc-st"><span class="sm mut">${t('kb.st')}</span><select class="sel" data-kk="st" data-p="${esc(i.protocol)}" aria-label="${esc(t('kb.st.of', i.protocol))}">${IDX.STATUSES.map((s) => `<option value="${s}"${s === i.status ? ' selected' : ''}>${esc(stLabel(s))}</option>`).join('')}</select></label>
      ${i.linkedBusinessCaseId ? `<small class="kbc-l">${t('kb.linked')}</small>` : ''}
      <button class="kbc-go" data-a="kb-open" data-v="${esc(i.protocol)}" aria-label="${esc(t('kb.go.of', i.protocol))}">${t('kb.go')}</button></article>`;
  }
  function kanbanHTML() {
    const K = kbS();
    if (K.list == null && !K.busy && !K.err) kbLoad();
    const L = K.list || [];
    const cols = IDX.STATUSES.map((s) => { const it = L.filter((i) => i.status === s); return `<section class="kbcol" data-st="${s}" aria-label="${esc(stLabel(s))}"><h2><span class="kbs s-${s}">${esc(stLabel(s))}</span><b>${it.length}</b></h2>${it.map(kbCard).join('') || `<p class="sm mut">${t('kb.empty')}</p>`}</section>`; }).join('');
    return `${kbTabs()}
      <section class="fcr-top"><span class="kick">${t('gate.resp')}</span><h1 class="ttl1">${t('kb.t')}</h1><p class="lead">${t('kb.lead')}</p></section>
      ${repoNote()}
      <p class="sm" id="kb-msg" role="status">${esc(K.msg || '')}</p>
      ${K.err ? `<p class="lg-err" role="alert">${esc(K.err)}</p>` : ''}
      ${K.list == null ? `<p class="mut"><span class="spin"></span>${t('kb.loading')}</p>` : `<div class="kb">${cols}</div>`}
      ${K.open ? kbDrawerHTML() : ''}`;
  }
  function kbOpen(p) {
    const i = kbFind(p), K = kbS();
    if (!i) return;
    const F = i.financials || {}, s = (v) => (v == null ? '' : String(v));
    K.open = p; K.msg = '';
    K.edit = { title: i.title, sector: i.sector, summary: i.summary, origin: i.estimateOrigin, current: s(F.current), future: s(F.future), qty: s(F.qty), oneTime: s(F.oneTime), cur: F.cur || 'BRL', validated: !!F.validated, pending: (i.validationPending || []).join('\n'), processTag: i.processTag || '', companyId: i.companyId || '', status: i.status, note: '' };
    render(true);
    const f = $('[data-kk="e.title"]'); if (f) f.focus();
  }
  function kbDrawerHTML() {
    const K = kbS(), i = kbFind(K.open), E2 = K.edit, r = resp();
    if (!i || !E2) return '';
    const fld = (k, lab, o) => {
      o = o || {};
      const inp = o.sel ? `<select class="sel" data-kk="e.${k}" aria-label="${esc(lab)}">${o.sel.map(([v, tx]) => `<option value="${esc(v)}"${String(E2[k]) === String(v) ? ' selected' : ''}>${esc(tx)}</option>`).join('')}</select>`
        : o.area ? `<textarea class="fcr-ta" data-kk="e.${k}" rows="${o.rows || 3}" aria-label="${esc(lab)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>${esc(E2[k])}</textarea>`
        : `<div class="in"><input type="${o.num ? 'number' : 'text'}" data-kk="e.${k}" value="${esc(E2[k])}"${o.num ? ' inputmode="decimal" min="0" step="any"' : ''} aria-label="${esc(lab)}">${o.unit ? `<span class="u">${esc(o.unit)}</span>` : ''}</div>`;
      return `<label class="fld"><span class="sm mut">${esc(lab)}</span>${inp}</label>`;
    };
    const F = i.financials || {}, cu = E2.cur, sv = IDX.computeFinancials({ cur: cu, current: E2.current, future: E2.future, qty: E2.qty, oneTime: E2.oneTime });
    const conv = (i.rawConversation || []).length ? `<details class="kbd-cv"><summary>${t('kb.conv', i.rawConversation.length)}</summary>${i.rawConversation.map((m) => `<p class="sm"><b>${esc(m.role === 'engineer' ? t('eng.t.s') : i.authorName || IDX.ANON)}:</b> ${esc(m.text)}</p>`).join('')}</details>` : '';
    const linked = i.linkedBusinessCaseId && S.cases.find((c) => c.id === i.linkedBusinessCaseId);
    return `<div class="kbd-bg"><div class="kbd" role="dialog" aria-modal="true" aria-labelledby="kbd-t">
      <div class="kbd-h"><div><span class="kick">${esc(i.protocol)} · ${t(i.submissionMode === 'direct_form' ? 'kb.b.form' : 'kb.b.eng')}</span><h2 id="kbd-t">${esc(i.title)}</h2></div><button class="hb" data-a="kb-close" aria-label="${esc(t('lg.x'))}">✕</button></div>
      <p class="sm mut">${esc(t('kb.by', i.authorName || IDX.ANON, i.sector || '—', dt(i.createdAt)))}${i.contact ? ' · ' + esc(i.contact) : ''}</p>
      <div class="fcr-g2">${fld('title', t('fcr.title'))}${fld('sector', t('eng.id.sector'))}</div>
      ${fld('summary', t('eng.rv.what'), { area: 1, rows: 3 })}${conv}
      <h3 class="fcr-h3">${t('kb.nums')}</h3>
      <div class="fcr-g2">${fld('current', t('eng.c.now'), { num: 1, unit: cu })}${fld('future', t('eng.c.after'), { num: 1, unit: cu })}${fld('qty', t('kb.qty'), { num: 1 })}${fld('oneTime', t('kb.one'), { num: 1, unit: cu })}${fld('cur', t('fcr.ccy'), { sel: FCR_CURS.map((k) => [k, k]) })}${fld('origin', t('eng.rv.orig'), { sel: IDX.ORIGINS.map((o) => [o, orgLabel(o)]) })}</div>
      <p class="sm kbd-sv">${esc(sv.annualSaving == null ? t('kb.val') : t('kb.sv', moneyI(sv.annualSaving, cu), sv.paybackMonths == null ? '—' : nf(sv.paybackMonths, 1)))}</p>
      <label class="fcr-ck"><input type="checkbox" data-kk="e.validated"${E2.validated ? ' checked' : ''}><span>${t('kb.validated')}</span></label>
      ${fld('pending', t('kb.pending'), { area: 1, rows: 3, ph: t('kb.pending.ph') })}
      <details class="kbd-fu"><summary>${t('kb.future')}</summary><div class="fcr-g2">${fld('processTag', t('kb.ptag'))}${fld('companyId', t('kb.cid'))}</div></details>
      <h3 class="fcr-h3">${t('kb.fb')}</h3>
      <div class="fcr-g2">${fld('status', t('kb.st'), { sel: IDX.STATUSES.map((s) => [s, stLabel(s)]) })}</div>
      ${fld('note', t('kb.note'), { area: 1, rows: 3, ph: t('kb.note.ph') })}
      <p class="sm mut">${t('kb.note.h')}</p>
      <div class="eng-acts"><button class="btn pri" data-a="kb-save"${K.busy ? ' disabled' : ''}>${ICON.check}<span>${t('kb.save')}</span></button>
        <button class="btn" data-a="kb-promote"${K.busy ? ' disabled' : ''}>${ICON.flow || ICON.table}<span>${t('kb.promote')}</span></button>
        ${linked ? `<button class="btn ghost" data-a="open" data-v="${esc(linked.id)}">${t('kb.open.case')}</button>` : ''}
        ${r && r.role === 'admin' ? `<button class="btn ghost" data-a="kb-del" data-v="${esc(i.protocol)}">${ICON.trash}<span>${t('kb.del')}</span></button>` : ''}</div>
      <p class="sm" role="status">${esc(K.msg || '')}</p>
      <h3 class="fcr-h3">${t('kb.hist')}</h3><ol class="trk-tl">${i.statusHistory.slice().reverse().map((h) => `<li><span class="kbs s-${h.status}">${esc(stLabel(h.status))}</span><small class="mut">${esc(dt(h.date))}${h.author ? ' · ' + esc(h.author) : ''}</small>${h.note ? `<p>${esc(h.note)}</p>` : ''}</li>`).join('')}</ol>
    </div></div>`;
  }
  function kbPut(n) { const K = kbS(), j = (K.list || []).findIndex((x) => x.protocol === n.protocol); if (j >= 0) K.list[j] = n; else (K.list = K.list || []).unshift(n); }
  function kbMove(p, st) {
    const K = kbS(), i = kbFind(p);
    if (!i || !IDX.STATUSES.includes(st) || i.status === st) return;
    K.busy = true;
    repo.update(p, { status: st }, respName()).then((n) => { kbPut(n); K.msg = t('kb.moved', p, stLabel(st)); }, () => { K.msg = t('kb.e.save'); })
      .then(() => { K.busy = false; render(true); });
  }
  function kbSave() {
    const K = kbS(), E2 = K.edit, p = K.open;
    if (!E2 || !p || K.busy) return;
    const before = kbFind(p), nh = before ? before.statusHistory.length : 0;
    const patch = { title: E2.title, sector: E2.sector, summary: E2.summary, estimateOrigin: E2.origin, current: E2.current, future: E2.future, qty: E2.qty, oneTime: E2.oneTime, cur: E2.cur, validated: !!E2.validated,
      validationPending: String(E2.pending || '').split('\n').map((x) => x.trim()).filter(Boolean), processTag: E2.processTag, companyId: E2.companyId, status: E2.status, note: E2.note };
    K.busy = true; render(true);
    repo.update(p, patch, respName()).then((n) => { kbPut(n); E2.note = ''; K.msg = t(n.statusHistory.length > nh ? 'kb.saved.c' : 'kb.saved'); }, () => { K.msg = t('kb.e.save'); })
      .then(() => { K.busy = false; render(true); });
  }
  /* Promote: a Make or Buy draft in the main FastBC flow, pre-filled from the idea, linked back to it. */
  function kbPromote(p) {
    const K = kbS(), i = kbFind(p);
    if (!i || K.busy) return;
    const F = i.financials || {}, name = i.protocol + ' · ' + i.title;
    let n;
    if (F.form && FC) n = fcrCase(fcrMig(clone(F.form)), name);
    else {
      const one = +F.oneTime || 0;
      n = addCase(mk('mob', { Ca: +F.current || 0, Cp: +F.future || 0, V: +F.qty || 0, per: 'y', LT: 0 }, { capex: { on: one > 0, items: one > 0 ? [item(t('kb.inv'), one)] : [] } },
        { example: false, name, cur: F.cur || 'BRL', r: FCR_APP_RATE, H: 3 }));
    }
    K.busy = true;
    const open = () => { K.busy = false; K.open = null; S.cid = n.id; S.step = 0; ui.adv = null; ui.side = 'p'; ui.cmpOpen = false; go('setup'); };
    repo.update(p, { linkedBusinessCaseId: n.id }, respName()).then((x) => kbPut(x), () => {}).then(open);
  }

  /* ---------- Estatísticas (person in charge only), from the cards that exist ---------- */
  function statsHTML() {
    const K = kbS();
    if (K.list == null && !K.busy && !K.err) kbLoad();
    if (K.list == null) return `${kbTabs()}<p class="mut"><span class="spin"></span>${t('kb.loading')}</p>`;
    const rank = ui.stRank === 'implanted' ? 'implanted' : 'count', s = IDX.ideaStats(K.list, rank);
    const tile = (lab, v, sub) => `<div class="stt-k"><small>${esc(lab)}</small><b>${esc(v)}</b>${sub ? `<small class="mut">${esc(sub)}</small>` : ''}</div>`;
    const sums = (o) => { const k = Object.keys(o); return k.length ? k.map((c) => moneyI(o[c], c)).join(' + ') : moneyI(0, curDef()); };
    const bars = (rows) => { const mx = Math.max(1, ...rows.map((r) => r.n)); return `<div class="sbars">${rows.map((r) => `<div class="sbar"><span>${esc(r.label)}</span><i aria-hidden="true"><em class="${r.cls || ''}" style="width:${Math.round((r.n / mx) * 100)}%"></em></i><b>${r.n}</b></div>`).join('')}</div>`; };
    const rk = s.ranking.length ? `<ol class="stt-rk">${s.ranking.map((p) => `<li><b>${esc(p.name)}</b><span class="mut sm">${esc(t('stt.rk.n', p.n, p.implanted))}</span></li>`).join('')}</ol>` : `<p class="sm mut">${t('stt.rk.none')}</p>`;
    return `${kbTabs()}
      <section class="fcr-top"><span class="kick">${t('gate.resp')}</span><h1 class="ttl1">${t('stt.t')}</h1><p class="lead">${t('stt.lead')}</p></section>
      ${repoNote()}
      <div class="stt-ks">${tile(t('stt.total'), nf(s.total))}${tile(t('stt.rev'), nf(s.inReview), t('stt.rev.d', s.byStatus.em_analise, s.byStatus.em_teste))}${tile(t('stt.impl'), nf(s.implanted))}${tile(t('stt.rate'), pct(s.implRate), t('stt.appr', pct(s.approvalRate)))}</div>
      <section class="card"><h2>${t('stt.sv')}</h2><div class="stt-sv"><div><small>${t('stt.sv.est')}</small><b>${esc(sums(s.savingEstimated))}</b><small class="mut">${t('stt.sv.est.d')}</small></div><div class="ok"><small>${t('stt.sv.val')}</small><b>${esc(sums(s.savingValidated))}</b><small class="mut">${t('stt.sv.val.d')}</small></div></div></section>
      <section class="card"><h2>${t('stt.bysec')}</h2>${s.bySector.length ? bars(s.bySector.map((x) => ({ label: x.sector, n: x.n }))) : `<p class="sm mut">${t('kb.empty')}</p>`}</section>
      <section class="card"><h2>${t('stt.byst')}</h2>${bars(IDX.STATUSES.map((x) => ({ label: stLabel(x), n: s.byStatus[x], cls: 's-' + x })))}</section>
      <section class="card"><h2>${t('stt.rk')}</h2><div class="chips" role="group" aria-label="${esc(t('stt.rk'))}"><button class="chip${rank === 'count' ? ' on' : ''}" data-a="st-rank" data-v="count" aria-pressed="${rank === 'count'}">${t('stt.rk.c')}</button><button class="chip${rank === 'implanted' ? ' on' : ''}" data-a="st-rank" data-v="implanted" aria-pressed="${rank === 'implanted'}">${t('stt.rk.i')}</button></div>${rk}<p class="sm mut">${t('stt.rk.h')}</p></section>`;
  }

  /* Typing in the new screens: store, repaint only what must change. */
  function ideaInput(el, chg) {
    const k = el.dataset.ek, kk = el.dataset.kk, ik = el.dataset.ik, v = el.type === 'checkbox' ? el.checked : el.value;
    if (k) {
      const E2 = engS();
      if (k === 'draft') { E2.draft = v; if (micOn(el.id)) micS.base = v; save(); return; }
      if (k.indexOf('id.') === 0) { E2.id[k.slice(3)] = v; save(); return; }
      if (k === 'title') { if (E2.pre) E2.pre.title = v; else E2.ans.title = v; save(); return; }
      if (k === 'origin') { if (chg) { engSetOrigin(v); save(); render(true); } return; }
      E2.ans = IDX.sanitizeAnswers({ [k]: v }, E2.ans); save(); return;
    }
    if (ik) { kbS(); (ui.trk || (ui.trk = { code: '', res: null, err: '', busy: false })).code = v; return; }
    if (kk) {
      if (kk === 'st') { if (chg) kbMove(el.dataset.p, v); return; }
      const K = kbS(); if (!K.edit) return;
      K.edit[kk.slice(2)] = v;
      if (chg && (kk === 'e.cur' || kk === 'e.current' || kk === 'e.future' || kk === 'e.qty' || kk === 'e.oneTime')) { const p = $('.kbd-sv'); if (p) { const sv = IDX.computeFinancials({ cur: K.edit.cur, current: K.edit.current, future: K.edit.future, qty: K.edit.qty, oneTime: K.edit.oneTime }); p.textContent = sv.annualSaving == null ? t('kb.val') : t('kb.sv', moneyI(sv.annualSaving, K.edit.cur), sv.paybackMonths == null ? '—' : nf(sv.paybackMonths, 1)); } }
    }
  }
  function ideaAct(a, v, b) {
    switch (a) {
      case 'door-op': setOp(true); ui.gate = null; S.view = 'fcrh'; render(); window.scrollTo(0, 0); return true;
      case 'door-resp': ui.gate = 'resp'; ui.resp = null; render(); { const f = $('#rs-e'); if (f) f.focus(); } return true;
      case 'door-exit': setOp(false); ui.gate = null; S.view = 'home'; render(); return true;
      case 'resp-back': ui.gate = null; ui.resp = null; if (!resp()) S.view = 'home'; render(); return true;
      case 'resp-tab': if (ui.resp) { ui.resp.tab = ui.resp.tab === 'up' ? 'in' : 'up'; ui.resp.err = ''; } render(true); return true;
      case 'fcr-form': if (!doorOn('form')) { go('fcrh'); return true; } ui.fcrErr = false; go('fcr'); window.scrollTo(0, 0); return true;
      case 'eng': if (!doorOn('engineer')) { go('fcrh'); return true; } if (!S.eng || S.eng.phase === 'sent' || S.eng.pre) engReset(); go('eng'); engFocus(); return true;
      case 'trail': { if (!doorOn('steps')) { go('fcrh'); return true; } if (!S.eng || S.eng.phase === 'sent' || S.eng.pre) engReset(); const E2 = engS(); ui.trMap = false; E2.err = ''; if (!(E2.ph >= 1)) E2.ph = trFirst(E2); go('trail'); return true; }
      case 'tr-go': trGo(+v); return true;
      case 'tr-next': trNext(); return true;
      case 'tr-map': ui.trMap = true; engS().err = ''; render(); window.scrollTo(0, 0); return true;
      case 'tr-back': { const E2 = engS(); E2.ph = trFirst(E2); ui.trMap = true; if (E2.ph === 5 && E2.phase === 'chat') E2.phase = 'review'; go('trail'); return true; }
      case 'tr-chat': trToChat(); return true;
      case 'tr-new': micHalt(); ui.engBusy = false; ui.engNo = false; engReset(); engS().ph = 1; ui.trMap = false; render(); window.scrollTo(0, 0); return true;
      case 'tr-invunk': { const E2 = engS(); E2.invUnk = !E2.invUnk; if (E2.invUnk) E2.ans.investment = null; save(); render(true); return true; }
      case 'eng-new': micHalt(); if (tts && /^eng:/.test(sayKey || '')) { tts.stop(); sayKey = null; } if (engCtl) engCtl.abort(); ui.engBusy = false; ui.engNo = false; engReset(); render(); return true;
      case 'eng-guided': { const E2 = engS(); E2.ai = false; E2.msgs.push({ role: 'engineer', text: t('eng.guided.on') }); engAsk(E2, IDX.firstOpen(E2.ans)); save(); render(true); engFocus(); return true; }
      case 'eng-send': engSendAI(); return true;
      case 'eng-read': {
        S.engRead = !S.engRead; save();
        const bb = $('[data-a=eng-read]'); if (bb) { bb.classList.toggle('on', S.engRead); bb.setAttribute('aria-pressed', String(S.engRead)); }
        if (!S.engRead) { if (tts && /^eng:/.test(sayKey || '')) { tts.stop(); sayKey = null; paintSay(); } } else engAutoSay();
        return true;
      }
      case 'eng-next': engNext(); return true;
      case 'eng-waste': { const w = engS().ans.waste, i = w.indexOf(v); if (i >= 0) w.splice(i, 1); else w.push(v); save(); render(true); return true; }
      case 'eng-unk': { const A = engS().ans; A.freqUnknown = !A.freqUnknown; if (A.freqUnknown) A.freqN = null; save(); render(true); return true; }
      case 'eng-adapt': engS().ans.adapt = v; save(); render(true); return true;
      case 'eng-orig': engS().ans.originChoice = v; save(); render(true); return true;
      case 'eng-ok': { const E2 = engS(), d = engDraftNow(); if (!d.title && !d.summary) { E2.err = t('eng.err.empty'); render(true); return true; } E2.phase = 'ident'; E2.err = ''; save(); render(true); { const f = $('[data-ek="id.name"]'); if (f) f.focus(); } return true; }
      case 'eng-rv': engS().phase = 'review'; save(); render(true); return true;
      case 'eng-no': ui.engNo = true; render(true); { const g = $('#eng-gen'); if (g) { flash(g, 'shake'); g.focus(); } } return true;
      case 'eng-fix': {
        const E2 = engS();
        if (E2.pre) { go('fcr'); return true; }
        if (E2.ai) { E2.phase = 'chat'; E2.msgs.push({ role: 'engineer', text: t('eng.fix.ai') }); save(); render(true); engFocus(); { const f = $('#eng-in'); if (f) f.focus(); } return true; }
        ui.engFix = !ui.engFix; render(true); return true;
      }
      case 'eng-fixs': { const E2 = engS(); ui.engFix = false; E2.phase = 'chat'; E2.fixing = true; engAsk(E2, v); save(); render(true); engFocus(); return true; }
      case 'eng-submit': engSubmit(); return true;
      case 'eng-copy': {
        const code = (engS().receipt || {}).protocol || '';
        const ok = () => { ui.engCopied = true; render(true); };
        try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(ok, () => {}); } catch (e) { /* no clipboard */ }
        const el = $('#eng-code'); if (el && window.getSelection) { const r = document.createRange(); r.selectNodeContents(el); const s2 = window.getSelection(); s2.removeAllRanges(); s2.addRange(r); }
        return true;
      }
      case 'track': ui.trk = { code: v || (ui.trk && ui.trk.code) || '', res: null, err: '', busy: false }; go('track'); if (v) trkGo(v); return true;
      case 'trk-pick': trkGo(v); return true;
      case 'pnl': bdS().at = 0; go('pnl'); return true;
      case 'bd-reload': bdLoad(true); render(true); return true;
      case 'cf-save': cfgSave(); return true;
      case 'ideacfg': ui.menu = false; ui.cfgE = null; if (S.view !== a) go(a); return true;
      case 'kanban': case 'stats': ui.menu = false; if (S.view !== a) { if (!RESP_VIEWS.includes(S.view)) kbS().list = null; go(a); } return true;
      case 'kb-reload': kbS().list = null; kbS().msg = ''; kbLoad(); render(true); return true;
      case 'kb-open': kbOpen(v); return true;
      case 'kb-close': kbS().open = null; kbS().edit = null; render(true); return true;
      case 'kb-save': kbSave(); return true;
      case 'kb-promote': kbPromote(kbS().open); return true;
      case 'kb-del': twoTap(b, 'kb.del.sure', () => { const K = kbS(); repo.remove(v).then(() => { K.list = (K.list || []).filter((x) => x.protocol !== v); K.open = null; K.msg = t('kb.deleted', v); }, () => { K.msg = t('kb.e.save'); }).then(() => render(true)); }); return true;
      case 'st-rank': ui.stRank = v; render(true); return true;
      default: return false;
    }
  }
  app.addEventListener('dragstart', (ev) => { const c = ev.target && ev.target.closest && ev.target.closest('.kbc'); if (c && ev.dataTransfer) { ev.dataTransfer.setData('text/plain', c.dataset.p); ev.dataTransfer.effectAllowed = 'move'; } });
  app.addEventListener('dragover', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('.kbcol')) ev.preventDefault(); });
  app.addEventListener('drop', (ev) => { const col = ev.target && ev.target.closest && ev.target.closest('.kbcol'); if (!col || !ev.dataTransfer) return; ev.preventDefault(); const p = ev.dataTransfer.getData('text/plain'); if (p) kbMove(p, col.dataset.st); });
  document.addEventListener('submit', (ev) => {
    if (ev.target && ev.target.id === 'resp-form') { ev.preventDefault(); respGo(); }
    if (ev.target && ev.target.id === 'trk-form') { ev.preventDefault(); const el = $('#trk-in'); trkGo(el ? el.value : ''); }
  });
  app.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.id === 'eng-in' && (ev.ctrlKey || ev.metaKey || (!ev.shiftKey && matchMedia('(hover: hover) and (pointer: fine)').matches))) { ev.preventDefault(); act(engS().ai ? 'eng-send' : 'eng-next'); }
  });


  /* ---------- boot ---------- */
  function fresh() {
    const pt = typeof navigator !== 'undefined' && /^pt/i.test(navigator.language || '');
    return { v: 2, skin: 'night', lang: pt ? 'pt' : 'en', view: 'home', cid: null, chid: null, step: 0, cases: [], ch: {}, live: {} };
  }
  function start(d) {
    S = (d && d.S && d.S.v === 2 && d.S) || load() || fresh();
    if (S.view === 'chal' && !chDef(S.chid)) S.view = 'home';
    if ((S.view === 'case' || S.view === 'setup' || S.view === 'agent') && !S.cases.find((x) => x.id === S.cid)) S.view = 'home';
    if (!inClaudeV || voiceChecked) initVoice();
    const br = $('.brand'); if (br) br.innerHTML = brandEmblem(34) + '<span>Fast <em>BC</em></span>';
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
    if (auth) auth.onChange(() => paintUser());
    if (auth && auth.cloud) {
      auth.fromRedirect().then((ty) => {
        if (ty === 'recovery') { openLogin('', 'newpw'); return; }
        if (user()) afterSignIn(); else initBilling();
      }, () => { if (user()) afterSignIn(); else initBilling(); });
      window.addEventListener('online', () => syncLater());
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncLater(); });
    }
    if (snapEntry) { S.view = 'fcrv'; ui.snapV = { state: 'wait' }; } else if (S.view === 'fcrv') S.view = 'home';
    render();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
  function agentReady(a) {
    agent = a || null; agentChecked = true;
    if (S && (S.view === 'new' || S.view === 'agent')) render(true);
    else if (S && S.view === 'setup') renderAdv();
  }
  const AG = self.FBCAgent;
  if (IDX) IDX.detectRepo({ inClaude: inClaudeV }).then((r) => { if (r) { repo = r; ui.pnl = null; cfgLoad(); if (snapEntry) snapLoad(); else if (S) render(true); } }, () => { if (snapEntry) snapLoad(); });
  cfgLoad();
  if (window.claude && window.claude.use) {
    window.claude.use('downloads').then((x) => { dl = x; }).catch(() => {});
    Promise.all([window.claude.use('dictation').catch(() => null), window.claude.use('tts').catch(() => null)]).then(([d, v]) => {
      sttNs = d || null; ttsNs = v || null; voiceChecked = true;
      if (tts && !(briefState && briefState.speaking)) { tts.stop(); tts = null; }
      initVoice(); paintMic();
    });
    window.claude.use('sample').then((x) => {
      smp = x || null;
      if (smp && smp.limits) smp.limits().then((l) => { advWeb = !!(l && l.webSearch); }).catch(() => {});
      if (S && S.view === 'setup') renderAdv();
      if (AG) AG.detectAgent({ sample: smp, inClaude: true }).then(agentReady, () => agentReady(null)); else agentReady(null);
    }).catch(() => agentReady(null));
  }
  if (inClaudeV) { /* agent detection runs above */ } else if (AG) AG.detectAgent({ inClaude: false, code: getCode, bearer: () => (cloudOn() ? auth.token() : '') }).then(agentReady, () => agentReady(null));
  else agentReady(null);
}
