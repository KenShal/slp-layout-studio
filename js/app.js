// SLP Layout Studio — 2D plant layout editor with Systematic Layout Planning tools.
import { importXlsx } from './xlsx-import.js';
import * as Sync from './sync.js';

// ---------- constants ----------
const DEFAULT_CATS = [
  ['Production', '#5B8DEF'], ['Assembly', '#7C6CF2'], ['Testing', '#9E9E9E'], ['Storage', '#F2A541'], ['Logistics', '#E3C54A'],
  ['Office', '#4DB6AC'], ['Utilities', '#EF6C57'], ['Aisle', '#F5E66B'], ['Quality', '#66BB6A'], ['Amenities', '#BA68C8'],
  ['Future', '#CFD8DC'], ['Other', '#B0BEC5'],
].map(([name, color]) => ({ name, color }));
const REL = { A: { w: 16, c: '#E53935', n: 4 }, E: { w: 8, c: '#FB8C00', n: 3 }, I: { w: 4, c: '#43A047', n: 2 }, O: { w: 2, c: '#1E88E5', n: 1 }, U: { w: 0, c: '#999', n: 0 }, X: { w: -16, c: '#6D4C41', n: 1 } };
const REL_ORDER = ['', 'A', 'E', 'I', 'O', 'U', 'X'];
const STORE = 'slp-studio-v2';
const NSV = 'http://www.w3.org/2000/svg';

const $ = s => document.querySelector(s);
const el = (t, a = {}, p) => { const e = document.createElementNS(NSV, t); for (const k in a) if (a[k] !== undefined && a[k] !== null) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const uid = () => Math.random().toString(36).slice(2, 10);
const r2 = v => Math.round(v * 100) / 100;
const fmt = v => (Math.round(v * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function guessCat(n) {
  n = (n || '').toLowerCase();
  if (!n) return 'Other';
  const rules = [['Testing', /test/], ['Assembly', /assm|assembl/], ['Storage', /stor|rack|warehouse|bank|store/],
    ['Logistics', /logist|inward|unload|material|supply|dispatch|packing|packmat/], ['Office', /office|meeting|conf/],
    ['Amenities', /\bwc\b|pantry|changing|toilet|canteen/], ['Utilities', /panel|compressor|\bups\b|chiller|battery|utility|tank|el\./],
    ['Aisle', /walk|gangway|aisle|way\b/], ['Quality', /quality|inspect|rqa/], ['Future', /future|expansion/],
    ['Production', /weld|cut|bend|polish|paint|clean|machin|press|laser|roll|wash|blast|sorting|mfg|manufactur|deburr|saw/]];
  for (const [c, re] of rules) if (re.test(n)) return c;
  return 'Other';
}

// ---------- project model ----------
function layoutFromSheet(s, nameOverride) {
  const W = Math.ceil(Math.max(s.bounds[2], ...s.labels.map(l => l.x + l.w), 10));
  const H = Math.ceil(Math.max(s.bounds[3], ...s.labels.map(l => l.y + l.h), 10));
  return {
    id: uid(), name: nameOverride || s.sheet, w: W, h: H, snap: 0.5,
    spaces: s.spaces.map(o => ({ id: uid(), name: o.name || '', x: o.x, y: o.y, w: o.w, h: o.h, fill: (o.fill || '#FFFFFF').toUpperCase(),
      cat: guessCat(o.name), slp: !!o.name && !/dimensions are in|plant layout|production cent/i.test(o.name),
      locked: !o.name && o.w * o.h > 60, note: o.note || '' })),
    labels: s.labels.map(l => ({ id: uid(), x: l.x, y: l.y, w: l.w, h: l.h, text: l.text, dim: !!l.dim })),
    lines: s.lines.map(l => ({ id: uid(), x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2, color: l.color || '#333333', width: l.width || 1.2,
      arrowEnd: l.arrowEnd ?? !!l.arrow, arrowStart: !!l.arrowStart })),
    rel: {},
  };
}
function blankProject(sheets) {
  return { version: 2, active: 0, colorMode: 'original', categories: DEFAULT_CATS.map(c => ({ ...c })), layouts: (sheets || []).map(s => layoutFromSheet(s)) };
}
// Every project that enters the app (local storage, a project file, the shared database) is passed through
// these cleaners, so a tampered file can't inject markup, scripts or huge values into the page.
const HEX = /^#[0-9A-F]{6}$/;
const cColor = (v, d) => { v = String(v || '').toUpperCase(); return HEX.test(v) ? v : d; };
const cNum = (v, d = 0, min = -1e5, max = 1e5) => { v = Number(v); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d; };
const cStr = (v, n = 200) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, n);
const cId = v => { v = String(v || ''); return /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : uid(); };
function cleanLayout(l) {
  const out = { id: cId(l.id), name: cStr(l.name || 'Layout', 80) || 'Layout', w: cNum(l.w, 100, 1, 5000), h: cNum(l.h, 60, 1, 5000), snap: cNum(l.snap, 0.5, 0, 50) };
  out.spaces = (Array.isArray(l.spaces) ? l.spaces : []).slice(0, 5000).map(s => ({
    id: cId(s.id), name: cStr(s.name, 120), x: cNum(s.x), y: cNum(s.y), w: cNum(s.w, 1, 0.01), h: cNum(s.h, 1, 0.01),
    fill: cColor(s.fill, '#FFFFFF'), cat: cStr(s.cat || 'Other', 60), slp: !!s.slp, locked: !!s.locked, note: cStr(s.note, 1000) }));
  out.lines = (Array.isArray(l.lines) ? l.lines : []).slice(0, 5000).map(s => ({
    id: cId(s.id), x1: cNum(s.x1), y1: cNum(s.y1), x2: cNum(s.x2), y2: cNum(s.y2), color: cColor(s.color, '#333333'),
    width: cNum(s.width, 1.2, 0.2, 10), arrowEnd: s.arrowEnd === undefined ? !!s.arrow : !!s.arrowEnd, arrowStart: !!s.arrowStart }));
  out.labels = (Array.isArray(l.labels) ? l.labels : []).slice(0, 5000).map(s => {
    const o = { id: cId(s.id), x: cNum(s.x), y: cNum(s.y), w: cNum(s.w, 1, 0.01), h: cNum(s.h, 1, 0.01), text: cStr(s.text, 300), dim: !!s.dim, bold: !!s.bold };
    if (s.fs !== undefined) o.fs = cNum(s.fs, 1, 0.05, 100); if (s.color) o.color = cColor(s.color, '#37474F'); return o; });
  const ids = new Set(out.spaces.map(s => s.id)); out.rel = {};
  if (l.rel && typeof l.rel === 'object') for (const k of Object.keys(l.rel).slice(0, 20000)) {
    const [a, b] = k.split('|'), r = l.rel[k] || {};
    if (ids.has(a) && ids.has(b) && /^[AEIOUX]$/.test(r.r)) out.rel[k] = { r: r.r, reason: cStr(r.reason, 200) };
  }
  return out;
}
function cleanCategories(list) {
  const seen = new Set(), out = [];
  for (const c of Array.isArray(list) ? list : []) { const name = cStr(c.name, 60).trim(); if (!name || seen.has(name)) continue; seen.add(name); out.push({ name, color: cColor(c.color, '#B0BEC5') }); }
  return out.length ? out : DEFAULT_CATS.map(c => ({ ...c }));
}
function normalize(p) {
  p = p && typeof p === 'object' ? p : {};
  const out = { version: 2, colorMode: p.colorMode === 'category' ? 'category' : 'original', categories: cleanCategories(p.categories),
    layouts: (Array.isArray(p.layouts) ? p.layouts : []).slice(0, 200).map(cleanLayout) };
  if (!out.layouts.length) out.layouts.push(newLayout('Layout 1', 100, 60));
  out.active = Math.min(Math.max(0, cNum(p.active, 0)), out.layouts.length - 1) | 0;
  return out;
}
const newLayout = (name, w, h) => ({ id: uid(), name, w, h, snap: 0.5, spaces: [], labels: [], lines: [], rel: {} });

let P, SEED = null;
const L = () => P.layouts[P.active];
const catOf = name => P.categories.find(c => c.name === name);
const spaceColor = s => (P.colorMode === 'category' && s.name && catOf(s.cat)) ? catOf(s.cat).color : (s.fill || '#FFFFFF');

// ---------- view state ----------
const view = {};
let sel = new Set();
const layer = { grid: true, names: true, sizes: true, labels: true, dims: true, lines: true };
let showRel = false, mode = 'select', drag = null, spaceDown = false, focusName = false;
const hist = [], fut = [];
let saveT;
const ROLE = () => Sync.role(); // 'local' | 'viewer' | 'editor' | 'admin'
const canEdit = () => ['local', 'editor', 'admin'].includes(ROLE());
const canAdmin = () => ['local', 'admin'].includes(ROLE());

function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(P)); } catch (e) { } Sync.push(P); }, 400);
}
function snapshot() { if (!canEdit()) return; hist.push(JSON.stringify(P)); if (hist.length > 120) hist.shift(); fut.length = 0; updUndo(); }
function undo() { if (!hist.length) return; fut.push(JSON.stringify(P)); P = normalize(JSON.parse(hist.pop())); afterLoad(); }
function redo() { if (!fut.length) return; hist.push(JSON.stringify(P)); P = normalize(JSON.parse(fut.pop())); afterLoad(); }
function updUndo() { $('#undo').disabled = !hist.length; $('#redo').disabled = !fut.length; }
function afterLoad() { const ids = allIds(); sel = new Set([...sel].filter(id => ids.has(id))); renderAll(); persist(); }
function toast(t, ms = 2200) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), ms); }
const allIds = () => new Set([...L().spaces, ...L().lines, ...L().labels].map(o => o.id));
function find(id) {
  const l = L();
  let o = l.spaces.find(s => s.id === id); if (o) return { kind: 'space', o };
  o = l.lines.find(s => s.id === id); if (o) return { kind: 'line', o };
  o = l.labels.find(s => s.id === id); if (o) return { kind: 'label', o };
  return null;
}
const selected = () => [...sel].map(find).filter(Boolean);

// ---------- view transform ----------
const svg = $('#svg'), world = $('#world'), stage = $('#stage');
const RULER = 24;
function V() { const id = L().id; if (!view[id]) fit(); return view[id]; }
function fit() {
  const l = L(), r = svg.getBoundingClientRect();
  const k = Math.max(0.5, Math.min((r.width - RULER - 40) / Math.max(l.w, 1), (r.height - RULER - 40) / Math.max(l.h, 1)));
  view[l.id] = { k, x: RULER + (r.width - RULER - l.w * k) / 2, y: RULER + (r.height - RULER - l.h * k) / 2 };
  applyView();
}
function applyView() { const v = view[L().id]; if (!v) return; world.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`); drawGrid(); drawSel(); drawRulers(); }
function toW(ev) { const r = svg.getBoundingClientRect(), v = V(); return { x: (ev.clientX - r.left - v.x) / v.k, y: (ev.clientY - r.top - v.y) / v.k }; }
function zoomAt(f, cx, cy) {
  const v = V(), r = svg.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2;
  const nk = Math.min(400, Math.max(0.3, v.k * f)); v.x = cx - (cx - v.x) * nk / v.k; v.y = cy - (cy - v.y) * nk / v.k; v.k = nk; applyView(); renderObjects();
}
const snapV = v => { const s = L().snap; return s > 0 ? Math.round(v / s) * s : r2(v); };

// ---------- rendering ----------
function textColor(hex) {
  if (!hex || !/^#?[0-9a-f]{6}$/i.test(hex)) return '#1D2330'; const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); return (r * 299 + g * 587 + b * 114) / 1000 < 140 ? '#FFFFFF' : '#1D2330';
}
function niceStep(k) { // metres per minor tick so ticks are >= ~8px apart
  for (const s of [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100]) if (s * k >= 8) return s; return 200;
}
function drawGrid() {
  const g = $('#gGrid'); g.innerHTML = ''; const l = L(), v = view[l.id]; if (!v) return;
  el('rect', { x: 0, y: 0, width: l.w, height: l.h, fill: 'var(--site)', stroke: 'var(--siteLine)', 'stroke-width': 2 / v.k }, g);
  if (layer.grid) {
    const step = niceStep(v.k) < 1 ? 1 : niceStep(v.k), big = step * 5;
    let d = '', d2 = '';
    for (let x = 0; x <= l.w + 1e-6; x += step) { const isBig = Math.abs(x / big - Math.round(x / big)) < 1e-6; (isBig ? (d2 += `M${x},0V${l.h}`) : (d += `M${x},0V${l.h}`)); }
    for (let y = 0; y <= l.h + 1e-6; y += step) { const isBig = Math.abs(y / big - Math.round(y / big)) < 1e-6; (isBig ? (d2 += `M0,${y}H${l.w}`) : (d += `M0,${y}H${l.w}`)); }
    el('path', { d, stroke: 'var(--grid)', 'stroke-width': 1 / v.k, fill: 'none' }, g);
    el('path', { d: d2, stroke: 'var(--grid2)', 'stroke-width': 1 / v.k, fill: 'none' }, g);
  }
  // site resize handle (bottom-right) + site size tag
  if (canEdit()) {
    const hs = 12 / v.k;
    el('rect', { x: l.w - hs / 2, y: l.h - hs / 2, width: hs, height: hs, fill: '#FFFFFF', stroke: 'var(--acc)', 'stroke-width': 2 / v.k, 'data-site': '1', style: 'cursor:nwse-resize' }, g);
  }
  const t = el('text', { x: l.w, y: l.h + 16 / v.k, 'text-anchor': 'end', 'font-size': 11 / v.k, fill: 'var(--mut)' }, g);
  t.textContent = `Site ${fmt(l.w)} × ${fmt(l.h)} m`;
}
function drawRulers() {
  const v = view[L().id]; if (!v) return; const l = L();
  for (const [id, horiz] of [['#rulerX', true], ['#rulerY', false]]) {
    const c = $(id), dpr = window.devicePixelRatio || 1, rect = c.getBoundingClientRect();
    c.width = rect.width * dpr; c.height = rect.height * dpr;
    const x = c.getContext('2d'); x.scale(dpr, dpr); x.clearRect(0, 0, rect.width, rect.height);
    const css = getComputedStyle(document.documentElement);
    x.fillStyle = css.getPropertyValue('--panel'); x.fillRect(0, 0, rect.width, rect.height);
    const minor = niceStep(v.k), labelEvery = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => s * v.k >= 50) || 1000;
    const len = horiz ? rect.width : rect.height, off = horiz ? v.x : v.y;
    const from = Math.floor(((horiz ? RULER : RULER) - off) / v.k / minor) * minor, to = (len - off) / v.k;
    // site extent band
    x.fillStyle = css.getPropertyValue('--acc2');
    if (horiz) x.fillRect(off, 0, (horiz ? l.w : l.h) * v.k, RULER); else x.fillRect(0, off, RULER, l.h * v.k);
    x.strokeStyle = css.getPropertyValue('--mut'); x.fillStyle = css.getPropertyValue('--ink'); x.lineWidth = 1;
    x.font = '10px system-ui, sans-serif';
    for (let m = Math.max(from, -1e6); m <= to; m += minor) {
      const p = Math.round(off + m * v.k) + 0.5; if (p < RULER) continue;
      const isLab = Math.abs(m / labelEvery - Math.round(m / labelEvery)) < 1e-6;
      const isMid = !isLab && Math.abs(m / (labelEvery / 2) - Math.round(m / (labelEvery / 2))) < 1e-6;
      const tl = isLab ? RULER - 4 : isMid ? 9 : 5;
      x.beginPath();
      if (horiz) { x.moveTo(p, RULER); x.lineTo(p, RULER - tl); } else { x.moveTo(RULER, p); x.lineTo(RULER - tl, p); }
      x.stroke();
      if (isLab) {
        const t = fmt(r2(m)) + (m === 0 ? ' m' : '');
        if (horiz) x.fillText(t, p + 3, 10);
        else { x.save(); x.translate(10, p - 3); x.rotate(-Math.PI / 2); x.fillText(t, 0, 0); x.restore(); }
      }
    }
    x.strokeStyle = css.getPropertyValue('--line'); x.beginPath();
    if (horiz) { x.moveTo(0, RULER - 0.5); x.lineTo(rect.width, RULER - 0.5); } else { x.moveTo(RULER - 0.5, 0); x.lineTo(RULER - 0.5, rect.height); }
    x.stroke();
  }
}
function fitText(t, lines, w, h, k, maxPx) {
  // lines: [{text, weight, scale}] — choose a font size that fits width and height
  let fs = Math.min(h * 0.42, maxPx / k);
  for (const ln of lines) fs = Math.min(fs, (w * 0.94) / Math.max(3, ln.text.length * 0.56 * (ln.scale || 1)));
  if (fs * k < 6) return false;
  const total = lines.reduce((a, ln) => a + fs * (ln.scale || 1) * 1.18, 0);
  if (total > h * 0.98) {
    // fall back to the first line only
    if (lines.length > 1 && fs * 1.18 <= h) lines = [lines[0]]; else return false;
  }
  let y = -(lines.reduce((a, ln) => a + fs * (ln.scale || 1) * 1.18, 0)) / 2;
  for (const ln of lines) {
    const size = fs * (ln.scale || 1); y += size * 1.18;
    const s = el('tspan', { x: 0, y: y - size * 0.32, 'font-size': size, 'font-weight': ln.weight || 500, 'fill-opacity': ln.op || 1 }, t);
    s.textContent = ln.text;
  }
  return true;
}
function wrapWords(text, w, fsGuess) {
  const max = Math.max(4, Math.floor(w / (fsGuess * 0.56)));
  const out = []; let cur = '';
  for (const wd of text.split(/\s+/)) { if ((cur + ' ' + wd).trim().length > max && cur) { out.push(cur); cur = wd; } else cur = (cur + ' ' + wd).trim(); }
  if (cur) out.push(cur); return out;
}
function renderObjects() {
  const l = L(), v = V();
  // spaces (largest first so small ones sit on top)
  const g = $('#gSpaces'); g.innerHTML = '';
  for (const s of [...l.spaces].sort((a, b) => b.w * b.h - a.w * a.h)) {
    const col = spaceColor(s);
    const gg = el('g', { 'data-id': s.id, transform: `translate(${s.x},${s.y})`, class: 'obj' + (s.locked ? ' locked' : '') }, g);
    el('rect', { width: s.w, height: s.h, fill: col, 'fill-opacity': 0.94, stroke: '#4A5163', 'stroke-width': 1 / v.k }, gg);
    const lines = [];
    if (layer.names && s.name) {
      const guess = Math.min(s.h * 0.3, 13 / v.k);
      for (const t of wrapWords(s.name, s.w * 0.94, guess).slice(0, 3)) lines.push({ text: t, weight: 600 });
    }
    if (layer.sizes && (s.name || s.w * s.h >= 4)) lines.push({ text: `${fmt(s.w)} × ${fmt(s.h)} m`, weight: 400, scale: 0.82, op: 0.85 });
    if (lines.length && s.w * v.k > 18 && s.h * v.k > 9) {
      const t = el('text', { transform: `translate(${s.w / 2},${s.h / 2})`, 'text-anchor': 'middle', fill: textColor(col), 'pointer-events': 'none' }, gg);
      if (!fitText(t, lines, s.w, s.h, v.k, 14)) t.remove();
    }
  }
  // lines / arrows
  const gl = $('#gLines'); gl.innerHTML = '';
  if (layer.lines) for (const ln of l.lines) {
    const gg = el('g', { 'data-id': ln.id, class: 'obj' }, gl);
    el('line', { x1: ln.x1, y1: ln.y1, x2: ln.x2, y2: ln.y2, stroke: 'transparent', 'stroke-width': 12 / v.k, 'stroke-linecap': 'round' }, gg);
    el('line', { x1: ln.x1, y1: ln.y1, x2: ln.x2, y2: ln.y2, stroke: ln.color, color: ln.color, 'stroke-width': (ln.width || 1.2) * 1.4 / v.k,
      'marker-end': ln.arrowEnd ? 'url(#arr)' : null, 'marker-start': ln.arrowStart ? 'url(#arrS)' : null, 'pointer-events': 'none' }, gg);
  }
  // text labels / notes / dimensions
  const gt = $('#gLabels'); gt.innerHTML = '';
  for (const lb of l.labels) {
    if (lb.dim ? !layer.dims : !layer.labels) continue;
    const fs = lb.fs ? lb.fs : Math.min(lb.h * 0.7, 11 / v.k);
    if (fs * v.k < 5 && !sel.has(lb.id)) continue;
    const gg = el('g', { 'data-id': lb.id, class: 'obj' }, gt);
    el('rect', { x: lb.x, y: lb.y, width: lb.w, height: lb.h, fill: 'transparent' }, gg);
    const t = el('text', { x: lb.x + lb.w / 2, y: lb.y + lb.h / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: lb.color || (lb.dim ? '#C62828' : '#37474F'),
      'font-size': fs, 'font-style': lb.dim ? 'normal' : 'italic', 'font-weight': lb.bold ? 700 : 400, 'pointer-events': 'none' }, gg);
    t.textContent = lb.text;
  }
  renderRel(); drawSel();
}
const center = s => ({ x: s.x + s.w / 2, y: s.y + s.h / 2 });
function relPairs() {
  const l = L(), m = new Map(l.spaces.map(s => [s.id, s])), out = [];
  for (const k in l.rel) { const [a, b] = k.split('|'), A = m.get(a), B = m.get(b); if (A && B && l.rel[k].r && l.rel[k].r !== 'U') out.push({ A, B, ...l.rel[k], k }); }
  return out;
}
function renderRel() {
  const g = $('#gRel'); g.innerHTML = ''; if (!showRel) return; const v = V();
  for (const p of relPairs()) {
    const a = center(p.A), b = center(p.B), R = REL[p.r];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    for (let i = 0; i < R.n; i++) {
      const o = (i - (R.n - 1) / 2) * 3 / v.k;
      el('line', { x1: a.x + nx * o, y1: a.y + ny * o, x2: b.x + nx * o, y2: b.y + ny * o, stroke: R.c, 'stroke-width': 1.6 / v.k, 'stroke-dasharray': p.r === 'X' ? `${6 / v.k} ${4 / v.k}` : null, 'stroke-opacity': .85, 'pointer-events': 'none' }, g);
    }
    el('circle', { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, r: 8 / v.k, fill: R.c, 'pointer-events': 'none' }, g);
    const t = el('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, 'font-size': 11 / v.k, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fff', 'font-weight': 700, 'pointer-events': 'none' }, g);
    t.textContent = p.r;
  }
}
function handle(g, x, y, k, data, cursor) {
  const hs = 10 / k;
  el('rect', { x: x - hs / 2, y: y - hs / 2, width: hs, height: hs, fill: '#FFFFFF', stroke: '#2F6FED', 'stroke-width': 1.5 / k, ...data, style: `cursor:${cursor}` }, g);
}
function drawSel() {
  const g = $('#gSel'); g.innerHTML = ''; const v = view[L().id]; if (!v) return;
  const items = selected();
  for (const { kind, o } of items) {
    if (kind === 'line') {
      el('line', { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, stroke: '#2F6FED', 'stroke-opacity': .35, 'stroke-width': 8 / v.k, 'stroke-linecap': 'round', 'pointer-events': 'none' }, g);
      if (items.length === 1 && canEdit()) { handle(g, o.x1, o.y1, v.k, { 'data-end': '1' }, 'crosshair'); handle(g, o.x2, o.y2, v.k, { 'data-end': '2' }, 'crosshair'); }
      if (items.length === 1) tag(g, (o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2 - 10 / v.k, `${fmt(Math.hypot(o.x2 - o.x1, o.y2 - o.y1))} m`, v.k);
      continue;
    }
    el('rect', { x: o.x, y: o.y, width: o.w, height: o.h, fill: 'none', stroke: '#2F6FED', 'stroke-width': 2.5 / v.k, 'stroke-dasharray': kind === 'label' ? `${4 / v.k} ${3 / v.k}` : null, 'pointer-events': 'none' }, g);
    if (items.length === 1 && !o.locked && canEdit())
      for (const [hx, hy, c] of [[0, 0, 'nw'], [.5, 0, 'n'], [1, 0, 'ne'], [1, .5, 'e'], [1, 1, 'se'], [.5, 1, 's'], [0, 1, 'sw'], [0, .5, 'w']])
        handle(g, o.x + o.w * hx, o.y + o.h * hy, v.k, { 'data-h': c }, `${c}-resize`);
    if (items.length === 1 && kind === 'space') tag(g, o.x + o.w / 2, o.y - 8 / v.k, `${fmt(o.w)} × ${fmt(o.h)} m = ${fmt(o.w * o.h)} m²`, v.k);
  }
  if (drag && (drag.type === 'marquee' || drag.type === 'add')) {
    const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1), w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
    el('rect', { x, y, width: w, height: h, fill: drag.type === 'add' ? '#7C6CF244' : '#2F6FED1F', stroke: drag.type === 'add' ? '#7C6CF2' : '#2F6FED', 'stroke-width': 1.5 / v.k }, g);
    if (drag.type === 'add' && w > 0) tag(g, x + w / 2, y - 8 / v.k, `${fmt(w)} × ${fmt(h)} m`, v.k);
  }
  if (drag && drag.type === 'arrow') {
    el('line', { x1: drag.x0, y1: drag.y0, x2: drag.x1, y2: drag.y1, stroke: '#2F6FED', color: '#2F6FED', 'stroke-width': 2 / v.k, 'marker-end': 'url(#arr)' }, g);
    tag(g, (drag.x0 + drag.x1) / 2, (drag.y0 + drag.y1) / 2 - 10 / v.k, `${fmt(Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0))} m`, v.k);
  }
}
function tag(g, x, y, text, k) {
  const t = el('text', { x, y, 'text-anchor': 'middle', 'font-size': 11 / k, fill: '#2F6FED', 'font-weight': 650, 'pointer-events': 'none', 'paint-order': 'stroke', stroke: '#FFFFFF', 'stroke-width': 3 / k }, g);
  t.textContent = text;
}

// ---------- side panels ----------
function renderTabs() {
  const t = $('#tabs'); t.innerHTML = '';
  P.layouts.forEach((l, i) => {
    const b = document.createElement('button'); b.className = 'tab' + (i === P.active ? ' on' : ''); b.textContent = l.name; b.title = 'Double-click to rename';
    b.onclick = () => { P.active = i; sel.clear(); renderAll(); persist(); };
    b.ondblclick = async () => { if (!canEdit()) return; const n = await askText('Rename layout', 'Layout name', l.name, 80); if (n && n.trim()) { snapshot(); l.name = n.trim(); renderTabs(); persist(); } };
    t.appendChild(b);
  });
}
function renderList() {
  const q = $('#search').value.toLowerCase(), cf = $('#catFilter').value, named = $('#namedOnly').checked, so = $('#sortSel').value;
  let arr = L().spaces.filter(s => (!named || s.name) && (!cf || s.cat === cf) && (!q || (s.name || '').toLowerCase().includes(q)));
  arr.sort(so === 'area' ? (a, b) => b.w * b.h - a.w * a.h : (a, b) => (a.name || '~').localeCompare(b.name || '~', undefined, { numeric: true }));
  $('#list').innerHTML = arr.map(s => `<div class="it ${sel.has(s.id) ? 'sel' : ''}" data-id="${s.id}"><span class="sw" style="background:${spaceColor(s)}"></span><span class="nm">${esc(s.name) || '<i class=muted>unnamed</i>'}<small>${fmt(s.w)} × ${fmt(s.h)} m</small></span><span class="ar">${Math.round(s.w * s.h).toLocaleString()} m²</span></div>`).join('')
    || '<div class="hint" style="padding:12px">No spaces match.</div>';
}
function renderCatFilter() {
  const c = $('#catFilter'), v = c.value;
  c.innerHTML = '<option value="">All categories</option>' + P.categories.map(k => `<option>${esc(k.name)}</option>`).join(''); c.value = v;
}
const catOptions = cur => P.categories.map(c => `<option ${c.name === cur ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
function stats() {
  const l = L(); let used = 0; const byCat = {};
  for (const s of l.spaces) if (s.name) { const a = s.w * s.h; used += a; byCat[s.cat] = (byCat[s.cat] || 0) + a; }
  let score = 0, xPen = 0; const pairs = relPairs();
  for (const p of pairs) { const a = center(p.A), b = center(p.B), d = Math.abs(a.x - b.x) + Math.abs(a.y - b.y); if (p.r === 'X') xPen += d; else score += REL[p.r].w * d; }
  return { site: l.w * l.h, used, byCat, score, xPen, nPairs: pairs.length };
}
function field(label, inner) { return `<label class="f"><span>${label}</span>${inner}</label>`; }
const dis = () => canEdit() ? '' : 'disabled';
function renderProps() {
  const box = $('#props'), l = L(), st = stats(), items = selected(), ro = dis();
  let body = '';
  if (items.length === 1 && items[0].kind === 'space') {
    const s = items[0].o, rels = relPairs().filter(p => p.A === s || p.B === s);
    body = `<div class="sec"><h3>Box</h3>
      ${field('Name', `<input type="text" id="pName" value="${esc(s.name)}" placeholder="Name this box" ${ro}>`)}
      <div class="row">${field('Category', `<select id="pCat" ${ro}>${catOptions(s.cat)}</select>`)}
      ${field('Own colour', `<input type="color" id="pFill" value="${/^#[0-9a-f]{6}$/i.test(s.fill || '') ? s.fill : '#ffffff'}" ${ro}>`)}</div>
      ${P.colorMode === 'category' && s.name ? '<div class="hint" style="margin:-4px 0 8px">Shown in its category colour. Switch <b>Colours</b> to <i>Original</i> to see its own colour.</div>' : ''}
      <div class="row">${field('X from left (m)', `<input type="number" step="0.5" id="pX" value="${r2(s.x)}" ${ro}>`)}${field('Y from top (m)', `<input type="number" step="0.5" id="pY" value="${r2(s.y)}" ${ro}>`)}</div>
      <div class="row">${field('Width (m)', `<input type="number" step="0.5" min="0.1" id="pW" value="${r2(s.w)}" ${ro}>`)}${field('Depth (m)', `<input type="number" step="0.5" min="0.1" id="pH" value="${r2(s.h)}" ${ro}>`)}</div>
      ${field('Area m² (edit to scale, keeping proportions)', `<input type="number" step="1" id="pA" value="${r2(s.w * s.h)}" ${ro}>`)}
      ${field('Notes / requirements', `<textarea id="pNote" rows="2" ${ro}>${esc(s.note)}</textarea>`)}
      <label class="chk"><input type="checkbox" id="pSlp" ${s.slp ? 'checked' : ''} ${ro}> Include in relationship chart</label>
      <label class="chk"><input type="checkbox" id="pLock" ${s.locked ? 'checked' : ''} ${ro}> Lock (walls, columns, fixed utilities)</label>
      <div class="row"><button class="btn" id="pRot" ${ro}>Rotate 90°</button><button class="btn" id="pDup" ${ro}>Duplicate</button><button class="btn danger" id="pDel" ${ro}>Delete</button></div>
      <div class="row" style="margin-top:6px"><button class="btn" id="pFront" ${ro}>To front</button><button class="btn" id="pBack" ${ro}>To back</button></div></div>
      <div class="sec"><h3>Relationships (${rels.length})</h3>${rels.length ? rels.map(p => { const o = p.A === s ? p.B : p.A; return `<div class="cat"><span class="pill r-${p.r}">${p.r}</span><span class="nm">${esc(o.name)}</span><span class="muted">${Math.round(Math.abs(center(o).x - center(s).x) + Math.abs(center(o).y - center(s).y))} m</span></div>`; }).join('') : '<div class="hint">None yet. Open the Relationship chart to rate pairs.</div>'}</div>`;
  } else if (items.length === 1 && items[0].kind === 'line') {
    const o = items[0].o;
    body = `<div class="sec"><h3>Arrow / line</h3>
      <div class="hint" style="margin-bottom:8px">Length ${fmt(Math.hypot(o.x2 - o.x1, o.y2 - o.y1))} m. Drag the line to move it, or drag an end handle to reshape it. Hold <kbd>Shift</kbd> to keep it straight.</div>
      <div class="row">${field('Colour', `<input type="color" id="lCol" value="${/^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#333333'}" ${ro}>`)}${field('Thickness', `<input type="number" id="lW" min="0.5" max="8" step="0.5" value="${o.width || 1.2}" ${ro}>`)}</div>
      <label class="chk"><input type="checkbox" id="lEnd" ${o.arrowEnd ? 'checked' : ''} ${ro}> Arrowhead at end</label>
      <label class="chk"><input type="checkbox" id="lStart" ${o.arrowStart ? 'checked' : ''} ${ro}> Arrowhead at start</label>
      <div class="row"><button class="btn" id="lFlip" ${ro}>Reverse</button><button class="btn" id="lDup" ${ro}>Duplicate</button><button class="btn danger" id="lDel" ${ro}>Delete</button></div></div>`;
  } else if (items.length === 1 && items[0].kind === 'label') {
    const o = items[0].o;
    body = `<div class="sec"><h3>Text / note</h3>
      ${field('Text', `<textarea id="tTxt" rows="2" ${ro}>${esc(o.text)}</textarea>`)}
      <div class="row">${field('Text size (m)', `<input type="number" id="tFs" min="0.2" step="0.1" value="${r2(o.fs || Math.min(o.h * 0.7, 1.2))}" ${ro}>`)}${field('Colour', `<input type="color" id="tCol" value="${/^#[0-9a-f]{6}$/i.test(o.color || '') ? o.color : (o.dim ? '#c62828' : '#37474f')}" ${ro}>`)}</div>
      <label class="chk"><input type="checkbox" id="tBold" ${o.bold ? 'checked' : ''} ${ro}> Bold</label>
      <label class="chk"><input type="checkbox" id="tDim" ${o.dim ? 'checked' : ''} ${ro}> Dimension label (shown with the Dimensions layer)</label>
      <div class="row"><button class="btn" id="tDup" ${ro}>Duplicate</button><button class="btn danger" id="tDel" ${ro}>Delete</button></div></div>`;
  } else if (items.length > 1) {
    const sp = items.filter(i => i.kind === 'space').map(i => i.o), area = sp.reduce((a, s) => a + s.w * s.h, 0);
    body = `<div class="sec"><h3>${items.length} items selected</h3><div class="hint" style="margin-bottom:8px">${sp.length} boxes, ${fmt(area)} m². Drag any of them to move all; arrow keys nudge.</div>
      ${sp.length ? field('Set category', `<select id="mCat" ${ro}><option value="">—</option>${catOptions('')}</select>`) : ''}
      <div class="row"><button class="btn" id="mAlignL" ${ro}>Align left</button><button class="btn" id="mAlignT" ${ro}>Align top</button></div>
      <div class="row" style="margin-top:6px"><button class="btn" id="mDup" ${ro}>Duplicate</button><button class="btn danger" id="mDel" ${ro}>Delete</button></div></div>`;
  } else {
    body = `<div class="sec"><h3>Site</h3>
      ${field('Layout name', `<input type="text" id="lName" value="${esc(l.name)}" ${ro}>`)}
      <div class="row">${field('Width (m)', `<input type="number" id="lSW" min="1" step="1" value="${l.w}" ${ro}>`)}${field('Depth (m)', `<input type="number" id="lSH" min="1" step="1" value="${l.h}" ${ro}>`)}${field('Snap (m)', `<input type="number" id="lSnap" step="0.25" min="0" value="${l.snap}" ${ro}>`)}</div>
      <div class="hint">You can also drag the blue square at the site's bottom-right corner.</div></div>
      <div class="sec"><h3>How to use</h3><div class="hint" style="line-height:1.75">
      <b>Box</b> <kbd>B</kbd>: drag to draw, then type its name · <b>Arrow</b> <kbd>A</kbd>: drag from start to end · <b>Text</b> <kbd>T</kbd>: click to place<br>
      Click to select · <kbd>Shift</kbd>+click to add more · drag on empty floor to box-select<br>
      Drag to move · handles to resize · <kbd>R</kbd> rotate · <kbd>Ctrl</kbd>+<kbd>D</kbd> duplicate · <kbd>Del</kbd> delete · <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo<br>
      Scroll to zoom · drag with right mouse button or hold <kbd>Space</kbd> to pan</div></div>`;
  }
  const kpi = `<div class="sec"><h3>${esc(l.name)}</h3>
    <div class="kpi"><div><b>${Math.round(st.site).toLocaleString()}</b><small>site m²</small></div>
    <div><b>${Math.round(st.used).toLocaleString()}</b><small>named box m² (${st.site ? Math.round(st.used / st.site * 100) : 0}%)</small></div>
    <div><b>${l.spaces.filter(s => s.name).length}</b><small>named boxes</small></div>
    <div title="Sum of closeness weight × rectilinear distance (A=16, E=8, I=4, O=2). Lower is better."><b>${st.nPairs ? Math.round(st.score).toLocaleString() : '—'}</b><small>SLP flow score ↓</small></div></div>
    ${st.nPairs ? `<div class="hint" style="margin-top:6px">${st.nPairs} rated pairs · X-pairs ${Math.round(st.xPen)} m apart (higher is better)</div>` : ''}</div>`;
  const catMax = Math.max(1, ...Object.values(st.byCat));
  const cats = `<div class="sec"><h3>Area by category</h3>${Object.entries(st.byCat).sort((a, b) => b[1] - a[1]).map(([c, a]) => `<div class="cat"><span class="sw" style="background:${catOf(c)?.color || '#999'}"></span><span class="nm">${esc(c)}</span><span class="bar" style="background:${catOf(c)?.color || '#999'};width:${60 * a / catMax}px"></span><span class="muted">${Math.round(a).toLocaleString()}</span></div>`).join('') || '<div class="hint">Name some boxes to see this.</div>'}</div>`;
  box.innerHTML = body + kpi + cats;
  wireProps(items);
  if (focusName) { focusName = false; const n = $('#pName'); if (n) { n.focus(); n.select(); } }
}
function wireProps(items) {
  const on = (id, ev, fn) => { const e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
  const upd = (fn, full = true) => { snapshot(); fn(); persist(); full ? renderAll() : (renderObjects(), renderList()); };
  const num = (e, fn, min) => { const v = parseFloat(e.target.value); if (!isNaN(v) && (min === undefined || v >= min)) upd(() => fn(v)); };
  const o = items[0]?.o;
  if (items.length === 1 && items[0].kind === 'space') {
    const s = o;
    on('pName', 'change', e => upd(() => { s.name = e.target.value.trim(); if (s.cat === 'Other') s.cat = guessCat(s.name); if (s.name) s.slp = true; }));
    on('pName', 'keydown', e => { if (e.key === 'Enter') e.target.blur(); });
    on('pCat', 'change', e => upd(() => s.cat = e.target.value));
    on('pFill', 'change', e => upd(() => s.fill = e.target.value.toUpperCase()));
    on('pX', 'change', e => num(e, v => s.x = v)); on('pY', 'change', e => num(e, v => s.y = v));
    on('pW', 'change', e => num(e, v => s.w = v, 0.05)); on('pH', 'change', e => num(e, v => s.h = v, 0.05));
    on('pA', 'change', e => num(e, a => { const f = Math.sqrt(a / (s.w * s.h)); s.w = r2(s.w * f); s.h = r2(s.h * f); }, 0.01));
    on('pNote', 'change', e => upd(() => s.note = e.target.value, false));
    on('pSlp', 'change', e => upd(() => s.slp = e.target.checked, false));
    on('pLock', 'change', e => upd(() => s.locked = e.target.checked));
    on('pRot', 'click', rotateSel); on('pDup', 'click', dupSel); on('pDel', 'click', delSel);
    on('pFront', 'click', () => upd(() => { const a = L().spaces; a.splice(a.indexOf(s), 1); a.push(s); }));
    on('pBack', 'click', () => upd(() => { const a = L().spaces; a.splice(a.indexOf(s), 1); a.unshift(s); }));
  } else if (items.length === 1 && items[0].kind === 'line') {
    on('lCol', 'change', e => upd(() => o.color = e.target.value.toUpperCase()));
    on('lW', 'change', e => num(e, v => o.width = v, 0.2));
    on('lEnd', 'change', e => upd(() => o.arrowEnd = e.target.checked));
    on('lStart', 'change', e => upd(() => o.arrowStart = e.target.checked));
    on('lFlip', 'click', () => upd(() => { [o.x1, o.y1, o.x2, o.y2] = [o.x2, o.y2, o.x1, o.y1]; }));
    on('lDup', 'click', dupSel); on('lDel', 'click', delSel);
  } else if (items.length === 1 && items[0].kind === 'label') {
    on('tTxt', 'change', e => upd(() => { o.text = e.target.value; fitLabelBox(o); }));
    on('tFs', 'change', e => num(e, v => { o.fs = v; fitLabelBox(o); }, 0.05));
    on('tCol', 'change', e => upd(() => o.color = e.target.value));
    on('tBold', 'change', e => upd(() => o.bold = e.target.checked));
    on('tDim', 'change', e => upd(() => o.dim = e.target.checked));
    on('tDup', 'click', dupSel); on('tDel', 'click', delSel);
  } else if (items.length > 1) {
    const sp = items.filter(i => i.kind === 'space').map(i => i.o);
    on('mCat', 'change', e => e.target.value && upd(() => sp.forEach(s => s.cat = e.target.value)));
    on('mAlignL', 'click', () => upd(() => { const m = Math.min(...sp.map(s => s.x)); sp.forEach(s => s.x = m); }));
    on('mAlignT', 'click', () => upd(() => { const m = Math.min(...sp.map(s => s.y)); sp.forEach(s => s.y = m); }));
    on('mDup', 'click', dupSel); on('mDel', 'click', delSel);
  } else {
    on('lName', 'change', e => e.target.value.trim() && upd(() => L().name = e.target.value.trim()));
    on('lSW', 'change', e => num(e, v => L().w = v, 1)); on('lSH', 'change', e => num(e, v => L().h = v, 1));
    on('lSnap', 'change', e => { const v = parseFloat(e.target.value); if (v >= 0) { L().snap = v; persist(); } });
  }
}
function fitLabelBox(o) { const fs = o.fs || Math.min(o.h * 0.7, 1.2); const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 }; o.w = r2(Math.max(1, o.text.length * fs * 0.6)); o.h = r2(fs * 1.5); o.x = r2(c.x - o.w / 2); o.y = r2(c.y - o.h / 2); }
function renderHeaderState() {
  $('#flowBtn').classList.toggle('on', showRel);
  $('#colorMode').value = P.colorMode;
  for (const [m, id] of [['box', '#toolBox'], ['arrow', '#toolArrow'], ['text', '#toolText'], ['select', '#toolSel']]) $(id).classList.toggle('on', mode === m);
  document.body.classList.toggle('readonly', !canEdit());
  $('#catBtn').title = canAdmin() ? 'Manage categories and colours' : 'Only admins can change categories';
}
function renderAll() { renderTabs(); renderCatFilter(); if (!view[L().id]) fit(); else applyView(); renderObjects(); renderList(); renderProps(); updUndo(); renderHeaderState(); }

// ---------- edit operations ----------
function rotateSel() { if (!canEdit()) return; snapshot(); for (const { kind, o } of selected()) if (kind === 'space' && !o.locked) { const c = center(o); [o.w, o.h] = [o.h, o.w]; o.x = r2(c.x - o.w / 2); o.y = r2(c.y - o.h / 2); } persist(); renderAll(); }
function dupSel() {
  if (!canEdit() || !sel.size) return; snapshot(); const l = L(), ids = [];
  for (const { kind, o } of selected()) {
    const c = { ...o, id: uid() }; ids.push(c.id);
    if (kind === 'line') { c.x1 += 2; c.x2 += 2; c.y1 += 2; c.y2 += 2; l.lines.push(c); }
    else { c.x += 2; c.y += 2; if (kind === 'space') { c.name = o.name ? o.name + ' (copy)' : ''; c.locked = false; l.spaces.push(c); } else l.labels.push(c); }
  }
  sel = new Set(ids); persist(); renderAll();
}
function delSel() {
  if (!canEdit() || !sel.size) return; snapshot(); const l = L();
  l.spaces = l.spaces.filter(s => !sel.has(s.id) || s.locked); l.lines = l.lines.filter(s => !sel.has(s.id)); l.labels = l.labels.filter(s => !sel.has(s.id));
  const ids = new Set(l.spaces.map(s => s.id));
  for (const k in l.rel) { const [a, b] = k.split('|'); if (!ids.has(a) || !ids.has(b)) delete l.rel[k]; }
  sel.clear(); persist(); renderAll();
}
function selectOne(id, focus) { sel = new Set([id]); if (focus) focusName = true; renderObjects(); renderList(); renderProps(); }


// ---------- in-app dialogs (browser prompt()/confirm() are blocked in some embedded browsers) ----------
function dialog(title, fields, okText = 'OK', danger = false) {
  return new Promise(res => {
    const d = $('#dlg'), b = $('#dlgBody');
    $('#dlgTitle').textContent = title;
    b.innerHTML = fields.map((f, i) => f.type === 'note' ? `<p class="hint" style="margin:0 0 8px"></p>` :
      `<label class="f"><span></span>${f.type === 'select' ? `<select data-i="${i}"></select>` : `<input data-i="${i}" type="${f.type === 'number' ? 'number' : 'text'}" maxlength="${f.max || 200}" ${f.type === 'number' ? 'step="any" min="0"' : ''}>`}</label>`).join('');
    fields.forEach((f, i) => {
      const host = b.children[i];
      if (f.type === 'note') { host.textContent = f.label; return; }
      host.querySelector('span').textContent = f.label;
      const el = host.querySelector('[data-i]');
      if (f.type === 'select') for (const o of f.options) { const op = document.createElement('option'); op.value = o; op.textContent = o; el.appendChild(op); }
      el.value = f.value ?? '';
    });
    const ok = $('#dlgOk'); ok.textContent = okText; ok.classList.toggle('danger', danger); ok.classList.toggle('pri', !danger);
    const done = v => { d.classList.remove('on'); document.removeEventListener('keydown', key, true); res(v); };
    const collect = () => [...b.querySelectorAll('[data-i]')].map(el => el.value);
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(null); } else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.stopPropagation(); e.preventDefault(); done(collect()); } };
    ok.onclick = () => done(collect()); $('#dlgCancel').onclick = () => done(null);
    document.addEventListener('keydown', key, true);
    d.classList.add('on');
    const first = b.querySelector('[data-i]'); (first || ok).focus(); first?.select?.();
  });
}
const askText = async (title, label, value = '', max = 200) => { const r = await dialog(title, [{ label, value, max }]); return r ? r[0] : null; };
const sure = async (text, okText = 'OK', danger = true) => !!(await dialog('Please confirm', [{ type: 'note', label: text }], okText, danger));

// ---------- pointer interaction ----------
svg.addEventListener('contextmenu', e => e.preventDefault());
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId);
  const p = toW(e), v = V();
  if (e.button === 1 || e.button === 2 || spaceDown) { drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y }; stage.classList.add('panning'); return; }
  if (canEdit()) {
    if (mode === 'box') { drag = { type: 'add', x0: snapV(p.x), y0: snapV(p.y), x1: snapV(p.x), y1: snapV(p.y) }; return; }
    if (mode === 'arrow') { drag = { type: 'arrow', x0: snapV(p.x), y0: snapV(p.y), x1: snapV(p.x), y1: snapV(p.y) }; return; }
    if (mode === 'text') {
      setMode('select'); drag = null;
      askText('Add text', 'Text', '', 200).then(txt => { if (!txt || !txt.trim()) return;
      snapshot(); const fs = Math.max(0.4, r2(12 / v.k)); const o = { id: uid(), x: 0, y: 0, w: 1, h: 1, text: txt.trim(), fs, dim: false };
      o.x = p.x; o.y = p.y; fitLabelBox(o); o.x = r2(p.x - o.w / 2); o.y = r2(p.y - o.h / 2);
      L().labels.push(o); persist(); renderAll(); selectOne(o.id); }); return;
    }
    if (e.target.getAttribute('data-site')) { drag = { type: 'site', snapped: false }; return; }
    const h = e.target.getAttribute('data-h');
    if (h) { const it = selected()[0]; drag = { type: 'resize', h, o: it.o, kind: it.kind, start: { ...it.o }, done: false }; return; }
    const end = e.target.getAttribute('data-end');
    if (end) { const it = selected()[0]; drag = { type: 'end', end, o: it.o, done: false }; return; }
  }
  const gEl = e.target.closest('[data-id]');
  if (gEl) {
    const id = gEl.getAttribute('data-id'), it = find(id);
    if (it && it.kind === 'space' && it.o.locked && !e.shiftKey && !e.ctrlKey) { drag = { type: 'marquee', x0: p.x, y0: p.y, x1: p.x, y1: p.y, clickId: id }; return; }
    if (e.shiftKey || e.ctrlKey) sel.has(id) ? sel.delete(id) : sel.add(id);
    else if (!sel.has(id)) sel = new Set([id]);
    const items = selected().filter(i => !(i.kind === 'space' && i.o.locked)).map(i => ({ ...i, start: { ...i.o } }));
    drag = { type: 'move', items, p0: p, moved: false };
    renderObjects(); renderList(); renderProps(); return;
  }
  drag = { type: 'marquee', x0: p.x, y0: p.y, x1: p.x, y1: p.y, add: e.shiftKey };
});
svg.addEventListener('pointermove', e => {
  const p = toW(e); $('#coords').textContent = `x ${fmt(p.x)} m · y ${fmt(p.y)} m`;
  if (!drag) return;
  if (drag.type === 'pan') { const v = V(); v.x = drag.vx + e.clientX - drag.sx; v.y = drag.vy + e.clientY - drag.sy; applyView(); return; }
  if (drag.type === 'move') {
    let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
    if (!drag.moved && Math.hypot(dx, dy) * V().k < 3) return;
    if (!drag.moved) { snapshot(); drag.moved = true; }
    const f = drag.items[0]; if (!f) return;
    const fx = f.kind === 'line' ? f.start.x1 : f.start.x, fy = f.kind === 'line' ? f.start.y1 : f.start.y;
    dx = snapV(fx + dx) - fx; dy = snapV(fy + dy) - fy;
    for (const it of drag.items) {
      if (it.kind === 'line') { it.o.x1 = r2(it.start.x1 + dx); it.o.x2 = r2(it.start.x2 + dx); it.o.y1 = r2(it.start.y1 + dy); it.o.y2 = r2(it.start.y2 + dy); }
      else { it.o.x = r2(it.start.x + dx); it.o.y = r2(it.start.y + dy); }
    }
    renderObjects(); return;
  }
  if (drag.type === 'resize') {
    if (!drag.done) { snapshot(); drag.done = true; }
    const { start: o, h } = drag; let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
    if (h.includes('w')) x0 = Math.min(snapV(p.x), x1 - 0.25); if (h.includes('e')) x1 = Math.max(snapV(p.x), x0 + 0.25);
    if (h.includes('n')) y0 = Math.min(snapV(p.y), y1 - 0.25); if (h.includes('s')) y1 = Math.max(snapV(p.y), y0 + 0.25);
    Object.assign(drag.o, { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) });
    if (drag.kind === 'label') drag.o.fs = r2(drag.o.h / 1.5);
    renderObjects(); return;
  }
  if (drag.type === 'end') {
    if (!drag.done) { snapshot(); drag.done = true; }
    let x = snapV(p.x), y = snapV(p.y); const o = drag.o, ox = drag.end === '1' ? o.x2 : o.x1, oy = drag.end === '1' ? o.y2 : o.y1;
    if (e.shiftKey) { if (Math.abs(x - ox) > Math.abs(y - oy)) y = oy; else x = ox; }
    if (drag.end === '1') { o.x1 = x; o.y1 = y; } else { o.x2 = x; o.y2 = y; }
    renderObjects(); return;
  }
  if (drag.type === 'site') {
    if (!drag.snapped) { snapshot(); drag.snapped = true; }
    L().w = Math.max(1, Math.round(p.x)); L().h = Math.max(1, Math.round(p.y)); drawGrid(); drawRulers(); return;
  }
  if (drag.type === 'marquee') { drag.x1 = p.x; drag.y1 = p.y; drawSel(); return; }
  if (drag.type === 'add') { drag.x1 = snapV(p.x); drag.y1 = snapV(p.y); drawSel(); return; }
  if (drag.type === 'arrow') {
    let x = snapV(p.x), y = snapV(p.y);
    if (e.shiftKey) { if (Math.abs(x - drag.x0) > Math.abs(y - drag.y0)) y = drag.y0; else x = drag.x0; }
    drag.x1 = x; drag.y1 = y; drawSel();
  }
});
svg.addEventListener('pointerup', () => {
  const d = drag; drag = null; stage.classList.remove('panning');
  if (!d) return;
  if (['move', 'resize', 'end'].includes(d.type)) { if (d.moved || d.done) persist(); renderProps(); renderList(); }
  if (d.type === 'site') { persist(); renderAll(); }
  if (d.type === 'marquee') {
    const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1), big = (x1 - x0) * V().k > 4;
    if (!big) { if (d.clickId) sel = new Set([d.clickId]); else if (!d.add) sel.clear(); }
    else {
      if (!d.add) sel = new Set();
      const l = L(), inside = (x, y, w, h) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1;
      for (const s of l.spaces) if (inside(s.x, s.y, s.w, s.h)) sel.add(s.id);
      for (const s of l.labels) if (inside(s.x, s.y, s.w, s.h)) sel.add(s.id);
      for (const s of l.lines) if (inside(Math.min(s.x1, s.x2), Math.min(s.y1, s.y2), Math.abs(s.x2 - s.x1), Math.abs(s.y2 - s.y1))) sel.add(s.id);
    }
    renderObjects(); renderList(); renderProps();
  }
  if (d.type === 'add') {
    const x0 = Math.min(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
    setMode('select'); if (w < 0.25 || h < 0.25) { drawSel(); return; }
    snapshot();
    const s = { id: uid(), name: '', x: r2(x0), y: r2(y0), w: r2(w), h: r2(h), cat: 'Other', fill: catOf('Other')?.color || '#B0BEC5', slp: true, locked: false, note: '' };
    L().spaces.push(s); persist(); renderAll(); selectOne(s.id, true);
    toast('Type a name for the box, then press Enter');
  }
  if (d.type === 'arrow') {
    setMode('select');
    if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) < 0.25) { drawSel(); return; }
    snapshot(); const o = { id: uid(), x1: d.x0, y1: d.y0, x2: d.x1, y2: d.y1, color: '#D32F2F', width: 1.5, arrowEnd: true, arrowStart: false };
    L().lines.push(o); persist(); renderAll(); selectOne(o.id);
  }
});
svg.addEventListener('dblclick', e => {
  if (!canEdit()) return; const g = e.target.closest('[data-id]'); if (!g) return; const it = find(g.getAttribute('data-id')); if (!it) return;
  if (it.kind === 'space') selectOne(it.o.id, true);
  if (it.kind === 'label') askText('Edit text', 'Text', it.o.text, 200).then(t => { if (t !== null && t.trim()) { snapshot(); it.o.text = t.trim(); fitLabelBox(it.o); persist(); renderAll(); } });
});
function setMode(m) {
  if (m !== 'select' && !canEdit()) { toast('Sign in as an editor to change the layout'); return; }
  mode = m; stage.dataset.mode = m; renderHeaderState();
  if (m === 'box') toast('Drag on the floor to draw a box'); if (m === 'arrow') toast('Drag from start to end · hold Shift for straight'); if (m === 'text') toast('Click where the text should go');
}

// ---------- keyboard ----------
document.addEventListener('keydown', e => {
  if ($('#dlg').classList.contains('on')) return;
  if (e.target.matches('input,textarea,select') || $('#modal').classList.contains('on')) { if (e.key === 'Escape' && $('#modal').classList.contains('on')) closeModal(); return; }
  if (e.key === ' ') { spaceDown = true; e.preventDefault(); return; }
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (ctrl && k === 'y') { e.preventDefault(); redo(); return; }
  if (ctrl && k === 'd') { e.preventDefault(); dupSel(); return; }
  if (ctrl && k === 'a') { e.preventDefault(); sel = allIds(); renderObjects(); renderList(); renderProps(); return; }
  if (ctrl) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { delSel(); return; }
  if (e.key === 'Escape') { sel.clear(); setMode('select'); renderObjects(); renderList(); renderProps(); return; }
  if (k === 'b' || k === 'n') return setMode('box');
  if (k === 'a') return setMode('arrow');
  if (k === 't') return setMode('text');
  if (k === 'v') return setMode('select');
  if (k === 'r' && sel.size) return rotateSel();
  if (e.key === 'F2' && sel.size === 1) { const it = selected()[0]; if (it.kind === 'space') selectOne(it.o.id, true); return; }
  const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (mv && sel.size && canEdit()) {
    e.preventDefault(); snapshot(); const st = e.shiftKey ? 5 : (L().snap || 0.5);
    for (const { kind, o } of selected()) {
      if (kind === 'line') { o.x1 = r2(o.x1 + mv[0] * st); o.x2 = r2(o.x2 + mv[0] * st); o.y1 = r2(o.y1 + mv[1] * st); o.y2 = r2(o.y2 + mv[1] * st); }
      else if (!o.locked) { o.x = r2(o.x + mv[0] * st); o.y = r2(o.y + mv[1] * st); }
    }
    persist(); renderObjects(); renderProps();
  }
});
document.addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });

// ---------- modal helpers ----------
function openModal(title, html) { $('#mTitle').textContent = title; $('#mBody').innerHTML = html; $('#modal').classList.add('on'); }
function closeModal() { $('#modal').classList.remove('on'); renderAll(); }
$('#mClose').onclick = closeModal;
$('#modal').addEventListener('pointerdown', e => { if (e.target.id === 'modal') closeModal(); });

// ---------- relationship chart ----------
function openRel() {
  const l = L(), acts = l.spaces.filter(s => s.slp && s.name).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const key = (a, b) => a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
  let h = `<div class="hint" style="margin-bottom:10px">Click a cell to cycle its closeness rating: <span class="pill r-A">A</span> absolutely necessary · <span class="pill r-E">E</span> especially important · <span class="pill r-I">I</span> important · <span class="pill r-O">O</span> ordinary · <span class="pill r-U">U</span> unimportant · <span class="pill r-X">X</span> not desirable. ${acts.length} boxes included; untick <i>Include in relationship chart</i> on a box to leave it out.</div>`;
  h += '<div class="relwrap"><table class="rel"><tr><th class="rh"></th>' + acts.map((a, i) => `<th title="${esc(a.name)}">${i + 1}</th>`).join('') + '</tr>';
  acts.forEach((a, i) => {
    h += `<tr><th class="rh" title="${esc(a.name)}">${i + 1}. ${esc(a.name)}</th>`;
    acts.forEach((b, j) => { if (i === j) { h += '<td class="d"></td>'; return; } const r = (l.rel[key(a, b)] || {}).r || ''; h += `<td class="c r-${r}" data-k="${key(a, b)}" title="${esc(a.name)} ↔ ${esc(b.name)}">${r}</td>`; });
    h += '</tr>';
  });
  h += '</table></div>';
  const pairs = relPairs();
  if (pairs.length) h += `<h3 class="sub">Rated pairs</h3><table class="list"><tr><th>Rating</th><th>From</th><th>To</th><th>Distance</th><th>Reason</th></tr>` +
    pairs.sort((a, b) => 'AEIOX'.indexOf(a.r) - 'AEIOX'.indexOf(b.r)).map(p => { const a = center(p.A), b = center(p.B); return `<tr><td><span class="pill r-${p.r}">${p.r}</span></td><td>${esc(p.A.name)}</td><td>${esc(p.B.name)}</td><td>${Math.round(Math.abs(a.x - b.x) + Math.abs(a.y - b.y))} m</td><td><input type="text" data-reason="${p.k}" value="${esc(p.reason || '')}" placeholder="e.g. material flow" ${dis()}></td></tr>`; }).join('') + '</table>';
  openModal(`Activity relationship chart — ${l.name}`, h);
  $('#mBody').querySelectorAll('td.c').forEach(td => td.onclick = () => {
    if (!canEdit()) return toast('Sign in as an editor to rate pairs');
    const k = td.dataset.k, cur = (l.rel[k] || {}).r || '', nx = REL_ORDER[(REL_ORDER.indexOf(cur) + 1) % REL_ORDER.length];
    snapshot(); if (nx) l.rel[k] = { ...(l.rel[k] || {}), r: nx }; else delete l.rel[k];
    $('#mBody').querySelectorAll(`td[data-k="${k}"]`).forEach(c => { c.className = 'c r-' + nx; c.textContent = nx; }); persist();
  });
  $('#mBody').querySelectorAll('input[data-reason]').forEach(inp => inp.onchange = () => { const r = l.rel[inp.dataset.reason]; if (r) { r.reason = inp.value; persist(); } });
}

// ---------- categories (admin) ----------
function openCats() {
  const admin = canAdmin(), d = admin ? '' : 'disabled';
  const counts = {}; for (const l of P.layouts) for (const s of l.spaces) if (s.name) counts[s.cat] = (counts[s.cat] || 0) + 1;
  const rows = P.categories.map((c, i) => `<tr data-i="${i}"><td><input type="color" class="cc" value="${c.color}" ${d}></td><td><input type="text" class="cn" maxlength="60" value="${esc(c.name)}" ${d}></td><td class="muted">${counts[c.name] || 0} boxes</td><td>${admin ? `<button class="btn sm cu" ${i ? '' : 'disabled'}>↑</button> <button class="btn sm danger cd">Delete</button>` : ''}</td></tr>`).join('');
  openModal('Categories & colours', `
    <div class="hint" style="margin-bottom:10px">${admin ? 'Each box belongs to one category. With <b>Colours: By category</b> switched on, every named box is painted in its category colour. Renaming a category updates every box that uses it. Deleting one moves its boxes to the category you pick.' : 'Only admins can change categories. Ask an admin to add or recolour one.'}</div>
    <table class="list cats"><tr><th>Colour</th><th>Category</th><th>Used by</th><th></th></tr>${rows}</table>
    ${admin ? `<div class="row" style="margin-top:10px;max-width:520px"><input type="color" id="ncCol" value="#8E24AA" style="flex:none"><input type="text" id="ncName" maxlength="60" placeholder="New category name, e.g. Paint shop"><button class="btn pri" id="ncAdd" style="flex:none">Add category</button></div>
    <div class="row" style="margin-top:14px;max-width:520px"><button class="btn" id="ncAuto">Re-guess categories from box names</button><button class="btn" id="ncReset">Restore default categories</button></div>` : ''}`);
  if (!admin) return;
  const body = $('#mBody');
  const commit = fn => { snapshot(); fn(); persist(); renderCatFilter(); renderObjects(); renderList(); renderProps(); openCats(); };
  body.querySelectorAll('tr[data-i]').forEach(tr => {
    const i = +tr.dataset.i, c = P.categories[i];
    tr.querySelector('.cc').onchange = e => commit(() => c.color = e.target.value.toUpperCase());
    tr.querySelector('.cn').onchange = e => {
      const n = e.target.value.trim(); if (!n || n === c.name) return;
      if (catOf(n)) { toast('A category with that name already exists'); e.target.value = c.name; return; }
      commit(() => { for (const l of P.layouts) for (const s of l.spaces) if (s.cat === c.name) s.cat = n; c.name = n; });
    };
    tr.querySelector('.cu').onclick = () => commit(() => { P.categories.splice(i, 1); P.categories.splice(i - 1, 0, c); });
    tr.querySelector('.cd').onclick = async () => {
      if (P.categories.length < 2) return toast('Keep at least one category');
      const others = P.categories.filter(x => x !== c).map(x => x.name);
      const r = await dialog(`Delete category "${c.name}"`, [{ label: `Move its ${counts[c.name] || 0} boxes to`, type: 'select', options: others, value: others.includes('Other') ? 'Other' : others[0] }], 'Delete category', true);
      if (!r) return; const to = r[0]; if (!others.includes(to)) return;
      commit(() => { for (const l of P.layouts) for (const s of l.spaces) if (s.cat === c.name) s.cat = to; P.categories.splice(i, 1); });
    };
  });
  $('#ncAdd').onclick = () => { const n = cStr($('#ncName').value, 60).trim(); if (!n) return; if (catOf(n)) return toast('That category already exists'); commit(() => P.categories.push({ name: n, color: $('#ncCol').value.toUpperCase() })); };
  $('#ncName').onkeydown = e => { if (e.key === 'Enter') $('#ncAdd').click(); };
  $('#ncAuto').onclick = async () => { if (await sure('Re-guess the category of every named box in all layouts from its name?', 'Re-guess', false)) commit(() => { for (const l of P.layouts) for (const s of l.spaces) { const g = guessCat(s.name); s.cat = catOf(g) ? g : (P.categories[P.categories.length - 1].name); } }); };
  $('#ncReset').onclick = async () => { if (await sure('Replace the category list with the defaults? Boxes in removed categories move to "Other".', 'Restore defaults')) commit(() => { P.categories = DEFAULT_CATS.map(c => ({ ...c })); for (const l of P.layouts) for (const s of l.spaces) if (!catOf(s.cat)) s.cat = 'Other'; }); };
}

// ---------- import / export ----------
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
function svgString() {
  const l = L(), S = 10, pad = 30, c = svg.cloneNode(true);
  c.querySelector('#world').setAttribute('transform', `translate(${pad},${pad}) scale(${S})`); c.querySelector('#gSel').innerHTML = '';
  c.querySelectorAll('[data-site]').forEach(n => n.remove());
  const W = l.w * S + pad * 2, H = l.h * S + pad * 2 + 20;
  c.setAttribute('viewBox', `0 0 ${W} ${H}`); c.setAttribute('width', W); c.setAttribute('height', H);
  let s = new XMLSerializer().serializeToString(c);
  const css = getComputedStyle(document.documentElement);
  for (const v of ['--site', '--siteLine', '--grid', '--grid2', '--mut', '--acc']) s = s.split(`var(${v})`).join(css.getPropertyValue(v).trim());
  return '<?xml version="1.0"?>' + s;
}
function withPrintZoom(fn) { const v = V(), old = { ...v }; v.k = 10; renderObjects(); drawGrid(); const r = fn(); Object.assign(v, old); applyView(); renderObjects(); return r; }
async function onFile(v) {
  const l = L(), base = l.name.replace(/[^\w-]+/g, '_');
  if (v === 'xlsx') return $('#xlsxIn').click();
  if (v === 'json') return download('slp-project.json', JSON.stringify(P, null, 1), 'application/json');
  if (v === 'import') return $('#fileIn').click();
  if (v === 'csv') {
    const rows = [['Name', 'Category', 'X (m)', 'Y (m)', 'Width (m)', 'Depth (m)', 'Size', 'Area (m2)', 'Locked', 'Notes']]
      .concat(l.spaces.filter(s => s.name).map(s => [s.name, s.cat, s.x, s.y, s.w, s.h, `${fmt(s.w)} x ${fmt(s.h)}`, r2(s.w * s.h), s.locked ? 'yes' : '', s.note]));
    return download(base + '-boxes.csv', '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n'), 'text/csv');
  }
  if (v === 'svg') return download(base + '.svg', withPrintZoom(svgString), 'image/svg+xml');
  if (v === 'png') {
    const s = withPrintZoom(svgString), img = new Image();
    img.onload = () => { const cv = document.createElement('canvas'); cv.width = img.width * 2; cv.height = img.height * 2; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.scale(2, 2); x.drawImage(img, 0, 0); cv.toBlob(b => download(base + '.png', b)); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); return;
  }
  if (v === 'newBlank') {
    if (!canEdit()) return;
    const r = await dialog('New blank layout', [{ label: 'Name', value: 'New layout', max: 80 }, { label: 'Site width (m)', value: '100', type: 'number' }, { label: 'Site depth (m)', value: '60', type: 'number' }], 'Create'); if (!r) return;
    const w = Math.min(5000, parseFloat(r[1])), h = Math.min(5000, parseFloat(r[2])); if (!(w > 0 && h > 0)) return toast('Width and depth must be above 0');
    snapshot(); P.layouts.push(newLayout(cStr(r[0], 80).trim() || 'New layout', w, h)); P.active = P.layouts.length - 1; sel.clear(); persist(); renderAll(); return;
  }
  if (v === 'copy') {
    if (!canEdit()) return;
    snapshot(); const n = JSON.parse(JSON.stringify(L())), map = {};
    for (const arr of [n.spaces, n.lines, n.labels]) for (const o of arr) { const id = uid(); map[o.id] = id; o.id = id; }
    const rel = {}; for (const k in n.rel) { const [a, b] = k.split('|'); rel[[map[a], map[b]].sort().join('|')] = n.rel[k]; }
    n.rel = rel; n.id = uid(); n.name = L().name + ' – option ' + (P.layouts.length + 1);
    P.layouts.push(n); P.active = P.layouts.length - 1; sel.clear(); persist(); renderAll(); toast('Copied as a new option'); return;
  }
  if (v === 'delLayout') {
    if (!canEdit()) return; if (P.layouts.length < 2) return toast('This is the only layout');
    if (!(await sure(`Delete the layout "${l.name}"? You can undo this with Ctrl+Z until you reload.`, 'Delete layout'))) return;
    snapshot(); P.layouts.splice(P.active, 1); P.active = Math.max(0, P.active - 1); sel.clear(); persist(); renderAll(); return;
  }
  if (v === 'reset') {
    if (!canEdit() || !SEED) return;
    if (!(await sure('Replace ALL layouts with the original Excel layouts? Save a project file first to keep your work.', 'Replace all'))) return;
    snapshot(); const cats = P.categories; P = blankProject(SEED); P.categories = cats; sel.clear(); for (const k in view) delete view[k]; afterLoad(); toast('Original layouts restored');
  }
}
$('#fileSel').onchange = e => { const v = e.target.value; e.target.value = ''; if (v) onFile(v); };
$('#xlsxIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (!canEdit()) return toast('Sign in as an editor to import');
  toast('Reading ' + f.name + '…', 6000);
  try {
    const sheets = await importXlsx(f);
    if (!sheets.length) { toast('No boxes or arrows found in that file. Draw the layout with Excel shapes or coloured cells, or start a blank layout.', 6000); return; }
    snapshot(); const first = P.layouts.length;
    for (const s of sheets) P.layouts.push(layoutFromSheet(s, s.sheet));
    P.active = first; sel.clear(); persist(); renderAll();
    toast(`Imported ${sheets.length} layout(s): ${sheets.map(s => `${s.sheet} (${s.spaces.length} boxes, ${s.lines.length} arrows)`).join(', ')}`, 6000);
  } catch (err) { console.error(err); toast('Could not read that file as an Excel layout (' + err.message + ')', 6000); }
};
$('#fileIn').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  f.text().then(t => { try { const j = JSON.parse(t); if (!j.layouts) throw 0; snapshot(); P = normalize(j); sel.clear(); afterLoad(); toast('Project opened'); } catch (err) { toast('That file is not an SLP project.', 5000); } });
};
$('#layers').onchange = e => {
  const v = e.target.value; e.target.value = ''; if (!v) return; layer[v] = !layer[v];
  [...e.target.options].forEach(o => { if (o.value) o.textContent = (layer[o.value] ? '☑ ' : '☐ ') + o.textContent.slice(2); }); applyView(); renderObjects();
};
$('#colorMode').onchange = e => { P.colorMode = e.target.value; persist(); renderObjects(); renderList(); renderProps(); };

// ---------- header ----------
$('#undo').onclick = undo; $('#redo').onclick = redo;
$('#toolSel').onclick = () => setMode('select'); $('#toolBox').onclick = () => setMode(mode === 'box' ? 'select' : 'box');
$('#toolArrow').onclick = () => setMode(mode === 'arrow' ? 'select' : 'arrow'); $('#toolText').onclick = () => setMode(mode === 'text' ? 'select' : 'text');
$('#relBtn').onclick = openRel; $('#catBtn').onclick = openCats;
$('#flowBtn').onclick = () => { showRel = !showRel; renderHeaderState(); renderObjects(); if (showRel && !relPairs().length) toast('No rated pairs yet — open the Relationship chart'); };
$('#zIn').onclick = () => zoomAt(1.3); $('#zOut').onclick = () => zoomAt(1 / 1.3); $('#zFit').onclick = () => { fit(); renderObjects(); };
$('#search').oninput = renderList; $('#catFilter').onchange = renderList; $('#sortSel').onchange = renderList; $('#namedOnly').onchange = renderList;
$('#list').onclick = e => {
  const it = e.target.closest('.it'); if (!it) return; const id = it.dataset.id;
  if (e.shiftKey || e.ctrlKey) sel.has(id) ? sel.delete(id) : sel.add(id); else sel = new Set([id]);
  const s = find(id)?.o, v = V(), r = svg.getBoundingClientRect();
  if (s) { const c = center(s), sx = c.x * v.k + v.x, sy = c.y * v.k + v.y; if (sx < RULER || sx > r.width || sy < RULER || sy > r.height) { v.x = r.width / 2 - c.x * v.k; v.y = r.height / 2 - c.y * v.k; applyView(); } }
  renderObjects(); renderList(); renderProps();
};
$('#list').ondblclick = e => { const it = e.target.closest('.it'); if (it && canEdit()) selectOne(it.dataset.id, true); };
new ResizeObserver(() => { if (P) { applyView(); } }).observe(stage);

// ---------- sync / auth wiring ----------
function applyRemote(project) { // a newer copy arrived from the shared database
  const activeId = P ? L().id : null;
  P = normalize(project);
  const i = P.layouts.findIndex(l => l.id === activeId); if (i >= 0) P.active = i;
  const ids = allIds(); sel = new Set([...sel].filter(id => ids.has(id)));
  try { localStorage.setItem(STORE, JSON.stringify(P)); } catch (e) { }
  renderAll();
}
function renderAuth() {
  const st = Sync.status(), box = $('#auth');
  if (!st.enabled) { box.innerHTML = '<span class="badge" title="Shared editing is not configured; work is saved in this browser only">Local only</span>'; return; }
  if (!st.user) { box.innerHTML = `<span class="badge">View only</span><button class="btn pri" id="signIn">Sign in to edit</button>`; $('#signIn').onclick = signInDialog; return; }
  box.innerHTML = `<span class="badge ${st.online ? 'ok' : ''}" title="${esc(st.user)}">${st.saving ? 'Saving…' : st.online ? 'Saved · ' : 'Offline · '}${esc(st.role)}</span><button class="btn" id="signOut" title="${esc(st.user)}">Sign out</button>${st.role === 'admin' ? '<button class="btn" id="editorsBtn">Editors</button>' : ''}`;
  $('#signOut').onclick = () => Sync.signOut();
  if ($('#editorsBtn')) $('#editorsBtn').onclick = openEditors;
}
function signInDialog() {
  openModal('Sign in to edit', `<div class="hint" style="margin-bottom:10px">Enter your work email. You'll get a sign-in link; open it on this device. Only emails an admin has added can edit; everyone else can still view.</div>
    <div class="row" style="max-width:460px"><input type="text" id="siEmail" placeholder="name@company.com" autocomplete="email"><button class="btn pri" id="siGo" style="flex:none">Send link</button></div><div id="siMsg" class="hint" style="margin-top:8px"></div>`);
  $('#siEmail').focus();
  const go = async () => { const em = $('#siEmail').value.trim(); if (!/^\S+@\S+\.\S+$/.test(em)) return ($('#siMsg').textContent = 'Enter a valid email.');
    $('#siMsg').textContent = 'Sending…'; const r = await Sync.signIn(em); $('#siMsg').textContent = r.error ? 'Could not send: ' + r.error : 'Link sent to ' + em + '. Check your inbox (and spam).'; };
  $('#siGo').onclick = go; $('#siEmail').onkeydown = e => { if (e.key === 'Enter') go(); };
}
async function openEditors() {
  const list = await Sync.listEditors();
  const rows = list.map(r => `<tr><td>${esc(r.email)}</td><td><select data-em="${esc(r.email)}" class="er"><option ${r.role === 'editor' ? 'selected' : ''}>editor</option><option ${r.role === 'admin' ? 'selected' : ''}>admin</option></select></td><td><button class="btn sm danger" data-del="${esc(r.email)}">Remove</button></td></tr>`).join('');
  openModal('Who can edit', `<div class="hint" style="margin-bottom:10px">Anyone with the link can view. These people can sign in and edit. <b>Admins</b> can also manage categories and this list.</div>
    <table class="list"><tr><th>Email</th><th>Role</th><th></th></tr>${rows}</table>
    <div class="row" style="margin-top:10px;max-width:520px"><input type="text" id="edEmail" placeholder="colleague@company.com"><select id="edRole" style="flex:none;width:100px"><option>editor</option><option>admin</option></select><button class="btn pri" id="edAdd" style="flex:none">Add</button></div><div id="edMsg" class="hint" style="margin-top:6px"></div>`);
  const msg = t => $('#edMsg').textContent = t;
  $('#edAdd').onclick = async () => { const em = $('#edEmail').value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(em)) return msg('Enter a valid email.'); const r = await Sync.upsertEditor(em, $('#edRole').value); r.error ? msg(r.error) : openEditors(); };
  $('#mBody').querySelectorAll('.er').forEach(s => s.onchange = async () => { const r = await Sync.upsertEditor(s.dataset.em, s.value); if (r.error) msg(r.error); });
  $('#mBody').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!(await sure('Remove ' + b.dataset.del + ' as an editor?', 'Remove'))) return; const r = await Sync.removeEditor(b.dataset.del); r.error ? msg(r.error) : openEditors(); });
}

// ---------- start ----------
async function boot() {
  try { const r = await fetch('data/seed-sheets.json'); if (r.ok) SEED = await r.json(); } catch (e) { }
  let local = null; try { local = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { }
  P = normalize(local || blankProject(SEED || []));
  renderAll();
  await Sync.init({
    onRemote: applyRemote,
    onStatus: () => { renderAuth(); renderHeaderState(); renderProps(); drawGrid(); },
    getProject: () => P,
    seedIfEmpty: () => blankProject(SEED || []),
  });
  renderAuth();
}
boot();
