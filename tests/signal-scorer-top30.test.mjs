import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { signalScorerTop, evaluateTopGroupQualification, SIGNAL_SCORER_LIMIT } from '../site/court-kings/top-group.mjs';

const mk = (id, rawScore, over = {}) => ({
  id: String(id), market: 'pts', player: 'P' + id, rawScore, score: rawScore, dvpRank: 5, l5HitPct: 80,
  breakdown: { defenseAvailable: true, defensePts: 1, zonesAvailable: true, zonePts: 1 }, ...over,
});
const nonElite = (id, score) => mk(id, score, { l5HitPct: 10 });

test('only Elite Props qualify, ranked by existing score, high to low, max 30', () => {
  const rows = [];
  for (let i = 0; i < 45; i++) rows.push(mk('e' + String(i).padStart(2, '0'), 60 + ((i * 7) % 40)));
  for (let i = 0; i < 5; i++) rows.push(nonElite('n' + i, 99));
  const out = signalScorerTop(rows);
  assert.equal(SIGNAL_SCORER_LIMIT, 30);
  assert.equal(out.length, 30);
  for (const r of out) assert.ok(evaluateTopGroupQualification(r).qualifies, 'Elite only');
  assert.ok(!out.some(r => r.id.startsWith('n')), 'no non-Elite filler');
  for (let i = 1; i < out.length; i++) assert.ok(out[i - 1].rawScore >= out[i].rawScore, 'descending');
  const eliteScores = rows.filter(r => r.id.startsWith('e')).map(r => r.rawScore).sort((a, b) => b - a);
  assert.deepEqual(out.map(r => r.rawScore), eliteScores.slice(0, 30));
});

test('fewer than 30 Elite Props shows only those available', () => {
  const rows = [mk('a', 70), mk('b', 90), nonElite('c', 95), mk('d', 80)];
  assert.deepEqual(signalScorerTop(rows).map(r => r.id), ['b', 'd', 'a']);
  assert.deepEqual(signalScorerTop([nonElite('x', 99)]), []);
});

test('board wiring: fourth mutually exclusive signal filter, chip, count, reset', () => {
  const b = fs.readFileSync('site/court-kings/board.js', 'utf8');
  assert.match(b, /signalKeys = \['reboundSignal', 'blockSignal', 'stealSignal', 'scorerTop30'\]/);
  assert.match(b, /data-filter="scorerTop30"/);
  assert.match(b, /🏀 Signal Scorer – Top 30/);
  assert.ok(b.indexOf('data-filter="stealSignal"') < b.indexOf('data-filter="scorerTop30"'), 'sits under Steal Signal');
  assert.match(b, /kind: 'flag:scorerTop30'/);
  assert.match(b, /state\.stealSignal, state\.scorerTop30, state\.aligned/);
  assert.equal((b.match(/stealSignal: false, scorerTop30: false/g) || []).length, 3, 'init, quick-start, reset-filters');
});
