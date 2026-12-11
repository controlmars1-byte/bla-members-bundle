import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTrackerQuickEntry as parse,resolveTrackerQuickPlayer as resolve,liveTrackerTargetReached as reached} from '../site/tv-tracker/quick.mjs';
const player={id:'11',name:'Example Player',team:'AAA'}, rival={id:'22',name:'Other Player',team:'BBB'};
const g=(id='901234567', trackerPlayers=[player,rival],state='in')=>({id,trackerPlayers,state,away:'AAA',home:'BBB'});
test('strict quick entry recognizes exact supported stat and threshold semantics',()=>{
 assert.deepEqual(parse(' Example   Player · 2+ threes '),{playerName:'Example Player',market:'FG3M',side:'at-least',line:2});
 assert.deepEqual(parse('Example Player | Under 10.5 points + rebounds'),{playerName:'Example Player',market:'PR',side:'under',line:10.5});
 assert.deepEqual(parse('Example Player · over 4 two-point attempts'),{playerName:'Example Player',market:'FG2A',side:'over',line:4});
 assert.deepEqual(parse('Example Player · double-double'),{playerName:'Example Player',market:'DD',side:'at-least',line:2});
 for(const bad of [
  'Example Player · 2 threes','Example Player · over 2.25 threes','Example Player · 2.5+ threes','Example Player · 2+ threes +140',
  'Example Player · over 300.5 threes','Example Player · under 2 double-double','Example Player · over 20 unlisted market',
  'Example Player · 2+ threes · team AAA','Example Player · 2+ threes\nOther Player', 'Player · 2+ threes'
 ]) assert.equal(parse(bad),null,bad);
});
test('auto-fill only for exact name with one roster match across all active fixtures',async()=>{
 assert.deepEqual(await resolve(' example    player ',[g()],null),{reason:'exact',gameId:'901234567',playerId:'11',players:[player,rival]});
 assert.equal((await resolve('Player',[g()],null)).reason,'not-found');
 assert.equal((await resolve('Examplé Player',[g()],null)).reason,'not-found');
 assert.equal((await resolve('Example Player',[g(),g('901234568')],null)).reason,'ambiguous');
 assert.equal((await resolve('Example Player',[g('901234567',[player,rival,{...player,id:'55'}])],null)).reason,'ambiguous');
 assert.equal((await resolve('Example Player',[g('901234567',[player,rival,{...rival,id:player.id}])],null)).reason,'use-selectors');
 assert.equal((await resolve('Example Player',[g(),g('901234568',[rival])],null)).reason,'use-selectors');
 assert.equal((await resolve('Example Player',[g(),g('901234568',[rival],'post')],null)).reason,'exact');
});
test('manual fallback on missing, failed, capped or timed-out roster loads',async()=>{
 const incomplete=g('901234568',[],'pre');
 let calls=0;
 const ok=await resolve('Example Player',[incomplete],async ()=>{calls++;return [player,rival]});
 assert.equal(ok.gameId,incomplete.id);
 assert.equal(calls,1);
 assert.equal((await resolve('Example Player',[g(),incomplete],async()=>[rival])).reason,'use-selectors');
 assert.equal((await resolve('Example Player',[g(),incomplete],async()=>{throw Error('timeout')})).reason,'use-selectors');
 assert.equal((await resolve('Example Player',[incomplete],async()=>new Promise(()=>{}),{timeoutMs:5})).reason,'use-selectors');
 const many=Array.from({length:7},(_,i)=>g(String(900000001+i),[],'pre'));
 assert.equal((await resolve('Example Player',many,async()=>{calls++;})).reason,'use-selectors');
 assert.equal(calls,1);
});
test('green only for fresh verified provider live stats hitting over/at-least; under waits for final',()=>{
 const now=Date.parse('2026-12-10T02:00:00Z');
 const row={phase:'live',state:'tracking',source:'balldontlie',actual:2,observedAt:new Date(now).toISOString()};
 const entry={gameId:'901234567',playerId:'11',market:'FG3M',side:'at-least',line:2};
 assert.equal(reached(entry,row,now),true);
 assert.equal(reached(entry,{...row,source:'espn'},now),true);
 assert.equal(reached({...entry,side:'over'},row,now),false);
 assert.equal(reached({...entry,side:'over',line:1.5},row,now),true);
 assert.equal(reached({...entry,side:'under',line:2.5},row,now),false);
 for(const bad of [{phase:'final'},{phase:'pregame'},{source:'unverified'},{actual:null},{actual:NaN},{observedAt:null},
  {state:'waiting-for-player'},{observedAt:new Date(now-30001).toISOString()},{observedAt:new Date(now+5001).toISOString()}])
  assert.equal(reached(entry,{...row,...bad},now),false);
});
