import fs from 'fs';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
// xmldom lacks .children / localName on some nodes: add a children getter
const proto = Object.getPrototypeOf(new DOMParser().parseFromString('<a/>','application/xml').documentElement);
Object.defineProperty(proto, 'children', { get() { return Array.from(this.childNodes).filter(n => n.nodeType === 1); } });
const d0=new DOMParser().parseFromString('<a><b/></a>','application/xml'); for (const nl of [d0.getElementsByTagName('b'), d0.documentElement.childNodes]) { const p=Object.getPrototypeOf(nl); if(!p[Symbol.iterator]) p[Symbol.iterator]=function*(){for(let i=0;i<this.length;i++) yield this[i];}; }
globalThis.DOMParser = DOMParser; globalThis.window = { JSZip };
const { importXlsx } = await import('../js/xlsx-import.js');
const buf = fs.readFileSync(process.argv[2]);
const res = await importXlsx(buf);
for (const s of res) console.log(s.sheet, 'boxes', s.spaces.length, 'named', s.spaces.filter(x=>x.name).length, 'arrows', s.lines.length, 'labels', s.labels.length, 'size', s.bounds.slice(2).map(Math.round).join('x'));
fs.writeFileSync(process.argv[3], JSON.stringify(res));
