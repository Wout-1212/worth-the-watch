// Draw the extension icon as PNGs, without any image library:
//
//   node scripts/make-icons.mjs   → public/icon/{16,32,48,128}.png
//
// A dark rounded square with a yellow star. Deliberately NOT IMDb's yellow
// logo: IMDb's trademark terms forbid anything that suggests the product is
// theirs. A placeholder until there is a real design.
//
// How: every pixel is sampled 4×4 times (anti-aliasing), then the rows go
// through zlib into a PNG file (signature + IHDR + IDAT + IEND chunks).

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const BG = [24, 24, 27]; // #18181b
const STAR = [245, 197, 24]; // #f5c518
const SIZES = [16, 32, 48, 128];
const SAMPLES = 4;

/** Inside a rounded square of side 1 (corner radius r), coordinates 0..1. */
function inRoundedSquare(x, y, r = 0.22) {
  const cx = Math.min(Math.max(x, r), 1 - r);
  const cy = Math.min(Math.max(y, r), 1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

/** Five-pointed star around (0.5, 0.53). */
const STAR_POINTS = (() => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 0.36 : 0.15;
    pts.push([0.5 + radius * Math.cos(angle), 0.53 + radius * Math.sin(angle)]);
  }
  return pts;
})();

/** Point in polygon (ray casting). */
function inStar(x, y) {
  let inside = false;
  for (let i = 0, j = STAR_POINTS.length - 1; i < STAR_POINTS.length; j = i++) {
    const [xi, yi] = STAR_POINTS[i];
    const [xj, yj] = STAR_POINTS[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function render(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1)); // RGBA rows, each with a filter byte (0)
  for (let py = 0; py < size; py++) {
    const row = py * (size * 4 + 1);
    for (let px = 0; px < size; px++) {
      let bg = 0;
      let star = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const x = (px + (sx + 0.5) / SAMPLES) / size;
          const y = (py + (sy + 0.5) / SAMPLES) / size;
          if (!inRoundedSquare(x, y)) continue;
          if (inStar(x, y)) star++;
          else bg++;
        }
      }
      const n = SAMPLES * SAMPLES;
      const alpha = (bg + star) / n;
      const mix = bg + star ? star / (bg + star) : 0;
      const o = row + 1 + px * 4;
      for (let c = 0; c < 3; c++) raw[o + c] = Math.round(BG[c] * (1 - mix) + STAR[c] * mix);
      raw[o + 3] = Math.round(alpha * 255);
    }
  }
  return raw;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(render(size))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icon', { recursive: true });
for (const size of SIZES) writeFileSync(`public/icon/${size}.png`, png(size));
console.log(`Wrote public/icon/{${SIZES.join(',')}}.png`);
