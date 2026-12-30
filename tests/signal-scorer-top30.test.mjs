import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { selectKingSignal } from '../king-signal.mjs';
import { pinKingSignal } from '../site/court-kings/top-group.mjs';

const mk = (id, rawScore, over = {}) => ({
  id: String(id), market: 'pts', player: 'P' + id, rawScore, score: rawScore, dvpRank: 5, l5HitPct: 80,
  breakdown: { defenseAvailable: true, defensePts: 1, zonesAvailable: true, zonePts: 1 }, ...over,
});


import { topPerGameScorerIds } from '../site/court-kings/player-stats.mjs';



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

const opts = { scorerIds: new Set([1, 2, 3]), nowMs: Date.parse('2026-12-17T16:00:00Z') };
const fixture = (id, score = 80, extra = {}) => mk(id, score, {
  side:'over', line:24.5, tipISO:'2026-12-18T00:30:00Z',
  nbaStats:{nbaPlayerId:1,seasonMpg:28}, breakdown:{defenseAvailable:true,defensePts:1,zonesAvailable:true,zonePts:1,paceAvailable:true,pacePts:1}, ...extra
});
test('only current, confirmed Elite points lines from qualified top scorers with green matchup, shot zones and pace', () => {
  const a = fixture('a');
  const b = a.breakdown;
  assert.equal(selectKingSignal([a], opts).length, 1);
  
  for(const override of [
    {market:'pra'}, {market:'3pm'}, {line:null}, {side:null}, {side:'under'}, {dvpRank:null},
    {stale:true}, {oddsStale:true}, {matchupStale:true}, {paceStale:true}, {zonesStale:true},
    {rawScore:60}, {tipISO:null}, {tipISO:'2026-12-16T12:30:00Z'}, {gameState:'post'},
    {nbaStats:{nbaPlayerId:1,seasonMpg:27.99}}, {nbaStats:{nbaPlayerId:4,seasonMpg:32}}, {nbaStats:{}},
    {breakdown:{...b,paceAvailable:false}}, {breakdown:{...b,pacePts:0}}, {breakdown:{...b,zonePts:0}},
    {breakdown:{...b,defensePts:0}},
  ]) assert.deepEqual(selectKingSignal([{...a,...override}],opts),[],JSON.stringify(override));
  assert.deepEqual(selectKingSignal([a], {...opts, includePace:false}),[]);
  assert.deepEqual(selectKingSignal([a], {...opts, slateStale:true}),[]);
});
test('one highest pregame score per player/ET slate, lower alternate Over then stable id on ties',()=>{
  const rows = [fixture('w',78),fixture('z',88,{line:25.5}),fixture('b',88),fixture('a',88),fixture('under',99,{side:'under'}),
    fixture('next',79,{tipISO:'2026-12-19T00:00:00Z'}),fixture('other',91,{nbaStats:{nbaPlayerId:2,seasonMpg:36}})];
  const expected=['other','a','next'];
  for (const r of [rows,[...rows].reverse()]) assert.deepEqual(selectKingSignal(r,opts).map(x=>x.id),expected);
});
test('pin only visible qualifying IDs, preserve other filters and relative order; no substitute alternate',()=>{
  const rows = [fixture('normal',95),fixture('a',75),fixture('alternate',88),fixture('b',79)];
  const ids = new Set(['a','b','hidden']);
  assert.deepEqual(pinKingSignal(rows,ids).map(x=>x.id),['b','a','normal','alternate']);
  assert.deepEqual(pinKingSignal(rows.slice(2),ids).map(x=>x.id),['b','alternate']);
  assert.equal(rows[1].isKingSignal,undefined);
});
test('one exact replacement control, chip, three responsive badge paths; pin before pagination on or off',()=>{
  const b=fs.readFileSync('site/court-kings/board.js','utf8');
  assert.doesNotMatch(b,/scorerTop30|Signal Scorer/);
  assert.doesNotMatch(b, /selectKingSignal|topPerGameScorerIds/);
  const server = fs.readFileSync('king-signal.mjs','utf8');
  assert.ok(server.includes("statsData?.status !== 'fresh'") && server.includes('topPerGameScorerIds(statsData.players, 40)'));
  assert.equal((b.match(/data-filter="kingSignal"/g)||[]).length,1);
  assert.match(b,/flag:kingSignal/);
  assert.ok(b.includes("signalKeys = ['queenSignal', 'reboundSignal', 'blockSignal', 'stealSignal', 'kingSignal', 'threePmSignal', 'arSignal']"));
  assert.match(b,/if \(val && signalKeys.includes\(key\)\) \{\s*for \(const other of signalKeys\) state\[other\] = other === key;/);
  assert.equal((b.match(/queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false/g)||[]).length,3);
  assert.match(b,/state\.queenSignal, state\.reboundSignal, state\.blockSignal, state\.stealSignal, state\.kingSignal, state\.aligned/);
  assert.ok(b.indexOf('data-filter="kingSignal"') < b.indexOf('data-filter="queenSignal"'));
  assert.doesNotMatch(b, /data-filter="(?:block|steal|rebound|threePm|ar)Signal"/, 'taken off by the owner, 28 Dec 2026');

  assert.match(b,/const CK_KING_CROWN_SVG = '<svg class="cks-king-crown"[^>]+aria-hidden="true" focusable="false">/);
  assert.match(b,/CK_KING_CROWN_SVG} King Props/);
  assert.doesNotMatch(b,/cks-card-crown|cks-elite-stamp|cks-breakdown-elite|Remaining Props|Elite Props/i);
  assert.match(b,/pinKingSignal\(partitioned.pinned[\s\S]*pinKingSignal\(partitioned.remaining/);
  assert.match(b,/const CK_QUALIFIED_KING_MURAL = `<img class="cks-qualified-king-mural"[^>]+alt="King Props"/);
  assert.equal((b.match(/locallyQualifiedKing && r\.isKingSignal === true \? CK_QUALIFIED_KING_MURAL/g)||[]).length,3);
  for (const renderer of ['renderBeginnerCard','renderProTableRow','renderProMobileCard']) {
    assert.equal(b.split(renderer + '(r, selected, ds.kingIds.has(r.id))').length-1,1);
  }
  assert.ok(b.includes('pinKingSignal(partitioned.pinned') && b.indexOf('pinKingSignal(partitioned.pinned') < b.indexOf('orderedRows.slice'));
});
