import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateQueenV2Candidates } from '../queen-v2-bridge.mjs';
import { freezeQueenV2Lane, gradeQueenV2Lane } from '../site/court-kings/scorecard-server.mjs';
import { gradeScorecardSnapshot } from '../site/court-kings/top-group.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';
import { freeResults } from '../weekly-access.mjs';

const now = Date.parse('2027-01-01T10:00:00Z');
const row = { side:'over', market:'pts', line:24.5, espnPlayerId:'10', espnGameId:'20',
  tipISO:'2027-01-01T12:00:00Z', game:'AAA-BBB', player:'Fixture',
  queenAltLine: { quoteId:'q', quotedAt:'2027-01-01T09:00:00Z', line:16.5, decimalOdds:1.20 } };
const evidence = new Map([['q', { playerId:'10', gameId:'20', market:'pts',
  capturedAt:row.queenAltLine.quotedAt, privateExample:'never expose' }]]);
const evaluator = () => ({ status:'qualifies', stamp:'Queen V2' });
test('separate bridge only stamps a proven matching pregame quote and deduplicates', () => {
  const r = evaluateQueenV2Candidates([row,row],evidence,now,evaluator);
  assert.equal(r.entries.length,1);
  assert.equal(r.entries[0].stamp,'Queen V2');
  assert.equal(r.entries[0].line,16.5);
  assert.equal(r.entries[0].privateExample,undefined);
  assert.equal(r.entries[0].publicSettledEligible,false);
  assert.equal(evaluateQueenV2Candidates([row],null,now,evaluator).status,'unknown');
  assert.equal(evaluateQueenV2Candidates([row],new Map(),now,evaluator).status,'unknown');
  assert.equal(evaluateQueenV2Candidates([row],evidence,Date.parse(row.tipISO),evaluator).entries.length,0);
  const wrong = new Map([['q',{ ...evidence.get('q'), gameId:'21' }]]);
  assert.equal(evaluateQueenV2Candidates([row],wrong,now,evaluator).entries.length,0);
  assert.equal(evaluateQueenV2Candidates([row],evidence,now,()=>{throw Error('private error')}).status,'unknown');
});
test('separate ledger preserves original counters and frozen line on outage',async()=>{
  const lane=freezeQueenV2Lane(null,[row],null,evidence,now,evaluator);
  const saved=freezeQueenV2Lane(lane,[row],null,null,now+1000,evaluator);
  assert.equal(saved.status,'unknown');
  assert.deepEqual(saved.entries,lane.entries);
  const base={entries:[],kingEntries:[]};
  const finals=new Map([['20',{officialFinal:true,playersById:new Map([['10',{pts:20,played:true}]])}]]);
  const old=gradeScorecardSnapshot(base,finals);
  assert.deepEqual(gradeScorecardSnapshot({...base,queenV2:saved},finals),old);
  const queenV2=gradeQueenV2Lane(saved,finals);
  assert.equal(queenV2.summary.hits,1);
  assert.equal(queenV2.allResults[0].stamp,'Queen V2');
  const member={...old,queenV2};
  assert.equal(guestSettledScorecard(member).queenV2,undefined);
  assert.equal((await freeResults(member,now)).queenV2,undefined);
});
