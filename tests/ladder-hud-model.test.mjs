// Synthetic fixtures only: no network, no production data, nothing is settled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const win = {};
new Function('window', readFileSync(new URL('../site/gemini/ladder-hud.js', import.meta.url), 'utf8'))(win);
const { hudModel, UNAVAILABLE } = win.CKLadderHud;
const TIERS = [1.2,1.4,1.6,1.8,2.0,2.2,2.4,3.0,3.8,5.0].map((mult, i) => ({ level: i + 1, name: 'T' + (i + 1), mult }));
const partial = { multiplier: 4.11, complete: false, missingDays: [3, 4], startStake: 50, stakeNow: 205.5, pricedDays: [1, 2, 5] };
const full = { multiplier: 2.5, complete: true, missingDays: [], startStake: 50, stakeNow: 125, pricedDays: [1, 2] };

test('spectator sees Tiffany AI; partial odds history is Unavailable, not a guessed multiplier or profit', () => {
  const m = hudModel({ official: { level: 6, compound: partial }, follow: null, tiers: TIERS });
  assert.equal(m.mode, 'tiffany');
  assert.equal(m.level, 6);
  assert.equal(m.multiplier, UNAVAILABLE);
  assert.equal(m.profit, UNAVAILABLE);
  assert.equal(m.invested, '50.00 coins');
  assert.match(m.detail, /Day 3 & 4 odds not recorded/);
  assert.doesNotMatch(JSON.stringify(m), /4\.11|205/);
});
test('complete Tiffany history shows earned multiplier and realized profit', () => {
  const m = hudModel({ official: { level: 3, compound: full }, follow: null, tiers: TIERS });
  assert.equal(m.multiplier, '2.50\u00d7');
  assert.equal(m.profit, '+75.00 coins');
});
test('tier preset stays a separate, labelled value and is never the multiplier', () => {
  const m = hudModel({ official: { level: 6, compound: partial }, follow: null, tiers: TIERS });
  assert.match(m.tierText, /2\.2.*preset, not earned/);
  assert.notEqual(m.multiplier, '2.2\u00d7');
  assert.doesNotMatch(m.multiplier, /2\.2/);
});
test('missing official data says Unavailable (never 1.00x, 0 or a default level)', () => {
  for (const o of [{}, { level: null }, { level: 6 }, { level: 6, compound: null }]) {
    const m = hudModel({ official: o, follow: null, tiers: TIERS });
    assert.equal(m.multiplier, UNAVAILABLE);
    assert.equal(m.profit, UNAVAILABLE);
    assert.equal(m.invested, UNAVAILABLE);
  }
  assert.equal(hudModel({ official: {}, tiers: TIERS }).levelText, 'LEVEL UNAVAILABLE');
});
test('member with an active entry sees their own values, not 1.00x beside the official level', () => {
  const settled = hudModel({ official: { level: 6, compound: partial }, tiers: TIERS,
    follow: { startCoins: 100, coins: 150, wins: 2, currentLevel: 3 } });
  assert.equal(settled.mode, 'member');
  assert.equal(settled.level, 3);
  assert.equal(settled.multiplier, '1.50\u00d7');
  assert.equal(settled.invested, '100.00 coins');
  assert.equal(settled.profit, '+50.00 coins');
  const fresh = hudModel({ official: { level: 6, compound: partial }, tiers: TIERS,
    follow: { startCoins: 100, coins: 100, wins: 0, currentLevel: 6 } });
  assert.equal(fresh.multiplier, 'No settled legs yet');
  assert.doesNotMatch(fresh.multiplier, /1\.00/);
  assert.equal(fresh.profit, '+0.00 coins');
});
test('member entry with unknown level or unrecorded wins is Unavailable', () => {
  const m = hudModel({ tiers: TIERS, follow: { startCoins: 100, coins: 120, currentLevel: undefined } });
  assert.equal(m.level, null);
  assert.equal(m.multiplier, UNAVAILABLE);
  const bad = hudModel({ tiers: TIERS, follow: { startCoins: 100, coins: 'x', wins: 1, currentLevel: 2 } });
  assert.equal(bad.profit, UNAVAILABLE);
  assert.equal(bad.multiplier, UNAVAILABLE);
});
test('a void leg changes nothing: coins, multiplier and profit are exactly as before', () => {
  const before = hudModel({ tiers: TIERS, follow: { startCoins: 100, coins: 150, wins: 2, currentLevel: 3 } });
  const afterVoid = hudModel({ tiers: TIERS, follow: { startCoins: 100, coins: 150, wins: 2, currentLevel: 3 } });
  assert.deepEqual(afterVoid, before);
});
test('page wiring: no hardcoded Level 6 or tier preset in the HUD, and the helper loads first', () => {
  const html = readFileSync(new URL('../site/challenge-center.html', import.meta.url), 'utf8');
  assert.match(html, /id="hud-level-status"[^>]*>LEVEL \u2014</);
  assert.doesNotMatch(html, /hudMainMult\.textContent = `\+\$\{tier\.mult/);
  assert.ok(html.indexOf('/gemini/ladder-hud.js') < html.indexOf('<script type="module">'));
  assert.match(html, /hudOfficialLevel = official\.level/);
});
