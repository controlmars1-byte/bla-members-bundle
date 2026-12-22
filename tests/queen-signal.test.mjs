import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { queenPicks, queenLeaders, queenResearchLabel, QUEEN_CROWN } from '../site/court-kings/queen-signal.mjs';
const stat=(id, params={})=>({id,GP:20,MIN:600,PTS:400,REB:100,AST:80,...params});
const stats={status:'fresh',players:[stat(1)]};
const row=(market='pts', overrides={})=>({id:market,line:19.5,market,side:'over',decimalOdds:1.84,
  tipISO:'2030-01-01T00:00:00Z',gameState:'pre',nbaStats:{nbaPlayerId:1,seasonMpg:30},
  dvpRank:12,l5HitPct:80,rawScore:65,rankDelta:1,breakdown:{defenseAvailable:true,defensePts:1,zonesAvailable:true,zonePts:1,paceAvailable:true,pacePts:0.06},...overrides});
const opts={stats,nowMs:Date.UTC(2026,11,22)};
test('exact seven Elite categories, alternate lines kept, order and posted row/price unchanged',()=>{
  const rs=['pts','ast','reb','pa','pr','ra','pra','fg3m','stl','blk'].map(m=>row(m));
  rs.splice(1,0,row('pts',{id:'other-line',line:20.5})); const before=structuredClone(rs);
  const picks=queenPicks(rs,opts); assert.deepEqual(picks,rs.slice(0,8)); assert.deepEqual(rs,before);
  assert.strictEqual(picks[0],rs[0]); assert.equal(picks[0].decimalOdds,1.84);
  assert.match(queenResearchLabel(rs[0]),/30% lower: Over 13\.65 \(not a posted line\)/);
  assert.doesNotMatch(queenResearchLabel(rs[0]),/data-act|href|button|odds|1\.84/);
});
test('per-game combo ranking uses combined totals, not intersection, total production or a minute-filtered league',()=>{
  const players=Array.from({length:50},(_,i)=>stat(i+2,{GP:40,PTS:i<25?680:80,REB:i<25?20:280,MIN:800}));
  players.push(stat(1,{PTS:160,REB:100}),stat(99,{GP:19,PTS:10000}),stat(100,{PTS:null,REB:null}));
  const ranks=queenLeaders({status:'fresh',players});
  assert.ok(ranks.get('pr').has(1)); assert.ok(!ranks.get('pr').has(99)); assert.ok(!ranks.get('pr').has(100));
  const ties=Array.from({length:51},(_,i)=>stat(i+1)); ties[0].MIN=100;
  const ids=queenLeaders({status:'fresh',players:ties.reverse()}).get('pts');
  assert.equal(ids.size,50);assert.ok(ids.has(1));assert.ok(!ids.has(51));
  const different=Array.from({length:51},(_,i)=>stat(i+1,{PTS:i===50?10:400,AST:i===50?1000:20}));
  assert.ok(!queenLeaders({status:'fresh',players:different}).get('pts').has(51));
  assert.ok(queenLeaders({status:'fresh',players:different}).get('pa').has(51));
});
test('exclude missing/stale/not Elite/non-green/non-pregame/under/29.999 MPG; blank never means zero',()=>{
  for(const change of [{line:null},{side:'under'},{oddsStale:true},{gameState:'in'},{tipISO:'invalid'},{tipISO:'2000-01-01'},
    {nbaStats:{nbaPlayerId:1,seasonMpg:29.999}},{nbaStats:{nbaPlayerId:33,seasonMpg:32}},
    {l5HitPct:65},{rawScore:59},{paceStale:true},{breakdown:{...row().breakdown,pacePts:.05}}]){
    assert.deepEqual(queenPicks([row('pts',change)],opts),[],JSON.stringify(change));
  }
  for(const change of [{stats:null},{stats:{...stats,status:'stale'}},{slateStale:true},{includePace:false}]) assert.deepEqual(queenPicks([row()],{...opts,...change}),[]);
  for (const raw of [row('madeup',{id:'pts'}),row('pts',{side:null}),row('pts',{line:27})])
    assert.deepEqual(queenPicks([row()],{...opts,postedRows:[raw]}),[]);
  assert.equal(queenResearchLabel(row('pts',{side:'under'})),'');
});
test('separate accessible Queen control, resets and plain research text in all three board renderers',()=>{
  const s=readFileSync(new URL('../site/court-kings/board.js',import.meta.url),'utf8');
  assert.match(s,/data-filter="queenSignal"\s+aria-pressed="\$\{state.queenSignal\}"/);
  assert.match(QUEEN_CROWN,/aria-hidden="true"/); assert.match(QUEEN_CROWN,/#7c3aed/);
  for(const fn of ['renderBeginnerCard','renderProTableRow','renderProMobileCard']){
    assert.match(s.split('function '+fn+'(')[1].split('\n  function ')[0],/state.queenSignal \? queenResearchLabel\(r\)/);
  }
  assert.equal([...s.matchAll(/queenSignal: false/g)].length,3);
});
