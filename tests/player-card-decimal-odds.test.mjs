import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');

const fnMatch = boardJs.match(/function formatCardDecimalOdds\(row\) \{[\s\S]*?\n  \}/);
assert.ok(fnMatch, 'formatCardDecimalOdds helper must exist in board.js');
const formatCardDecimalOdds = new Function('return ' + fnMatch[0])();

test('formatCardDecimalOdds renders genuine stored decimal odds as $ with two decimals', () => {
  assert.equal(formatCardDecimalOdds({ decimalOdds: 1.91, americanOdds: '-110' }), '$1.91');
  assert.equal(formatCardDecimalOdds({ decimalOdds: 2, americanOdds: '+100' }), '$2.00');
  assert.equal(formatCardDecimalOdds({ decimalOdds: 1.856 }), '$1.86');
  assert.equal(formatCardDecimalOdds({ decimalOdds: 3.5 }), '$3.50');
});

test('formatCardDecimalOdds leaves missing or invalid odds unavailable', () => {
  assert.equal(formatCardDecimalOdds(null), '');
  assert.equal(formatCardDecimalOdds({}), '');
  assert.equal(formatCardDecimalOdds({ americanOdds: '-110' }), '');
  assert.equal(formatCardDecimalOdds({ decimalOdds: null }), '');
  assert.equal(formatCardDecimalOdds({ decimalOdds: NaN }), '');
  assert.equal(formatCardDecimalOdds({ decimalOdds: 0 }), '');
  assert.equal(formatCardDecimalOdds({ decimalOdds: -1.5 }), '');
  assert.equal(formatCardDecimalOdds({ decimalOdds: 1 }), '');
  assert.equal(formatCardDecimalOdds({ decimalOdds: '1.91' }), '');
});

test('player-card rows use formatCardDecimalOdds while preserving Prop Breakdown display', () => {
  assert.match(boardJs, /const priceLabel = formatCardDecimalOdds\(r\);/);
  assert.match(boardJs, /const priceLabel = formatCardDecimalOdds\(r\) \|\| 'No price';/);
  assert.match(boardJs, /const oddsText = selected\.americanOdds/);
  assert.match(boardJs, /const altOddsText = altObj/);
  assert.match(boardJs, /decimalOdds: row\.decimalOdds,/);
  assert.match(boardJs, /americanOdds: row\.americanOdds,/);
});
