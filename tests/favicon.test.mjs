import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
const at = p => new URL('../' + p, import.meta.url);
const sha = p => createHash('sha256').update(readFileSync(at(p))).digest('hex').slice(0, 16);

// Reads the transparency of a PNG written with 8-bit colour plus alpha.
function alpha(png) {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  assert.deepEqual([png[24], png[25]], [8, 6], 'a real transparent PNG');
  const parts = [];
  for (let i = 8; i < png.length;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(png.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const raw = inflateSync(Buffer.concat(parts)), s = w * 4, out = Buffer.alloc(s * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < s; x++) {
    const a = x > 3 ? out[y * s + x - 4] : 0, b = y ? out[(y - 1) * s + x] : 0, c = x > 3 && y ? out[(y - 1) * s + x - 4] : 0, f = raw[y * (s + 1)];
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    out[y * s + x] = raw[y * (s + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
  }
  return { w, h, a: (x, y) => out[(y * w + x) * 4 + 3] };
}

test('tab icon: transparent at 16, 32 and 48, solid artwork in the middle', () => {
  for (const k of [16, 32, 48]) {
    const i = alpha(readFileSync(at(`site/icons/favicon-${k}.png`)));
    assert.deepEqual([i.w, i.h], [k, k]);
    for (const [x, y] of [[0, 0], [k - 1, 0], [0, k - 1], [k - 1, k - 1]]) assert.equal(i.a(x, y), 0, 'no white box');
    assert.equal(i.a(k / 2, Math.round(k * 0.65)), 255);
  }
  const ico = readFileSync(at('site/favicon.ico'));
  assert.deepEqual([ico.readUInt16LE(2), ico.readUInt16LE(4), ico[6], ico[22], ico[38]], [1, 3, 16, 32, 48]);
});

test('every page that names a tab icon uses the new versioned set', () => {
  const pages = readdirSync(at('site/')).filter(f => f.endsWith('.html')).filter(f => /rel="icon"/.test(readFileSync(at('site/' + f), 'utf8')));
  assert.ok(pages.length >= 18);
  for (const f of pages) assert.deepEqual([...readFileSync(at('site/' + f), 'utf8').matchAll(/rel="icon"[^>]*href="([^"]+)"/g)].map(m => m[1]), [16, 32, 48].map(k => `/icons/favicon-${k}.png?v=crown-ball-1`), f);
});

test('installed-app icons are unchanged', () => {
  assert.deepEqual(['icon-192', 'icon-512', 'icon-512-maskable', 'apple-touch-icon'].map(n => sha(`site/icons/${n}.png`)), ['3ff800cd6ef9d474','c878866eb34ea791','aab955fc56d27c51','0e8791ac0ea88083']);
});
