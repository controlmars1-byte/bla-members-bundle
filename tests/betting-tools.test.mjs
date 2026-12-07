// Betting tools maths. Reads the odds helpers from the built bundle and checks the
// worked examples from the 8 Dec brief. Run: node --test tests/betting-tools.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'assets');
const file = readdirSync(assets).find((f) => /^index-.*\.js$/.test(f));
const src = readFileSync(join(assets, file), 'utf8');
const grab = (name) => {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} is in the bundle`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error(`could not read ${name}`);
};
const { blaDec, blaAm, blaPct, blaNum } = new Function(
  [grab('blaDec'), grab('blaAm'), grab('blaPct'), grab('blaNum'), 'return { blaDec, blaAm, blaPct, blaNum };'].join('\n'),
)();
const near = (a, b, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('odds parsing: American, decimal, unicode minus, junk', () => {
  near(blaDec('+400'), 5);
  near(blaDec('-450'), 1 + 100 / 450, 1e-9);
  near(blaDec('−110'), 1 + 100 / 110, 1e-9);
  near(blaDec('1.91'), 1.91, 1e-9);
  assert.equal(blaDec('abc'), null);
  assert.equal(blaDec(''), null);
  assert.equal(blaDec('-50'), null);
  assert.equal(blaAm(2), '+100');
  assert.equal(blaAm(1 + 100 / 110), '-110');
  assert.equal(blaNum('$1,000'), 1000);
});

test('bonus bet: $100 at +400 hedged at -450 keeps about 73%', () => {
  const B = 100, d1 = blaDec('+400'), d2 = blaDec('-450');
  const win = B * (d1 - 1), hedge = win / d2, cash = win - hedge;
  near(hedge, 327.27);
  near(cash, 72.73);
  near(cash / B, 0.7273, 0.0001);
  near(hedge * (d2 - 1), cash); // same cash whichever side wins
});

test('de-vig: -110 / -110 is 52.4% implied, 50% true, 4.8% margin', () => {
  const i = 1 / blaDec('-110');
  assert.equal(blaPct(i), '52.4%');
  assert.equal(blaPct(i / (i + i)), '50.0%');
  assert.equal(blaPct(i + i - 1), '4.8%');
});

test('Kelly: 3% edge at -110 is 3.3% full, about 0.8% at quarter Kelly', () => {
  const full = 0.03 / (blaDec('-110') - 1);
  assert.equal(blaPct(full, 2), '3.30%');
  assert.equal(blaPct(full / 4, 2), '0.82%');
});

test('middle: over 12.5 / under 13.5 at -110, $100 a side', () => {
  const d = blaDec('-110'), k = 100;
  near(k * (d - 1) * 2, 181.82);
  near(k * (d - 1) - k, -9.09);
});

test('boost: +967 with a 55% profit boost is +1499', () => {
  assert.equal(Math.round(967 * 1.55), 1499);
});
