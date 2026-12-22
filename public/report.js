/* Fast BC V6: reusable report components. Small pure SVG builders for the decision memo.
   Each function takes plain numbers and labels and returns an SVG string: no page access, no state, same input gives the same drawing. */
(function (root) {
  'use strict';
  const C = { pos: '#0F766E', att: '#B45309', neg: '#B91C1C', tot: '#334155', ink: '#111827', sub: '#334155', mut: '#64748B', div: '#CBD5E1', soft: '#F1F5F9' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r1 = (x) => Math.round((+x || 0) * 10) / 10;
  const fin = (x) => (isFinite(+x) ? +x : 0);
  const lin = (lo, hi, a, b) => { const d = hi - lo || 1; return (v) => a + ((fin(v) - lo) / d) * (b - a); };
  const svg = (w, h, body, aria) => `<svg viewBox="0 0 ${w} ${h}" class="rs" role="img" aria-label="${esc(aria || '')}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
  function tx(x, y, s, o) {
    o = o || {};
    return `<text x="${r1(x)}" y="${r1(y)}"${o.a ? ` text-anchor="${o.a}"` : ''} font-size="${o.fs || 11}" fill="${o.c || C.sub}"${o.w ? ` font-weight="${o.w}"` : ''}>${esc(s)}</text>`;
  }
  const ln = (x1, y1, x2, y2, c, o) => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${c || C.div}" stroke-width="${(o && o.sw) || 1}"${o && o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`;
  const rc = (x, y, w, h, c, o) => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(0, w))}" height="${r1(Math.max(0, h))}" fill="${c}"${o && o.op != null ? ` fill-opacity="${o.op}"` : ''}${o && o.rx ? ` rx="${o.rx}"` : ''}/>`;
  /* Rough text width, used to keep labels apart. */
  const tw = (s, fs) => String(s == null ? '' : s).length * fs * 0.58;
  /* Splits a label in up to two lines of about n characters. */
  function wrap(s, n) {
    s = String(s || '');
    if (s.length <= n) return [s];
    const w = s.split(/\s+/), a = [];
    let cur = '';
    for (const x of w) { if ((cur + ' ' + x).trim().length > n && cur) { a.push(cur); cur = x; } else cur = (cur + ' ' + x).trim(); }
    if (cur) a.push(cur);
    if (a.length > 2) { a[1] = a.slice(1).join(' '); a.length = 2; }
    if (a[1] && a[1].length > n + 2) a[1] = a[1].slice(0, n + 1) + '…';
    return a;
  }
  function ticks(lo, hi, n) {
    const span = hi - lo || 1, raw = span / (n || 4), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    const st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p, out = [];
    for (let v = Math.ceil(lo / st) * st; v <= hi + st * 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
    return out;
  }

  /* NPV bridge: each part at present value, from zero to the NPV. */
  function waterfall(o) {
    const W = 720, H = o.h || 250, L = 14, R = 14, T = 22, B = 46, items = o.items || [], n = items.length + 1;
    let cum = 0;
    const pts = [0];
    for (const x of items) { cum += fin(x.v); pts.push(cum); }
    if (o.total) pts.push(fin(o.total.v));
    const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), y = lin(lo, hi, H - B, T), bw = (W - L - R) / n;
    let body = ln(L, y(0), W - R, y(0), C.mut), c0 = 0;
    items.forEach((x, i) => {
      const v = fin(x.v), a = c0, b = c0 + v, x0 = L + i * bw + bw * 0.16, w = bw * 0.68, col = x.c || (v >= 0 ? C.pos : C.neg);
      body += rc(x0, y(Math.max(a, b)), w, Math.abs(y(a) - y(b)) || 1, col);
      body += tx(x0 + w / 2, y(Math.max(a, b)) - 5, o.fmt(v), { a: 'middle', fs: 10.5, c: col, w: 700 });
      if (i < items.length) body += ln(x0 + w, y(b), x0 + bw, y(b), C.mut, { dash: '2 2' });
      wrap(x.label, 13).forEach((s, k) => (body += tx(x0 + w / 2, H - B + 15 + k * 12, s, { a: 'middle', fs: 10 })));
      c0 = b;
    });
    if (o.total) {
      const v = fin(o.total.v), x0 = L + items.length * bw + bw * 0.16, w = bw * 0.68;
      body += rc(x0, y(Math.max(0, v)), w, Math.abs(y(0) - y(v)) || 1, C.tot);
      body += tx(x0 + w / 2, y(Math.max(0, v)) - 5, o.fmt(v), { a: 'middle', fs: 11, c: C.ink, w: 800 });
      wrap(o.total.label, 13).forEach((s, k) => (body += tx(x0 + w / 2, H - B + 15 + k * 12, s, { a: 'middle', fs: 10, c: C.ink, w: 700 })));
    }
    return svg(W, H, body, o.aria);
  }

  /* Cumulative cash, nominal and discounted, with the lead time band and both paybacks. */
  function cumCash(o) {
    const W = 720, H = o.h || 240, R = 28, T = 16, B = 30, nom = o.nom || [], dis = o.disc || [], N = Math.max(1, nom.length - 1);
    const all = nom.concat(dis).map(fin), lo = Math.min(0, ...all), hi = Math.max(0, ...all), L = Math.max(64, ...ticks(lo, hi, 4).map((v) => tw(o.fmt(v), 9.5) + 12)), x = lin(0, N, L, W - R), y = lin(lo, hi, H - B, T);
    let body = '';
    if (o.lt > 0) body += rc(x(0), T, x(Math.min(N, o.lt)) - x(0), H - B - T, C.att, { op: 0.1 }) + tx(x(Math.min(N, o.lt) / 2), T + 11, o.ltLabel || '', { a: 'middle', fs: 9.5, c: C.att, w: 700 });
    for (const v of ticks(lo, hi, 4)) body += ln(L, y(v), W - R, y(v), v === 0 ? C.mut : '#E2E8F0') + tx(L - 6, y(v) + 3.5, o.fmt(v), { a: 'end', fs: 9.5, c: C.mut });
    for (let m = 0; m <= N; m += 12) body += tx(x(m), H - B + 14, o.xl ? o.xl(m) : String(m), { a: 'middle', fs: 9.5, c: C.mut });
    const path = (a) => a.map((v, m) => `${m ? 'L' : 'M'}${r1(x(m))},${r1(y(v))}`).join('');
    if (dis.length) body += `<path d="${path(dis)}" fill="none" stroke="${C.pos}" stroke-width="2" stroke-dasharray="5 3"/>`;
    body += `<path d="${path(nom)}" fill="none" stroke="${C.ink}" stroke-width="2.2"/>`;
    /* payback labels: the simple one to the left of its line and the discounted one to the right of its own, so they
       read in order (simple, then discounted). Both boxes share one top edge low in the plot, clear of the x axis, on a
       white background so no dashed line runs through the letters. A label that would pass the plot's right edge breaks
       onto two lines; if it still does not fit, or a left label would pass the axis labels, it goes to the other side. */
    const XR = W - R - 4, XL = L + 4, y0 = H - B - 36;
    const mark = (m, lab, col, side) => {
      if (m == null) return ['', ''];
      const xm = x(m), words = String(lab).split(' '), one = [String(lab)], two = words.length > 1 ? [words[0], words.slice(1).join(' ')] : one;
      const wOf = (ls) => Math.max(...ls.map((s) => tw(s, 10))) + 8;
      const fitR = (ls) => xm + 4 + wOf(ls) <= XR, fitL = (ls) => xm - 4 - wOf(ls) >= XL;
      let ls = one, left = side === 'l';
      if (left ? !fitL(one) : !fitR(one)) {
        if (left ? fitL(two) : fitR(two)) ls = two;
        else if (left ? fitR(one) : fitL(one)) left = !left;
        else { ls = two; left = !left; }
      }
      const w = wOf(ls), x0 = left ? xm - 4 - w : xm + 4, h = 4 + ls.length * 12;
      return [ln(xm, T, xm, H - B, col, { dash: '3 3' }) + `<circle cx="${r1(xm)}" cy="${r1(y(0))}" r="3.5" fill="${col}"/>`,
        `<rect x="${r1(x0)}" y="${r1(y0)}" width="${r1(w)}" height="${h}" rx="3" fill="#FFFFFF"/>` +
        ls.map((s, k) => tx(x0 + 4, y0 + 11 + k * 12, s, { fs: 10, c: col, w: 700 })).join('')];
    };
    const m1 = mark(o.pb, o.pbLabel || '', C.ink, 'l'), m2 = mark(o.dpb, o.dpbLabel || '', C.pos, 'r');
    body += m1[0] + m2[0] + m1[1] + m2[1];
    return svg(W, H, body, o.aria);
  }

  /* Tornado: NPV when each input moves across its own range, widest swing on top.
     Labels sit in their own fixed column on the left (right-aligned); the plot starts after the widest low-value text,
     so a negative bar's value never touches the labels. */
  function tornado(o) {
    const rows = o.rows || [], W = 720, rh = 26, T = 22, H = T + rows.length * rh + 18, LC = o.labelW || 165, R0 = 10;
    const all = rows.flatMap((r) => [fin(r.lo), fin(r.hi)]).concat(fin(o.base)), lo = Math.min(...all), hi = Math.max(...all);
    const padL = Math.max(28, ...rows.map((r) => tw(o.fmt(Math.min(fin(r.lo), fin(r.hi))), 9.5))) + 10;
    const padR = Math.max(28, ...rows.map((r) => tw(o.fmt(Math.max(fin(r.lo), fin(r.hi))), 9.5))) + 8;
    const L = LC + 12 + padL, R = R0 + padR, x = lin(lo, hi, L, W - R);
    let body = tx(L, 12, o.lowL || '', { fs: 9.5, c: C.mut }) + tx(W - R, 12, o.highL || '', { a: 'end', fs: 9.5, c: C.mut }) + ln(LC + 6, T - 4, LC + 6, T + rows.length * rh, '#E2E8F0');
    rows.forEach((r, i) => {
      const yy = T + i * rh, a = Math.min(fin(r.lo), fin(r.hi)), b = Math.max(fin(r.lo), fin(r.hi)), bs = fin(o.base), lb = wrap(r.label, 26);
      lb.forEach((s2, k) => (body += tx(LC, yy + (lb.length > 1 ? 10 + k * 11 : 15), s2, { a: 'end', fs: lb.length > 1 ? 10 : 11, c: C.ink })));
      if (a < bs) body += rc(x(a), yy + 4, x(Math.min(b, bs)) - x(a), rh - 9, C.neg, { op: 0.85 });
      if (b > bs) body += rc(x(Math.max(a, bs)), yy + 4, x(b) - x(Math.max(a, bs)), rh - 9, C.pos, { op: 0.85 });
      body += tx(x(a) - 5, yy + 15, o.fmt(a), { a: 'end', fs: 9.5, c: C.mut }) + tx(x(b) + 5, yy + 15, o.fmt(b), { fs: 9.5, c: C.mut });
    });
    body += ln(x(o.base), T - 4, x(o.base), T + rows.length * rh, C.ink, { sw: 1.5 }) + tx(x(o.base), H - 4, o.baseL || '', { a: 'middle', fs: 9.5, c: C.ink, w: 700 });
    return svg(W, H, body, o.aria);
  }

  /* Uncertainty cone: the range of a value at each estimate class, narrowing as the estimate matures; the current class is marked. */
  function cone(o) {
    const st = o.stages || [], W = 720, H = o.h || 190, R = 20, T = 18, B = 34;
    const all = st.flatMap((s) => [fin(s.lo), fin(s.hi)]), lo = Math.min(...all), hi = Math.max(...all), L = Math.max(70, ...ticks(lo, hi, 3).map((v) => tw(o.fmt(v), 9.5) + 12)), x = lin(0, Math.max(1, st.length - 1), L + 40, W - R - 60), y = lin(lo, hi, H - B, T);
    const top = st.map((s, i) => `${r1(x(i))},${r1(y(s.hi))}`), bot = st.map((s, i) => `${r1(x(i))},${r1(y(s.lo))}`).reverse();
    let body = `<polygon points="${top.concat(bot).join(' ')}" fill="${C.tot}" fill-opacity="0.08" stroke="${C.div}"/>`;
    for (const v of ticks(lo, hi, 3)) body += tx(L - 6, y(v) + 3.5, o.fmt(v), { a: 'end', fs: 9.5, c: C.mut }) + ln(L, y(v), W - R, y(v), '#EEF2F6');
    st.forEach((s, i) => {
      const col = s.cur ? C.att : C.tot;
      body += ln(x(i), y(s.hi), x(i), y(s.lo), col, { sw: s.cur ? 4 : 2 }) + ln(x(i) - 7, y(s.hi), x(i) + 7, y(s.hi), col, { sw: 2 }) + ln(x(i) - 7, y(s.lo), x(i) + 7, y(s.lo), col, { sw: 2 });
      body += tx(x(i), H - B + 16, s.label, { a: 'middle', fs: 10, c: s.cur ? C.att : C.sub, w: s.cur ? 800 : 500 });
      if (s.cur) body += tx(x(i) + 10, y(s.hi) + 4, o.fmt(s.hi), { fs: 9.5, c: C.att, w: 700 }) + tx(x(i) + 10, y(s.lo) + 4, o.fmt(s.lo), { fs: 9.5, c: C.att, w: 700 });
    });
    if (o.mid != null) body += ln(L + 30, y(o.mid), W - R - 50, y(o.mid), C.ink, { dash: '4 3' });
    return svg(W, H, body, o.aria);
  }

  /* 100% bar: share of the money by where it came from. */
  function stackBar(o) {
    const parts = (o.parts || []).filter((p) => fin(p.share) > 0), W = 720, H = 56 + Math.ceil(parts.length / 3) * 16;
    let x0 = 0, body = '';
    parts.forEach((p) => { const w = fin(p.share) * W; body += rc(x0, 4, w, 22, p.color); if (w > 40) body += tx(x0 + w / 2, 19, Math.round(p.share * 100) + '%', { a: 'middle', fs: 10.5, c: '#FFFFFF', w: 700 }); x0 += w; });
    parts.forEach((p, i) => { const cx = (i % 3) * 240, cy = 44 + Math.floor(i / 3) * 16; body += rc(cx, cy - 9, 10, 10, p.color) + tx(cx + 15, cy, `${p.label} ${Math.round(p.share * 100)}%`, { fs: 10.5, c: C.ink }); });
    return svg(W, H, body, o.aria);
  }

  /* Pareto of the money: biggest inputs first, coloured by confidence, with the cumulative share. */
  function pareto(o) {
    const it = (o.items || []).slice(0, o.max || 8), W = 720, rh = o.rh || 19, H = 12 + it.length * rh, L = 210, R = 120, top = Math.max(1, ...it.map((x) => fin(x.v)));
    let body = '';
    it.forEach((x, i) => {
      const yy = 5 + i * rh, w = (fin(x.v) / top) * (W - L - R);
      body += tx(L - 8, yy + 12, x.label, { a: 'end', fs: 10.5, c: C.ink }) + rc(L, yy + 3, w, rh - 7, x.color, { rx: 2 });
      body += tx(L + w + 6, yy + 12, o.fmt(x.v), { fs: 9.5, c: C.sub }) + tx(W - 6, yy + 12, Math.round(fin(x.cum) * 100) + '%', { a: 'end', fs: 9.5, c: C.mut });
    });
    return svg(W, H, body, o.aria);
  }

  /* Histogram of the simulated NPV, with P10, P50, P90 and the zero line. */
  function histogram(o) {
    const bins = o.bins || [], W = 720, H = o.h || 200, L = 16, R = 16, T = 26, B = 30;
    if (!bins.length) return svg(W, H, '', o.aria);
    const lo = bins[0].lo, hi = bins[bins.length - 1].hi, mx = Math.max(1, ...bins.map((b) => b.n)), x = lin(lo, hi, L, W - R), y = lin(0, mx, H - B, T);
    let body = '';
    for (const b of bins) { const col = b.hi <= 0 ? C.neg : b.lo >= 0 ? C.pos : C.att; body += rc(x(b.lo) + 0.5, y(b.n), x(b.hi) - x(b.lo) - 1, H - B - y(b.n), col, { op: 0.8 }); }
    body += ln(L, H - B, W - R, H - B, C.mut);
    if (lo < 0 && hi > 0) body += ln(x(0), T - 8, x(0), H - B, C.ink, { sw: 1.5 }) + tx(x(0), T - 12, '0', { a: 'middle', fs: 10, c: C.ink, w: 700 });
    [['P10', o.p10], ['P50', o.p50], ['P90', o.p90]].forEach(([k, v]) => {
      body += ln(x(v), T, x(v), H - B, C.tot, { dash: '3 3' }) + tx(x(v), H - B + 13, k, { a: 'middle', fs: 9.5, c: C.tot, w: 700 }) + tx(x(v), H - B + 25, o.fmt(v), { a: 'middle', fs: 9.5, c: C.mut });
    });
    return svg(W, H + 4, body, o.aria);
  }

  /* Duration dumbbell: optimistic to pessimistic, most likely, and the PERT expected value. */
  function dumbbell(o) {
    const rows = o.rows || [], W = 720, rh = 34, H = 20 + rows.length * rh, L = 170, R = 40;
    const all = rows.flatMap((r) => [fin(r.O), fin(r.P), fin(r.E)]), hi = Math.max(1, ...all), x = lin(0, hi, L, W - R);
    let body = '';
    rows.forEach((r, i) => {
      const yy = 18 + i * rh;
      body += tx(L - 10, yy + 4, r.label, { a: 'end', fs: 11, c: C.ink }) + ln(x(r.O), yy, x(r.P), yy, C.div, { sw: 4 });
      body += `<circle cx="${r1(x(r.O))}" cy="${yy}" r="5" fill="${C.pos}"/><circle cx="${r1(x(r.P))}" cy="${yy}" r="5" fill="${C.neg}"/>`;
      body += `<rect x="${r1(x(r.M) - 4)}" y="${yy - 4}" width="8" height="8" fill="${C.tot}" transform="rotate(45 ${r1(x(r.M))} ${yy})"/>`;
      body += ln(x(r.E), yy - 10, x(r.E), yy + 10, C.att, { sw: 2.5 }) + tx(x(r.E), yy - 13, (o.eL || 'E') + ' ' + r1(r.E) + (o.unit || ''), { a: 'middle', fs: 10, c: C.att, w: 700 });
      body += tx(x(r.O), yy + 18, 'O ' + r1(r.O), { a: 'middle', fs: 9.5, c: C.mut }) + tx(x(r.M), yy + 18, 'M ' + r1(r.M), { a: 'middle', fs: 9.5, c: C.mut }) + tx(x(r.P), yy + 18, 'P ' + r1(r.P), { a: 'middle', fs: 9.5, c: C.mut });
    });
    return svg(W, H + 8, body, o.aria);
  }

  /* Milestone timeline on the month axis. Each label takes the first slot (above, below, then a second row) where it does not overlap a label already placed. */
  function timeline(o) {
    const ms = (o.ms || []).filter((m) => m && m.m != null), W = 720, L = 30, R = 30, N = Math.max(1, o.N || 1, ...ms.map((m) => fin(m.m))), x = lin(0, N, L, W - R);
    const slots = [-1, 1, -2, 2], used = { '-1': [], 1: [], '-2': [], 2: [] }, put = [];
    ms.forEach((m) => {
      const cx = x(Math.min(N, fin(m.m))), w = Math.max(tw(m.label, 10.5), tw(m.sub || '', 9.5)) + 10;
      const a = cx - w / 2 < 4 ? 'start' : cx + w / 2 > W - 4 ? 'end' : 'middle', x0 = a === 'start' ? cx - 6 : a === 'end' ? cx - w + 6 : cx - w / 2;
      const sl = slots.find((k) => used[k].every(([p, q]) => x0 + w <= p || x0 >= q)) || slots[put.length % 2];
      used[sl].push([x0, x0 + w]);
      put.push({ m, cx, a, sl });
    });
    const two = put.some((p) => Math.abs(p.sl) === 2), yy = two ? 62 : 46, H = two ? 130 : 92;
    let body = ln(L, yy, W - R, yy, C.tot, { sw: 2 });
    put.forEach(({ m, cx, a, sl }) => {
      const col = m.c || C.tot, ax = a === 'start' ? cx - 6 : a === 'end' ? cx + 6 : cx, d = Math.abs(sl) === 2 ? 26 : 0;
      body += `<circle cx="${r1(cx)}" cy="${yy}" r="6" fill="#FFFFFF" stroke="${col}" stroke-width="2.5"/>`;
      if (d) body += ln(cx, sl < 0 ? yy - 8 : yy + 8, cx, sl < 0 ? yy - 8 - d + 4 : yy + 8 + d - 4, C.div);
      body += sl < 0
        ? tx(ax, yy - 24 - d, m.label, { a, fs: 10.5, c: C.ink, w: 700 }) + tx(ax, yy - 12 - d, m.sub || '', { a, fs: 9.5, c: C.mut })
        : tx(ax, yy + 26 + d, m.label, { a, fs: 10.5, c: C.ink, w: 700 }) + tx(ax, yy + 38 + d, m.sub || '', { a, fs: 9.5, c: C.mut });
    });
    return svg(W, H, body, o.aria);
  }

  /* Radar of strategic value, scores 0 to max. */
  function radar(o) {
    const ax = o.axes || [], W = 360, H = 260, cx = W / 2, cy = 132, R = 92, mx = o.max || 5, n = ax.length || 1;
    const pt = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n, rr = (fin(v) / mx) * R; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
    let body = '';
    for (let k = 1; k <= mx; k++) body += `<polygon points="${ax.map((_, i) => pt(i, k).map(r1).join(',')).join(' ')}" fill="none" stroke="#E2E8F0"/>`;
    ax.forEach((a, i) => { const [x2, y2] = pt(i, mx), [lx, ly] = pt(i, mx * 1.2); body += ln(cx, cy, x2, y2, '#E2E8F0') + tx(lx, ly + 4, a.label, { a: lx < cx - 5 ? 'end' : lx > cx + 5 ? 'start' : 'middle', fs: 10, c: C.ink }); });
    body += `<polygon points="${ax.map((a, i) => pt(i, a.v).map(r1).join(',')).join(' ')}" fill="${C.pos}" fill-opacity="0.18" stroke="${C.pos}" stroke-width="2"/>`;
    return svg(W, H, body, o.aria);
  }

  /* 2x2 matrix with named points (power x interest, or position against competitors). */
  function matrix2x2(o) {
    const W = 360, H = 260, L = 34, R = 12, T = 12, B = 34, mx = o.max || 5, x = lin(0, mx, L, W - R), y = lin(0, mx, H - B, T), q = o.q || [];
    let body = rc(L, T, W - L - R, H - T - B, C.soft) + ln(x(mx / 2), T, x(mx / 2), H - B, C.div) + ln(L, y(mx / 2), W - R, y(mx / 2), C.div);
    [[0.25, 0.75], [0.75, 0.75], [0.25, 0.25], [0.75, 0.25]].forEach(([a, b], i) => { if (q[i]) body += tx(x(a * mx), y(b * mx), q[i], { a: 'middle', fs: 9.5, c: C.mut, w: 700 }); });
    (o.pts || []).forEach((p) => { const px = x(Math.min(mx, fin(p.x))), py = y(Math.min(mx, fin(p.y))); body += `<circle cx="${r1(px)}" cy="${r1(py)}" r="5" fill="${p.c || C.tot}"/>` + tx(px + 7, py + 4, p.label, { fs: 10, c: C.ink }); });
    body += tx((L + W - R) / 2, H - 8, o.xl || '', { a: 'middle', fs: 10, c: C.sub }) + `<text x="12" y="${(T + H - B) / 2}" font-size="10" fill="${C.sub}" text-anchor="middle" transform="rotate(-90 12 ${(T + H - B) / 2})">${esc(o.yl || '')}</text>`;
    return svg(W, H, body, o.aria);
  }

  root.FBCSVG = { C, waterfall, cumCash, tornado, cone, stackBar, pareto, histogram, dumbbell, timeline, radar, matrix2x2, wrap };
})(typeof self !== 'undefined' ? self : this);
