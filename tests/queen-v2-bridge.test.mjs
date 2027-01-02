// The regular CI command runs tests/*.test.mjs.
import '../test/queen-v2-private-bridge.test.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { freezeQueenV2Lane, gradeQueenV2Lane } from '../site/court-kings/scorecard-server.mjs';
import { renderPropScorecardHtml, queenDisplayRows } from '../site/court-kings/scorecard.js';

const base = { espnPlayerId:'10', espnGameId:'20', market:'pts', player:'Example', team:'PHI',
  side:'over', line:24.5, tipISO:'2027-01-01T12:00:00Z', game:'AAA-BBB', id:'row' };
const now = Date.parse('2027-01-01T10:00:00Z');
const quotedAt = '2027-01-01T09:00:00Z';
const candidate = (quoteId,line) => ({ ...base, queenAltLine:{quoteId,line,quotedAt,decimalOdds:1.10} });
const inputs = [candidate('a',16.5), candidate('b',17.5), candidate('c',16.5)];
const evidence = new Map(inputs.map(r=>[r.queenAltLine.quoteId,
  {market:'pts', playerId:'10', gameId:'20', capturedAt:quotedAt, line:r.queenAltLine.line}]));
const accept = r => ({status:'qualifies',stamp:'Queen V2'});
const otherLane = {queenAltByPropId:new Map([['row',candidate('z',10.5).queenAltLine]])};
const capture = (rows, saved=null) => freezeQueenV2Lane(saved,rows,otherLane,evidence,now,accept);

test('independent quote inputs, distinct lines and old frozen keys survive a refresh',()=>{
  const first = capture(inputs);
  assert.deepEqual(first.entries.map(x=>x.line),[16.5,17.5]);
  const old = {...first.entries[0],snapshotKey:'old',decimalOdds:1.35};
  const second = capture(inputs,{entries:[old]});
  assert.deepEqual(second.entries,[old,first.entries[1]]);
  assert.equal(capture([candidate('a',17.5)]).entries.length,0);
  for (const bad of [{side:'under'},{stale:true},{unauthorized:true},{market:'ast'},{decimalOdds:NaN}]) {
    assert.equal(capture([{...inputs[0],queenAltLine:{...inputs[0].queenAltLine,...bad}}]).entries.length,0);
  }
  assert.equal(capture([{...inputs[0],gameState:'in'}]).entries.length,0);
  assert.equal(capture([{...inputs[0],side:'under'}]).entries.length,0);
  assert.equal(capture([{...inputs[0],queenAltLine:null}]).entries.length,0);
});

test('one shared display row for matching sources, original saved grade and guest output unchanged',()=>{
  const finals=new Map([['20',{officialFinal:true,playersById:new Map([['10',{pts:17,played:true}]])}]]);
  const lane=gradeQueenV2Lane(capture(inputs),finals);
  const first=lane.allResults.find(r=>r.line===16.5);
  const old=Object.freeze({...first, stamp:undefined, signals:['Queen'], snapshotKey:'legacy'});
  const rows=queenDisplayRows([old],lane.allResults);
  assert.equal(rows.length,2);
  assert.equal(rows[0].snapshotKey,'legacy');
  assert.equal(rows[0].queenV2Stamp,true);
  assert.equal(old.queenV2Stamp,undefined);
  assert.equal(rows[0].grade,'hit');
  assert.equal(rows[1].grade,'miss');
  assert.equal(queenDisplayRows([{...old,espnPlayerId:'other'}],lane.allResults).length,3);
  const render=guest=>renderPropScorecardHtml({selectedSignal:'Queen',scorecardData:{
    guest, slateDate:'2027-01-01',queenV2:lane,signalsAvailable:true,signalsBreakdown:{
      Queen:{available:true, allResults:[old],hits:[old]}}}});
  const html=render(false);
  assert.equal((html.match(/data-testid="ck-scorecard-row"/g)||[]).length,2);
  assert.equal((html.match(/♛ Queen V2/g)||[]).length,2);
  assert.match(html,/♛ Queen Alt/);
  assert.doesNotMatch(render(true),/Queen V2/);
});

test('prior dates persist in the member box without changing legacy totals or free history',async()=>{
  const {getWeekResults}=await import('../site/court-kings/scorecard-server.mjs');
  const {freeWeek}=await import('../weekly-access.mjs');
  const date='2027-01-01';
  const doc={slateDate:date,entries:[],queenV2:capture(inputs)};
  const kv={get:async k=>k.endsWith('/index')?{dates:[date]}:doc};
  const fetchImpl=async url=>Response.json(String(url).includes('scoreboard')
    ? {events:[{id:'20',status:{type:{state:'post',completed:true}},competitions:[{}]}]}
    : {boxscore:{players:[{statistics:[{keys:['minutes','points'],
      athletes:[{athlete:{id:'10',displayName:'Example'},stats:['34','17']}]}]}]}});
  const args={kv,fetchImpl,nowMs:Date.parse('2027-01-03T12:00Z'),replayAdditions:()=>[]};
  const week=await getWeekResults({...args,includeQueenV2:true});
  assert.deepEqual(week.queenV2History.map(r=>r.grade).sort(),['hit','miss']);
  assert.ok(week.queenV2History.every(r=>r.date===date));
  assert.deepEqual(week.signals.Queen,{hits:0,misses:0});
  assert.equal((await getWeekResults(args)).queenV2History,undefined);
  assert.equal((await freeWeek(week,args.nowMs)).queenV2History,undefined);
  const first=week.queenV2History.find(r=>r.grade==='hit');
  const legacy={...first,stamp:undefined,signals:['Queen'],snapshotKey:'original'};
  const props={week:{...week,queenHistory:[legacy]},selectedSignal:'Queen',
    scorecardData:{slateDate:'2027-01-03',signalsAvailable:true,signalsBreakdown:{}}};
  const html=renderPropScorecardHtml(props);
  assert.match(html,/1 hit · 1 miss/);
  assert.equal((html.match(/data-testid="ck-scorecard-row"/g)||[]).length,2);
  assert.equal((html.match(/♛ Queen V2/g)||[]).length,2);
  assert.match(html,/data-snapshot-key="original"/);
  assert.equal(legacy.queenV2Stamp,undefined);
  assert.doesNotMatch(renderPropScorecardHtml({...props,scorecardData:{...props.scorecardData,guest:true}}),/Queen V2/);
});
