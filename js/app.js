// SLP Studio — plan factory layouts with Systematic Layout Planning. Projects, roles and live saving via Supabase.
import { importXlsx } from './xlsx-import.js?v=20';
import * as Sync from './sync.js?v=20';
import { createGuide, cleanStudy } from './guide.js?v=20';
import { mountStory } from './story.js?v=20';
import { createView3D } from './view3d.js?v=20';
import { TYPES, typeOf } from './types.js?v=20';

// ---------- constants ----------
const DEFAULT_CATS = [
  ['Production', '#A9C8F8'], ['Assembly', '#C6B9F6'], ['Testing', '#D1D1D6'], ['Storage', '#F8D3A0'], ['Logistics', '#F5E39B'],
  ['Office', '#A9E2D7'], ['Utilities', '#F6B3A6'], ['Aisle', '#F3EEC0'], ['Quality', '#B7E4BB'], ['Amenities', '#E4C0F0'],
  ['Future', '#E5E5EA'], ['Other', '#D6DBE1'],
].map(([name, color]) => ({ name, color }));
const REL = { A: { w: 16, c: '#E53935', n: 4 }, E: { w: 8, c: '#FB8C00', n: 3 }, I: { w: 4, c: '#43A047', n: 2 }, O: { w: 2, c: '#1E88E5', n: 1 }, U: { w: 0, c: '#999', n: 0 }, X: { w: -16, c: '#6D4C41', n: 1 } };
const REL_ORDER = ['', 'A', 'E', 'I', 'O', 'U', 'X'];
const STORE = 'slp-studio-sandbox', LEGACY = 'slp-studio-v2', LAST = 'slp-last-project';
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
    fill: cColor(s.fill, '#FFFFFF'), cat: cStr(s.cat || 'Other', 60), slp: !!s.slp, locked: !!s.locked, note: cStr(s.note, 1000),
    ...(s.g ? { g: cId(s.g) } : {}), ...(s.tc ? { tc: cColor(s.tc, '#000000') } : {}), ...(s.hn ? { hn: true } : {}), ...(s.hd ? { hd: true } : {}), ...(s.tf ? { tf: true } : {}), ...(s.tr ? { tr: true } : {}), ...(s.zi ? { zi: Math.round(cNum(s.zi, 0, -1e4, 1e4)) } : {}), ...(s.bc ? { bc: cColor(s.bc, '#4A5163') } : {}), ...(s.tz && s.tz !== 1 ? { tz: cNum(s.tz, 1, 0.3, 4) } : {}), ...(s.ts ? { ts: cNum(s.ts, 0, -0.1, 0.6) } : {}),
    ...(s.fl ? { fl: Math.round(cNum(s.fl, 0, 0, 9)) } : {}), ...(s.z !== undefined && s.z !== null && s.z !== '' ? { z: cNum(s.z, 3, 0, 200) } : {}) }));
  out.lines = (Array.isArray(l.lines) ? l.lines : []).slice(0, 5000).map(s => ({
    id: cId(s.id), x1: cNum(s.x1), y1: cNum(s.y1), x2: cNum(s.x2), y2: cNum(s.y2), color: cColor(s.color, '#333333'),
    width: cNum(s.width, 1.2, 0.2, 10), arrowEnd: s.arrowEnd === undefined ? !!s.arrow : !!s.arrowEnd, arrowStart: !!s.arrowStart }));
  out.labels = (Array.isArray(l.labels) ? l.labels : []).slice(0, 5000).map(s => {
    const o = { id: cId(s.id), x: cNum(s.x), y: cNum(s.y), w: cNum(s.w, 1, 0.01), h: cNum(s.h, 1, 0.01), text: cStr(s.text, 300), dim: !!s.dim, bold: !!s.bold };
    if (s.fs !== undefined) o.fs = cNum(s.fs, 1, 0.05, 100); if (s.color) o.color = cColor(s.color, '#37474F'); return o; });
  const study = cleanStudy(l.study, { cStr, cNum, cId }); if (study) out.study = study;
  const ids = new Set(out.spaces.map(s => s.id).concat(study ? study.acts.map(a => a.id) : [])); out.rel = {};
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

let P, WS = null; // WS = { kind: 'local' } (this browser) or { kind: 'cloud', id, name }
const L = () => P.layouts[P.active];
const catOf = name => P.categories.find(c => c.name === name);
const spaceColor = s => (P.colorMode === 'category' && s.name && catOf(s.cat)) ? catOf(s.cat).color : (s.fill || '#FFFFFF');

// ---------- view state ----------
const view = {};
let sel = new Set();
const layer = { grid: true, names: true, sizes: true, labels: true, dims: true, lines: true };
let curFloor = 'all';
let showRel = false, mode = 'select', drag = null, spaceDown = false, focusName = false;
const hist = [], fut = [];
let saveT;
const ROLE = () => WS?.kind === 'local' ? 'local' : WS?.kind === 'shared' ? 'viewer' : Sync.role(); // local | none | viewer | editor | admin | owner
const canEdit = () => ['local', 'owner', 'admin', 'editor'].includes(ROLE());
const canAdmin = () => ['local', 'owner', 'admin'].includes(ROLE());
const canOwner = () => ['local', 'owner'].includes(ROLE());
const isCloud = () => WS?.kind === 'cloud';
const isShared = () => WS?.kind === 'shared';
const wsName = () => WS?.kind === 'cloud' || WS?.kind === 'shared' ? WS.name : 'Sandbox';
const prefKey = () => 'slp-pref-' + (isCloud() ? WS.id : isShared() ? 'shared' : 'sandbox');
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

let saveTPending = false;
function flushSave() {
  clearTimeout(saveT); saveTPending = false;
  if (!WS || isShared() || !P) return; // shared links are read-only and never saved
  lsSet(prefKey(), { colorMode: P.colorMode, active: P.active });
  if (WS.kind === 'local') lsSet(STORE, P); else Sync.push(P);
}
function persist() { clearTimeout(saveT); saveTPending = true; saveT = setTimeout(flushSave, 400); }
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
    const hs = 12 * touchScale() / v.k;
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
function fitText(t, lines, w, h, k, maxPx, o = {}) {
  // lines: [{text, weight, scale}] — choose a font size that fits width and height
  const tz = o.tz || 1, ls = o.ls || 0, user = tz !== 1; // user = text size was set by hand: never hide it
  let fs = Math.min(h * 0.42, maxPx / k);
  for (const ln of lines) fs = Math.min(fs, (w * 0.94) / Math.max(3, ln.text.length * (0.56 + ls) * (ln.scale || 1)));
  fs *= tz;
  if (fs * k < (user ? 2 : 6)) return false;
  const total = lines.reduce((a, ln) => a + fs * (ln.scale || 1) * 1.18, 0);
  if (total > h * 0.98 && !user) {
    // fall back to the first line only
    if (lines.length > 1 && fs * 1.18 <= h) lines = [lines[0]]; else return false;
  }
  let y = -(lines.reduce((a, ln) => a + fs * (ln.scale || 1) * 1.18, 0)) / 2;
  for (const ln of lines) {
    const size = fs * (ln.scale || 1); y += size * 1.18;
    const s = el('tspan', { x: 0, y: y - size * 0.32, 'font-size': size, 'font-weight': ln.weight || 500, 'fill-opacity': ln.op || 1, 'letter-spacing': ls ? ls + 'em' : null }, t);
    s.textContent = ln.text;
  }
  return true;
}
function wrapWords(text, w, fsGuess, ls = 0) {
  const max = Math.max(4, Math.floor(w / (fsGuess * (0.56 + ls))));
  const out = []; let cur = '';
  for (const wd of text.split(/\s+/)) { if ((cur + ' ' + wd).trim().length > max && cur) { out.push(cur); cur = wd; } else cur = (cur + ' ' + wd).trim(); }
  if (cur) out.push(cur); return out;
}
// Joined boxes behave like one shape: these properties are kept identical across the group.
const SHARED = ['name', 'cat', 'fill', 'bc', 'tc', 'tf', 'tz', 'ts', 'tr', 'hn', 'hd', 'zi'];
const copyShared = (from, to) => { for (const k of SHARED) { if (from[k] === undefined) delete to[k]; else to[k] = from[k]; } };
function syncJoined() { // after an edit, push the edited box's shared look to the rest of its group
  const done = new Set();
  for (const { kind, o } of selected()) {
    if (kind !== 'space' || !o.g || done.has(o.g)) continue; done.add(o.g);
    for (const m of L().spaces) if (m !== o && m.g === o.g) copyShared(o, m);
  }
}
const groupMain = list => list.reduce((a, b) => b.w * b.h > a.w * a.h ? b : a); // the largest box carries the label
// Edges of box s that are not shared with the boxes it is joined to (local coordinates, inset by hs).
function outerEdges(s, mates, hs) {
  const E = 0.01, out = [];
  const free = (len, cov) => { // [0,len] minus the covered intervals
    cov = cov.filter(c => c[1] - c[0] > E).sort((a, b) => a[0] - b[0]); const r = []; let at = 0;
    for (const [a, b] of cov) { if (a > at + E) r.push([at, a]); at = Math.max(at, b); }
    if (at < len - E) r.push([at, len]);
    return r.map(([a, b]) => [a > E ? a - hs * 2 : a, b < len - E ? b + hs * 2 : b]); // close the corner where the edge was cut
  };
  const side = (len, pick) => free(len, mates.map(pick).filter(Boolean));
  const m = mates.map(o => ({ x: o.x - s.x, y: o.y - s.y, r: o.x - s.x + o.w, b: o.y - s.y + o.h }));
  const hx = (a, b) => [Math.max(a, 0), Math.min(b, s.w)], vy = (a, b) => [Math.max(a, 0), Math.min(b, s.h)];
  mates.forEach((_, i) => { m[i].hx = hx(m[i].x, m[i].r); m[i].vy = vy(m[i].y, m[i].b); });
  for (const [a, b] of side(s.w, (o, i) => (m[i].y < -E && m[i].b > -E) ? m[i].hx : null)) out.push([a, hs, b, hs]);               // top
  for (const [a, b] of side(s.w, (o, i) => (m[i].b > s.h + E && m[i].y < s.h + E) ? m[i].hx : null)) out.push([a, s.h - hs, b, s.h - hs]); // bottom
  for (const [a, b] of side(s.h, (o, i) => (m[i].x < -E && m[i].r > -E) ? m[i].vy : null)) out.push([hs, a, hs, b]);               // left
  for (const [a, b] of side(s.h, (o, i) => (m[i].r > s.w + E && m[i].x < s.w + E) ? m[i].vy : null)) out.push([s.w - hs, a, s.w - hs, b]); // right
  return out;
}
function renderObjects() {
  const l = L(), v = V();
  // spaces (largest first so small ones sit on top)
  const g = $('#gSpaces'); g.innerHTML = '';
  for (const s of [...l.spaces].sort((a, b) => (a.zi || 0) - (b.zi || 0) || b.w * b.h - a.w * a.h)) {
    const col = spaceColor(s), other = curFloor !== 'all' && (s.fl || 0) !== +curFloor;
    const gg = el('g', { 'data-id': other ? null : s.id, transform: `translate(${s.x},${s.y})`, class: other ? 'ghost' : 'obj' + (s.locked ? ' locked' : '') }, g);
    const sw = Math.min((s.bc ? 2 : 1) / v.k, s.w / 2, s.h / 2), hs = sw / 2; // border sits fully inside the box: its size stays exact
    const mates = s.g ? l.spaces.filter(o => o !== s && o.g === s.g && (o.fl || 0) === (s.fl || 0)) : [];
    if (!mates.length) el('rect', { x: hs, y: hs, width: Math.max(0, s.w - sw), height: Math.max(0, s.h - sw), fill: col, 'fill-opacity': s.tf ? 0 : 0.94, stroke: s.bc || '#4A5163', 'stroke-width': sw }, gg);
    else {
      el('rect', { width: s.w, height: s.h, fill: col, 'fill-opacity': s.tf ? 0 : 0.94 }, gg);
      for (const [x1, y1, x2, y2] of outerEdges(s, mates, hs)) el('line', { x1, y1, x2, y2, stroke: s.bc || '#4A5163', 'stroke-width': sw, 'pointer-events': 'none' }, gg);
    }
    const main = mates.length && groupMain([s, ...mates]) === s, quiet = mates.length && !main; // quiet = another joined box carries the text
    const lines = [], rot = !!s.tr, tw = rot ? s.h : s.w, th = rot ? s.w : s.h, ls = s.ts || 0;
    if (layer.names && s.name && !s.hn && !quiet) {
      const guess = Math.min(th * 0.3, 13 / v.k);
      for (const t of wrapWords(s.name, tw * 0.94, guess, ls).slice(0, 3)) lines.push({ text: t, weight: 600 });
    }
    if (layer.sizes && !s.hd && !quiet && (s.name || s.w * s.h >= 4)) lines.push({ text: main ? `${fmt([s, ...mates].reduce((a, o) => a + o.w * o.h, 0))} m² total` : `${fmt(s.w)} × ${fmt(s.h)} m`, weight: 400, scale: 0.82, op: 0.85 });
    if (lines.length && tw * v.k > 18 && th * v.k > 9) {
      const t = el('text', { transform: `translate(${s.w / 2},${s.h / 2})${rot ? ' rotate(-90)' : ''}`, 'text-anchor': 'middle', fill: s.tc || textColor(s.tf ? '#FFFFFF' : col), 'pointer-events': 'none' }, gg);
      if (!fitText(t, lines, tw, th, v.k, 14, { tz: s.tz, ls })) t.remove();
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
const COARSE = matchMedia('(pointer: coarse)');
const touchScale = () => (COARSE.matches ? 2.2 : 1);
function handle(g, x, y, k, data, cursor) {
  const hs = 10 * touchScale() / k;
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
  let arr = L().spaces.filter(s => (curFloor === 'all' || (s.fl || 0) === +curFloor) && (!named || s.name) && (!cf || s.cat === cf) && (!q || (s.name || '').toLowerCase().includes(q)));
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
      <div class="row">${field('Border colour', `<input type="color" id="pBc" value="${s.bc || '#4A5163'}" ${ro}>`)}<div style="display:flex;align-items:flex-end"><button class="btn sm" id="pBcReset" ${ro || (s.bc ? '' : 'disabled')}>Default border</button></div></div>
      <label class="chk"><input type="checkbox" id="pTf" ${s.tf ? 'checked' : ''} ${ro}> Transparent fill (outline only)</label>
      ${P.colorMode === 'category' && s.name ? '<div class="hint" style="margin:-4px 0 8px">Shown in its category colour. Switch <b>Colours</b> to <i>Original</i> to see its own colour.</div>' : ''}
      <div class="row">${field('X from left (m)', `<input type="number" step="0.5" id="pX" value="${r2(s.x)}" ${ro}>`)}${field('Y from top (m)', `<input type="number" step="0.5" id="pY" value="${r2(s.y)}" ${ro}>`)}</div>
      <div class="row">${field('Width (m)', `<input type="number" step="0.5" min="0.1" id="pW" value="${r2(s.w)}" ${ro}>`)}${field('Depth (m)', `<input type="number" step="0.5" min="0.1" id="pH" value="${r2(s.h)}" ${ro}>`)}</div>
      <div class="row">${field('Floor', `<select id="pFl" ${ro}>${[0, 1, 2, 3, 4, 5].map(f => `<option value="${f}" ${(s.fl || 0) === f ? 'selected' : ''}>${f ? 'Floor ' + f : 'Ground'}</option>`).join('')}</select>`)}${field('Height in 3D (m)', `<input type="number" step="0.5" min="0" id="pZ" value="${s.z ?? ''}" placeholder="auto" ${ro}>`)}</div>
      ${field('Area m² (edit to scale, keeping proportions)', `<input type="number" step="1" id="pA" value="${r2(s.w * s.h)}" ${ro}>`)}
      ${field('Text in box', `<div class="row"><button class="btn sm" id="pTRot" ${ro}>${s.tr ? '✓ ' : ''}Rotate text 90°</button><button class="btn sm" id="pTMinus" title="Smaller text" ${ro}>A−</button><button class="btn sm" id="pTPlus" title="Bigger text" ${ro}>A+</button></div>
        <div class="row" style="margin-top:6px"><button class="btn sm" id="pLsMinus" title="Tighter letters" ${ro}>Spacing −</button><button class="btn sm" id="pLsPlus" title="Wider letters" ${ro}>Spacing +</button><button class="btn sm" id="pTReset" ${ro}>Reset</button></div>
        <div class="row" style="margin-top:6px;align-items:center"><label style="flex:none;font-size:12.5px">Text colour</label><input type="color" id="pTc" value="${s.tc || '#1F2430'}" ${ro}><button class="btn sm" id="pTcReset" ${ro || (s.tc ? '' : 'disabled')}>Auto</button></div>
        <div class="row" style="margin-top:6px"><button class="btn sm" id="pHn" ${ro}>${s.hn ? 'Show name' : 'Hide name'}</button><button class="btn sm" id="pHd" ${ro}>${s.hd ? 'Show dimensions' : 'Hide dimensions'}</button></div>
        <div class="hint" style="margin-top:4px">Size ${Math.round((s.tz || 1) * 100)}% · Letter spacing ${(s.ts || 0) > 0 ? '+' : ''}${r2((s.ts || 0) * 100) / 100}</div>`)}
      ${field('Notes / requirements', `<textarea id="pNote" rows="2" ${ro}>${esc(s.note)}</textarea>`)}
      <label class="chk"><input type="checkbox" id="pSlp" ${s.slp ? 'checked' : ''} ${ro}> Include in relationship chart</label>
      <label class="chk"><input type="checkbox" id="pLock" ${s.locked ? 'checked' : ''} ${ro}> Lock (walls, columns, fixed utilities)</label>
      <div class="row"><button class="btn" id="pRot" ${ro}>Rotate 90°</button><button class="btn" id="pDup" ${ro}>Duplicate</button><button class="btn danger" id="pDel" ${ro}>Delete</button></div>
      <div class="row" style="margin-top:6px"><button class="btn" id="pFront" ${ro}>To front</button><button class="btn" id="pBack" ${ro}>To back</button></div>
      ${s.g ? `<div class="row" style="margin-top:6px"><button class="btn" id="pUnjoin" ${ro}>Separate from joined boxes</button></div><div class="hint" style="margin-top:4px">Joined: dragging this box moves the whole group.</div>` : ''}</div>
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
      ${sp.length ? `<div class="row">${field('Fill colour', `<input type="color" id="mFill" value="${/^#[0-9a-f]{6}$/i.test(sp[0].fill || '') ? sp[0].fill : '#ffffff'}" ${ro}>`)}${field('Border colour', `<input type="color" id="mBc" value="${sp[0].bc || '#4A5163'}" ${ro}>`)}${field('Text colour', `<input type="color" id="mTc" value="${sp[0].tc || '#1F2430'}" ${ro}>`)}</div>
      ${P.colorMode === 'category' ? '<div class="hint" style="margin:-4px 0 8px">Fill colour shows when <b>Colours</b> is set to <i>Original</i>.</div>' : ''}
      <label class="chk"><input type="checkbox" id="mTf" ${sp.every(x => x.tf) ? 'checked' : ''} ${ro}> Transparent fill (outline only)</label>
      <div class="row"><button class="btn sm" id="mBcReset" ${ro}>Default border</button><button class="btn sm" id="mTcReset" ${ro}>Auto text colour</button></div>` : ''}
      ${sp.length > 1 ? `<div class="row" style="margin-top:8px"><button class="btn pri" id="mJoin" ${ro}>Join ${sp.length} boxes (keep sizes)</button>${sp.some(x => x.g) ? `<button class="btn" id="mUnjoin" ${ro}>Separate</button>` : ''}</div><div class="hint" style="margin:4px 0 8px">Joined boxes keep their own sizes but act as one shape: one name, colour and border for all, no line between them, and they move together.</div>
      <div class="row"><button class="btn sm" id="mMerge" ${ro}>Merge into one rectangle instead</button></div>` : ''}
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
  const upd = (fn, full = true) => { snapshot(); fn(); syncJoined(); persist(); full ? renderAll() : (renderObjects(), renderList()); };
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
    on('pFl', 'change', e => upd(() => { const f = +e.target.value; if (f) s.fl = f; else delete s.fl; }));
    on('pZ', 'change', e => upd(() => { const v = parseFloat(e.target.value); if (v >= 0) s.z = Math.min(200, v); else delete s.z; }, false));
    on('pSlp', 'change', e => upd(() => s.slp = e.target.checked, false));
    on('pLock', 'change', e => upd(() => s.locked = e.target.checked));
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const setTz = f => upd(() => { const v = r2(clamp((s.tz || 1) * f, 0.3, 4)); if (Math.abs(v - 1) < 0.02) delete s.tz; else s.tz = v; });
    const setTs = d => upd(() => { const v = r2(clamp((s.ts || 0) + d, -0.1, 0.6)); if (Math.abs(v) < 0.005) delete s.ts; else s.ts = v; });
    on('pTRot', 'click', () => upd(() => { if (s.tr) delete s.tr; else s.tr = true; }));
    on('pTPlus', 'click', () => setTz(1.15)); on('pTMinus', 'click', () => setTz(1 / 1.15));
    on('pLsPlus', 'click', () => setTs(0.03)); on('pLsMinus', 'click', () => setTs(-0.03));
    on('pTReset', 'click', () => upd(() => { delete s.tr; delete s.tz; delete s.ts; delete s.hn; delete s.hd; delete s.tc; }));
    on('pTc', 'change', e => upd(() => s.tc = e.target.value.toUpperCase()));
    on('pTcReset', 'click', () => upd(() => { delete s.tc; }));
    on('pHn', 'click', () => upd(() => { if (s.hn) delete s.hn; else s.hn = true; }));
    on('pHd', 'click', () => upd(() => { if (s.hd) delete s.hd; else s.hd = true; }));
    on('pRot', 'click', rotateSel); on('pDup', 'click', dupSel); on('pDel', 'click', delSel);
    on('pTf', 'change', e => upd(() => { if (e.target.checked) s.tf = true; else delete s.tf; }));
    on('pBc', 'change', e => upd(() => s.bc = e.target.value.toUpperCase()));
    on('pUnjoin', 'click', () => upd(() => { delete s.g; if (s.name) s.slp = true; }));
    on('pBcReset', 'click', () => upd(() => { delete s.bc; }));
    // stacking: boxes draw in order of zi (then largest first), so front = above every other box, back = below
    const others = () => L().spaces.filter(x => x !== s).map(x => x.zi || 0);
    on('pFront', 'click', () => upd(() => { const z = Math.max(0, ...others()) + 1; s.zi = z; }));
    on('pBack', 'click', () => upd(() => { const z = Math.min(0, ...others()) - 1; s.zi = z; }));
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
    on('mFill', 'change', e => upd(() => sp.forEach(x => x.fill = e.target.value.toUpperCase())));
    on('mBc', 'change', e => upd(() => sp.forEach(x => x.bc = e.target.value.toUpperCase())));
    on('mBcReset', 'click', () => upd(() => sp.forEach(x => { delete x.bc; })));
    on('mTc', 'change', e => upd(() => sp.forEach(x => x.tc = e.target.value.toUpperCase())));
    on('mTcReset', 'click', () => upd(() => sp.forEach(x => { delete x.tc; })));
    on('mTf', 'change', e => upd(() => sp.forEach(x => { if (e.target.checked) x.tf = true; else delete x.tf; })));
    on('mJoin', 'click', () => { if (sp.length < 2) return; upd(() => {
      const g = uid(), ord = L().spaces.filter(x => sp.includes(x)), main = groupMain(ord);
      if (!main.name) { const n = ord.find(x => x.name); if (n) main.name = n.name; }
      for (const x of ord) { x.g = g; if (x !== main) { copyShared(main, x); x.slp = false; } }
      if (main.name) main.slp = true;
    }); toast(`Joined ${sp.length} boxes`); });
    on('mUnjoin', 'click', () => upd(() => sp.forEach(x => { delete x.g; if (x.name) x.slp = true; })));
    on('mMerge', 'click', () => {
      if (sp.length < 2) return;
      if (sp.some(x => x.locked)) return toast('Unlock the boxes before merging them');
      upd(() => {
        const lay = L(), ord = lay.spaces.filter(x => sp.includes(x)), keep = ord[0];
        const x0 = Math.min(...ord.map(x => x.x)), y0 = Math.min(...ord.map(x => x.y));
        const x1 = Math.max(...ord.map(x => x.x + x.w)), y1 = Math.max(...ord.map(x => x.y + x.h));
        const uniq = f => [...new Set(ord.map(f).filter(Boolean))];
        keep.name = uniq(x => x.name).join(' / ').slice(0, 120); keep.note = uniq(x => x.note).join('\n').slice(0, 1000);
        keep.slp = ord.some(x => x.slp); keep.x = r2(x0); keep.y = r2(y0); keep.w = r2(x1 - x0); keep.h = r2(y1 - y0);
        const gone = new Set(ord.slice(1).map(x => x.id));
        lay.spaces = lay.spaces.filter(x => !gone.has(x.id));
        for (const k of Object.keys(lay.rel)) { const [a, b] = k.split('|'); if (gone.has(a) || gone.has(b)) delete lay.rel[k]; }
        sel = new Set([keep.id]); toast(`Merged ${ord.length} boxes`);
      });
    });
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
  if (!P) return;
  $('#projName').textContent = wsName();
  $('#addLayout').disabled = !canEdit();
  const fs = $('#fileSel'), off = { newBlank: !canEdit(), copy: !canEdit(), delLayout: !canAdmin(), xlsx: !canEdit(), import: !canEdit(),
    members: !isCloud(), renameProject: !isCloud() || !canAdmin(), deleteProject: !isCloud() || !canOwner() };
  for (const o of fs.options) if (o.value in off) o.disabled = off[o.value];
  $('#flowBtn').classList.toggle('on', showRel);
  $('#colorMode').value = P.colorMode;
  for (const [m, id] of [['box', '#toolBox'], ['arrow', '#toolArrow'], ['text', '#toolText'], ['select', '#toolSel']]) $(id).classList.toggle('on', mode === m);
  document.body.classList.toggle('readonly', !canEdit());
  $('#catBtn').title = canAdmin() ? 'Manage categories and colours' : 'Only admins can change categories';
}
function renderAll() { renderTabs(); renderCatFilter(); if (!view[L().id]) fit(); else applyView(); renderObjects(); renderList(); renderProps(); updUndo(); renderHeaderState(); if (Guide.isOpen()) Guide.render(); if (View3D.isOpen()) View3D.render(); }

// ---------- edit operations ----------
function rotateSel() { if (!canEdit()) return; snapshot(); for (const { kind, o } of selected()) if (kind === 'space' && !o.locked) { const c = center(o); [o.w, o.h] = [o.h, o.w]; o.x = r2(c.x - o.w / 2); o.y = r2(c.y - o.h / 2); } persist(); renderAll(); }
function dupSel() {
  if (!canEdit() || !sel.size) return; snapshot(); const l = L(), ids = [], gmap = new Map();
  for (const { kind, o } of selected()) {
    const c = { ...o, id: uid() }; ids.push(c.id);
    if (kind === 'space' && o.g) { if (!gmap.has(o.g)) gmap.set(o.g, uid()); c.g = gmap.get(o.g); }
    if (kind === 'line') { c.x1 += 2; c.x2 += 2; c.y1 += 2; c.y2 += 2; l.lines.push(c); }
    else { c.x += 2; c.y += 2; if (kind === 'space') { c.name = o.name ? o.name + ' (copy)' : ''; c.locked = false; l.spaces.push(c); } else l.labels.push(c); }
  }
  for (const [, g] of gmap) { const m = l.spaces.filter(x => x.g === g); if (m.length < 2) m.forEach(x => { delete x.g; }); }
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
// Touch (iPad): one finger draws, moves and selects; on empty floor it pans. Two fingers pinch-zoom and pan.
const touches = new Map(); let pinch = null, pinchRaf = 0, lastTap = { t: 0, id: null };
function finishDrag() { // a second finger landed: keep any edit already made, drop half-drawn shapes
  const d = drag; drag = null; stage.classList.remove('panning'); if (!d) return;
  if ((['move', 'resize', 'end'].includes(d.type) && (d.moved || d.done)) || (d.type === 'site' && d.snapped)) { persist(); renderAll(); } else drawSel();
}
function startPinch() {
  const [a, b] = [...touches.values()], r = svg.getBoundingClientRect(), v = V();
  pinch = { d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, vx: v.x, vy: v.y, k: v.k };
}
function movePinch() {
  const [a, b] = [...touches.values()], r = svg.getBoundingClientRect(), v = V(), q = pinch;
  const k = Math.min(400, Math.max(0.3, q.k * Math.hypot(a.x - b.x, a.y - b.y) / q.d0));
  const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
  v.x = mx - (q.mx - q.vx) * k / q.k; v.y = my - (q.my - q.vy) * k / q.k; v.k = k; applyView();
  if (!pinchRaf) pinchRaf = requestAnimationFrame(() => { pinchRaf = 0; renderObjects(); });
}
function onDouble(id) {
  if (!canEdit()) return; const it = find(id); if (!it) return;
  if (it.kind === 'space') selectOne(it.o.id, true);
  if (it.kind === 'label') askText('Edit text', 'Text', it.o.text, 200).then(t => { if (t !== null && t.trim()) { snapshot(); it.o.text = t.trim(); fitLabelBox(it.o); persist(); renderAll(); } });
}
svg.addEventListener('gesturestart', e => e.preventDefault()); // Safari: don't zoom the whole page
svg.addEventListener('pointerdown', e => {
  const touch = e.pointerType === 'touch';
  if (touch) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { finishDrag(); startPinch(); return; }
    if (touches.size > 2 || pinch) return;
  }
  try { svg.setPointerCapture(e.pointerId); } catch (_) { }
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
    if (it && it.kind === 'space' && it.o.locked && !e.shiftKey && !e.ctrlKey) {
      drag = touch ? { type: 'pan', sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y, clickId: id, touch } : { type: 'marquee', x0: p.x, y0: p.y, x1: p.x, y1: p.y, clickId: id }; return;
    }
    if (e.shiftKey || e.ctrlKey) sel.has(id) ? sel.delete(id) : sel.add(id);
    else if (!sel.has(id)) sel = new Set([id]);
    const base = selected().filter(i => !(i.kind === 'space' && i.o.locked)), have = new Set(base.map(i => i.o.id));
    for (const i of [...base]) if (i.kind === 'space' && i.o.g) for (const o of L().spaces) if (o.g === i.o.g && !o.locked && !have.has(o.id)) { have.add(o.id); base.push({ kind: 'space', o }); }
    const items = base.map(i => ({ ...i, start: { ...i.o } }));
    drag = { type: 'move', items, p0: p, moved: false, id, touch };
    renderObjects(); renderList(); renderProps(); return;
  }
  if (touch) { drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y, clear: true, touch }; return; } // fingers pan the floor; boxes are still dragged directly
  drag = { type: 'marquee', x0: p.x, y0: p.y, x1: p.x, y1: p.y, add: e.shiftKey };
});
svg.addEventListener('pointermove', e => {
  if (touches.has(e.pointerId)) { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch) { if (touches.size >= 2) movePinch(); return; } }
  const p = toW(e); $('#coords').textContent = `x ${fmt(p.x)} m · y ${fmt(p.y)} m`;
  if (!drag) return;
  if (drag.type === 'pan') { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true; const v = V(); v.x = drag.vx + e.clientX - drag.sx; v.y = drag.vy + e.clientY - drag.sy; applyView(); return; }
  if (drag.type === 'move') {
    let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
    if (!drag.moved && Math.hypot(dx, dy) * V().k < (drag.touch ? 8 : 3)) return;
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
function pointerEnd(e) {
  if (touches.has(e.pointerId)) {
    touches.delete(e.pointerId);
    if (pinch) { if (touches.size < 2) { pinch = null; renderObjects(); Sync.kick(450); } return; }
  }
  const d = drag; drag = null; stage.classList.remove('panning');
  if (!d) return;
  Sync.kick(450);
  if (e.type === 'pointercancel' && ['add', 'arrow', 'marquee'].includes(d.type)) { drawSel(); return; }
  if (d.type === 'pan' && !d.moved && (d.clickId || d.clear)) { // a tap with a finger
    if (d.clickId) sel = new Set([d.clickId]); else sel.clear();
    renderObjects(); renderList(); renderProps();
    if (d.clickId) { if (lastTap.id === d.clickId && performance.now() - lastTap.t < 400) { lastTap = { t: 0, id: null }; onDouble(d.clickId); } else lastTap = { t: performance.now(), id: d.clickId }; }
    return;
  }
  if (d.type === 'move' && d.touch && !d.moved) {
    if (lastTap.id === d.id && performance.now() - lastTap.t < 400) { lastTap = { t: 0, id: null }; onDouble(d.id); return; }
    lastTap = { t: performance.now(), id: d.id };
  }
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
    const s = { id: uid(), name: '', x: r2(x0), y: r2(y0), w: r2(w), h: r2(h), cat: 'Other', fill: catOf('Other')?.color || '#B0BEC5', slp: true, locked: false, note: '', ...(curFloor !== 'all' && +curFloor ? { fl: +curFloor } : {}) };
    L().spaces.push(s); persist(); renderAll(); selectOne(s.id, true);
    toast('Type a name for the box, then press Enter');
  }
  if (d.type === 'arrow') {
    setMode('select');
    if (Math.hypot(d.x1 - d.x0, d.y1 - d.y0) < 0.25) { drawSel(); return; }
    snapshot(); const o = { id: uid(), x1: d.x0, y1: d.y0, x2: d.x1, y2: d.y1, color: '#D32F2F', width: 1.5, arrowEnd: true, arrowStart: false };
    L().lines.push(o); persist(); renderAll(); selectOne(o.id);
  }
}
svg.addEventListener('pointerup', pointerEnd);
svg.addEventListener('pointercancel', pointerEnd);
svg.addEventListener('dblclick', e => { const g = e.target.closest('[data-id]'); if (g) onDouble(g.getAttribute('data-id')); });
function setMode(m) {
  if (!P) { mode = 'select'; return; }
  if (m !== 'select' && !canEdit()) { toast('Sign in as an editor to change the layout'); return; }
  mode = m; stage.dataset.mode = m; renderHeaderState();
  if (m === 'box') toast('Drag on the floor to draw a box'); if (m === 'arrow') toast('Drag from start to end · hold Shift for straight'); if (m === 'text') toast('Click where the text should go');
}

// ---------- keyboard ----------
document.addEventListener('keydown', e => {
  if (!P || $("#dlg").classList.contains("on")) return;
  if (Guide.isOpen() && !((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && !e.target.matches('input,textarea,select'))) return;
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
function closeModal() { $('#modal').classList.remove('on'); if (P) renderAll(); }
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
  if (v === 'members') return isCloud() ? openMembers() : toast('Sign in and create a project to share it with your team');
  if (v === 'renameProject') {
    if (!isCloud() || !canAdmin()) return toast('Only owners and admins can rename the project');
    const n = await askText('Rename project', 'Project name', WS.name, 80); if (!n || !n.trim()) return;
    const r = await Sync.renameProject(n.trim()); if (r.error) return toast(r.error, 5000); WS.name = n.trim(); renderHeaderState(); return;
  }
  if (v === 'deleteProject') {
    if (!isCloud() || !canOwner()) return toast('Only the owner can delete this project');
    const r = await dialog('Delete project', [{ type: 'note', label: `This permanently deletes "${WS.name}" with all ${P.layouts.length} layouts and its member list, for everyone. It cannot be undone. Type the project name to confirm.` }, { label: 'Project name', value: '' }], 'Delete forever', true);
    if (!r) return; if (r[0].trim() !== WS.name) return toast('The name did not match, so nothing was deleted', 4000);
    const res = await Sync.deleteProject(); if (res.error) return toast(res.error, 5000);
    try { localStorage.removeItem(LAST); } catch (e) { } toast('Project deleted'); return showHome();
  }
  if (v === 'xlsx') { if (!canEdit()) return toast('Viewers cannot import'); pendingNew = null; return $('#xlsxIn').click(); }
  if (v === 'json') return download(base.replace(/_.*/, '') + '-project.json', JSON.stringify({ ...P, name: WS?.name }, null, 1), 'application/json');
  if (v === 'import') { if (!canEdit()) return toast('Viewers cannot import'); return $('#fileIn').click(); }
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
    if (!canEdit()) return toast('Viewers cannot add layouts');
    const r = await dialog('New blank layout', [{ label: 'Name', value: 'New layout', max: 80 }, { label: 'Site width (m)', value: '100', type: 'number' }, { label: 'Site depth (m)', value: '60', type: 'number' }], 'Create'); if (!r) return;
    const w = Math.min(5000, parseFloat(r[1])), h = Math.min(5000, parseFloat(r[2])); if (!(w > 0 && h > 0)) return toast('Width and depth must be above 0');
    snapshot(); P.layouts.push(newLayout(cStr(r[0], 80).trim() || 'New layout', w, h)); P.active = P.layouts.length - 1; sel.clear(); persist(); renderAll(); return;
  }
  if (v === 'copy') {
    if (!canEdit()) return;
    snapshot(); const n = JSON.parse(JSON.stringify(L()));
    if (n.study) n.study = { ...n.study, kind: 'option', fr: {} }; // keep box ids so the copy stays linked to the study
    else { const map = {};
      for (const arr of [n.spaces, n.lines, n.labels]) for (const o of arr) { const id = uid(); map[o.id] = id; o.id = id; }
      const rel = {}; for (const k in n.rel) { const [a, b] = k.split('|'); rel[[map[a], map[b]].sort().join('|')] = n.rel[k]; }
      n.rel = rel; } n.id = uid(); n.name = L().name + ' – option ' + (P.layouts.length + 1);
    P.layouts.push(n); P.active = P.layouts.length - 1; sel.clear(); persist(); renderAll(); toast('Copied as a new option'); return;
  }
  if (v === 'delLayout') {
    if (!canAdmin()) return toast('Only the project owner and admins can delete layouts'); if (P.layouts.length < 2) return toast('This is the only layout');
    if (!(await sure(isCloud() ? `Delete the layout "${l.name}" for everyone in this project? A copy is kept in the project history.` : `Delete the layout "${l.name}"? You can undo this with Ctrl+Z until you reload.`, 'Delete layout'))) return;
    snapshot(); P.layouts.splice(P.active, 1); P.active = Math.max(0, P.active - 1); sel.clear(); persist(); renderAll(); return;
  }
}
$('#fileSel').onchange = e => { const v = e.target.value; e.target.value = ''; if (v) onFile(v); };
$('#xlsxIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const after = pendingNew; pendingNew = null;
  if (!canEdit() && !after) return toast('Viewers cannot import');
  toast('Reading ' + f.name + '…', 6000);
  try {
    const sheets = await importXlsx(f);
    if (!sheets.length) { toast('No boxes or arrows found in that file. Draw the layout with Excel shapes or coloured cells, or start with an empty site.', 6000); if (after) after(null); return; }
    if (after) return after(sheets);
    snapshot(); const first = P.layouts.length;
    for (const s of sheets) P.layouts.push(layoutFromSheet(s, s.sheet));
    P.active = first; sel.clear(); persist(); renderAll();
    toast(`Imported ${sheets.length} layout(s): ${sheets.map(s => `${s.sheet} (${s.spaces.length} boxes, ${s.lines.length} arrows)`).join(', ')}`, 6000);
  } catch (err) { console.error(err); toast('Could not read that file as an Excel layout (' + err.message + ')', 6000); if (after) after(null); }
};
$('#fileIn').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  f.text().then(t => {
    try {
      const j = normalize(JSON.parse(t)); snapshot();
      const first = P.layouts.length;
      for (const l of j.layouts) { l.id = uid(); P.layouts.push(l); } // added as new tabs; nothing existing is replaced
      for (const c of j.categories) if (!catOf(c.name) && canAdmin()) P.categories.push(c);
      P.active = first; sel.clear(); afterLoad(); toast(`Added ${j.layouts.length} layout(s) from the file`);
    } catch (err) { toast('That file is not an SLP project.', 5000); }
  });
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
let pendingNew = null; // callback for "new project from Excel"
function applyRemote(ch) { // someone else's changes, already merged per layout and per item by sync.js
  if (!P || !isCloud()) return;
  if (ch.name) { WS.name = ch.name; renderHeaderState(); }
  if (!ch.upsert && !ch.remove && !ch.categories) return;
  const activeId = L().id;
  if (ch.categories) P.categories = cleanCategories(ch.categories);
  for (const id of ch.remove || []) { const i = P.layouts.findIndex(l => l.id === id); if (i >= 0 && P.layouts.length > 1) P.layouts.splice(i, 1); }
  for (const { layout, position } of ch.upsert || []) {
    const i = P.layouts.findIndex(l => l.id === layout.id);
    if (i >= 0) P.layouts[i] = layout; else P.layouts.splice(Math.min(Math.max(0, position | 0), P.layouts.length), 0, layout);
  }
  const i = P.layouts.findIndex(l => l.id === activeId); P.active = i >= 0 ? i : Math.min(P.active, P.layouts.length - 1);
  const ids = allIds(); sel = new Set([...sel].filter(id => ids.has(id)));
  renderAll();
}
// hold others' changes while this person is mid-drag or typing in the properties panel, so nothing jumps under them
const busyEditing = () => !!drag || !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#props, #mBody, #dlg') && document.activeElement.matches('input,textarea,select'));
document.addEventListener('focusout', () => setTimeout(() => Sync.kick(), 0));
addEventListener('beforeunload', e => { if (isCloud() && (saveTPending || Sync.unsaved())) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTPending) flushSave(); });
function renderAuth() {
  const st = Sync.status(), box = $('#auth');
  if (!WS) return;
  if (isShared()) {
    box.innerHTML = `<span class="badge plain" title="Anyone with this link can view it. Nobody can change it here.">View only</span><button class="btn pri sm" id="goMake">Plan your own — free</button>`;
    $('#goMake').onclick = showHome; return;
  }
  if (!isCloud()) {
    box.innerHTML = `<span class="badge plain" title="Saved in this browser only">This browser</span>${Sync.enabled ? '<button class="btn pri sm" id="goSign">Sign in to save &amp; share</button>' : ''}`;
    if ($('#goSign')) $('#goSign').onclick = showHome; return;
  }
  const state = st.saving ? ['busy', 'Saving…'] : st.online ? ['ok', 'Saved'] : ['', 'Offline'];
  box.innerHTML = `<span class="badge ${state[0]}">${state[1]}</span><span class="role">${esc(st.role)}</span><button class="btn sm" id="shareBtn">Share</button>`;
  $('#shareBtn').onclick = openMembers;
}
const ROLE_HELP = { owner: 'Everything, including deleting the project', admin: 'Edit, delete layouts, manage categories and members', editor: 'Edit layouts', viewer: 'View only' };
const shareUrl = t => location.origin + location.pathname + '#view=' + t;
async function renderShares() {
  const box = $('#shBox'); if (!box || !isCloud()) return;
  const lid = L().id, r = await Sync.listShares(lid);
  if (!$('#shBox') || L().id !== lid) return;
  const when = d => d ? new Date(d).toLocaleDateString() : 'never';
  box.innerHTML = `${r.list.map(x => `<div class="shrow"><input readonly value="${esc(shareUrl(x.token))}" aria-label="Share link"><span class="muted">expires ${esc(when(x.expires_at))}</span><button class="btn sm" data-copy="${esc(x.token)}">Copy</button><button class="btn sm danger" data-off="${esc(x.token)}">Turn off</button></div>`).join('')}
    <div class="row" style="max-width:560px;margin-top:8px"><select id="shDays" style="flex:none;width:170px"><option value="7">Expires in 7 days</option><option value="30" selected>Expires in 30 days</option><option value="90">Expires in 90 days</option><option value="">Never expires</option></select><button class="btn pri" id="shNew" style="flex:none">Create link</button></div><div id="shMsg" class="hint" style="margin-top:6px"></div>`;
  const say = t => { if ($('#shMsg')) $('#shMsg').textContent = t || ''; };
  const copy = async t => { try { await navigator.clipboard.writeText(shareUrl(t)); say('Link copied.'); } catch (e) { say('Select the link and copy it.'); } };
  box.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copy(b.dataset.copy));
  box.querySelectorAll('[data-off]').forEach(b => b.onclick = async () => { if (!(await sure('Turn off this link? Anyone using it will lose access.', 'Turn off'))) return; const x = await Sync.revokeShare(b.dataset.off); x.error ? say(x.error) : renderShares(); });
  $('#shNew').onclick = async () => {
    $('#shNew').disabled = true; const d = parseInt($('#shDays').value, 10);
    const x = await Sync.createShare(lid, Number.isFinite(d) ? d : null);
    if (x.error || !x.token) { $('#shNew').disabled = false; return say(/not found/i.test(x.error || '') ? 'Wait a second for this tab to save, then try again.' : (x.error || 'Could not create the link.')); }
    await renderShares(); copy(x.token);
  };
}
async function openMembers() {
  if (!isCloud()) return;
  const list = await Sync.listMembers(), me = Sync.email(), admin = canAdmin(), owner = canOwner();
  const roles = owner ? ['owner', 'admin', 'editor', 'viewer'] : ['admin', 'editor', 'viewer'];
  const rows = list.map(r => {
    const editable = admin && (r.role !== 'owner' || owner) && r.email !== me;
    const sel = editable ? `<select class="mr" data-em="${esc(r.email)}">${roles.map(x => `<option ${x === r.role ? 'selected' : ''}>${x}</option>`).join('')}</select>` : `<span class="role" style="margin:0">${esc(r.role)}</span>`;
    const btn = editable ? `<button class="btn sm danger" data-del="${esc(r.email)}">Remove</button>` : (r.email === me && r.role !== 'owner' ? `<button class="btn sm" data-leave="1">Leave</button>` : '');
    return `<tr><td>${esc(r.email)}${r.email === me ? ' <span class="muted">(you)</span>' : ''}</td><td>${sel}</td><td style="text-align:right">${btn}</td></tr>`;
  }).join('');
  openModal('Members of ' + WS.name, `<p class="hint" style="margin:0 0 12px">This project is private. Only the people below can open it. ${Object.entries(ROLE_HELP).map(([k, v]) => `<b>${k}</b>: ${v.toLowerCase()}`).join(' · ')}.</p>
    <table class="list"><tr><th>Email</th><th style="width:140px">Role</th><th></th></tr>${rows}</table>
    ${admin ? `<h3 class="sub">Invite someone</h3><div class="row" style="max-width:560px"><input type="email" id="mEmail" placeholder="colleague@company.com" maxlength="254"><select id="mRole" style="flex:none;width:120px">${roles.filter(x => x !== 'owner').map(x => `<option ${x === 'editor' ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="btn pri" id="mAdd" style="flex:none">Invite</button></div>
    <p class="hint">They sign in at this site with that email and the project appears in their list.</p>` : ''}<div id="mMsg" class="hint" style="margin-top:8px;color:var(--danger)"></div>
    ${admin ? `<h3 class="sub">View-only link to “${esc(L().name)}”</h3><p class="hint" style="margin:0 0 10px">Anyone with the link can view this one tab — the drawing, its notes, its study and the 3D view — without signing in. They can't change anything, see other tabs, members or the project name. Turn a link off any time.</p><div id="shBox" class="hint">Loading…</div>` : ''}`);
  if (admin) renderShares();
  const msg = t => $('#mMsg').textContent = t || '';
  if ($('#mAdd')) {
    const add = async () => { const em = $('#mEmail').value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return msg('Enter a valid email.'); const r = await Sync.addMember(em, $('#mRole').value); r.error ? msg(/duplicate/i.test(r.error) ? 'That person is already a member.' : r.error) : openMembers(); };
    $('#mAdd').onclick = add; $('#mEmail').onkeydown = e => { if (e.key === 'Enter') add(); };
  }
  $('#mBody').querySelectorAll('.mr').forEach(s => s.onchange = async () => { const r = await Sync.setMemberRole(s.dataset.em, s.value); r.error ? msg(r.error) : openMembers(); });
  $('#mBody').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!(await sure(`Remove ${b.dataset.del} from this project?`, 'Remove'))) return; const r = await Sync.removeMember(b.dataset.del); r.error ? msg(r.error) : openMembers(); });
  const lv = $('#mBody').querySelector('[data-leave]');
  if (lv) lv.onclick = async () => { if (!(await sure(`Leave "${WS.name}"? You will lose access until someone invites you again.`, 'Leave'))) return; const r = await Sync.removeMember(me); if (r.error) return msg(r.error); closeModal(); showHome(); };
}

// ---------- start screen ----------
const ICON_PLANT = `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--acc)"><rect x="6" y="14" width="52" height="38" rx="3"/><rect x="11" y="19" width="14" height="12" rx="1.5" fill="currentColor" fill-opacity=".18"/><rect x="29" y="19" width="24" height="12" rx="1.5"/><rect x="11" y="35" width="24" height="12" rx="1.5"/><rect x="39" y="35" width="14" height="12" rx="1.5" fill="currentColor" fill-opacity=".18"/><path d="M25 25h4M35 41h4"/></svg>`;
const ago = iso => { if (!iso) return ''; const s = (Date.now() - new Date(iso)) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(iso).toLocaleDateString(); };
const STORY_HTML = '<div class="story-head" id="storyHead"><span class="eyebrow">How SLP works</span><h2>Watch a space plan itself.</h2></div><section class="story" id="story"></section>';
let signStep = { email: '', sent: false, pw: false };
async function showHome() {
  if (/^#view=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  closeModal(); setMode('select'); Guide.close(); Guide.reset(); View3D.close();
  if (isCloud()) Sync.closeProject();
  WS = null; P = null;
  $('#app').hidden = true; $('#home').hidden = false; document.title = 'SLP Studio — plan any space, free';
  const st = Sync.status(), nav = $('#homeAuth'), body = $('#homeBody');
  nav.innerHTML = st.user ? `<span class="muted" style="font-size:13px">${esc(st.user)}</span><button class="btn sm" id="hOut">Sign out</button>` : '';
  if ($('#hOut')) $('#hOut').onclick = async () => { await Sync.signOut(); showHome(); };
  const hasSandbox = !!lsGet(STORE);
  if (!st.user) {
    nav.innerHTML = `<button class="btn ghost sm" id="hTry2">${hasSandbox ? 'Continue in this browser' : 'Try without an account'}</button>${Sync.enabled ? '<button class="btn pri sm" id="hLogin">Log in</button>' : ''}`;
    body.innerHTML = `<section class="story first" id="story"></section>
      <div class="features">
        <div class="feature"><span class="num">01</span><b>Learn step by step</b><p>Ten guided steps, from what you plan to a printed recommendation. Plan the whole site, then plan inside each area.</p></div>
        <div class="feature"><span class="num">02</span><b>Any space, any business</b><p>Factories, warehouses, restaurants, shops, offices and clinics — with typical areas filled in for you.</p></div>
        <div class="feature"><span class="num">03</span><b>Generate, score, see it in 3D</b><p>Get block layouts in seconds, compare them on travel and closeness, then walk around them in 3D with live flow.</p></div>
        <div class="feature"><span class="num">04</span><b>Plan together, free</b><p>Private projects with owners, admins, editors and viewers. Changes appear for everyone live.</p></div>
      </div>
      <p class="foot">Free. Your projects are private to the people you invite.</p>
      ${Sync.enabled ? '<div class="sheet-bg" id="signSheet" hidden><div class="sheet" role="dialog" aria-modal="true" aria-label="Log in"><button class="x" id="signX" aria-label="Close">×</button><div class="signin" id="signin"></div></div></div>' : ''}`;
    const intro = `<span class="eyebrow">Free · in your browser · no install</span><h1>Plan any space.<br><em>One step at a time.</em></h1><p>Factories, kitchens, shops, offices, clinics — lay out your space so people and products travel less. Scroll to watch it plan itself.</p><div class="ctas"><button class="btn pri lg" data-start>Start planning — free</button></div>`;
    mountStory($('#story'), { onStart: startCourse, intro });
    $('#hTry2').onclick = openLocal;
    if (Sync.enabled) {
      const sheet = $('#signSheet');
      const close = () => { sheet.hidden = true; document.removeEventListener('keydown', onKey); };
      const onKey = e => { if (e.key === 'Escape') close(); };
      $('#hLogin').onclick = () => { sheet.hidden = false; renderSignIn(); document.addEventListener('keydown', onKey); };
      $('#signX').onclick = close; sheet.onclick = e => { if (e.target === sheet) close(); };
      if (signStep.sent || signStep.pw) $('#hLogin').click();
    }
    return;
  }
  body.innerHTML = `<div class="sechead"><h2>Your projects</h2><span class="sp"></span><button class="btn" id="hLearn">Learn SLP with the demo plant</button></div><div class="projects" id="plist"><div class="hint">Loading…</div></div>
    <div class="sandbox">${hasSandbox ? '<button class="btn ghost" id="hTry">Open the sandbox saved in this browser →</button>' : ''}</div>${STORY_HTML}`;
  mountStory($('#story'), { onStart: startCourse, startLabel: 'Open the guided course' });
  if ($('#hTry')) $('#hTry').onclick = openLocal;
  $('#hLearn').onclick = startCourse;
  const list = await Sync.listProjects();
  if (!$('#plist')) return;
  $('#plist').innerHTML = `<button class="pcard new" id="pNew">＋ New project</button>` + list.map(p =>
    `<button class="pcard" data-id="${esc(p.id)}"><div class="thumb">${ICON_PLANT}</div><div class="meta"><b>${esc(p.name)}</b><span>${ago(p.updated)}</span><span class="role">${esc(p.role)}</span></div></button>`).join('');
  $('#pNew').onclick = newProjectFlow;
  $('#plist').querySelectorAll('[data-id]').forEach(b => b.onclick = () => openCloud(b.dataset.id));
}
function renderSignIn() {
  const box = $('#signin'); if (!box) return;
  if (signStep.pw) {
    box.innerHTML = `<h2>Sign in with password</h2><p class="hint" style="margin:0">For accounts that have a password set.</p>
      <label class="f" style="margin-top:14px"><span>Email</span><input type="email" id="pwEmail" autocomplete="username" maxlength="254" value="${esc(signStep.email)}"></label>
      <label class="f"><span>Password</span><input type="password" id="pwPass" autocomplete="current-password" maxlength="200"></label>
      <div class="row"><button class="btn pri" id="pwGo">Sign in</button></div>
      <div id="siMsg" class="hint" style="margin-top:10px"></div><button class="btn ghost sm" id="pwBack" style="margin-top:8px">Use an email code instead</button>`;
    const go = async () => {
      const em = $('#pwEmail').value.trim().toLowerCase(), pw = $('#pwPass').value;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) || !pw) return ($('#siMsg').textContent = 'Enter your email and password.');
      $('#pwGo').disabled = true; $('#siMsg').textContent = 'Signing in…';
      const r = await Sync.signInPassword(em, pw); $('#pwPass').value = '';
      if (r.error) { $('#pwGo').disabled = false; $('#siMsg').textContent = /rate|many/i.test(r.error) ? 'Too many attempts. Wait a minute and try again.' : 'Email or password is incorrect.'; return; }
      signStep = { email: '', sent: false, pw: false }; showHome();
    };
    $('#pwGo').onclick = go; $('#pwPass').onkeydown = e => { if (e.key === 'Enter') go(); };
    $('#pwBack').onclick = () => { signStep.pw = false; renderSignIn(); };
    (signStep.email ? $('#pwPass') : $('#pwEmail')).focus();
    return;
  }
  if (!signStep.sent) {
    box.innerHTML = `<h2>Sign in or create an account</h2><p class="hint" style="margin:0">We'll email you a 6-digit code. No password to remember.</p>
      <div class="row"><input type="email" id="siEmail" placeholder="you@company.com" autocomplete="email" maxlength="254" value="${esc(signStep.email)}"><button class="btn pri" id="siGo" style="flex:none">Continue</button></div><div id="siMsg" class="hint" style="margin-top:10px"></div><button class="btn ghost sm" id="siPw" style="margin-top:8px">Sign in with a password</button>`;
    $('#siPw').onclick = () => { signStep.email = $('#siEmail').value.trim(); signStep.pw = true; renderSignIn(); };
    const go = async () => {
      const em = $('#siEmail').value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return ($('#siMsg').textContent = 'Enter a valid email address.');
      $('#siGo').disabled = true; $('#siMsg').textContent = 'Sending…';
      const r = await Sync.sendCode(em);
      if (r.error) { $('#siGo').disabled = false; $('#siMsg').textContent = /rate limit/i.test(r.error) ? 'Too many emails were sent recently. Please try again in a little while.' : 'Could not send: ' + r.error; return; }
      signStep = { email: em, sent: true }; renderSignIn();
    };
    $('#siGo').onclick = go; $('#siEmail').onkeydown = e => { if (e.key === 'Enter') go(); }; $('#siEmail').focus();
  } else {
    box.innerHTML = `<h2>Check your email</h2><p class="hint" style="margin:0">We sent a code to <b>${esc(signStep.email)}</b>. Enter it below — or open the link in that email in this same browser.</p>
      <div class="row"><input type="text" id="siCode" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="••••••"></div>
      <div class="row"><button class="btn pri" id="siVerify">Sign in</button></div>
      <div id="siMsg" class="hint" style="margin-top:10px"></div><button class="btn ghost sm" id="siBack" style="margin-top:8px">Use a different email</button>`;
    const verify = async () => {
      const code = $('#siCode').value.replace(/\D/g, ''); if (code.length < 6) return ($('#siMsg').textContent = 'Enter the code from the email.');
      $('#siVerify').disabled = true; $('#siMsg').textContent = 'Checking…';
      const r = await Sync.verifyCode(signStep.email, code);
      if (r.error) { $('#siVerify').disabled = false; $('#siMsg').textContent = 'That code did not work. Check it, or request a new one.'; return; }
      signStep = { email: '', sent: false, pw: false }; showHome();
    };
    $('#siVerify').onclick = verify; $('#siCode').onkeydown = e => { if (e.key === 'Enter') verify(); }; $('#siCode').focus();
    $('#siBack').onclick = () => { signStep.sent = false; renderSignIn(); };
  }
}

// ---------- opening projects ----------
function resetEditorState() { Guide.reset(); curFloor = 'all'; $('#floorSel').value = 'all'; sel.clear(); hist.length = 0; fut.length = 0; for (const k in view) delete view[k]; showRel = false; mode = 'select'; }
function enterEditor(project) {
  resetEditorState();
  const pref = lsGet(prefKey()) || {};
  P = normalize({ ...project, colorMode: pref.colorMode || project.colorMode, active: pref.active ?? project.active });
  $('#home').hidden = true; $('#app').hidden = false;
  document.title = wsName() + ' — SLP Studio';
  setView('draw'); renderAuth();
}
async function openLocal() {
  WS = { kind: 'local', name: 'Sandbox' };
  let data = lsGet(STORE) || lsGet(LEGACY);
  if (!data) data = await demoProject();
  enterEditor(data); persist();
}
async function openShared(token) {
  WS = null; P = null;
  $('#app').hidden = true; $('#home').hidden = false;
  $('#homeAuth').innerHTML = ''; $('#homeBody').innerHTML = '<p class="hint" style="text-align:center;padding:80px 0">Opening shared layout…</p>';
  const r = await Sync.getShared(token);
  if (r.error) {
    $('#homeBody').innerHTML = `<section class="hero"><h1 style="font-size:40px">${esc(r.error)}</h1><p>Ask the person who sent it for a new link.</p><div class="ctas"><button class="btn pri lg" id="shHome">Go to SLP Studio</button></div></section>`;
    $('#shHome').onclick = showHome; return;
  }
  const lay = { ...r.layout, id: 'shared' };
  if (lay.study) lay.study = { ...lay.study, kind: 'base' };
  WS = { kind: 'shared', name: lay.name };
  enterEditor({ layouts: [lay], active: 0, ...(r.categories ? { categories: r.categories } : {}) });
}
async function openCloud(id) {
  toast('Opening…', 1500);
  const r = await Sync.openProject(id);
  if (r.error) { toast(r.error, 5000); return showHome(); }
  WS = { kind: 'cloud', id, name: r.project.name };
  lsSet(LAST, id);
  const fresh = !r.project.layouts.length;
  enterEditor({ ...r.project, categories: r.project.categories || undefined });
  if ((fresh && canEdit()) || (!r.project.categories && canAdmin())) persist(); // save the starter layout / default categories
  return true;
}
async function startCourse() { // the demo plant in this browser, opened on the guide
  WS = { kind: 'local', name: 'Sandbox' };
  const demo = normalize(await demoProject()), sb = lsGet(STORE), isDemo = l => l.study && l.study.sid === 'demostudy';
  const n = sb ? normalize(sb) : demo;
  if (sb && !n.layouts.some(isDemo)) n.layouts.push(...demo.layouts.filter(isDemo));
  enterEditor(n);
  const i = P.layouts.findIndex(isDemo); if (i >= 0) P.active = i;
  renderAll(); persist(); setView('guide');
}
async function demoProject() {
  try { const r = await fetch('data/demo-factory.json'); if (r.ok) return await r.json(); } catch (e) { }
  return { layouts: [newLayout('Layout 1', 100, 60)] };
}
async function newProjectFlow() {
  const hasSandbox = !!lsGet(STORE);
  const starts = ['Guided study (step by step)', 'Empty site', 'Demo factory (learn by example)', 'Excel layout file (.xlsx)'].concat(hasSandbox ? ['My sandbox in this browser'] : []);
  const typeLabels = Object.values(TYPES).map(t => t.label);
  const r = await dialog('New project', [{ label: 'Project name', value: '', max: 80 }, { label: 'What are you planning?', type: 'select', options: typeLabels, value: typeLabels[0] }, { label: 'Start with', type: 'select', options: starts, value: starts[0] }], 'Create');
  if (!r) return; const typeId = Object.keys(TYPES).find(k => TYPES[k].label === r[1]) || 'factory'; r.splice(1, 1);
  if (!r) return; const name = cStr(r[0], 80).trim(); if (!name) return toast('Give the project a name');
  let content = null;
  if (r[1] === starts[0] || r[1] === starts[1]) {
    const d = await dialog('Site size', [{ label: 'Width (m)', value: '100', type: 'number' }, { label: 'Depth (m)', value: '60', type: 'number' }], 'Create project');
    if (!d) return; const w = Math.min(5000, parseFloat(d[0])), h = Math.min(5000, parseFloat(d[1])); if (!(w > 0 && h > 0)) return toast('Width and depth must be above 0');
    content = { layouts: [newLayout(r[1] === starts[0] ? 'Study' : 'Layout 1', w, h)] };
    if (r[1] === starts[0]) content.layouts[0].study = cleanStudy({ sid: uid(), type: typeId }, { cStr, cNum, cId });
    if (typeId !== 'factory') content.categories = typeOf(typeId).cats.map(c => ({ name: c.name, color: c.color }));
  } else if (r[1] === starts[2]) content = await demoProject();
  else if (r[1] === starts[4]) content = normalize(lsGet(STORE));
  else {
    const sheets = await new Promise(res => { pendingNew = res; $('#xlsxIn').click(); setTimeout(() => window.addEventListener('focus', () => setTimeout(() => { if (pendingNew === res) { pendingNew = null; res(null); } }, 800), { once: true }), 0); });
    if (!sheets) return;
    content = { layouts: sheets.map(s => layoutFromSheet(s, s.sheet)) };
  }
  const c = await Sync.createProject(name);
  if (c.error) return toast(c.error, 5000);
  if (!(await openCloud(c.id))) return;
  snapshot(); const n = normalize(content);
  P.layouts = n.layouts.map(l => ({ ...l, id: uid() })); if (content.categories) P.categories = n.categories; P.active = 0;
  hist.length = 0; renderAll(); persist(); toast('Project created');
  if (r[1] === starts[0] || r[1] === starts[2]) setView('guide');
}

// ---------- guided study ----------
const Guide = createGuide({
  P: () => P, L, canEdit, snapshot, persist, renderAll, toast, dialog, sure, esc, fmt, r2, uid, REL, guessCat,
  catColor: n => catOf(n)?.color, catNames: () => P.categories.map(c => c.name),
  setActive: i => { if (i < 0) return; P.active = i; sel.clear(); renderAll(); persist(); },
  showDrawing: flow => { if (flow) showRel = true; setView('draw'); },
  projectName: () => wsName(),
  newStudy: () => cleanStudy({ sid: uid(), kind: 'base' }, { cStr, cNum, cId }),
  ensureCat: (name, color) => { if (catOf(name)) return name; if (canAdmin() && P.categories.length < 200) { P.categories.push({ name, color: cColor(color, '#B0BEC5') }); return name; } return catOf('Other') ? 'Other' : P.categories[0].name; },
  defaultType: () => P?.layouts.find(l => l.study)?.study.type || 'factory',
});
const View3D = createView3D({ L, P: () => P, catColor: n => catOf(n)?.color });
function setView(v) {
  if (v !== 'guide') Guide.close(); if (v !== '3d') View3D.close();
  if (v === 'guide') Guide.open(); if (v === '3d') View3D.open();
  document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.id === { guide: 'vGuide', draw: 'vDraw', '3d': 'v3d' }[v]));
  if (v === 'draw') renderAll();
}
$('#vGuide').onclick = () => setView('guide');
$('#vDraw').onclick = () => setView('draw');
$('#v3d').onclick = () => setView('3d');
$('#floorSel').onchange = e => { curFloor = e.target.value; sel.clear(); renderObjects(); renderList(); renderProps(); };

// ---------- start ----------
$('#homeBtn').onclick = showHome; $('#projBtn').onclick = showHome;
$('#addLayout').onclick = () => onFile('newBlank');
async function boot() {
  // keep work from the single-project version: it becomes this browser's sandbox
  if (!lsGet(STORE) && lsGet(LEGACY)) { lsSet(STORE, lsGet(LEGACY)); }
  await Sync.init({
    onAuth: () => showHome(),
    onRemote: applyRemote,
    local: () => (P && isCloud() ? P : null),
    clean: cleanLayout,
    canApply: () => !busyEditing(),
    onStatus: () => { if (P) { renderAuth(); renderHeaderState(); } },
    onError: e => toast('Could not save: ' + e, 5000),
  });
  const m = /^#view=([A-Za-z0-9_-]{24})$/.exec(location.hash);
  if (m) openShared(m[1]); else showHome();
  addEventListener('hashchange', () => { const h = /^#view=([A-Za-z0-9_-]{24})$/.exec(location.hash); if (h) openShared(h[1]); });
}
boot();
