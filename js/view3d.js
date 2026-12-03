// 3D view of the current layout: boxes extruded to their height, floors stacked, nested levels that can be
// "exploded" apart, and animated flow particles along product routes (or drawn arrows).
// A tiny painter's-algorithm renderer on a 2D canvas: no WebGL or libraries needed.
import { catHeight } from './types.js?v=10';

export const FLOOR_H = 4.5;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hexRgb = h => { const n = parseInt(String(h).slice(1), 16); return Number.isFinite(n) ? [n >> 16 & 255, n >> 8 & 255, n & 255] : [220, 220, 225]; };
const shade = (rgb, k, a = 1) => `rgba(${Math.min(255, rgb[0] * k) | 0},${Math.min(255, rgb[1] * k) | 0},${Math.min(255, rgb[2] * k) | 0},${a})`;
const LIGHT = norm([-0.45, 0.6, 0.75]);

export function createView3D(ctx) {
  const root = document.getElementById('view3d');
  let open = false, cv = null, g = null, items = [], paths = [], floors = [0], floorSel = 'all', explode = false, flow = true, dirty = true, layoutId = null;
  const cam = { yaw: -2.2, pitch: 0.72, dist: 100, tx: 50, ty: -30 };
  let E, R, U, F, Fpx, W = 0, H = 0;

  function resetCam() { const l = ctx.L(); cam.tx = l.w / 2; cam.ty = -l.h / 2; cam.dist = Math.max(l.w, l.h) * 1.25 + 10; cam.yaw = -2.2; cam.pitch = 0.72; dirty = true; }
  function build() {
    const l = ctx.L();
    if (l.id !== layoutId) { layoutId = l.id; resetCam(); }
    floors = [...new Set(l.spaces.map(s => s.fl || 0))].sort((a, b) => a - b);
    if (floorSel !== 'all' && !floors.includes(+floorSel)) floorSel = 'all';
    const sp = l.spaces.filter(s => floorSel === 'all' || (s.fl || 0) === +floorSel);
    const inside = (a, b) => b !== a && (b.fl || 0) === (a.fl || 0) && b.w * b.h < a.w * a.h && b.x >= a.x - 0.01 && b.y >= a.y - 0.01 && b.x + b.w <= a.x + a.w + 0.01 && b.y + b.h <= a.y + a.h + 0.01;
    items = sp.map(s => {
      const zone = !!s.name && sp.some(o => o.name && inside(s, o)), shell = !s.name && s.locked;
      const depth = sp.filter(o => o.name && inside(o, s)).length;
      let h = s.z != null ? s.z : shell ? 0.06 : zone ? 0.15 : catHeight(s.cat);
      if (!s.name && !shell && s.z == null) h = Math.min(h, 0.6);
      const fl = s.fl || 0, z0 = fl * FLOOR_H + (explode ? depth * 3.5 + fl * 5 : depth * 0.16) + (shell ? 0 : 0.02);
      return { s, x: s.x, y: s.y, w: s.w, d: s.h, z0, h: Math.max(0.04, h), rgb: hexRgb((s.name && ctx.catColor(s.cat)) || s.fill || '#FFFFFF'), flat: zone || shell || h < 0.3, zone, shell };
    });
    const byId = new Map(items.map(i => [i.s.id, i])), top = i => [i.x + i.w / 2, -(i.y + i.d / 2), i.z0 + i.h + 0.4];
    paths = [];
    const st = l.study;
    if (st) for (const r of st.routes) { const seq = r.seq.map(id => byId.get(id)).filter(Boolean); for (let i = 0; i < seq.length - 1; i++) if (seq[i] !== seq[i + 1]) paths.push({ a: top(seq[i]), b: top(seq[i + 1]), q: r.qty || 1 }); }
    if (!paths.length) for (const ln of l.lines) {
      if (!ln.arrowEnd && !ln.arrowStart) continue;
      const a = [ln.x1, -ln.y1, 1.2], b = [ln.x2, -ln.y2, 1.2];
      paths.push(ln.arrowEnd ? { a, b, q: 1 } : { a: b, b: a, q: 1 });
    }
    const mq = Math.max(1, ...paths.map(p => p.q)); for (const p of paths) { p.n = Math.max(1, Math.round(p.q / mq * 6)); p.len = Math.hypot(...sub(p.b, p.a)); }
    dirty = true; ui();
  }
  function basis() {
    const ex = cam.tx + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw), ey = cam.ty + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw), ez = cam.dist * Math.sin(cam.pitch);
    E = [ex, ey, ez]; F = norm([cam.tx - ex, cam.ty - ey, -ez]); R = norm(cross(F, [0, 0, 1])); U = cross(R, F);
    Fpx = H / (2 * Math.tan(0.42));
  }
  function proj(p) { const v = sub(p, E), z = dot(v, F); if (z < 0.2) return null; return [W / 2 + dot(v, R) * Fpx / z, H / 2 - dot(v, U) * Fpx / z, z]; }
  function poly(pts, fill, stroke, lw = 1) {
    const q = pts.map(proj); if (q.some(x => !x)) return;
    g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) g.lineTo(q[i][0], q[i][1]); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  }
  function boxFaces(it) {
    const x0 = it.x, x1 = it.x + it.w, y0 = -it.y, y1 = -(it.y + it.d), z0 = it.z0, z1 = it.z0 + it.h, out = [];
    const f = (pts, n) => { const c = pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]); if (dot(n, sub(E, c)) > 0) out.push({ pts, n, c }); };
    f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
    if (!it.flat || it.h > 0.05) {
      f([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, -1, 0]); f([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, 1, 0]);
      f([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0]); f([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0]);
    }
    return out;
  }
  function draw(t) {
    const l = ctx.L(), dpr = Math.min(2, devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    W = cw; H = ch; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); basis();
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    // ground: the site and its grid, plus a faint plate for every upper floor in use
    poly([[0, 0, 0], [l.w, 0, 0], [l.w, -l.h, 0], [0, -l.h, 0]], dark ? '#1C1C1E' : '#FFFFFF', dark ? '#48484A' : '#B0B0B8', 1.2);
    const step = l.w > 300 || l.h > 300 ? 50 : l.w > 80 || l.h > 80 ? 10 : 5;
    g.globalAlpha = .5;
    for (let x = step; x < l.w; x += step) poly([[x, 0, 0], [x, -l.h, 0]], null, dark ? '#2C2C2E' : '#EBEBF0');
    for (let y = step; y < l.h; y += step) poly([[0, -y, 0], [l.w, -y, 0]], null, dark ? '#2C2C2E' : '#EBEBF0');
    g.globalAlpha = 1;
    for (const fl of floors) if (fl > 0 && (floorSel === 'all')) { const z = fl * FLOOR_H + (explode ? fl * 5 : 0) - 0.05; poly([[0, 0, z], [l.w, 0, z], [l.w, -l.h, z], [0, -l.h, z]], dark ? 'rgba(255,255,255,.04)' : 'rgba(0,113,227,.04)', dark ? 'rgba(255,255,255,.18)' : 'rgba(0,113,227,.25)'); }
    // flat plates first (building shells and zones), then solid boxes far → near
    const flats = items.filter(i => i.flat).sort((a, b) => a.z0 - b.z0 || b.w * b.d - a.w * a.d);
    const solids = items.filter(i => !i.flat).map(i => ({ i, d: Math.hypot(...sub([i.x + i.w / 2, -(i.y + i.d / 2), i.z0 + i.h / 2], E)) })).sort((a, b) => b.d - a.d).map(o => o.i);
    for (const it of [...flats, ...solids]) for (const f of boxFaces(it)) {
      const k = f.n[2] === 1 ? 1.04 : 0.7 + 0.25 * Math.max(0, dot(f.n, LIGHT));
      poly(f.pts, shade(it.rgb, k, it.shell ? 0.55 : it.zone ? 0.75 : 0.97), it.shell ? 'rgba(120,120,130,.6)' : 'rgba(40,44,60,.45)', 0.8);
    }
    // labels
    const lab = items.filter(i => i.s.name && !i.shell).map(i => ({ i, p: proj([i.x + (i.zone ? 0.6 : i.w / 2), -(i.y + (i.zone ? 0.9 : i.d / 2)), i.z0 + i.h + 0.05]) })).filter(o => o.p).sort((a, b) => b.p[2] - a.p[2]);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const { i, p } of lab) {
      const span = i.w * Fpx / p[2]; if (span < 34) continue;
      const fs = Math.max(10, Math.min(15, span / 9)); g.font = `600 ${fs}px -apple-system, "Segoe UI", Roboto, sans-serif`;
      let t = i.s.name; const max = span * 0.92; while (t.length > 3 && g.measureText(t).width > max) t = t.slice(0, -2) + '…';
      g.textAlign = i.zone ? 'left' : 'center';
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.strokeText(t, p[0], p[1]); g.fillStyle = '#1D1D1F'; g.fillText(t, p[0], p[1]);
    }
    // flow: soft arcs with particles travelling along them
    if (flow && paths.length) {
      const arc = (p, u) => { const a = p.a, b = p.b; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + Math.sin(Math.PI * u) * Math.min(8, p.len * 0.18)]; };
      for (const p of paths) {
        g.beginPath(); let ok = true;
        for (let k = 0; k <= 16; k++) { const q = proj(arc(p, k / 16)); if (!q) { ok = false; break; } k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }
        if (ok) { g.strokeStyle = 'rgba(0,113,227,.35)'; g.lineWidth = 1.5 + p.n * 0.4; g.stroke(); }
        for (let k = 0; k < p.n; k++) {
          const u = ((t / 1000) * 6 / Math.max(6, p.len) + k / p.n) % 1, q = proj(arc(p, u)); if (!q) continue;
          const r = Math.max(2.5, Math.min(7, 0.45 * Fpx / q[2]));
          g.beginPath(); g.arc(q[0], q[1], r, 0, Math.PI * 2); g.fillStyle = '#0A84FF'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#FFFFFF'; g.stroke();
        }
      }
    }
    dirty = false;
  }
  const loop = t => { if (!open) return; if (dirty || (flow && paths.length)) draw(t); requestAnimationFrame(loop); };

  function ui() {
    const bar = root.querySelector('.v3bar'); if (!bar) return;
    bar.querySelector('.v3floors').innerHTML = floors.length > 1 ? ['all', ...floors].map(f => `<button data-fl="${f}" class="${String(floorSel) === String(f) ? 'on' : ''}">${f === 'all' ? 'All floors' : f === 0 ? 'Ground' : 'Floor ' + f}</button>`).join('') : '';
    bar.querySelector('.v3floors').hidden = floors.length < 2;
    bar.querySelector('#v3Explode').classList.toggle('on', explode);
    bar.querySelector('#v3Flow').classList.toggle('on', flow);
    bar.querySelector('#v3Flow').disabled = !paths.length;
    bar.querySelectorAll('[data-fl]').forEach(b => b.onclick = () => { floorSel = b.dataset.fl; build(); });
  }
  function mount() {
    root.innerHTML = `<canvas aria-label="3D view of the layout"></canvas>
      <div class="v3bar"><div class="seg v3floors" hidden></div>
        <button class="btn ghost" id="v3Explode" title="Lift each planning level and floor apart">Explode levels</button>
        <button class="btn ghost" id="v3Flow" title="Animate material or people flow">Flow</button>
        <button class="btn ghost" id="v3Reset">Reset view</button></div>
      <div class="v3hint">Drag to orbit · Shift-drag or right-drag to pan · Scroll or pinch to zoom</div>`;
    cv = root.querySelector('canvas'); g = cv.getContext('2d');
    root.querySelector('#v3Explode').onclick = () => { explode = !explode; build(); };
    root.querySelector('#v3Flow').onclick = () => { flow = !flow; dirty = true; ui(); };
    root.querySelector('#v3Reset').onclick = resetCam;
    const pts = new Map(); let pinch = 0;
    cv.oncontextmenu = e => e.preventDefault();
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2 }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } };
    cv.onpointermove = e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.dist = Math.max(5, Math.min(5000, cam.dist * pinch / d)); pinch = d; }
      else if (p.pan) { const s = cam.dist / Fpx, fx = Math.cos(cam.yaw), fy = Math.sin(cam.yaw); cam.tx += (-R[0] * dx - fx * dy) * s; cam.ty += (-R[1] * dx - fy * dy) * s; }
      else { cam.yaw -= dx * 0.008; cam.pitch = Math.max(0.1, Math.min(1.53, cam.pitch + dy * 0.006)); }
      dirty = true;
    };
    cv.onpointerup = cv.onpointercancel = e => { pts.delete(e.pointerId); pinch = 0; };
    cv.onwheel = e => { e.preventDefault(); cam.dist = Math.max(5, Math.min(5000, cam.dist * Math.exp(e.deltaY * 0.0012))); dirty = true; };
    cv.ondblclick = resetCam;
    new ResizeObserver(() => { dirty = true; }).observe(root);
  }
  return {
    open() { if (!cv) mount(); open = true; root.hidden = false; document.body.classList.add('v3'); build(); requestAnimationFrame(loop); },
    close() { open = false; root.hidden = true; document.body.classList.remove('v3'); },
    isOpen: () => open,
    render() { if (open) build(); },
  };
}
