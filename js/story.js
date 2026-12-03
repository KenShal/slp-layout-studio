// Scroll story for the home page: a small factory that rearranges itself as each SLP idea scrolls past.
// Plain DOM + one SVG overlay, animated with requestAnimationFrame (no libraries, works under the strict CSP).
const W = 100, H = 64;
const BLOCKS = [ // id, name, colour, area (m²)
  ['R', 'Receiving', '#F5E39B', 290], ['S', 'Raw material store', '#F8D3A0', 380], ['M', 'Machining', '#A9C8F8', 600], ['W', 'Welding', '#A9C8F8', 400],
  ['P', 'Paint shop', '#A9C8F8', 450], ['A', 'Final assembly', '#C6B9F6', 650], ['T', 'Testing', '#D1D1D6', 400], ['K', 'Packing', '#F5E39B', 360],
  ['D', 'Dispatch', '#F5E39B', 400], ['O', 'Office', '#A9E2D7', 430], ['C', 'Canteen', '#E4C0F0', 290],
  ['k1', 'Kitting', '#F5E39B', 0], ['l1', 'Assembly line 1', '#C6B9F6', 0], ['l2', 'Assembly line 2', '#C6B9F6', 0], ['wip', 'WIP rack', '#F8D3A0', 0], ['sup', 'Supervisor', '#A9E2D7', 0],
];
const SETS = {
  factory: { label: 'Factory', unit: 'load·m per day', flow: 'testing sits across the plant from packing, so every pump makes the long trip', x: 'paint fumes and the canteen', deep: 'kitting, lines, racks', names: {} },
  restaurant: { label: 'Restaurant', unit: 'm walked per day', flow: 'the pass sits far from the service station, so every plate takes the long walk', x: 'the bins and plated food', deep: 'grill, fryers, benches',
    names: { R: 'Delivery door', S: 'Dry store', M: 'Prep kitchen', W: 'Cold room', P: 'Plating', A: 'Cooking line', T: 'Pass', K: 'Service station', D: 'Dining room', O: 'Office', C: 'Bins & waste', k1: 'Prep bench', l1: 'Grill & range', l2: 'Fryers', wip: 'Plating shelf', sup: 'Head chef' } },
  retail: { label: 'Shop', unit: 'm walked per day', flow: 'checkouts sit far from bagging and the exit, so every customer zig-zags', x: 'waste bins and fresh food', deep: 'aisles, displays, promotions',
    names: { R: 'Goods-in', S: 'Stockroom', M: 'Fresh produce', W: 'Bakery', P: 'Grocery aisles', A: 'Main sales floor', T: 'Checkouts', K: 'Bagging', D: 'Exit', O: 'Office', C: 'Waste & recycling', k1: 'Promotions', l1: 'Aisle 1', l2: 'Aisle 2', wip: 'Seasonal', sup: 'Info desk' } },
  office: { label: 'Office', unit: 'm walked per day', flow: 'the print room is far from the team that prints most, so people walk all day', x: 'the noisy server room and meeting rooms', deep: 'desks, teams, lockers',
    names: { R: 'Reception', S: 'Waiting', M: 'Open workspace', W: 'Focus rooms', P: 'Meeting rooms', A: 'Team hub', T: 'Print & copy', K: 'Kitchenette', D: 'Lounge', O: 'Managers', C: 'Server room', k1: 'Hot desks', l1: 'Team A', l2: 'Team B', wip: 'Lockers', sup: 'Team lead' } },
  clinic: { label: 'Clinic', unit: 'm walked per day', flow: 'the lab is across the building from treatment, so every sample travels far', x: 'clinical waste and consult rooms', deep: 'bays, supplies, nurse station',
    names: { R: 'Entrance', S: 'Reception', M: 'Waiting room', W: 'Triage', P: 'Consult rooms', A: 'Treatment area', T: 'Lab', K: 'Pharmacy', D: 'Exit', O: 'Staff room', C: 'Waste store', k1: 'Bay 1', l1: 'Bay 2', l2: 'Bay 3', wip: 'Supplies', sup: 'Nurse station' } },
};
const V = (k) => `<span data-v="${k}"></span>`;
const MAIN = BLOCKS.filter(b => b[3]).map(b => b[0]), KIDS = BLOCKS.filter(b => !b[3]).map(b => b[0]);
const FLOWS = [['R', 'S', 40], ['S', 'M', 40], ['M', 'W', 10], ['W', 'P', 10], ['P', 'A', 10], ['M', 'A', 30], ['A', 'T', 34], ['T', 'K', 34], ['K', 'D', 40]];
const RELS = [['R', 'S', 'A'], ['S', 'M', 'A'], ['M', 'W', 'E'], ['W', 'P', 'E'], ['P', 'A', 'E'], ['M', 'A', 'I'], ['A', 'T', 'A'], ['T', 'K', 'A'], ['K', 'D', 'A'], ['O', 'A', 'O'], ['C', 'P', 'X']];
const KIDRELS = [['k1', 'l1', 'A'], ['k1', 'l2', 'A'], ['wip', 'k1', 'E'], ['sup', 'l1', 'I'], ['sup', 'l2', 'I']];
const RC = { A: ['#E53935', 1.1], E: ['#FB8C00', .85], I: ['#43A047', .6], O: ['#1E88E5', .45], X: ['#6D4C41', .5] };

const CHAPTERS = [
  ['Activities', 'Every factory starts as a list.', 'Write down every area that needs floor space: the processes, and everything that supports them.'],
  ['Space', 'Give each one a size.', 'Rough areas are enough to begin. The totals tell you early whether it will all fit.'],
  ['Material flow', 'Trace how products move.', `Add the route each product, plate or person takes and how often. Thick arrows are the moves that cost you most. Here, ${V('flow')}.`],
  ['Relationships', 'Rate what must be close.', `Flow is not everything. <b class="ra">A</b> means it must be together; <b class="rx">X</b> means keep it apart — like ${V('x')}.`],
  ['Diagram', 'Let relationships pull.', 'Forget the walls for a moment. Related areas pull together and X pairs push apart, so clusters appear on their own.'],
  ['Block layout', 'Snap into real blocks.', 'SLP Studio turns the diagram into blocks sized to their area and tries hundreds of arrangements. You get the best three as options.'],
  ['Evaluate', 'Compare with numbers.', 'Travel drops from 13,492 to 8,190 a day — <b>39% less walking and carrying</b>, every single day.'],
  ['Levels', 'Then go one level deeper.', `Open any area and plan inside it the same way — ${V('deep')} — up to three levels deep. Then see it all in 3D.`],
];

function scenes() {
  const S = [];
  const kidsAt = (pos, o = 0) => { const a = pos.A; for (const k of KIDS) pos[k] = { x: a.x + a.w / 2 - 1, y: a.y + a.h / 2 - 1, w: 2, h: 2, r: 4, o }; return pos; };
  // 0 list
  let p = {}; MAIN.forEach((id, i) => { const c = i < 6 ? 0 : 1, r = i % 6; p[id] = { x: 9 + c * 43, y: 4.5 + r * 9.6, w: 39, h: 7, r: 10, o: 1 }; }); S.push(kidsAt(p));
  // 1 sized
  p = {}; { let x = 4, y = 0, row = 0; const rows = []; let cur = [];
    for (const id of MAIN) { const a = BLOCKS.find(b => b[0] === id)[3], s = Math.sqrt(a) * 0.62; if (x + s > 96) { rows.push([cur, row]); cur = []; x = 4; y += row + 2.5; row = 0; } cur.push([id, x, y, s]); x += s + 2.5; row = Math.max(row, s); }
    rows.push([cur, row]); const total = y + row, oy = (H - total) / 2;
    for (const [list] of rows) { const wrow = list.reduce((t, [, , , s]) => t + s + 2.5, -2.5), ox = (W - wrow) / 2 - list[0][1]; for (const [id, x0, y0, s] of list) p[id] = { x: x0 + ox, y: y0 + oy, w: s, h: s, r: 6, o: 1 }; } }
  S.push(kidsAt(p));
  // 2, 3 current layout (deliberately poor)
  const demo = { R: [0, 0, 18, 16], S: [18, 0, 24, 16], M: [42, 0, 30, 20], W: [72, 0, 20, 20], P: [92, 0, 28, 16], A: [28, 24, 36, 18], K: [78, 24, 20, 18], T: [0, 50, 22, 18], O: [22, 50, 24, 18], C: [46, 50, 16, 18], D: [98, 50, 22, 18] };
  p = {}; for (const id of MAIN) { const [x, y, w, h] = demo[id]; p[id] = { x: 2 + x * 0.8, y: 3.2 + y * 0.8, w: w * 0.8, h: h * 0.8, r: 3, o: 1 }; }
  S.push(kidsAt(p)); S.push(kidsAt(JSON.parse(JSON.stringify(p))));
  // 4 relationship diagram
  const ctr = { R: [10, 26], S: [22, 13], M: [40, 10], W: [57, 8], P: [72, 16], A: [60, 33], T: [47, 47], K: [64, 53], D: [82, 50], O: [42, 30], C: [90, 30] };
  p = {}; for (const id of MAIN) { const d = Math.sqrt(BLOCKS.find(b => b[0] === id)[3]) * 0.46, [cx, cy] = ctr[id]; p[id] = { x: cx - d / 2, y: cy - d / 2, w: d, h: d, r: 50, o: 1 }; }
  S.push(kidsAt(p));
  // 5, 6 generated block layout
  const g = { R: [2, 0, 12], S: [14, 0, 14], M: [28, 0, 22], W: [50, 0, 14], P: [64, 0, 18], O: [82, 0, 16], D: [2, 17, 14], K: [16, 17, 14], T: [30, 17, 16], A: [46, 17, 26], C: [82, 17, 16] };
  p = {}; for (const id of MAIN) { const [x, y, w] = g[id]; p[id] = { x, y: 13 + y, w, h: 17, r: 2, o: 1 }; }
  S.push(kidsAt(p)); S.push(kidsAt(JSON.parse(JSON.stringify(p))));
  // 7 one level deeper
  p = JSON.parse(JSON.stringify(p)); for (const id of MAIN) p[id].o = 0;
  p.A = { x: 4, y: 3, w: 92, h: 58, r: 2, o: 1 };
  Object.assign(p, { k1: { x: 8, y: 12, w: 22, h: 21, r: 2, o: 1 }, l1: { x: 34, y: 12, w: 58, h: 19, r: 2, o: 1 }, l2: { x: 34, y: 35, w: 58, h: 19, r: 2, o: 1 },
    wip: { x: 8, y: 36, w: 22, h: 10, r: 2, o: 1 }, sup: { x: 8, y: 49, w: 22, h: 8, r: 2, o: 1 } });
  S.push(p);
  return S;
}

export function mountStory(host, { onStart, startLabel = 'Start the free SLP course', intro = '' } = {}) {
  if (!host) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SC = scenes();
  host.innerHTML = `<div class="story-grid">
    <div class="story-stage" data-s="0"><div class="st" aria-hidden="true">
      ${BLOCKS.map(([id, name, col, area]) => `<div class="sb ${KIDS.includes(id) ? 'kid' : ''}" data-id="${id}" style="background:${col}"><b data-n="${id}">${name}</b>${area ? `<small>${area} m²</small>` : ''}</div>`).join('')}
      <svg class="sl" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs><marker id="sArr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0L10,5L0,10z" fill="#0071E3"/></marker></defs>
        <g class="gflow">${FLOWS.map(([a, b, q]) => `<line data-a="${a}" data-b="${b}" stroke="#0071E3" stroke-width="${0.25 + q / 40 * 0.9}" marker-end="url(#sArr)"/>`).join('')}</g>
        <g class="grel">${RELS.map(([a, b, r]) => `<line data-a="${a}" data-b="${b}" stroke="${RC[r][0]}" stroke-width="${RC[r][1]}" ${r === 'X' ? 'stroke-dasharray="1.6 1.2"' : ''}/>`).join('')}</g>
        <g class="gkid">${KIDRELS.map(([a, b, r]) => `<line data-a="${a}" data-b="${b}" stroke="${RC[r][0]}" stroke-width="${RC[r][1]}"/>`).join('')}</g>
      </svg>
    </div><div class="sscore" aria-hidden="true"><small>Material handling</small><b>13,492</b><span data-v="unit">load·m per day</span><em>−39%</em></div></div>
    <div class="story-text">${intro ? `<article class="sch intro on" data-i="0">${intro}<div class="chips typepick" role="group" aria-label="Type of space">${Object.entries(SETS).map(([k, t]) => `<button class="chip ${k === 'factory' ? 'on sel' : ''}" data-set="${k}">${t.label}</button>`).join('')}</div></article>` : ''}${CHAPTERS.map(([eb, h, p], i) => `<article class="sch" data-i="${i}"><span class="eyebrow">${String(i + 1).padStart(2, '0')} · ${eb}</span><h3>${h}</h3><p>${p}</p></article>`).join('')}
      <article class="sch last" data-i="7"><h3>Your space is next.</h3><p>Ten guided steps, with lessons along the way. Free, in your browser.</p><button class="btn pri lg" data-start>${startLabel}</button></article></div></div>`;
  const st = host.querySelector('.st'), stage = host.querySelector('.story-stage'), els = {}, cur = {}, lines = [...host.querySelectorAll('svg.sl line')], num = host.querySelector('.sscore b');
  for (const e of host.querySelectorAll('.sb')) { const id = e.dataset.id; els[id] = e; cur[id] = { ...SC[0][id] }; }
  let scene = 0, shown = 13492;
  const setType = k => { const t = SETS[k] || SETS.factory; host.querySelectorAll('[data-n]').forEach(b => { const base = BLOCKS.find(x => x[0] === b.dataset.n)[1]; b.textContent = t.names[b.dataset.n] || base; }); host.querySelectorAll('[data-v]').forEach(e => e.textContent = t[e.dataset.v]); host.querySelectorAll('[data-set]').forEach(c => c.classList.toggle('on', c.dataset.set === k)); host.querySelectorAll('[data-set]').forEach(c => c.classList.toggle('sel', c.dataset.set === k)); };
  setType('factory'); host.querySelectorAll('[data-set]').forEach(c => c.onclick = () => setType(c.dataset.set));
  host.querySelectorAll('[data-start]').forEach(b => { if (onStart) b.onclick = onStart; });
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { scene = +e.target.dataset.i; stage.dataset.s = scene; host.querySelectorAll('.sch').forEach(c => c.classList.toggle('on', c === e.target)); } }, { rootMargin: '-45% 0px -45% 0px' });
  host.querySelectorAll('.sch').forEach(c => io.observe(c));
  new ResizeObserver(() => st.style.setProperty('--u', st.clientWidth / 100 + 'px')).observe(st);
  let last = 0;
  const frame = now => {
    if (!host.isConnected) { io.disconnect(); return; }
    const dt = last ? Math.min(1000, now - last) : 16; last = now;
    const k = reduce ? 1 : 1 - Math.exp(-dt / 160), kn = reduce ? 1 : 1 - Math.exp(-dt / 260); // frame-rate independent easing
    const T = SC[scene];
    for (const id in els) {
      const c = cur[id], t = T[id];
      for (const f of ['x', 'y', 'w', 'h', 'r', 'o']) c[f] += (t[f] - c[f]) * k;
      const s = els[id].style;
      s.left = c.x + '%'; s.top = c.y / H * 100 + '%'; s.width = c.w + '%'; s.height = c.h / H * 100 + '%';
      s.borderRadius = c.r >= 49 ? '50%' : `calc(var(--u) * ${c.r / 10 * 2})`; s.opacity = c.o; s.visibility = c.o < 0.02 ? 'hidden' : 'visible';
    }
    for (const ln of lines) {
      const a = cur[ln.dataset.a], z = cur[ln.dataset.b], ax = a.x + a.w / 2, ay = a.y + a.h / 2, zx = z.x + z.w / 2, zy = z.y + z.h / 2;
      // start and end at the block edges (not the centres) so lines never cover the labels
      const dx = zx - ax, dy = zy - ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const edge = (b, sx, sy) => Math.min(Math.abs(sx) > 1e-6 ? b.w / 2 / Math.abs(sx) : Infinity, Math.abs(sy) > 1e-6 ? b.h / 2 / Math.abs(sy) : Infinity);
      const ca = Math.min(edge(a, ux, uy), L * 0.45), cz = Math.min(edge(z, ux, uy) + 0.4, L * 0.45);
      ln.setAttribute('x1', ax + ux * ca); ln.setAttribute('y1', ay + uy * ca); ln.setAttribute('x2', zx - ux * cz); ln.setAttribute('y2', zy - uy * cz);
    }
    const target = scene >= 5 ? 8190 : 13492; shown += (target - shown) * kn;
    num.textContent = Math.round(shown).toLocaleString('en-US');
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
