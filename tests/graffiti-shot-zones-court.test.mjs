import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('3D Graffiti Shot Zones court assets exist and Prop Breakdown wires dynamic verified 1-30 rank glyphs without mock stats', () => {
  for (const rel of [
    'site/court-kings/court-art/Shot-Zones-Header.webp',
    'site/court-kings/court-art/Graffiti-Half-Court-Base.webp',
    'site/court-kings/court-art/Graffiti-Numerals-Sprite.webp',
  ]) {
    const abs = join(ROOT, rel);
    assert.ok(existsSync(abs), `${rel} must exist`);
    assert.ok(statSync(abs).size > 20_000, `${rel} must be a non-empty WebP asset`);
  }

  const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');
  const boardCss = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');

  assert.ok(boardJs.includes('/court-kings/court-art/Shot-Zones-Header.webp'));
  assert.ok(boardJs.includes('/court-kings/court-art/Graffiti-Half-Court-Base.webp'));
  assert.ok(boardJs.includes('/court-kings/court-art/Graffiti-Numerals-Sprite.webp'));
  assert.ok(boardJs.includes('function renderGraffitiRankGlyphs('));
  assert.ok(boardJs.includes('if (rank < 1 || rank > 30) return \'\';'));
  assert.ok(!boardJs.includes('Josh Giddey'), 'must never embed hardcoded mock player stats');
  assert.ok(boardCss.includes('.cks-graffiti-shotzones'));
  assert.ok(boardCss.includes('.cks-graffiti-readout'));
});
