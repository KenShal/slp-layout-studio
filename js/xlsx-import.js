// Read an Excel layout (.xlsx) in the browser and turn it into layout objects.
// Picks up: drawn shapes (rectangles with text, lines, arrows) and coloured cell blocks.
// One standard Excel grid cell = 1 m (column index / visible row index).
// Needs JSZip on window.

const NS = {
  m: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  x: 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  pr: 'http://schemas.openxmlformats.org/package/2006/relationships',
};
const THEME_IDX = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
const SCHEME_ALIAS = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
const DIM = /^\s*\d+(\.\d+)?\s*([xX*×]\s*\d+(\.\d+)?|m)\s*$/;

const kids = (el, ns, tag) => el ? [...el.children].filter(c => c.localName === tag && c.namespaceURI === ns) : [];
const kid = (el, ns, tag) => kids(el, ns, tag)[0] || null;
const all = (el, ns, tag) => el ? [...el.getElementsByTagNameNS(ns, tag)] : [];
const parse = s => new DOMParser().parseFromString(s, 'application/xml');

function rgb2hls(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, l, 0];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, l, s];
}
function hls2rgb(h, l, s) {
  if (!s) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
const hex2 = v => Math.round(v * 255).toString(16).padStart(2, '0').toUpperCase();
function adjL(hex, fn) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.substr(i, 2), 16) / 255);
  const [h, l, s] = rgb2hls(r, g, b);
  const [R, G, B] = hls2rgb(h, Math.min(1, Math.max(0, fn(l))), s);
  return hex2(R) + hex2(G) + hex2(B);
}
const tint = (hex, t) => adjL(hex, l => t < 0 ? l * (1 + t) : l * (1 - t) + t);

export async function importXlsx(file) {
  const zip = await window.JSZip.loadAsync(file);
  const rd = async p => { const f = zip.file(p); return f ? f.async('string') : null; };
  const relsOf = async p => {
    const t = await rd(p); if (!t) return {};
    const out = {}; for (const r of all(parse(t), NS.pr, 'Relationship')) out[r.getAttribute('Id')] = r.getAttribute('Target'); return out;
  };
  const resolve = (base, target) => { // base folder like 'xl/worksheets'
    if (target.startsWith('/')) return target.slice(1);
    const parts = base.split('/'); for (const seg of target.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
    return parts.join('/');
  };

  // theme
  const theme = {};
  const thXml = await rd('xl/theme/theme1.xml');
  if (thXml) {
    const cs = all(parse(thXml), NS.a, 'clrScheme')[0];
    for (const el of cs ? [...cs.children] : []) { const c = el.children[0]; if (c) theme[el.localName] = c.getAttribute('lastClr') || c.getAttribute('val'); }
  }
  const dml = el => {
    if (!el) return null;
    for (const c of el.children) {
      let base;
      if (c.localName === 'srgbClr') base = c.getAttribute('val');
      else if (c.localName === 'schemeClr') { const v = c.getAttribute('val'); base = theme[SCHEME_ALIAS[v] || v] || '888888'; }
      else if (c.localName === 'sysClr') base = c.getAttribute('lastClr') || '000000';
      else if (c.localName === 'prstClr') base = { black: '000000', white: 'FFFFFF', red: 'FF0000' }[c.getAttribute('val')] || '888888';
      else continue;
      let mod = null, off = null;
      for (const m of c.children) { if (m.localName === 'lumMod') mod = +m.getAttribute('val') / 1e5; if (m.localName === 'lumOff') off = +m.getAttribute('val') / 1e5; }
      if (mod !== null || off !== null) base = adjL(base, l => l * (mod ?? 1) + (off ?? 0));
      return '#' + base.toUpperCase();
    }
    return null;
  };

  // styles -> fill colour per style index
  let styleFill = [];
  const stXml = await rd('xl/styles.xml');
  if (stXml) {
    const st = parse(stXml);
    const fills = kids(kid(st.documentElement, NS.m, 'fills'), NS.m, 'fill').map(f => {
      const pf = kid(f, NS.m, 'patternFill');
      if (!pf || !pf.getAttribute('patternType') || pf.getAttribute('patternType') === 'none') return null;
      const fg = kid(pf, NS.m, 'fgColor'); if (!fg) return null;
      if (fg.getAttribute('rgb')) return fg.getAttribute('rgb').slice(-6).toUpperCase();
      if (fg.getAttribute('theme') !== null) { let c = theme[THEME_IDX[+fg.getAttribute('theme')]]; if (c && fg.getAttribute('tint')) c = tint(c, +fg.getAttribute('tint')); return c ? c.toUpperCase() : null; }
      return null;
    });
    styleFill = kids(kid(st.documentElement, NS.m, 'cellXfs'), NS.m, 'xf').map(x => fills[+(x.getAttribute('fillId') || 0)] || null);
  }
  const ssXml = await rd('xl/sharedStrings.xml');
  const ss = ssXml ? kids(parse(ssXml).documentElement, NS.m, 'si').map(si => all(si, NS.m, 't').map(t => t.textContent).join('')) : [];
  const col2n = c => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

  const wb = parse(await rd('xl/workbook.xml'));
  const wbRels = await relsOf('xl/_rels/workbook.xml.rels');
  const result = [];

  for (const sh of all(wb, NS.m, 'sheet')) {
    const name = sh.getAttribute('name');
    const sheetPath = resolve('xl', wbRels[sh.getAttributeNS(NS.r, 'id')] || '');
    const sx = await rd(sheetPath); if (!sx) continue;
    const x = parse(sx);
    const fmt = all(x, NS.m, 'sheetFormatPr')[0];
    const defH = +(fmt?.getAttribute('defaultRowHeight') || 15);
    const colw = {}; for (const c of all(x, NS.m, 'col')) for (let i = +c.getAttribute('min'); i <= +c.getAttribute('max'); i++) colw[i] = +(c.getAttribute('width') || 8.43);
    const rowh = {}, hidden = new Set(), cells = new Map();
    for (const r of all(x, NS.m, 'row')) {
      const ri = +r.getAttribute('r');
      if (r.getAttribute('ht')) rowh[ri] = +r.getAttribute('ht');
      if (r.getAttribute('hidden') === '1') hidden.add(ri);
      for (const c of kids(r, NS.m, 'c')) {
        const m = /([A-Z]+)(\d+)/.exec(c.getAttribute('r') || ''); if (!m) continue;
        const ci = col2n(m[1]);
        const fill = styleFill[+(c.getAttribute('s') || 0)] || null;
        let txt = null; const v = kid(c, NS.m, 'v');
        if (v) txt = c.getAttribute('t') === 's' ? ss[+v.textContent] : v.textContent;
        const is = kid(c, NS.m, 'is'); if (is) txt = all(is, NS.m, 't').map(t => t.textContent).join('');
        if (fill || (txt && String(txt).trim())) cells.set(ri + ',' + ci, { r: ri, c: ci, fill, txt });
      }
    }
    const cwPx = i => { const w = colw[i] ?? 8.43; return w > 0 ? Math.floor(w * 7 + 5) : 0; };
    const rhPx = i => hidden.has(i) ? 0 : (rowh[i] ?? defH) * 96 / 72;
    let maxc = 12, maxr = 12; for (const k of cells.values()) { maxc = Math.max(maxc, k.c + 2); maxr = Math.max(maxr, k.r + 2); }
    const cx = [0]; for (let i = 1; i < maxc + 400; i++) cx.push(cx[i - 1] + cwPx(i));
    const ry = [0]; for (let i = 1; i < maxr + 400; i++) ry.push(ry[i - 1] + rhPx(i));
    const vis = [0]; for (let i = 1; i < ry.length; i++) vis.push(vis[i - 1] + (hidden.has(i) ? 0 : 1));
    const cellRect = (r1, c1, r2, c2) => [cx[c1 - 1], ry[r1 - 1], cx[c2], ry[r2]];

    const spaces = [], labels = [], lines = [];
    const merges = all(x, NS.m, 'mergeCell').map(mc => {
      const [a, b] = mc.getAttribute('ref').split(':'); const ma = /([A-Z]+)(\d+)/.exec(a), mb = /([A-Z]+)(\d+)/.exec(b || a);
      return [+ma[2], col2n(ma[1]), +mb[2], col2n(mb[1])];
    });
    const inMerge = new Map(); for (const m of merges) for (let r = m[0]; r <= m[2]; r++) for (let c = m[1]; c <= m[3]; c++) inMerge.set(r + ',' + c, m);

    // coloured cells -> rectangles (greedy run merge)
    const grid = new Map(); for (const [k, v] of cells) if (v.fill && v.fill !== 'FFFFFF') grid.set(k, v.fill);
    const used = new Set();
    const keys = [...grid.keys()].map(k => k.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [r0, c0] of keys) {
      if (used.has(r0 + ',' + c0)) continue;
      const col = grid.get(r0 + ',' + c0);
      let c1 = c0; while (grid.get(r0 + ',' + (c1 + 1)) === col && !used.has(r0 + ',' + (c1 + 1))) c1++;
      let r1 = r0;
      const rowOk = rr => { for (let c = c0; c <= c1; c++) if (grid.get(rr + ',' + c) !== col || used.has(rr + ',' + c)) return false; return true; };
      while (rowOk(r1 + 1)) r1++;
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) used.add(r + ',' + c);
      const [X0, Y0, X1, Y1] = cellRect(r0, c0, r1, c1);
      if (X1 - X0 > 0 && Y1 - Y0 > 0) spaces.push({ x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0, fill: '#' + col, name: '', src: 'cells' });
    }
    for (const v of cells.values()) {
      if (!v.txt || !String(v.txt).trim()) continue;
      const m = inMerge.get(v.r + ',' + v.c);
      if (m && (m[0] !== v.r || m[1] !== v.c)) continue;
      const [X0, Y0, X1, Y1] = m ? cellRect(...m) : cellRect(v.r, v.c, v.r, v.c);
      labels.push({ x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0, text: String(v.txt).trim() });
    }

    // drawings
    const sheetDir = sheetPath.split('/').slice(0, -1).join('/');
    const sRels = await relsOf(sheetDir + '/_rels/' + sheetPath.split('/').pop() + '.rels');
    const relDoc = await rd(sheetDir + '/_rels/' + sheetPath.split('/').pop() + '.rels');
    const drawTargets = relDoc ? all(parse(relDoc), NS.pr, 'Relationship').filter(r => (r.getAttribute('Type') || '').endsWith('/drawing')).map(r => resolve(sheetDir, r.getAttribute('Target'))) : [];
    void sRels;
    for (const dp of drawTargets) {
      const dxml = await rd(dp); if (!dxml) continue;
      const dx = parse(dxml).documentElement;
      for (const anc of [...dx.children]) {
        const fr = kid(anc, NS.x, 'from'); if (!fr) continue;
        const pt = e => {
          const c = +kid(e, NS.x, 'col').textContent + 1, co = +kid(e, NS.x, 'colOff').textContent / 9525;
          const r = +kid(e, NS.x, 'row').textContent + 1, ro = +kid(e, NS.x, 'rowOff').textContent / 9525;
          return [cx[c - 1] + co, ry[r - 1] + ro];
        };
        const [x0, y0] = pt(fr); let x1, y1;
        if (anc.localName === 'twoCellAnchor') [x1, y1] = pt(kid(anc, NS.x, 'to'));
        else { const ext = kid(anc, NS.x, 'ext'); x1 = x0 + +(ext?.getAttribute('cx') || 0) / 9525; y1 = y0 + +(ext?.getAttribute('cy') || 0) / 9525; }
        // shapes may be nested in groups: take every sp / cxnSp under this anchor, all sharing its box only when single
        const shapes = [...anc.children].filter(s => s.localName === 'sp' || s.localName === 'cxnSp');
        for (const shp of shapes) {
          const sppr = kid(shp, NS.x, 'spPr');
          const geom = kid(sppr, NS.a, 'prstGeom'); const g = geom ? geom.getAttribute('prst') : 'rect';
          const xf = kid(sppr, NS.a, 'xfrm');
          const flipH = xf?.getAttribute('flipH') === '1', flipV = xf?.getAttribute('flipV') === '1';
          let fillc = dml(kid(sppr, NS.a, 'solidFill'));
          const nofill = !!kid(sppr, NS.a, 'noFill');
          const ln = kid(sppr, NS.a, 'ln');
          let linec = ln ? dml(kid(ln, NS.a, 'solidFill')) : null;
          const style = kid(shp, NS.x, 'style');
          if (!fillc && !nofill && shp.localName === 'sp') fillc = dml(kid(style, NS.a, 'fillRef'));
          if (!linec) linec = dml(kid(style, NS.a, 'lnRef'));
          const text = all(shp, NS.a, 'p').map(p => all(p, NS.a, 't').map(t => t.textContent).join('')).join(' ').replace(/\s+/g, ' ').trim();
          if (shp.localName === 'cxnSp' || g === 'line' || g === 'straightConnector1' || /Connector/.test(g)) {
            let ax = x0, ay = y0, bx = x1, by = y1;
            if (flipH) [ax, bx] = [bx, ax]; if (flipV) [ay, by] = [by, ay];
            const head = ln && (kid(ln, NS.a, 'tailEnd')?.getAttribute('type') || 'none') !== 'none';
            const tail = ln && (kid(ln, NS.a, 'headEnd')?.getAttribute('type') || 'none') !== 'none';
            lines.push({ x1: ax, y1: ay, x2: bx, y2: by, color: linec || '#333333', arrowEnd: !!head || g === 'straightConnector1' && !tail, arrowStart: !!tail });
            continue;
          }
          if (/Arrow$/.test(g)) { // block arrows (rightArrow, downArrow, ...) -> arrow line along the box
            const dir = g.replace('Arrow', '');
            const midX = (x0 + x1) / 2, midY = (y0 + y1) / 2;
            const seg = { right: [x0, midY, x1, midY], left: [x1, midY, x0, midY], down: [midX, y0, midX, y1], up: [midX, y1, midX, y0] }[dir] || [x0, midY, x1, midY];
            lines.push({ x1: seg[0], y1: seg[1], x2: seg[2], y2: seg[3], color: fillc || linec || '#333333', arrowEnd: true, arrowStart: false, width: 3 });
            continue;
          }
          spaces.push({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0),
            fill: nofill ? null : (fillc || '#DDDDDD'), stroke: linec, name: text, src: 'shape' });
        }
      }
    }
    // cell text inside an unnamed coloured block becomes its name
    for (const lb of labels) {
      const mx = lb.x + lb.w / 2, my = lb.y + lb.h / 2; let best = null;
      for (const sp of spaces) {
        if (sp.src !== 'cells' || sp.name) continue;
        if (sp.x <= mx && mx <= sp.x + sp.w && sp.y <= my && my <= sp.y + sp.h && (!best || sp.w * sp.h < best.w * best.h)) best = sp;
      }
      if (best && best.w * best.h >= lb.w * lb.h * 0.8) { best.name = lb.text; lb.used = true; }
    }
    let freeLabels = labels.filter(l => !l.used);

    // px -> metres (column index / visible row index)
    const g = (arr, idx, v) => {
      let lo = 0, hi = arr.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (arr[mid] <= v) lo = mid; else hi = mid - 1; }
      const k = Math.max(0, Math.min(lo, arr.length - 2)); const span = arr[k + 1] - arr[k];
      const f = span === 0 ? 0 : (v - arr[k]) / span; return idx[k] + f * (idx[k + 1] - idx[k]);
    };
    const cidx = cx.map((_, i) => i);
    const r2 = v => Math.round(v * 100) / 100;
    const conv = o => { const X0 = g(cx, cidx, o.x), Y0 = g(ry, vis, o.y), X1 = g(cx, cidx, o.x + o.w), Y1 = g(ry, vis, o.y + o.h); o.x = r2(X0); o.y = r2(Y0); o.w = r2(X1 - X0); o.h = r2(Y1 - Y0); };
    [...spaces, ...freeLabels].forEach(conv);
    for (const l of lines) { l.x1 = r2(g(cx, cidx, l.x1)); l.x2 = r2(g(cx, cidx, l.x2)); l.y1 = r2(g(ry, vis, l.y1)); l.y2 = r2(g(ry, vis, l.y2)); }
    const keep = [];
    for (const sp of spaces) {
      if (sp.w < 0.05 || sp.h < 0.05) continue;
      if (sp.src === 'shape' && (!sp.fill || DIM.test(sp.name || ''))) {
        if (sp.name) freeLabels.push({ x: sp.x, y: sp.y, w: sp.w, h: sp.h, text: sp.name, dim: DIM.test(sp.name) });
        continue;
      }
      keep.push(sp);
    }
    freeLabels = freeLabels.filter(l => !/^\s*\d+\s*$/.test(l.text)).map(l => ({ x: l.x, y: l.y, w: l.w, h: l.h, text: l.text, dim: !!l.dim }));
    if (keep.length < 3 && !lines.length) continue; // a table or notes sheet, not a drawing
    const W = Math.max(10, ...keep.map(o => o.x + o.w), ...lines.map(l => Math.max(l.x1, l.x2)));
    const H = Math.max(10, ...keep.map(o => o.y + o.h), ...lines.map(l => Math.max(l.y1, l.y2)));
    result.push({ sheet: name, spaces: keep, labels: freeLabels, lines, bounds: [0, 0, W, H] });
  }
  return result;
}
