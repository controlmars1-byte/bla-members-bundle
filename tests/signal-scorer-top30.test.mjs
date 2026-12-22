import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { signalScorerTop, evaluateTopGroupQualification } from '../site/court-kings/top-group.mjs';

const mk = (id, rawScore, over = {}) => ({
  id: String(id), market: 'pts', player: 'P' + id, rawScore, score: rawScore, dvpRank: 5, l5HitPct: 80,
  breakdown: { defenseAvailable: true, defensePts: 1, zonesAvailable: true, zonePts: 1 }, ...over,
});
const nonElite = (id, score) => mk(id, score, { l5HitPct: 10 });

import { topPerGameScorerIds } from '../site/court-kings/player-stats.mjs';

const withId = (r, id) => ({ ...r, nbaStats: { nbaPlayerId: id } });

test('topPerGameScorerIds ranks by PTS per game, 30 max, min games guard', () => {
  const players = [];
  for (let i = 1; i <= 40; i++) players.push({ id: i, GP: 20, PTS: 20 * (50 - i) });
  players.push({ id: 99, GP: 2, PTS: 100 }); // 50 ppg but too few games
  players.push({ id: 100, GP: 40, PTS: 40 * 49.5 }); // high ppg, lower total than id 1? still ranks by ppg
  const ids = topPerGameScorerIds(players, 30);
  assert.equal(ids.size, 30);
  assert.ok(!ids.has(99));
  assert.ok(ids.has(100) && ids.has(1) && !ids.has(31));
});

test('Elite Props only, from top scorers, ranked by existing score high to low', () => {
  const rows = [];
  for (let i = 0; i < 12; i++) rows.push(withId(mk('e' + i, 60 + ((i * 7) % 40)), i < 8 ? i : 500 + i));
  rows.push(withId(nonElite('n1', 99), 1)); // top scorer but not Elite
  const out = signalScorerTop(rows, { scorerIds: new Set([0, 1, 2, 3, 4, 5, 6, 7]) });
  assert.equal(out.length, 8);
  for (const r of out) assert.ok(evaluateTopGroupQualification(r).qualifies, 'Elite only');
  assert.ok(!out.some(r => r.id === 'n1'));
  for (let i = 1; i < out.length; i++) assert.ok(out[i - 1].rawScore >= out[i].rawScore, 'descending');
  assert.deepEqual(signalScorerTop(rows, { scorerIds: new Set() }), []);
});

test('board wiring: fourth mutually exclusive signal filter, chip, count, reset', () => {
  const b = fs.readFileSync('site/court-kings/board.js', 'utf8');
  assert.match(b, /signalKeys = \['queenSignal', 'reboundSignal', 'blockSignal', 'stealSignal', 'scorerTop30'\]/);
  assert.match(b, /data-filter="scorerTop30"/);
  assert.match(b, /Signal Scorer – Top 30/);
  assert.ok(b.indexOf('data-filter="stealSignal"') < b.indexOf('data-filter="scorerTop30"'), 'sits under Steal Signal');
  assert.match(b, /kind: 'flag:scorerTop30'/);
  assert.match(b, /state\.stealSignal, state\.scorerTop30, state\.aligned/);
  assert.equal((b.match(/stealSignal: false, scorerTop30: false/g) || []).length, 3, 'init, quick-start, reset-filters');
});
