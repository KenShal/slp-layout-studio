// Builds data/demo-factory.json — a fictional pump assembly plant used to teach SLP.
// It is deliberately not optimal (testing sits far from packing, paint far from final assembly) so learners can improve it.
import { writeFileSync } from 'node:fs';
const D = [ // name, x, y, w, h, category, fill
  ['Receiving', 0, 0, 18, 16, 'Logistics', '#FFF4C2'],
  ['Raw material store', 18, 0, 24, 16, 'Storage', '#FDE3C3'],
  ['Machining', 42, 0, 30, 20, 'Production', '#D6E4FF'],
  ['Welding', 72, 0, 20, 20, 'Production', '#D6E4FF'],
  ['Paint shop', 92, 0, 28, 16, 'Production', '#D6E4FF'],
  ['Sub-assembly', 0, 24, 28, 18, 'Assembly', '#E5DEFF'],
  ['Final assembly', 28, 24, 36, 18, 'Assembly', '#E5DEFF'],
  ['Quality lab', 64, 24, 14, 12, 'Quality', '#D8F3DC'],
  ['Packing', 78, 24, 20, 18, 'Logistics', '#FFF4C2'],
  ['Finished goods store', 98, 20, 22, 26, 'Storage', '#FDE3C3'],
  ['Testing', 0, 50, 22, 18, 'Testing', '#E8E8ED'],
  ['Office', 22, 50, 24, 18, 'Office', '#D3F2EE'],
  ['Canteen', 46, 50, 16, 18, 'Amenities', '#F1DDF5'],
  ['Compressor room', 62, 50, 10, 10, 'Utilities', '#FFD9D2'],
  ['Dispatch', 98, 50, 22, 18, 'Logistics', '#FFF4C2'],
];
let n = 0; const id = () => 'd' + (++n).toString(36).padStart(3, '0');
const spaces = D.map(([name, x, y, w, h, cat, fill]) => ({ id: id(), name, x, y, w, h, fill, cat, slp: true, locked: false, note: '' }));
spaces.push({ id: id(), name: 'Main aisle', x: 0, y: 44, w: 98, h: 4, fill: '#F7F3C6', cat: 'Aisle', slp: false, locked: false, note: '4 m forklift aisle' });
const S = Object.fromEntries(spaces.map(s => [s.name, s]));
const c = s => [s.x + s.w / 2, s.y + s.h / 2];
const flow = [['Receiving', 'Raw material store'], ['Raw material store', 'Machining'], ['Machining', 'Welding'], ['Welding', 'Paint shop'],
  ['Machining', 'Sub-assembly'], ['Sub-assembly', 'Final assembly'], ['Paint shop', 'Final assembly'], ['Final assembly', 'Testing'],
  ['Testing', 'Packing'], ['Packing', 'Finished goods store'], ['Finished goods store', 'Dispatch']];
const lines = flow.map(([a, b]) => { const [x1, y1] = c(S[a]), [x2, y2] = c(S[b]); return { id: id(), x1, y1, x2, y2, color: '#0071E3', width: 1.2, arrowEnd: true, arrowStart: false }; });
const rel = {}; let R2;
const R = (a, b, r, reason) => { const k = [S[a].id, S[b].id].sort().join('|'); rel[k] = { r, reason }; };
R('Receiving', 'Raw material store', 'A', 'Every delivery goes straight into the store');
R('Raw material store', 'Machining', 'A', 'Heavy bar stock, many trips per shift');
R('Machining', 'Welding', 'E', 'Machined parts are welded next');
R('Welding', 'Paint shop', 'E', 'Welded frames go to paint');
R('Sub-assembly', 'Final assembly', 'A', 'Continuous flow of sub-assemblies');
R('Paint shop', 'Final assembly', 'E', 'Painted frames feed final assembly');
R('Final assembly', 'Testing', 'A', 'Every pump is tested');
R('Testing', 'Packing', 'A', 'Tested pumps are packed immediately');
R('Packing', 'Finished goods store', 'E', 'Packed pumps go to stock');
R('Finished goods store', 'Dispatch', 'A', 'Orders are picked from stock');
R('Quality lab', 'Testing', 'I', 'Inspectors check test results');
R('Office', 'Final assembly', 'O', 'Supervisors walk the line');
R('Canteen', 'Paint shop', 'X', 'Fumes and food must be kept apart');
R('Compressor room', 'Office', 'X', 'Noise');
R('Compressor room', 'Paint shop', 'I', 'Compressed air for spray guns');
const labels = [{ id: id(), x: 2, y: 69, w: 60, h: 1.4, text: 'Demo — fictional pump assembly plant. Rate pairs in Relationships, then move boxes to lower the flow score.', fs: 1, dim: false }];
// ---- the guided study for this plant (shown in the Guide) ----
const acts = spaces.filter(s => s.slp).map(s => ({ id: s.id, name: s.name, cat: s.cat, area: s.w * s.h, parent: '', note: '' }));
const A = n => S[n].id;
const FA = A('Final assembly');
const inner = [['Kitting area', 100, 'Logistics'], ['Assembly line 1', 180, 'Assembly'], ['Assembly line 2', 180, 'Assembly'], ['Work-in-progress rack', 50, 'Storage'], ['Supervisor desk', 20, 'Office']]
  .map(([name, area, cat]) => ({ id: id(), name, cat, area, parent: FA, note: '' }));
acts.find(a => a.id === FA).note = 'Two parallel assembly lines fed from one kitting area.';
const I = n => inner.find(a => a.name === n).id;
const route = (name, qty, seq, scope = '') => ({ id: id(), name, qty, seq, scope });
const std = ['Receiving', 'Raw material store', 'Machining', 'Sub-assembly', 'Final assembly', 'Testing', 'Packing', 'Finished goods store', 'Dispatch'].map(A);
const framed = ['Receiving', 'Raw material store', 'Machining', 'Welding', 'Paint shop', 'Final assembly', 'Testing', 'Packing', 'Finished goods store', 'Dispatch'].map(A);
const spares = ['Receiving', 'Raw material store', 'Machining', 'Packing', 'Finished goods store', 'Dispatch'].map(A);
const study = { sid: 'demostudy', kind: 'base',
  pqrst: { product: 'Centrifugal pumps in three families: standard pumps, framed pumps (welded and painted base frame) and spare parts.',
    quantity: 'About 40 pumps a day: 24 standard, 10 framed, plus 6 pallets of spare parts.',
    routing: 'All parts are machined. Standard pumps go through sub-assembly; framed pumps through welding and paint. Every pump is assembled, tested and packed.',
    support: 'Quality lab, office, canteen, compressor room, main forklift aisle.',
    timing: 'Two 8-hour shifts, five days a week. Volume expected to grow 30% in three years.' },
  acts: [...acts, ...inner],
  routes: [route('Standard pumps', 24, std), route('Framed pumps', 10, framed), route('Spare parts', 6, spares),
    route('Line 1 pumps', 12, [I('Work-in-progress rack'), I('Kitting area'), I('Assembly line 1')], FA), route('Line 2 pumps', 12, [I('Work-in-progress rack'), I('Kitting area'), I('Assembly line 2')], FA)],
  allowance: 15, factors: [], fr: {}, chosen: '', checks: {}, reported: false };
R2 = (a, b, r, reason) => { rel[[a, b].sort().join('|')] = { r, reason }; };
R2(I('Kitting area'), I('Assembly line 1'), 'A', 'Kits feed the line'); R2(I('Kitting area'), I('Assembly line 2'), 'A', 'Kits feed the line');
R2(I('Supervisor desk'), I('Assembly line 1'), 'I', 'Supervision'); R2(I('Supervisor desk'), I('Assembly line 2'), 'I', 'Supervision');
const project = { version: 2, active: 0, colorMode: 'category', categories: undefined,
  layouts: [{ id: 'demo1', name: 'Demo plant', w: 120, h: 72, snap: 1, spaces, lines, labels, rel, study }] };
writeFileSync(new URL('../data/demo-factory.json', import.meta.url), JSON.stringify(project));
console.log('demo:', spaces.length, 'boxes,', lines.length, 'arrows,', Object.keys(rel).length, 'ratings');
