// Profile basketball spins: what unlocks them, how much they pay, and that nothing sent to a member explains the prize.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { earnSpins, spinView, claimSpin, swipeForce, spinShare, SPIN_SINCE, SPIN_MAX } from '../game-tokens.mjs';
const DAY = 864e5, T0 = SPIN_SINCE + DAY, iso = (n) => new Date(T0 + n * 6e4).toISOString();
const bets = (marks, from = 0) => [...marks].map((m, i) => ({ id: 'b' + (from + i), hit: m === 'H', at: iso(from + i) }));
const used = (s) => ({ ...s, spin: { ...s.spin, lastDailyDay: Math.floor(T0 / DAY) } });

test('ten hits in a row unlock one small spin, once, and a miss starts the count again', () => {
  assert.equal(earnSpins(null, { bets: bets('HHHHHHHHH') }).spin.ten, 0);
  let s = earnSpins(null, { bets: bets('HHHHHHHHHH') });
  assert.equal(s.spin.ten, 1);
  s = earnSpins(s, { bets: bets('HHHHHHHHHH') });
  assert.equal(s.spin.ten, 1, 'opening the card again gives nothing more');
  assert.equal(earnSpins(s, { bets: bets('H'.repeat(19)) }).spin.ten, 1);
  assert.equal(earnSpins(s, { bets: bets('H'.repeat(20)) }).spin.ten, 2);
  assert.equal(earnSpins(null, { bets: bets('HHHHHMHHHHHHHHH') }).spin.ten, 0);
  assert.equal(earnSpins(s, { bets: bets('HHHHHHHHHH').slice(10) }).spin.ten, 1, 'old bets dropping off the list give nothing more');
});
test('a level passed gives a level spin; finishing Level 10 gives the big ball', () => {
  const f = (wins, extra) => ({ key: 'k', joinedAt: iso(0), joined: 8, wins, ...extra });
  let s = earnSpins(null, { follows: [f(0)] });
  assert.deepEqual([s.spin.level, s.spin.big], [0, 0]);
  s = earnSpins(s, { follows: [f(2)] }); assert.deepEqual([s.spin.level, s.spin.big], [2, 0]);
  s = earnSpins(s, { follows: [f(3)] }); assert.deepEqual([s.spin.level, s.spin.big], [2, 1]);
  s = earnSpins(s, { follows: [f(3)] }); assert.deepEqual([s.spin.level, s.spin.big], [2, 1]);
  assert.equal(earnSpins(null, { follows: [f(2, { base: 2 })] }).spin.level, 0, 'levels carried in by a swap are not paid twice');
  const log = [{ postedAt: iso(1), tipUTC: iso(2), level: 9, status: 'HIT' }, { postedAt: iso(3), tipUTC: iso(4), level: 10, status: 'HIT' }];
  const own = earnSpins(earnSpins(null, { log }), { log });
  assert.deepEqual([own.spin.level, own.spin.big], [1, 1]);
});
test('unused spins from the first version come across, ten at most', () => {
  const s = earnSpins({ tokens: 40, spin: { lastDailyDay: 3, peakHits: 5, hitSpinsUsed: 2, peakLevelUps: 1, levelSpinsUsed: 0, streakBigGranted: 1 } }, {});
  assert.deepEqual([s.tokens, s.spin.level, s.spin.big, s.spin.ten], [40, 5, 0, 0]);
  assert.equal(earnSpins({ spin: { peakHits: 400 } }, {}).spin.level, 10);
});
test('prizes stay inside the owner\'s limits and a harder swipe pays more', async () => {
  const hard = swipeForce({ d: 300, path: 300, ms: 60 }), slow = swipeForce({ d: 30, path: 30, ms: 160 }), usual = swipeForce();
  assert.ok(slow < usual && usual < hard && hard >= 0.8);
  const avg = (f) => { let n = 0; for (let i = 0; i < 4000; i++) n += spinShare(f, Math.random, false); return n / 4000; };
  const [a, b, c] = [avg(slow), avg(usual), avg(hard)];
  assert.ok(a > 0.28 && a < 0.45 && b > 0.48 && b < 0.58 && c > 0.78 && c < 0.82, [a, b, c].join());
  for (let i = 0; i < 500; i++) { const x = spinShare(1, Math.random, true); assert.ok(x >= 0.9 && x <= 1); }
  const s = used({ ...earnSpins(null, {}), tokens: 5 }); s.spin.big = 1; s.spin.ten = 1; s.spin.level = 1;
  const big = await claimSpin(s, 'big', 1, T0, () => 0.01, async () => true);
  assert.ok(big.won >= 9000 && big.won <= SPIN_MAX.big); assert.equal(big.state.tokens, 5 + big.won);
  assert.equal((await claimSpin(big.state, 'big', 1, T0)).ok, false);
  const capped = await claimSpin(s, 'big', 1, T0, () => 0.01, async () => false);
  assert.ok(capped.won <= 8200, 'no top spin once the week\'s are gone');
  const ten = await claimSpin(s, 'small', 1, T0, () => 0.5); assert.ok(ten.won > 700 && ten.won <= 1000);
  const level = await claimSpin(ten.state, 'small', 1, T0, () => 0.5); assert.ok(level.won > 70 && level.won <= 100);
  assert.equal((await claimSpin(level.state, 'small', 1, T0)).ok, false);
});
test('bad swipes never break a spin', () => {
  for (const f of [{}, { d: 1e9, ms: 1 }, { d: '9', ms: NaN }, { d: 50, path: 5000, ms: 50 }, []]) { const p = swipeForce(f, 'x'); assert.ok(p >= 0 && p <= 1); }
});
test('members are not told how the prize is worked out', () => {
  const page = readFileSync(new URL('../site/gemini/member-card.js', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /harder|\bodds\b|lucky|\b(30|50|70|80|90)%/i);
  assert.deepEqual(Object.keys(spinView(earnSpins(null, {}), T0)), ['tokens', 'small', 'big']);
  assert.deepEqual(Object.keys(spinView(null, T0).small), ['ready', 'max']);
});
