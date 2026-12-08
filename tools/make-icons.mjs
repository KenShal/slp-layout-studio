// Draws the app icon as PNGs (home-screen icons for iPad/iPhone/Android): node tools/make-icons.mjs
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { fileURLToPath } from 'url';
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(size, pix) { // pix(x, y) -> [r,g,b]
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; for (let x = 0; x < size; x++) { const [r, g, b] = pix(x, y); const i = y * (size * 3 + 1) + 1 + x * 3; raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; } }
  const hdr = Buffer.alloc(13); hdr.writeUInt32BE(size, 0); hdr.writeUInt32BE(size, 4); hdr[8] = 8; hdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const BG = hex('#1D1D1F');
// the favicon's three blocks on a 32-unit grid: [x, y, w, h, colour, opacity]
const BLOCKS = [[7, 7, 8, 8, '#FFFFFF', 1], [17, 7, 8, 18, '#0A84FF', 1], [7, 17, 8, 8, '#FFFFFF', 0.6]];
const inRound = (px, py, x, y, w, h, r) => { if (px < x || py < y || px > x + w || py > y + h) return false; const cx = Math.min(Math.max(px, x + r), x + w - r), cy = Math.min(Math.max(py, y + r), y + h - r); return (px - cx) ** 2 + (py - cy) ** 2 <= r * r; };
function icon(size, scale) { // scale < 1 leaves the safe margin Android needs for maskable icons
  const u = size / 32, SS = 4, off = 16 - 16 * scale;
  return png(size, (x, y) => {
    let acc = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const gx = ((x + (sx + 0.5) / SS) / u - off) / scale, gy = ((y + (sy + 0.5) / SS) / u - off) / scale;
      let c = BG;
      for (const [bx, by, bw, bh, col, op] of BLOCKS) if (inRound(gx, gy, bx, by, bw, bh, 1.5)) { const k = hex(col); c = c.map((v, i) => v * (1 - op) + k[i] * op); }
      acc = acc.map((v, i) => v + c[i]);
    }
    return acc.map(v => Math.round(v / (SS * SS)));
  });
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), icon(180, 1.1));
fs.writeFileSync(path.join(out, 'icon-192.png'), icon(192, 1.1));
fs.writeFileSync(path.join(out, 'icon-512.png'), icon(512, 1.1));
fs.writeFileSync(path.join(out, 'icon-maskable-512.png'), icon(512, 0.8));
console.log('icons written to', out);
