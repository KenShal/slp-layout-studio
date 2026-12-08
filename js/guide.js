// Guided SLP study — Muther's Systematic Layout Planning in 10 steps, from P-Q-R-S-T inputs to a printed report.
// A study lives inside a layout tab (layout.study). Generated options are sibling tabs that share the same study id;
// shared parts of the study (activities, routes, ratings…) are copied to every sibling whenever they change.
// Studies nest: plan the whole site, then "plan inside" any activity, up to LEVELS deep.

import { TYPES, typeOf, guessTypeCat } from './types.js?v=20';

export const LEVELS = 3;
const STEPS = [
  'Set the scene', 'List activities', 'Material flow', 'Relationships', 'Relationship diagram',
  'Space needed', 'Block layout', 'Adjust to reality', 'Evaluate options', 'Report',
];
const LESSON = [
  { lead: 'Good layouts start from facts, not floor space. Write down the five inputs that SLP calls P-Q-R-S-T.',
    more: `<p><b>P — Product.</b> What you make, grouped into families that follow the same path.<br><b>Q — Quantity.</b> How many of each family per day or month. High-volume families drive the main flow.<br><b>R — Routing.</b> The sequence of operations each family goes through.<br><b>S — Supporting services.</b> Everything production needs nearby: stores, maintenance, offices, toilets, canteen, utilities.<br><b>T — Timing.</b> Shifts, takt time, seasonality and the growth you expect in the next 3–5 years.</p><p class="ex"><b>Example.</b> The demo pump plant makes three pump families, about 40 pumps a day on two shifts. Every pump is machined, assembled, tested and packed.</p>` },
  { lead: 'List every area that needs floor space: the production steps and the services that support them.',
    more: `<p>An activity is anything that takes space: a machine group, a store, an office, a toilet block. Give each a rough area now; you will check the totals in step 6.</p><p>Keep the list at one level of detail. At the site level that means whole departments. You can plan the inside of any department later with <b>Plan inside</b>, up to ${LEVELS} levels deep.</p><p class="ex"><b>Tip.</b> 10–25 activities per level is a good size. More than that and the charts become hard to read; group them and plan the detail one level down.</p>` },
  { lead: 'Measure what moves between activities each day. Heavy, frequent moves should be short.',
    more: `<p>Describe the route each product family takes and how many loads a day travel along it. SLP Studio adds the routes into a from–to chart and ranks every pair by intensity.</p><p>Pick one unit of load, such as a pallet, a bin or a trolley trip, and use it everywhere so the numbers can be compared.</p><p class="ex"><b>Tip.</b> A small share of pairs usually carries most of the flow. Those pairs decide the shape of the layout.</p>` },
  { lead: 'Rate how close each pair of activities should be, from A (absolutely necessary) to X (keep apart).',
    more: `<p>Flow is only part of the story. Some areas must be close because they share people, supervision or equipment; others must be kept apart because of noise, fumes or fire risk.</p><p><span class="pill r-A">A</span> absolutely necessary · <span class="pill r-E">E</span> especially important · <span class="pill r-I">I</span> important · <span class="pill r-O">O</span> ordinary · <span class="pill r-U">U</span> unimportant · <span class="pill r-X">X</span> not desirable</p><p class="ex"><b>Tip.</b> Use A sparingly — a few percent of pairs. Record a reason for every A, E and X; it makes the chart easy to defend.</p>` },
  { lead: 'See the ratings as a picture: related activities pull together, X pairs push apart.',
    more: `<p>The diagram ignores size and shape. It shows the ideal arrangement in terms of closeness only. Drag the circles to explore; clusters often become zones or departments.</p><p>More lines mean a stronger relationship: four for A, three for E, two for I, one for O. A dashed line means X.</p>` },
  { lead: 'Check that what you need fits in what you have, before drawing a single block.',
    more: `<p>Add an allowance for aisles, walls and columns — typically 10–25%. If the total is more than the area available, revisit the areas, consider a mezzanine, or move a service elsewhere.</p><p class="ex"><b>Tip.</b> Leave 10–20% of the site free for growth. Layouts that are full on day one are expensive to change.</p>` },
  { lead: 'Turn the diagram into real blocks, sized to their area, and generate a few options to compare.',
    more: `<p>SLP Studio arranges the blocks in bands across the available space, putting strongly related activities side by side and X pairs apart. It tries many sequences and keeps the three best.</p><p>Treat them as starting points. Real buildings have columns, doors and services that the next step deals with.</p>` },
  { lead: 'Fit the ideal to reality: structure, doors, utilities, safety and growth.',
    more: `<p>Open an option in the drawing, switch on flow lines, and move, resize or rotate blocks (select a box, press R to rotate). Lock anything that cannot move. Work through the checklist so nothing practical is missed.</p>` },
  { lead: 'Compare the options with numbers and with judgement, then choose one.',
    more: `<p><b>Material handling</b> is loads × distance per day — lower is better. <b>A/E pairs touching</b> shows how many important relationships are met. <b>X pairs touching</b> should be zero.</p><p>Then weigh the things numbers miss. Give each factor a weight from 1 to 10 and rate each option A (excellent, 4) to U (poor, 0). The highest weighted total is the strongest option.</p>` },
  { lead: 'Bring it together in one document your team and management can review.',
    more: `<p>The report contains your inputs, activity list, from–to chart, relationship chart and diagram, the options with their scores and your recommendation. Print it or save it as a PDF from the print dialog.</p>` },
];
const DEFAULT_FACTORS = [['Material handling efficiency', 10], ['Flexibility and room to grow', 7], ['Safety and housekeeping', 8], ['Ease of supervision', 5], ['Cost to build and move', 6]];
const CHECKS = [
  ['struct', 'Building columns, walls and floor loads respected'], ['doors', 'Doors, docks and truck access work'],
  ['util', 'Power, compressed air, water and drains reachable'], ['safety', 'Fire exits and escape routes kept clear'],
  ['aisles', 'Aisles and forklift routes wide enough'], ['env', 'Noise, fumes and dust kept away from people'],
  ['expand', 'Room to grow in the next 3–5 years'], ['people', 'Short walks to toilets, canteen and offices'],
];
const REASONS = ['Material flow', 'Shared people', 'Shared equipment', 'Supervision', 'Paperwork and communication', 'Noise', 'Fumes or dust', 'Fire or safety risk', 'Cleanliness', 'Customer or visitor access'];
const RATE = { A: 4, E: 3, I: 2, O: 1, U: 0 };
const PQRST = [['product', 'P', 'Product', 'What do you make? Group items into families that follow the same path.'], ['quantity', 'Q', 'Quantity', 'How many of each family per day or month?'],
  ['routing', 'R', 'Routing', 'The sequence of operations for each family.'], ['support', 'S', 'Supporting services', 'Stores, maintenance, offices, toilets, canteen, utilities…'],
  ['timing', 'T', 'Timing', 'Shifts, takt time, seasonality, growth over 3–5 years.']];

// ---------- cleaning (every study that enters the app passes through here) ----------
export function cleanStudy(s, { cStr, cNum, cId }) {
  if (!s || typeof s !== 'object') return undefined;
  const arr = v => Array.isArray(v) ? v : [];
  const seen = new Set();
  let acts = arr(s.acts).slice(0, 300).map(a => ({ id: cId(a && a.id), name: cStr(a && a.name, 120), cat: cStr((a && a.cat) || 'Other', 60), area: cNum(a && a.area, 0, 0, 1e7), parent: String((a && a.parent) || ''), note: cStr(a && a.note, 500) }))
    .filter(a => !seen.has(a.id) && seen.add(a.id));
  const byId = new Map(acts.map(a => [a.id, a]));
  for (const a of acts) { // parents must exist, no loops, no deeper than LEVELS
    if (!byId.has(a.parent)) { a.parent = ''; continue; }
    let d = 1, p = a.parent, ok = true; const path = new Set([a.id]);
    while (p) { if (path.has(p) || ++d > LEVELS) { ok = false; break; } path.add(p); p = byId.get(p)?.parent || ''; }
    if (!ok) a.parent = '';
  }
  const ids = new Set(acts.map(a => a.id));
  const routes = arr(s.routes).slice(0, 300).map(r => ({ id: cId(r && r.id), name: cStr(r && r.name, 80), qty: cNum(r && r.qty, 1, 0, 1e7),
    seq: arr(r && r.seq).slice(0, 80).map(String).filter(x => ids.has(x)), scope: ids.has(r && r.scope) ? r.scope : '' }));
  const pq = s.pqrst && typeof s.pqrst === 'object' ? s.pqrst : {}, pqrst = {};
  for (const [k] of PQRST) pqrst[k] = cStr(pq[k], 1500);
  let factors = arr(s.factors).slice(0, 12).map(f => ({ name: cStr(f && f.name, 80), w: Math.round(cNum(f && f.w, 5, 1, 10)) })).filter(f => f.name);
  if (!factors.length) factors = DEFAULT_FACTORS.map(([name, w]) => ({ name, w }));
  const fr = {}; if (s.fr && typeof s.fr === 'object') for (const k of Object.keys(s.fr).slice(0, 12)) if (/^\d{1,2}$/.test(k) && /^[AEIOU]$/.test(s.fr[k])) fr[k] = s.fr[k];
  const checks = {}; if (s.checks && typeof s.checks === 'object') for (const [k] of CHECKS) if (s.checks[k]) checks[k] = true;
  return { sid: cId(s.sid), kind: s.kind === 'option' ? 'option' : 'base', type: TYPES[s.type] ? s.type : 'factory', pqrst, acts, routes, allowance: cNum(s.allowance, 15, 0, 300),
    factors, fr, chosen: /^[A-Za-z0-9_-]{1,40}$/.test(s.chosen || '') ? s.chosen : '', checks, reported: !!s.reported };
}

// ---------- block layout generator ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function bandRects(order, areas, R, b) {
  const horiz = R.w >= R.h, U = horiz ? R.w : R.h, total = order.reduce((s, i) => s + areas[i], 0);
  const groups = []; let cur = [], acc = 0;
  for (const i of order) { cur.push(i); acc += areas[i]; if (groups.length < b - 1 && acc >= total * (groups.length + 1) / b - 1e-9) { groups.push(cur); cur = []; } }
  if (cur.length) groups.push(cur);
  const out = new Array(areas.length); let v = 0;
  groups.forEach((g, gi) => {
    const ga = g.reduce((s, i) => s + areas[i], 0), th = ga / U; let u = 0;
    for (const i of (gi % 2 ? [...g].reverse() : g)) { const len = areas[i] / th; out[i] = horiz ? { x: R.x + u, y: R.y + v, w: len, h: th } : { x: R.x + v, y: R.y + u, w: th, h: len }; u += len; }
    v += th;
  });
  return out;
}
function layoutCost(rects, C, pen) {
  let c = 0; const n = rects.length;
  for (let i = 0; i < n; i++) {
    const a = rects[i], ax = a.x + a.w / 2, ay = a.y + a.h / 2, ar = Math.max(a.w / a.h, a.h / a.w);
    if (ar > 3) c += (ar - 3) * pen;
    for (let j = i + 1; j < n; j++) { const w = C[i][j]; if (!w) continue; const b = rects[j]; c += w * (Math.abs(ax - b.x - b.w / 2) + Math.abs(ay - b.y - b.h / 2)); }
  }
  return c;
}
export function generateBlocks(areas, C, R, want = 3) {
  const n = areas.length; if (n < 1) return [];
  const total = areas.reduce((a, b) => a + b, 0), U = Math.max(R.w, R.h);
  let wsum = 0, wn = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (C[i][j] > 0) { wsum += C[i][j]; wn++; }
  const pen = (wn ? wsum / wn : 1) * Math.sqrt(total / n) * 2;
  const b0 = Math.max(1, Math.round(Math.sqrt(total * n) / U));
  const bands = [...new Set([b0 - 1, b0, b0 + 1].map(b => Math.min(n, Math.max(1, b))))];
  const tcr = i => C[i].reduce((s, w) => s + Math.max(0, w), 0);
  const runs = [], budget = Math.max(300, Math.floor(2.5e7 / Math.max(1, n * n)));
  for (const b of bands) for (let seed = 1; seed <= 3; seed++) {
    const r = rng(seed * 7919 + b);
    const left = new Set([...Array(n).keys()]);
    let start = 0, bs = -Infinity; for (const i of left) { const s = tcr(i) + r() * (seed > 1 ? tcr(i) * 0.6 + 1 : 0.001); if (s > bs) { bs = s; start = i; } }
    const order = [start]; left.delete(start);
    while (left.size) {
      let best = -1, sc = -Infinity;
      for (const j of left) { let s = 0; for (let p = 0; p < order.length; p++) s += C[order[p]][j] / (1 + order.length - 1 - p); s += r() * (seed > 1 ? 2 : 0.001); if (s > sc) { sc = s; best = j; } }
      order.push(best); left.delete(best);
    }
    let cur = layoutCost(bandRects(order, areas, R, b), C, pen), evals = 0, improved = true;
    while (improved && evals < budget) {
      improved = false;
      for (let i = 0; i < n - 1 && evals < budget; i++) for (let j = i + 1; j < n && evals < budget; j++) {
        [order[i], order[j]] = [order[j], order[i]]; evals++;
        const c = layoutCost(bandRects(order, areas, R, b), C, pen);
        if (c < cur - 1e-9) { cur = c; improved = true; } else[order[i], order[j]] = [order[j], order[i]];
      }
    }
    runs.push({ order: [...order], b, cost: cur });
  }
  runs.sort((a, b) => a.cost - b.cost);
  const out = [], keys = new Set();
  for (const r of runs) { const k = r.b + ':' + r.order.join(','); if (keys.has(k)) continue; keys.add(k); out.push({ rects: bandRects(r.order, areas, R, r.b), cost: r.cost }); if (out.length >= want) break; }
  return out;
}

// ---------- the guide UI ----------
export function createGuide(ctx) {
  const { esc, fmt, r2, uid, REL } = ctx;
  const root = document.getElementById('guide');
  let open = false, scope = '', step = 0, diag = {}, subAlt = null, pickType = ctx.defaultType ? ctx.defaultType() : 'factory';
  const S = () => ctx.L().study;
  const acts = () => S().acts;
  const actById = id => acts().find(a => a.id === id);
  const kids = sc => acts().filter(a => a.parent === sc);
  const depthOf = a => { let d = 1, p = a.parent; while (p && d <= LEVELS) { d++; p = actById(p)?.parent || ''; } return d; };
  const descendants = id => { const out = []; const walk = p => { for (const k of kids(p)) { out.push(k.id); walk(k.id); } }; walk(id); return out; };
  const relKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
  const relOf = (l, a, b) => (l.rel[relKey(a, b)] || {}).r || '';
  const siblings = () => ctx.P().layouts.filter(l => l.study && l.study.sid === S().sid);
  const ro = () => ctx.canEdit() ? '' : 'disabled';
  const stepKey = () => 'slp-guide-' + ctx.L().id + '-' + scope;
  const boxOf = (l, id) => l.spaces.find(s => s.id === id);
  const area = s => s.w * s.h;
  const ctr = s => ({ x: s.x + s.w / 2, y: s.y + s.h / 2 });
  const dist = (a, b) => { const p = ctr(a), q = ctr(b); return Math.abs(p.x - q.x) + Math.abs(p.y - q.y); };
  const touching = (a, b, tol = 0.6) => {
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return (ox > 0.5 && oy > -tol) || (oy > 0.5 && ox > -tol);
  };
  function region(l = ctx.L()) {
    if (!scope) return { x: 0, y: 0, w: l.w, h: l.h };
    const b = boxOf(l, scope); return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null;
  }
  function flows(sc = scope) {
    const pair = {}, dir = {}, ids = new Set(kids(sc).map(a => a.id));
    for (const r of S().routes) if (r.scope === sc) {
      const seq = r.seq.filter(x => ids.has(x));
      for (let i = 0; i < seq.length - 1; i++) {
        const a = seq[i], b = seq[i + 1]; if (a === b) continue;
        dir[a + '>' + b] = (dir[a + '>' + b] || 0) + r.qty; const k = relKey(a, b); pair[k] = (pair[k] || 0) + r.qty;
      }
    }
    return { pair, dir };
  }
  function suggestFromFlow(pair) {
    const list = Object.entries(pair).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), total = list.reduce((s, [, v]) => s + v, 0), out = {};
    let cum = 0; list.forEach(([k, v], i) => { const before = cum / total; cum += v; out[k] = i === 0 || before < 0.4 ? 'A' : before < 0.65 ? 'E' : before < 0.85 ? 'I' : 'O'; });
    return out;
  }
  function closeness(list, l = ctx.L(), sc = scope) {
    const { pair } = flows(sc), maxF = Math.max(0, ...Object.values(pair));
    return list.map(a => list.map(b => {
      if (a === b) return 0; const r = relOf(l, a.id, b.id); let w = r ? REL[r].w : 0;
      const f = pair[relKey(a.id, b.id)]; if (f && maxF) w += 8 * f / maxF; return w;
    }));
  }

  // ---------- saving ----------
  function propagate() {
    const me = ctx.L(), s = me.study; if (!s) return;
    const shared = JSON.stringify({ type: s.type, pqrst: s.pqrst, acts: s.acts, routes: s.routes, allowance: s.allowance, factors: s.factors, chosen: s.chosen, checks: s.checks, reported: s.reported });
    const ids = new Set(s.acts.map(a => a.id)), inStudy = k => { const [a, b] = k.split('|'); return ids.has(a) && ids.has(b); };
    for (const l of ctx.P().layouts) if (l !== me && l.study && l.study.sid === s.sid) {
      Object.assign(l.study, JSON.parse(shared));
      for (const k of Object.keys(l.rel)) if (inStudy(k)) delete l.rel[k];
      for (const k of Object.keys(me.rel)) if (inStudy(k)) l.rel[k] = { ...me.rel[k] };
    }
  }
  function commit(fn, boxes = false) {
    if (!ctx.canEdit()) { ctx.toast('Only editors can change the study'); render(); return; }
    ctx.snapshot(); fn(); propagate(); ctx.persist(); boxes ? ctx.renderAll() : render();
  }
  const go = n => { step = Math.max(0, Math.min(9, n)); try { localStorage.setItem(stepKey(), String(step)); } catch (e) { } render(); root.scrollTop = 0; const m = root.querySelector('.gmain'); if (m) m.scrollTop = 0; };
  const loadStep = () => { try { const v = parseInt(localStorage.getItem(stepKey()), 10); return v >= 0 && v <= 9 ? v : 0; } catch (e) { return 0; } };
  function setScope(id) { scope = id; subAlt = null; step = loadStep(); render(); }

  // ---------- progress ----------
  function doneFlags() {
    const s = S(), l = ctx.L(), k = kids(scope), F = flows().pair;
    const anyRel = k.some((a, i) => k.some((b, j) => j > i && relOf(l, a.id, b.id)));
    const nChecks = Object.values(s.checks).filter(Boolean).length;
    return [scope ? true : !!(s.pqrst.product.trim() && s.pqrst.quantity.trim()), k.length >= 2, Object.keys(F).length > 0, anyRel, anyRel,
      k.length >= 2 && k.every(a => a.area > 0), scope ? k.some(a => boxOf(l, a.id)) : siblings().some(x => x.study.kind === 'option'),
      nChecks >= 4, !!s.chosen, s.reported];
  }

  // ---------- mini plan (SVG string; every text is escaped) ----------
  function miniPlan(l, R = { x: 0, y: 0, w: l.w, h: l.h }, cls = 'mini') {
    const u = Math.max(R.w, R.h) / 45, sw = u * 0.06;
    let s = `<svg class="${cls}" viewBox="${R.x - u} ${R.y - u} ${R.w + 2 * u} ${R.h + 2 * u}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Plan of ${esc(l.name)}"><rect x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" fill="#FFFFFF" stroke="#8E8E93" stroke-width="${u * 0.12}"/>`;
    const inside = l.spaces.filter(b => b.x < R.x + R.w && b.x + b.w > R.x && b.y < R.y + R.h && b.y + b.h > R.y && !(b.x <= R.x && b.y <= R.y && b.w >= R.w && b.h >= R.h));
    for (const b of inside.sort((a, c) => area(c) - area(a))) {
      const col = b.name ? ctx.catColor(b.cat) || b.fill : b.fill;
      s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${col}" stroke="#4A5163" stroke-width="${sw}"/>`;
      const fs = Math.min(u, b.h * 0.42), max = Math.floor(b.w / (fs * 0.56));
      if (b.name && max >= 3 && fs > u * 0.35) { const t = b.name.length > max ? b.name.slice(0, max - 1) + '…' : b.name; s += `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2}" font-size="${fs}" text-anchor="middle" dominant-baseline="central" fill="#1D1D1F" font-family="-apple-system,Segoe UI,Roboto,sans-serif">${esc(t)}</text>`; }
    }
    return s + '</svg>';
  }

  // ---------- relationship diagram (force layout) ----------
  function forceLayout(list, C, seed) {
    const n = list.length, W = 1000, H = 560, r = rng(seed);
    const p = list.map((a, i) => ({ x: W / 2 + 320 * Math.cos(2 * Math.PI * i / n) + r() * 20, y: H / 2 + 200 * Math.sin(2 * Math.PI * i / n) + r() * 20 }));
    for (let it = 0, t = 40; it < 600; it++, t *= 0.993) {
      const f = p.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        let dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, d = Math.hypot(dx, dy) || 0.01; dx /= d; dy /= d;
        let F = -26000 / (d * d); const w = C[i][j];
        if (w > 0) F += 0.0025 * w * (d - 60); else if (w < 0) F -= 60000 / (d * d);
        f[i].x += F * dx; f[i].y += F * dy; f[j].x -= F * dx; f[j].y -= F * dy;
      }
      for (let i = 0; i < n; i++) { const m = Math.hypot(f[i].x, f[i].y) || 1, s = Math.min(t, m); p[i].x = Math.min(W - 70, Math.max(70, p[i].x + f[i].x / m * s)); p[i].y = Math.min(H - 40, Math.max(40, p[i].y + f[i].y / m * s)); }
    }
    return p;
  }
  function diagramSvg(list, pos, l, cls = 'gdiag', inner = false) {
    const maxA = Math.max(1, ...list.map(a => a.area));
    let s = inner ? '' : `<svg class="${cls}" viewBox="0 0 1000 560" role="img" aria-label="Relationship diagram">`;
    list.forEach((a, i) => list.forEach((b, j) => {
      if (j <= i) return; const r = relOf(l, a.id, b.id); if (!r || r === 'U') return;
      const R = REL[r], P1 = pos[i], P2 = pos[j], dx = P2.x - P1.x, dy = P2.y - P1.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (let k = 0; k < R.n; k++) { const o = (k - (R.n - 1) / 2) * 4; s += `<line x1="${P1.x + nx * o}" y1="${P1.y + ny * o}" x2="${P2.x + nx * o}" y2="${P2.y + ny * o}" stroke="${R.c}" stroke-width="2" ${r === 'X' ? 'stroke-dasharray="8 6"' : ''} opacity=".8"/>`; }
    }));
    list.forEach((a, i) => {
      const rad = 14 + 18 * Math.sqrt((a.area || maxA * 0.2) / maxA), col = ctx.catColor(a.cat) || '#D6DBE1';
      s += `<g class="node" data-i="${i}" transform="translate(${pos[i].x},${pos[i].y})"><circle r="${rad}" fill="${col}" stroke="#4A5163" stroke-width="1.5"/><text y="${rad + 15}" text-anchor="middle" font-size="14" font-weight="600" fill="currentColor">${esc(a.name.length > 26 ? a.name.slice(0, 25) + '…' : a.name)}</text></g>`;
    });
    return inner ? s : s + '</svg>';
  }

  // ---------- evaluation ----------
  function metrics(l, sc = '') {
    const list = kids(sc), { pair } = flows(sc); let flowDist = 0, ae = 0, aeHit = 0, x = 0, placed = 0;
    for (const a of list) if (boxOf(l, a.id)) placed++;
    for (const k in pair) { const [a, b] = k.split('|'), A = boxOf(l, a), B = boxOf(l, b); if (A && B) flowDist += pair[k] * dist(A, B); }
    list.forEach((a, i) => list.forEach((b, j) => {
      if (j <= i) return; const r = relOf(l, a.id, b.id), A = boxOf(l, a.id), B = boxOf(l, b.id); if (!A || !B) return;
      if (r === 'A' || r === 'E') { ae++; if (touching(A, B)) aeHit++; }
      if (r === 'X' && touching(A, B)) x++;
    }));
    return { flowDist, ae, aeHit, x, placed, n: list.length };
  }

  // ---------- step bodies ----------
  const card = (h, cls = '') => `<div class="gcard ${cls}">${h}</div>`;
  const catSel = (cur, attrs) => `<select ${attrs} ${ro()}>${ctx.catNames().map(n => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const actOpts = list => list.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');

  function bodyDefine() {
    const s = S(), l = ctx.L();
    if (scope) {
      const a = actById(scope), b = boxOf(l, a.id);
      return card(`<h3>Planning inside ${esc(a.name)}</h3><p class="hint">You are one level down. The steps work the same way; in step 7 the areas are arranged inside the ${esc(a.name)} block.</p>
        <div class="kpis"><div><b>${fmt(a.area)} m²</b><small>area planned for ${esc(a.name)}</small></div><div><b>${b ? `${fmt(b.w)} × ${fmt(b.h)} m` : '—'}</b><small>${b ? 'block on this layout' : 'not drawn on this layout yet'}</small></div><div><b>Level ${depthOf(a) + 1} of ${LEVELS}</b><small>planning depth</small></div></div>
        <label class="f"><span>What happens inside ${esc(a.name)}?</span><textarea rows="3" data-note="${esc(a.id)}" maxlength="500" ${ro()} placeholder="e.g. Three CNC cells, a deburring bench and a WIP rack">${esc(a.note)}</textarea></label>`);
    }
    const T = typeOf(s.type);
    return card(`<h3>What are you planning?</h3><div class="chips typepick">${Object.entries(TYPES).map(([id, t]) => `<button class="chip ${s.type === id ? 'on sel' : ''}" data-type="${id}" ${ro()}>${esc(t.label)}</button>`).join('')}</div>`) + card(`<h3>The five key inputs</h3><div class="pqrst">${PQRST.map(([k, L, t, ph0], qi) => { const ph = T.pq[qi] || ph0; return `<label class="f"><span><b class="pq">${L}</b> ${t}</span><textarea rows="3" data-pq="${k}" maxlength="1500" ${ro()} placeholder="${esc(ph)}">${esc(s.pqrst[k])}</textarea></label>`; }).join('')}</div>`) +
      card(`<h3>The site</h3><p class="hint">The space available for this layout. You can change it later.</p><div class="row" style="max-width:420px"><label class="f"><span>Width (m)</span><input type="number" id="gW" min="1" max="5000" value="${l.w}" ${ro()}></label><label class="f"><span>Depth (m)</span><input type="number" id="gD" min="1" max="5000" value="${l.h}" ${ro()}></label></div><div class="hint">${fmt(l.w * l.h)} m² in total.</div>`);
  }
  function bodyActs() {
    const list = kids(scope), l = ctx.L();
    const rows = list.map((a, i) => {
      const nk = kids(a.id).length, deep = depthOf(a) < LEVELS;
      return `<tr><td class="muted">${i + 1}</td><td><input type="text" data-a="${esc(a.id)}" data-f="name" maxlength="120" value="${esc(a.name)}" ${ro()}></td><td>${catSel(a.cat, `data-a="${esc(a.id)}" data-f="cat"`)}</td>
        <td><input type="number" data-a="${esc(a.id)}" data-f="area" min="0" step="any" value="${a.area || ''}" placeholder="m²" ${ro()}></td>
        <td class="nowrap">${deep ? `<button class="btn sm" data-open="${esc(a.id)}">${nk ? `${nk} inside ›` : 'Plan inside ›'}</button>` : ''}</td>
        <td>${ctx.canEdit() ? `<button class="btn sm ghost danger" data-del="${esc(a.id)}" title="Remove">✕</button>` : ''}</td></tr>`;
    }).join('');
    const have = new Set(list.map(a => a.name.toLowerCase()));
    const T = typeOf(S().type), quick = (scope ? T.sub : T.site).filter(q => !have.has(q[0].toLowerCase()));
    const R = region(), imp = R ? l.spaces.filter(s => s.name && !actById(s.id) && s.x >= R.x - 0.01 && s.y >= R.y - 0.01 && s.x + s.w <= R.x + R.w + 0.01 && s.y + s.h <= R.y + R.h + 0.01 && s.id !== scope && !(s.w >= R.w && s.h >= R.h)) : [];
    return card(`${list.length ? `<table class="list gt"><tr><th></th><th>Activity</th><th>Category</th><th style="width:120px">Area (m²)</th><th></th><th></th></tr>${rows}</table>` : `<p class="empty">No activities yet. Add the first one below${quick.length ? ', or tap a suggestion' : ''}.</p>`}
      ${ctx.canEdit() ? `<div class="row gadd"><input type="text" id="gaName" maxlength="120" placeholder="Add an activity, e.g. Paint shop"><input type="number" id="gaArea" min="0" step="any" placeholder="Area m²" style="max-width:130px"><button class="btn pri" id="gaAdd" style="flex:none">Add</button></div>
      ${quick.length ? `<div class="chips"><span class="hint">Suggestions</span>${quick.map(([q, c, a]) => `<button class="chip" data-quick="${esc(q)}" data-cat="${esc(c)}" data-area="${a}" title="Typical ${a} m²">＋ ${esc(q)}</button>`).join('')}</div>` : ''}
      ${imp.length ? `<div class="gimport"><button class="btn" id="gaImport">Add the ${imp.length} named box${imp.length > 1 ? 'es' : ''} from the drawing</button><span class="hint"> Uses each box's name, category and size.</span></div>` : ''}` : ''}`);
  }
  function bodyFlow() {
    const list = kids(scope), ids = new Set(list.map(a => a.id)), name = id => actById(id)?.name || '?';
    if (list.length < 2) return card('<p class="empty">Add at least two activities in step 2 first.</p>');
    const routes = S().routes.filter(r => r.scope === scope);
    const rc = routes.map(r => `<div class="route"><div class="row"><input type="text" data-r="${esc(r.id)}" data-f="name" maxlength="80" value="${esc(r.name)}" placeholder="Product family, e.g. Small pumps" ${ro()}>
        <label class="qty"><input type="number" data-r="${esc(r.id)}" data-f="qty" min="0" step="any" value="${r.qty}" ${ro()}><span>${esc(typeOf(S().type).unitLabel)}</span></label>${ctx.canEdit() ? `<button class="btn sm ghost danger" data-rdel="${esc(r.id)}" title="Remove route" style="flex:none">✕</button>` : ''}</div>
        <div class="seq">${r.seq.filter(x => ids.has(x)).map((x, i) => `${i ? '<span class="arrow">→</span>' : ''}<span class="chip on">${esc(name(x))}${ctx.canEdit() ? `<button data-rs="${esc(r.id)}" data-i="${i}" aria-label="Remove step">×</button>` : ''}</span>`).join('')}
        ${ctx.canEdit() ? `<select class="addstep" data-radd="${esc(r.id)}"><option value="">${r.seq.length ? '＋ next step' : '＋ first step'}</option>${actOpts(list)}</select>` : ''}</div></div>`).join('');
    const { dir, pair } = flows(), tot = Object.values(pair).reduce((a, b) => a + b, 0);
    let ft = '';
    if (tot) {
      ft = `<div class="relwrap"><table class="rel ft"><tr><th class="rh">From \\ To</th>${list.map((a, i) => `<th title="${esc(a.name)}">${i + 1}</th>`).join('')}<th>Σ</th></tr>` +
        list.map((a, i) => { let row = 0; const cells = list.map(b => { const v = dir[a.id + '>' + b.id] || 0; row += v; return a === b ? '<td class="d"></td>' : `<td>${v ? fmt(v) : ''}</td>`; }).join(''); return `<tr><th class="rh">${i + 1}. ${esc(a.name)}</th>${cells}<td><b>${row ? fmt(row) : ''}</b></td></tr>`; }).join('') + '</table></div>';
      const sug = suggestFromFlow(pair);
      ft += `<h3 class="sub">Flow intensity, highest first</h3><table class="list"><tr><th>#</th><th>Between</th><th>${esc(typeOf(S().type).unitLabel)}</th><th>Share</th><th>Suggests</th></tr>` +
        Object.entries(pair).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v], i) => { const [a, b] = k.split('|'); return `<tr><td class="muted">${i + 1}</td><td>${esc(name(a))} ↔ ${esc(name(b))}</td><td>${fmt(v)}</td><td><span class="fbar" style="width:${Math.max(2, v / tot * 160)}px"></span> ${Math.round(v / tot * 100)}%</td><td><span class="pill r-${sug[k]}">${sug[k]}</span></td></tr>`; }).join('') + '</table>';
    }
    return card(`<h3>Product routes</h3><p class="hint">One route per product family: pick the activities in the order the product visits them, and how many loads travel that path a day.</p>${rc || '<p class="empty">No routes yet.</p>'}${ctx.canEdit() ? '<button class="btn" id="grAdd">＋ Add a route</button>' : ''}`) +
      card(`<h3>From–to chart</h3>${ft || '<p class="empty">The chart fills in as you add routes.</p>'}`);
  }
  function bodyRel() {
    const list = kids(scope), l = ctx.L();
    if (list.length < 2) return card('<p class="empty">Add at least two activities in step 2 first.</p>');
    let h = `<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap"><div class="hint">Click a cell to cycle A → E → I → O → U → X → blank.</div>${ctx.canEdit() ? '<button class="btn" id="gSuggest" style="flex:none">Suggest from material flow</button>' : ''}</div>`;
    h += '<div class="relwrap" style="margin-top:10px"><table class="rel"><tr><th class="rh"></th>' + list.map((a, i) => `<th title="${esc(a.name)}">${i + 1}</th>`).join('') + '</tr>';
    list.forEach((a, i) => { h += `<tr><th class="rh" title="${esc(a.name)}">${i + 1}. ${esc(a.name)}</th>` + list.map((b, j) => i === j ? '<td class="d"></td>' : `<td class="c r-${relOf(l, a.id, b.id)}" data-k="${esc(relKey(a.id, b.id))}" title="${esc(a.name)} ↔ ${esc(b.name)}">${relOf(l, a.id, b.id)}</td>`).join('') + '</tr>'; });
    h += '</table></div>';
    const rated = []; list.forEach((a, i) => list.forEach((b, j) => { if (j > i) { const k = relKey(a.id, b.id), r = l.rel[k]; if (r && r.r !== 'U') rated.push({ k, a, b, ...r }); } }));
    rated.sort((x, y) => 'AEIOX'.indexOf(x.r) - 'AEIOX'.indexOf(y.r));
    const n = list.length * (list.length - 1) / 2, cnt = r => rated.filter(x => x.r === r).length;
    const mix = `<div class="mix">${['A', 'E', 'I', 'O', 'X'].map(r => `<span><span class="pill r-${r}">${r}</span> ${cnt(r)}</span>`).join('')}<span class="hint">of ${n} pairs</span></div>`;
    return card(h) + card(`<h3>Reasons</h3>${mix}${rated.length ? `<table class="list"><tr><th>Rating</th><th>Pair</th><th>Reason</th></tr>${rated.map(x => `<tr><td><span class="pill r-${x.r}">${x.r}</span></td><td>${esc(x.a.name)} ↔ ${esc(x.b.name)}</td><td><input type="text" list="gReasons" data-reason="${esc(x.k)}" maxlength="200" value="${esc(x.reason || '')}" placeholder="Why?" ${ro()}></td></tr>`).join('')}</table>` : '<p class="empty">Rated pairs appear here so you can note why.</p>'}
      <datalist id="gReasons">${REASONS.map(r => `<option value="${esc(r)}">`).join('')}</datalist>`);
  }
  function bodyDiagram() {
    const list = kids(scope);
    if (list.length < 2) return card('<p class="empty">Add at least two activities in step 2 first.</p>');
    const key = ctx.L().id + scope + list.map(a => a.id).join();
    if (!diag[key]) diag[key] = { seed: 1, pos: null };
    const d = diag[key]; if (!d.pos || d.pos.length !== list.length) d.pos = forceLayout(list, closeness(list), d.seed);
    return card(`<div class="row" style="justify-content:space-between;align-items:center"><div class="legend">${['A', 'E', 'I', 'O', 'X'].map(r => `<span><svg viewBox="0 0 30 12" width="30" height="12">${Array.from({ length: REL[r].n }, (_, k) => `<line x1="0" x2="30" y1="${6 + (k - (REL[r].n - 1) / 2) * 3}" y2="${6 + (k - (REL[r].n - 1) / 2) * 3}" stroke="${REL[r].c}" stroke-width="1.6" ${r === 'X' ? 'stroke-dasharray="4 3"' : ''}/>`).join('')}</svg>${r}</span>`).join('')}<span class="hint">circle size = area</span></div><button class="btn" id="gShuffle" style="flex:none">Rearrange</button></div>
      ${diagramSvg(list, d.pos, ctx.L())}<p class="hint">Drag a circle to move it. Nothing here changes your layout.</p>`);
  }
  function bodySpace() {
    const s = S(), list = kids(scope), l = ctx.L(), R = region(), k = 1 + s.allowance / 100;
    if (!list.length) return card('<p class="empty">Add activities in step 2 first.</p>');
    const net = list.reduce((t, a) => t + a.area, 0), gross = net * k, avail = R ? R.w * R.h : (actById(scope)?.area || 0), pct = avail ? gross / avail * 100 : 0;
    const state = !avail ? ['', 'No area available yet'] : pct > 100 ? ['over', `Over by ${fmt(gross - avail)} m²`] : pct > 85 ? ['tight', 'Tight — little room to grow'] : ['ok', `${fmt(avail - gross)} m² free for growth`];
    const rows = list.map(a => { const b = boxOf(l, a.id), kn = kids(a.id).reduce((t, c) => t + c.area, 0) * k;
      return `<tr><td>${esc(a.name)}${kn ? `<small class="muted"> · areas inside need ${fmt(kn)} m²</small>` : ''}</td><td><input type="number" data-a="${esc(a.id)}" data-f="area" min="0" step="any" value="${a.area || ''}" ${ro()} style="max-width:110px"></td><td>${fmt(a.area * k)}</td><td class="muted">${b ? `${fmt(b.w)} × ${fmt(b.h)} = ${fmt(area(b))}` : '—'}</td></tr>`; }).join('');
    return card(`<div class="kpis"><div><b>${fmt(gross)} m²</b><small>needed, with allowance</small></div><div><b>${avail ? fmt(avail) + ' m²' : '—'}</b><small>${scope ? 'inside ' + esc(actById(scope).name) : 'site area'}</small></div><div class="${state[0]}"><b>${avail ? Math.round(pct) + '%' : '—'}</b><small>${state[1]}</small></div></div>
      <div class="meter ${state[0]}"><i style="width:${Math.min(100, pct)}%"></i></div>
      <label class="f" style="max-width:340px;margin-top:16px"><span>Allowance for aisles, walls and columns (%)</span><input type="number" id="gAllow" min="0" max="300" value="${s.allowance}" ${ro()}></label>`) +
      card(`<table class="list"><tr><th>Activity</th><th>Net m²</th><th>With allowance</th><th>Block now (m)</th></tr>${rows}<tr><td><b>Total</b></td><td><b>${fmt(net)}</b></td><td><b>${fmt(gross)}</b></td><td></td></tr></table>`);
  }
  function bodyBlock() {
    const list = kids(scope).filter(a => a.area > 0), l = ctx.L(), R = region();
    if (list.length < 2) return card('<p class="empty">Give at least two activities an area (steps 2 and 6) first.</p>');
    if (scope) {
      const a = actById(scope);
      if (!R) return card(`<p class="empty">${esc(a.name)} has no block on this layout yet. Go up to the level above and generate or draw it first.</p><button class="btn" data-scope="${esc(a.parent)}">Go to ${a.parent ? esc(actById(a.parent).name) : 'the whole site'}</button>`);
      return card(`<p>Arrange the ${list.length} areas inside the <b>${esc(a.name)}</b> block (${fmt(R.w)} × ${fmt(R.h)} m) on <b>${esc(l.name)}</b>.</p>
        <div class="grp">${ctx.canEdit() ? `<button class="btn pri" id="gGen">${kids(scope).some(k => boxOf(l, k.id)) ? 'Re-arrange' : 'Arrange'} inside ${esc(a.name)}</button>${subAlt && subAlt.scope === scope && subAlt.list.length > 1 ? `<button class="btn" id="gAlt">Try another arrangement (${subAlt.i + 1} of ${subAlt.list.length})</button>` : ''}` : ''}<button class="btn ghost" id="gDraw">Open in the drawing</button></div>`) +
        card(miniPlan(l, R, 'mini big'));
    }
    const sib = siblings();
    return card(`<p>Generate block layouts for the ${list.length} activities on the ${fmt(l.w)} × ${fmt(l.h)} m site. Each option opens as a new tab; nothing you have drawn is changed.</p>
      ${ctx.canEdit() ? '<button class="btn pri" id="gGen">Generate 3 options</button>' : ''}`) +
      `<div class="gopts">${sib.map(o => { const m = metrics(o); return `<div class="gopt ${o === l ? 'cur' : ''}">${miniPlan(o)}<div class="meta"><b>${esc(o.name)}</b><span>${o.study.kind === 'option' ? 'Generated option' : 'Starting layout'} · ${m.placed}/${m.n} placed</span><span>${fmt(Math.round(m.flowDist))} ${esc(typeOf(S().type).unit)}·m / day</span></div>${o === l ? '<span class="role">open</span>' : `<button class="btn sm" data-tab="${esc(o.id)}">Open</button>`}</div>`; }).join('')}</div>`;
  }
  function bodyAdjust() {
    const s = S();
    return card(`<h3>Checklist</h3>${CHECKS.map(([k, t]) => `<label class="chk big"><input type="checkbox" data-check="${k}" ${s.checks[k] ? 'checked' : ''} ${ro()}> ${esc(t)}</label>`).join('')}`) +
      card(`<h3>Work in the drawing</h3><p class="hint">Turn on flow lines to see which blocks pull on each other. Drag blocks, resize them by their handles, rotate with <kbd>R</kbd>, and lock anything fixed in the panel on the right.</p><button class="btn pri" id="gDrawFlow">Open the drawing with flow lines</button>`);
  }
  function bodyEval() {
    const s = S(), sib = scope ? [ctx.L()] : siblings(), ms = sib.map(o => metrics(o, scope));
    const best = (vals, low) => { const v = vals.filter(x => x !== null); if (!v.length) return null; return low ? Math.min(...v) : Math.max(...v); };
    const fd = ms.map(m => m.placed ? m.flowDist : null), bf = best(fd, true);
    const aeP = ms.map(m => m.ae ? m.aeHit / m.ae : null), ba = best(aeP, false);
    const head = `<tr><th></th>${sib.map(o => `<th>${esc(o.name)}${s.chosen === o.id ? ' <span class="pill r-I">chosen</span>' : ''}</th>`).join('')}</tr>`;
    let h = card(`<h3>By the numbers${scope ? ' — inside ' + esc(actById(scope).name) : ''}</h3><div class="relwrap"><table class="list cmp">${head}
      <tr><td>Material handling<br><small class="muted">${esc(typeOf(S().type).unit)} × metres per day, lower is better</small></td>${fd.map(v => `<td class="${v !== null && v === bf ? 'best' : ''}">${v === null ? '—' : fmt(Math.round(v))}</td>`).join('')}</tr>
      <tr><td>A and E pairs touching</td>${ms.map((m, i) => `<td class="${aeP[i] !== null && aeP[i] === ba ? 'best' : ''}">${m.ae ? `${m.aeHit} of ${m.ae}` : '—'}</td>`).join('')}</tr>
      <tr><td>X pairs touching</td>${ms.map(m => `<td class="${m.x ? 'bad' : ''}">${m.x}</td>`).join('')}</tr>
      <tr><td>Activities placed</td>${ms.map(m => `<td>${m.placed} of ${m.n}</td>`).join('')}</tr></table></div>`);
    if (scope) return h + card('<p class="hint">Compare whole-site options and record your choice at the top level.</p><button class="btn" data-scope="">Go to the whole site</button>');
    const tot = sib.map(o => s.factors.reduce((t, f, i) => t + f.w * (RATE[o.study.fr[i]] || 0), 0)), bt = Math.max(...tot);
    h += card(`<h3>Weighted factors</h3><p class="hint">Weight 1–10 for how much a factor matters; rate each option A (excellent) to U (poor).</p><div class="relwrap"><table class="list cmp"><tr><th>Factor</th><th>Weight</th>${sib.map(o => `<th>${esc(o.name)}</th>`).join('')}<th></th></tr>
      ${s.factors.map((f, i) => `<tr><td><input type="text" data-fn="${i}" maxlength="80" value="${esc(f.name)}" ${ro()}></td><td><input type="number" data-fw="${i}" min="1" max="10" value="${f.w}" ${ro()} style="width:64px"></td>
        ${sib.map(o => `<td><select data-fr="${i}" data-l="${esc(o.id)}" ${ro()}><option value="">–</option>${'AEIOU'.split('').map(r => `<option ${o.study.fr[i] === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td>`).join('')}
        <td>${ctx.canEdit() && s.factors.length > 1 ? `<button class="btn sm ghost danger" data-fdel="${i}">✕</button>` : ''}</td></tr>`).join('')}
      <tr><td><b>Weighted total</b></td><td></td>${tot.map(t => `<td class="${t && t === bt ? 'best' : ''}"><b>${t}</b></td>`).join('')}<td></td></tr>
      <tr><td></td><td></td>${sib.map(o => `<td>${s.chosen === o.id ? '<b>✓ Chosen</b>' : ctx.canEdit() ? `<button class="btn sm pri" data-choose="${esc(o.id)}">Choose</button>` : ''}</td>`).join('')}<td></td></tr></table></div>
      ${ctx.canEdit() && s.factors.length < 12 ? '<button class="btn sm" id="gFAdd" style="margin-top:10px">＋ Add a factor</button>' : ''}`);
    return h;
  }
  function bodyReport() {
    const s = S(), ch = ctx.P().layouts.find(l => l.id === s.chosen);
    const levels = acts().filter(a => kids(a.id).length).length;
    return card(`<div class="kpis"><div><b>${acts().length}</b><small>activities on ${1 + (levels ? Math.min(LEVELS - 1, Math.max(...acts().map(depthOf))) : 0)} level(s)</small></div><div><b>${s.routes.length}</b><small>product routes</small></div><div><b>${siblings().length}</b><small>layouts compared</small></div><div><b>${ch ? esc(ch.name) : '—'}</b><small>recommended</small></div></div>
      <p class="hint" style="margin-top:16px">The report opens in your browser's print dialog. Choose <b>Save as PDF</b> to keep a copy or send it.</p>
      <button class="btn pri lg" id="gPrint">Print or save as PDF</button>`);
  }
  const BODIES = [bodyDefine, bodyActs, bodyFlow, bodyRel, bodyDiagram, bodySpace, bodyBlock, bodyAdjust, bodyEval, bodyReport];

  // ---------- render ----------
  function intro() {
    const l = ctx.L(), named = l.spaces.filter(s => s.name && s.slp).length;
    root.innerHTML = `<div class="gintro"><span class="eyebrow">Guided SLP study</span><h1>Plan <em>${esc(l.name)}</em><br>step by step.</h1>
      <p class="lead">Ten short steps take you from the facts about what you do to a scored, printable layout recommendation — the Systematic Layout Planning method, without the textbook.</p>
      <ol class="gsteplist">${STEPS.map((t, i) => `<li><span>${i + 1}</span>${t}</li>`).join('')}</ol>
      ${ctx.canEdit() ? `<div class="chips typepick center"><span class="hint">I'm planning a</span>${Object.entries(TYPES).map(([id, t]) => `<button class="chip ${id === pickType ? 'on sel' : ''}" data-ptype="${id}">${esc(t.label.toLowerCase())}</button>`).join('')}</div>${named ? `<label class="chk"><input type="checkbox" id="gUse" checked> Start from the ${named} named boxes already on this layout</label>` : ''}<button class="btn pri lg" id="gStart">Start the study</button>` : '<p class="hint">No study has been started on this layout yet. Editors can start one.</p>'}
      <p class="hint" style="margin-top:22px">Plan the whole site first, then open any area to plan inside it — up to ${LEVELS} levels deep.</p></div>`;
    root.querySelectorAll('[data-ptype]').forEach(c => c.onclick = () => { pickType = c.dataset.ptype; intro(); });
    const b = root.querySelector('#gStart'); if (!b) return;
    b.onclick = () => {
      const use = root.querySelector('#gUse')?.checked;
      ctx.snapshot(); const st = ctx.newStudy(); st.type = pickType;
      if (use) st.acts = l.spaces.filter(s => s.name && s.slp).map(s => ({ id: s.id, name: s.name, cat: s.cat, area: r2(s.w * s.h), parent: '', note: s.note || '' }));
      l.study = st; ctx.persist(); scope = ''; step = 0; render();
    };
  }
  function crumbs() {
    if (!scope) return `<div class="gcrumbs"><b>Whole site</b></div>`;
    const path = []; let p = scope; while (p) { const a = actById(p); if (!a) break; path.unshift(a); p = a.parent; }
    return `<div class="gcrumbs"><button data-scope="">Whole site</button>${path.map((a, i) => i === path.length - 1 ? ` <span>›</span> <b>${esc(a.name)}</b>` : ` <span>›</span> <button data-scope="${esc(a.id)}">${esc(a.name)}</button>`).join('')}</div>`;
  }
  function render() {
    if (!open) return;
    const l = ctx.L();
    document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', (b.id === 'vGuide') === open));
    if (!l.study) return intro();
    if (scope && !actById(scope)) { scope = ''; step = loadStep(); }
    const done = doneFlags(), nd = done.filter(Boolean).length;
    const sub = kids(scope).filter(a => kids(a.id).length || depthOf(a) < LEVELS);
    root.innerHTML = `<div class="gshell"><nav class="grail">${crumbs()}
      <ol class="gsteps">${STEPS.map((t, i) => `<li><button data-step="${i}" class="${i === step ? 'on' : ''} ${done[i] ? 'done' : ''}"><span class="n">${done[i] ? '✓' : i + 1}</span>${t}</button></li>`).join('')}</ol>
      <div class="gprog"><i style="width:${nd * 10}%"></i></div><small class="muted">${nd} of 10 steps done${scope ? ' at this level' : ''}</small>
      ${sub.some(a => kids(a.id).length) ? `<div class="glevels"><span class="eyebrow">Planned inside</span>${sub.filter(a => kids(a.id).length).map(a => `<button data-scope="${esc(a.id)}">${esc(a.name)} <small>${kids(a.id).length}</small></button>`).join('')}</div>` : ''}</nav>
      <section class="gmain"><div class="gin"><header class="ghead"><span class="eyebrow">Step ${step + 1} of 10${scope ? ' · inside ' + esc(actById(scope).name) : ''}</span><h1>${STEPS[step]}</h1><p class="lead">${LESSON[step].lead}</p>
      <details class="learn"><summary>Learn this step</summary><div>${LESSON[step].more}</div></details></header>
      <div class="gwork">${BODIES[step]()}</div>
      <footer class="gnav"><button class="btn" id="gPrev" ${step ? '' : 'disabled'}>Back</button><span class="sp"></span>${step < 9 ? `<button class="btn pri" id="gNext">Next: ${STEPS[step + 1]}</button>` : ''}</footer></div></section></div>`;
    wire();
  }

  // ---------- events ----------
  function wire() {
    const $$ = s => root.querySelectorAll(s), $1 = s => root.querySelector(s), l = ctx.L();
    $$('[data-step]').forEach(b => b.onclick = () => go(+b.dataset.step));
    $$('[data-scope]').forEach(b => b.onclick = () => setScope(b.dataset.scope));
    $$('[data-open]').forEach(b => b.onclick = () => { setScope(b.dataset.open); go(kids(scope).length ? step : 0); });
    $$('[data-tab]').forEach(b => b.onclick = () => ctx.setActive(ctx.P().layouts.findIndex(x => x.id === b.dataset.tab)));
    if ($1('#gPrev')) $1('#gPrev').onclick = () => go(step - 1);
    if ($1('#gNext')) $1('#gNext').onclick = () => go(step + 1);
    // define
    $$('[data-pq]').forEach(t => t.onchange = () => commit(() => S().pqrst[t.dataset.pq] = t.value.slice(0, 1500)));
    $$('[data-note]').forEach(t => t.onchange = () => commit(() => { const a = actById(t.dataset.note); if (a) a.note = t.value.slice(0, 500); }));
    const site = () => { const w = Math.min(5000, parseFloat($1('#gW').value)), h = Math.min(5000, parseFloat($1('#gD').value)); if (!(w > 0 && h > 0)) return ctx.toast('Width and depth must be above 0'); commit(() => { for (const o of siblings()) { o.w = w; o.h = h; } }, true); };
    if ($1('#gW')) { $1('#gW').onchange = site; $1('#gD').onchange = site; }
    // activities
    $$('[data-a]').forEach(inp => inp.onchange = () => commit(() => {
      const a = actById(inp.dataset.a); if (!a) return; const f = inp.dataset.f;
      if (f === 'name') { const v = inp.value.trim().slice(0, 120); if (v) { a.name = v; for (const o of siblings()) { const b = boxOf(o, a.id); if (b) b.name = v; } } }
      if (f === 'cat') { a.cat = inp.value; for (const o of siblings()) { const b = boxOf(o, a.id); if (b) b.cat = inp.value; } }
      if (f === 'area') a.area = Math.max(0, Math.min(1e7, parseFloat(inp.value) || 0));
    }));
    const addAct = (name, ar, cat) => {
      name = String(name || '').trim().slice(0, 120); if (!name) return;
      if (acts().length >= 300) return ctx.toast('A study can hold up to 300 activities');
      const type = S().type, c = cat || guessTypeCat(type, name, ctx.guessCat), col = typeOf(type).cats.find(x => x.name === c)?.color;
      commit(() => acts().push({ id: uid(), name, cat: ctx.ensureCat(c, col), area: Math.max(0, Math.min(1e7, parseFloat(ar) || 0)), parent: scope, note: '' }));
      setTimeout(() => root.querySelector('#gaName')?.focus(), 0);
    };
    if ($1('#gaAdd')) { $1('#gaAdd').onclick = () => addAct($1('#gaName').value, $1('#gaArea').value); $1('#gaName').onkeydown = $1('#gaArea').onkeydown = e => { if (e.key === 'Enter') $1('#gaAdd').click(); }; }
    $$('[data-quick]').forEach(b => b.onclick = () => addAct(b.dataset.quick, b.dataset.area, b.dataset.cat));
    $$('[data-type]').forEach(b => b.onclick = () => { if (!ctx.canEdit() || S().type === b.dataset.type) return; commit(() => S().type = b.dataset.type); });
    if ($1('#gaImport')) $1('#gaImport').onclick = () => {
      const R = region(); commit(() => { for (const s of l.spaces) if (s.name && !actById(s.id) && s.id !== scope && s.x >= R.x - 0.01 && s.y >= R.y - 0.01 && s.x + s.w <= R.x + R.w + 0.01 && s.y + s.h <= R.y + R.h + 0.01 && !(s.w >= R.w && s.h >= R.h) && acts().length < 300) acts().push({ id: s.id, name: s.name, cat: s.cat, area: r2(s.w * s.h), parent: scope, note: s.note || '' }); });
    };
    $$('[data-del]').forEach(b => b.onclick = async () => {
      const a = actById(b.dataset.del); if (!a) return; const d = descendants(a.id);
      if (d.length && !(await ctx.sure(`Remove "${a.name}" and the ${d.length} area(s) planned inside it? Boxes already on the drawing stay.`, 'Remove'))) return;
      const gone = new Set([a.id, ...d]);
      commit(() => {
        S().acts = acts().filter(x => !gone.has(x.id));
        S().routes = S().routes.filter(r => !gone.has(r.scope)); for (const r of S().routes) r.seq = r.seq.filter(x => !gone.has(x));
        for (const o of siblings()) for (const k of Object.keys(o.rel)) { const [p, q] = k.split('|'); if ((gone.has(p) || gone.has(q)) && !boxOf(o, gone.has(p) ? p : q)) delete o.rel[k]; }
      });
    });
    // flow
    if ($1('#grAdd')) $1('#grAdd').onclick = () => { if (S().routes.length >= 300) return ctx.toast('Up to 300 routes'); commit(() => S().routes.push({ id: uid(), name: '', qty: 1, seq: [], scope })); };
    $$('[data-r]').forEach(inp => inp.onchange = () => commit(() => { const r = S().routes.find(x => x.id === inp.dataset.r); if (!r) return; if (inp.dataset.f === 'name') r.name = inp.value.slice(0, 80); else r.qty = Math.max(0, Math.min(1e7, parseFloat(inp.value) || 0)); }));
    $$('[data-rdel]').forEach(b => b.onclick = () => commit(() => S().routes = S().routes.filter(r => r.id !== b.dataset.rdel)));
    $$('[data-radd]').forEach(sel => sel.onchange = () => { if (!sel.value) return; commit(() => { const r = S().routes.find(x => x.id === sel.dataset.radd); if (r && r.seq.length < 80) r.seq.push(sel.value); }); });
    $$('[data-rs]').forEach(b => b.onclick = () => commit(() => { const r = S().routes.find(x => x.id === b.dataset.rs); const ids = new Set(kids(scope).map(a => a.id)); if (!r) return; const vis = r.seq.filter(x => ids.has(x)); vis.splice(+b.dataset.i, 1); r.seq = vis; }));
    // relationships
    $$('td.c[data-k]').forEach(td => td.onclick = () => {
      if (!ctx.canEdit()) return ctx.toast('Only editors can rate pairs');
      const k = td.dataset.k, order = ['', 'A', 'E', 'I', 'O', 'U', 'X'], cur = (l.rel[k] || {}).r || '', nx = order[(order.indexOf(cur) + 1) % order.length];
      commit(() => { if (nx) l.rel[k] = { reason: '', ...(l.rel[k] || {}), r: nx }; else delete l.rel[k]; });
    });
    $$('[data-reason]').forEach(inp => inp.onchange = () => commit(() => { const r = l.rel[inp.dataset.reason]; if (r) r.reason = inp.value.slice(0, 200); }));
    if ($1('#gSuggest')) $1('#gSuggest').onclick = () => {
      const sug = suggestFromFlow(flows().pair), keys = Object.keys(sug).filter(k => !l.rel[k]);
      if (!Object.keys(sug).length) return ctx.toast('Add product routes in step 3 first');
      if (!keys.length) return ctx.toast('Every pair with flow is already rated');
      commit(() => { for (const k of keys) l.rel[k] = { r: sug[k], reason: 'Material flow' }; }); ctx.toast(`Rated ${keys.length} pair(s) from material flow. Adjust any that don't feel right.`, 4000);
    };
    // diagram
    if ($1('#gShuffle')) $1('#gShuffle').onclick = () => { const key = l.id + scope + kids(scope).map(a => a.id).join(); diag[key] = { seed: (diag[key]?.seed || 1) + 1, pos: null }; render(); };
    const svg = $1('svg.gdiag');
    if (svg) {
      const key = l.id + scope + kids(scope).map(a => a.id).join(), list = kids(scope);
      let dragI = -1;
      const pt = e => { const r = svg.getBoundingClientRect(), k = Math.min(r.width / 1000, r.height / 560), ox = (r.width - 1000 * k) / 2, oy = (r.height - 560 * k) / 2; return { x: (e.clientX - r.left - ox) / k, y: (e.clientY - r.top - oy) / k }; };
      svg.onpointerdown = e => { const g = e.target.closest('.node'); if (!g) return; dragI = +g.dataset.i; svg.setPointerCapture(e.pointerId); };
      svg.onpointermove = e => { if (dragI < 0) return; const p = pt(e); diag[key].pos[dragI] = { x: Math.max(20, Math.min(980, p.x)), y: Math.max(20, Math.min(540, p.y)) }; svg.innerHTML = diagramSvg(list, diag[key].pos, l, '', true); };
      svg.onpointerup = svg.onpointercancel = () => { dragI = -1; };
    }
    // space
    if ($1('#gAllow')) $1('#gAllow').onchange = () => commit(() => S().allowance = Math.max(0, Math.min(300, parseFloat($1('#gAllow').value) || 0)));
    // block layout
    if ($1('#gGen')) $1('#gGen').onclick = () => generate();
    if ($1('#gAlt')) $1('#gAlt').onclick = () => { subAlt.i = (subAlt.i + 1) % subAlt.list.length; placeSub(subAlt.list[subAlt.i]); };
    if ($1('#gDraw')) $1('#gDraw').onclick = () => ctx.showDrawing(false);
    // adjust
    $$('[data-check]').forEach(c => c.onchange = () => commit(() => { if (c.checked) S().checks[c.dataset.check] = true; else delete S().checks[c.dataset.check]; }));
    if ($1('#gDrawFlow')) $1('#gDrawFlow').onclick = () => ctx.showDrawing(true);
    // evaluate
    $$('[data-fn]').forEach(i => i.onchange = () => commit(() => { const v = i.value.trim().slice(0, 80); if (v) S().factors[+i.dataset.fn].name = v; }));
    $$('[data-fw]').forEach(i => i.onchange = () => commit(() => S().factors[+i.dataset.fw].w = Math.round(Math.max(1, Math.min(10, parseFloat(i.value) || 5)))));
    $$('[data-fr]').forEach(sel => sel.onchange = () => commit(() => { const o = ctx.P().layouts.find(x => x.id === sel.dataset.l); if (!o) return; if (sel.value) o.study.fr[sel.dataset.fr] = sel.value; else delete o.study.fr[sel.dataset.fr]; }));
    $$('[data-fdel]').forEach(b => b.onclick = () => commit(() => {
      const i = +b.dataset.fdel; S().factors.splice(i, 1);
      for (const o of siblings()) { const fr = {}; for (const k in o.study.fr) { const n = +k; if (n < i) fr[n] = o.study.fr[k]; else if (n > i) fr[n - 1] = o.study.fr[k]; } o.study.fr = fr; }
    }));
    if ($1('#gFAdd')) $1('#gFAdd').onclick = () => commit(() => S().factors.push({ name: 'New factor', w: 5 }));
    $$('[data-choose]').forEach(b => b.onclick = () => commit(() => S().chosen = b.dataset.choose));
    // report
    if ($1('#gPrint')) $1('#gPrint').onclick = printReport;
  }

  // ---------- generating block layouts ----------
  function blockBox(a, r) { return { id: a.id, name: a.name, x: r2(r.x), y: r2(r.y), w: r2(r.w), h: r2(r.h), fill: (ctx.catColor(a.cat) || '#FFFFFF').toUpperCase(), cat: a.cat, slp: true, locked: false, note: a.note || '' }; }
  function solve(R) {
    const s = S(), list = kids(scope).filter(a => a.area > 0), k = 1 + s.allowance / 100;
    let areas = list.map(a => a.area * k); const tot = areas.reduce((x, y) => x + y, 0), avail = R.w * R.h;
    let note = ''; if (tot > avail) { const f = avail / tot; areas = areas.map(a => a * f); note = `The activities need ${fmt(tot)} m² but only ${fmt(avail)} m² is available, so every block was shrunk to ${Math.round(f * 100)}%.`; }
    return { list, res: generateBlocks(areas, closeness(list), R, 3), note };
  }
  function generate() {
    if (!ctx.canEdit()) return;
    const l = ctx.L(), R = region(); if (!R) return;
    const t0 = performance.now(), { list, res, note } = solve(R);
    if (!res.length) return ctx.toast('Could not generate a layout');
    if (scope) { subAlt = { scope, list: res.map(r => ({ list, rects: r.rects })), i: 0 }; placeSub(subAlt.list[0]); if (note) ctx.toast(note, 6000); return; }
    const P = ctx.P(); if (P.layouts.length + res.length > 100) return ctx.toast('A project can hold up to 100 layouts. Delete some options first.');
    const base = l.name.replace(/ · Option [A-Z]+$/, ''), used = new Set(P.layouts.map(x => x.name));
    let letter = 0; const nextName = () => { let n; do { n = `${base} · Option ${String.fromCharCode(65 + letter % 26)}${letter >= 26 ? Math.floor(letter / 26) : ''}`; letter++; } while (used.has(n)); used.add(n); return n; };
    const ids = new Set(acts().map(a => a.id));
    commit(() => {
      for (const r of res) {
        const fixed = l.spaces.filter(s => s.locked && !ids.has(s.id)).map(s => ({ ...s }));
        const rel = {}; for (const k of Object.keys(l.rel)) { const [a, b] = k.split('|'); if (ids.has(a) && ids.has(b)) rel[k] = { ...l.rel[k] }; }
        P.layouts.push({ id: uid(), name: nextName(), w: l.w, h: l.h, snap: l.snap, spaces: [...fixed, ...list.map((a, i) => blockBox(a, r.rects[i]))], lines: [], labels: [], rel,
          study: { ...JSON.parse(JSON.stringify(l.study)), kind: 'option', fr: {} } });
      }
    }, true);
    ctx.toast(`${res.length} options added as new tabs (${Math.round(performance.now() - t0)} ms).${note ? ' ' + note : ''}`, note ? 7000 : 3500);
  }
  function placeSub(alt) {
    const l = ctx.L(), ids = new Set(), all = new Set();
    for (const a of kids(scope)) { all.add(a.id); for (const d of descendants(a.id)) all.add(d); }
    alt.list.forEach(a => ids.add(a.id));
    commit(() => { l.spaces = l.spaces.filter(s => !all.has(s.id)).concat(alt.list.map((a, i) => blockBox(a, alt.rects[i]))); }, true);
  }

  // ---------- report ----------
  function printReport() {
    const s = S(), l = ctx.L(), P = ctx.P(), rep = document.getElementById('report'), sib = siblings();
    const ch = P.layouts.find(x => x.id === s.chosen), today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    const levelHtml = (sc, title) => {
      const list = kids(sc); if (!list.length) return '';
      const save = scope; scope = sc;
      const { dir, pair } = flows(sc), at = ch || l;
      let h = `<section class="rp-sec"><h2>${esc(title)}</h2>`;
      h += `<h3>Activities</h3><table><tr><th>#</th><th>Activity</th><th>Category</th><th>Area (m²)</th><th>Notes</th></tr>${list.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.name)}</td><td>${esc(a.cat)}</td><td>${fmt(a.area)}</td><td>${esc(a.note)}</td></tr>`).join('')}<tr><td></td><td><b>Total</b></td><td></td><td><b>${fmt(list.reduce((t, a) => t + a.area, 0))}</b></td><td>+${s.allowance}% allowance</td></tr></table>`;
      if (Object.keys(dir).length) h += `<h3>From–to chart (loads per day)</h3><table class="mx"><tr><th></th>${list.map((a, i) => `<th>${i + 1}</th>`).join('')}</tr>${list.map((a, i) => `<tr><th class="l">${i + 1}. ${esc(a.name)}</th>${list.map(b => `<td>${a === b ? '·' : dir[a.id + '>' + b.id] ? fmt(dir[a.id + '>' + b.id]) : ''}</td>`).join('')}</tr>`).join('')}</table>`;
      h += `<h3>Relationship chart</h3><table class="mx"><tr><th></th>${list.map((a, i) => `<th>${i + 1}</th>`).join('')}</tr>${list.map((a, i) => `<tr><th class="l">${i + 1}. ${esc(a.name)}</th>${list.map(b => { const r = a === b ? '' : relOf(at, a.id, b.id); return `<td class="${r ? 'r-' + r : ''}">${a === b ? '·' : r}</td>`; }).join('')}</tr>`).join('')}</table>`;
      const reasons = []; list.forEach((a, i) => list.forEach((b, j) => { const r = at.rel[relKey(a.id, b.id)]; if (j > i && r && r.reason && r.r !== 'U') reasons.push(`<tr><td class="r-${r.r}">${r.r}</td><td>${esc(a.name)} ↔ ${esc(b.name)}</td><td>${esc(r.reason)}</td></tr>`); }));
      if (reasons.length) h += `<h3>Reasons</h3><table>${reasons.join('')}</table>`;
      if (list.length > 1) { const pos = forceLayout(list, closeness(list, at, sc), 1); h += `<h3>Relationship diagram</h3>${diagramSvg(list, pos, at, 'rp-diag')}`; }
      if (sc) { const b = boxOf(at, sc); if (b) h += `<h3>Arrangement inside ${esc(actById(sc).name)} (${esc(at.name)})</h3>${miniPlan(at, { x: b.x, y: b.y, w: b.w, h: b.h }, 'rp-plan')}`; }
      h += '</section>'; scope = save;
      return h + list.filter(a => kids(a.id).length).map(a => levelHtml(a.id, `Inside ${a.name}`)).join('');
    };
    let h = `<header><div class="rp-brand">SLP Studio · Layout study</div><h1>${esc(ctx.projectName())} — ${esc(l.name.replace(/ · Option [A-Z]+$/, ''))}</h1><p>${today}${ch ? ` · Recommended: <b>${esc(ch.name)}</b>` : ''}</p></header>`;
    h += `<section class="rp-sec"><h2>Inputs (P-Q-R-S-T)</h2><table>${PQRST.map(([k, L, t]) => `<tr><th class="l">${L} — ${t}</th><td>${esc(s.pqrst[k]) || '—'}</td></tr>`).join('')}<tr><th class="l">Site</th><td>${fmt(l.w)} × ${fmt(l.h)} m = ${fmt(l.w * l.h)} m²</td></tr></table></section>`;
    h += levelHtml('', 'Whole site');
    const save = scope; scope = '';
    const ms = sib.map(o => metrics(o)), tot = sib.map(o => s.factors.reduce((t, f, i) => t + f.w * (RATE[o.study.fr[i]] || 0), 0));
    h += `<section class="rp-sec"><h2>Layout options</h2><div class="rp-opts">${sib.map((o, i) => `<figure class="${o.id === s.chosen ? 'chosen' : ''}">${miniPlan(o, undefined, 'rp-plan')}<figcaption><b>${esc(o.name)}</b>${o.id === s.chosen ? ' — recommended' : ''}<br>${fmt(Math.round(ms[i].flowDist))} load·m/day · A/E touching ${ms[i].aeHit}/${ms[i].ae} · X touching ${ms[i].x} · weighted score ${tot[i]}</figcaption></figure>`).join('')}</div>
      <h3>Weighted factors</h3><table><tr><th>Factor</th><th>Weight</th>${sib.map(o => `<th>${esc(o.name)}</th>`).join('')}</tr>${s.factors.map((f, i) => `<tr><td>${esc(f.name)}</td><td>${f.w}</td>${sib.map(o => `<td>${o.study.fr[i] || '–'}</td>`).join('')}</tr>`).join('')}<tr><td><b>Total</b></td><td></td>${tot.map(t => `<td><b>${t}</b></td>`).join('')}</tr></table>
      <h3>Practical checks</h3><ul class="rp-checks">${CHECKS.map(([k, t]) => `<li>${s.checks[k] ? '☑' : '☐'} ${esc(t)}</li>`).join('')}</ul></section>`;
    scope = save;
    rep.innerHTML = h;
    if (ctx.canEdit() && !s.reported) commit(() => S().reported = true);
    setTimeout(() => window.print(), 50);
  }

  return {
    open() { if (!ctx.L()) return; open = true; root.hidden = false; document.body.classList.add('guiding'); step = loadStep(); render(); },
    close() { open = false; root.hidden = true; document.body.classList.remove('guiding'); document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.id === 'vDraw')); },
    isOpen: () => open,
    render,
    reset() { scope = ''; diag = {}; subAlt = null; },
  };
}
