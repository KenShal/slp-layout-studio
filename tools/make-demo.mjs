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
const rel = {};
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
const project = { version: 2, active: 0, colorMode: 'category', categories: undefined,
  layouts: [{ id: 'demo1', name: 'Current layout', w: 120, h: 72, snap: 1, spaces, lines, labels, rel }] };
writeFileSync(new URL('../data/demo-factory.json', import.meta.url), JSON.stringify(project));
console.log('demo:', spaces.length, 'boxes,', lines.length, 'arrows,', Object.keys(rel).length, 'ratings');
