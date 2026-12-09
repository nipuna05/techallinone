// Generates icons/icon-192.png and icon-512.png (indigo rounded square with a white "T"), no dependencies.
import { deflateSync } from 'node:zlib'; import { writeFileSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../site/icons');
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(S) {
  const raw = Buffer.alloc(S * (S * 4 + 1)), R = S * 96 / 512, inRR = (x, y) => { const cx = Math.min(Math.max(x, R), S - R), cy = Math.min(Math.max(y, R), S - R); return (x - cx) ** 2 + (y - cy) ** 2 <= R * R; };
  const u = S / 512, T = (x, y) => (x >= 136 * u && x <= 376 * u && y >= 150 * u && y <= 206 * u) || (x >= 228 * u && x <= 284 * u && y >= 150 * u && y <= 382 * u);
  for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; for (let x = 0; x < S; x++) { const o = y * (S * 4 + 1) + 1 + x * 4, inside = inRR(x + .5, y + .5), t = T(x, y);
    const [r, g, b] = t ? [255, 255, 255] : [79, 70, 229]; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = inside ? 255 : 0; } }
  const h = Buffer.alloc(13); h.writeUInt32BE(S, 0); h.writeUInt32BE(S, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const s of [192, 512]) writeFileSync(path.join(dir, `icon-${s}.png`), png(s));
console.log('icons written');
