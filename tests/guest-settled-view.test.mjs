import test from 'node:test';
import assert from 'node:assert/strict';
import { guestSettledScorecard, publishGuestScorecard, readPublishedGuestScorecard, newestCompletedGuestScorecard, guestSignalRecords, guestSettledTiffany, guestLadderOfficial, guestAggregateLeaderboards } from '../site/court-kings/guest-settled-view.mjs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
const hit={side:'over',publicSettledEligible:true,grade:'hit',player:'Public example',market:'pts',marketLabel:'Points',line:17.5,finalStat:18,secret:'no'};
const miss={publicSettledEligible:true,grade:'miss',player:'Public example 2',market:'pts',marketLabel:'Points',line:19.5,finalStat:17,isQueenAltLine:true,openingLine:26.5};
const other={publicSettledEligible:true,grade:'hit',player:'Rebound Only Player',market:'reb',marketLabel:'Rebounds',line:8.5,finalStat:11};
const pending={publicSettledEligible:true,grade:'pending',player:'must not disclose',market:'pts',marketLabel:'Points',line:21.5};
test('guest scorecard projects only settled King Signal and Queen Alt Lines hit/miss, never pending or private fields',()=>{
 const data={
   allResults:[hit,miss,other,pending,{grade:'void'},{grade:'hit',player:'private mixed row'},{grade:'miss',publicSettledEligible:false,player:'private classified row'}],
   hits:[hit,other],
   secret:'no',
   signalsBreakdown:{
     King:{available:true,allResults:[hit,pending]},
     Queen:{available:true,allResults:[miss,pending]},
     Rebound:{available:true,allResults:[other]},
     Private:{available:true,allResults:[pending]}
   }
 };
 const x=guestSettledScorecard(data);
 assert.equal(x.allResults.length,2);
 assert.equal(x.summary.decided,2);
 assert.equal(x.summary.pending,0);
 assert.equal(x.summary.hitRatePct,50);
 assert.deepEqual(Object.keys(x.signalsBreakdown).sort(),['King','Queen']);
 assert.equal(x.signalsBreakdown.King.allResults.length,1);
 assert.equal(x.signalsBreakdown.Queen.allResults.length,1);
 assert.equal(x.signalsBreakdown.Queen.allResults[0].isQueenAltLine,true);
 assert.equal(x.signalsBreakdown.Rebound,undefined);
 assert.equal(x.signalsBreakdown.Private,undefined);
 assert.equal(x.allResults[0].secret,undefined);
 assert.ok(!JSON.stringify(x).includes('must not disclose'));
 assert.ok(!JSON.stringify(x).includes('Rebound Only Player'));
 assert.ok(!JSON.stringify(x).includes('private mixed row'));
 assert.ok(!JSON.stringify(x).includes('private classified row'));

 // Guest Top Prop Results UI shows only King Signal and Queen Alt cards and zero Pending filters
 const html = renderPropScorecardHtml({ scorecardData: x });
 assert.match(html, /ck-scorecard-signal-king/);
 assert.match(html, /ck-scorecard-signal-queen/);
 assert.doesNotMatch(html, /ck-scorecard-signal-rebound|ck-scorecard-signal-steal|ck-scorecard-signal-block/);
 assert.doesNotMatch(html, /data-grade="pending"/);
});
test('completed public projection survives a cold read; guest read never writes and incomplete results cannot publish',async()=>{
 const map=new Map();let writes=0;
 const kv={get:async k=>map.get(k),set:async(k,v)=>{writes++;map.set(k,v)}};
 const proof=date=>({complete:true,slateDate:date,source:'espn_scoreboard_and_boxscore',scheduledGames:2,terminalGames:2,checkedAt:'2026-12-02T06:00:00Z'});
 const partial={slateDate:'2026-12-01',allResults:[hit,pending],slateCompletion:proof('2026-12-01')};
 await publishGuestScorecard(kv,partial);assert.equal(writes,0);
 await publishGuestScorecard(kv,{slateDate:partial.slateDate,slateCompletion:proof(partial.slateDate),allResults:[hit,miss,{grade:'hit',player:'unproven historical row'}]});
 assert.equal(writes,1);
 const cold=guestSettledScorecard({slateDate:partial.slateDate,allResults:[]});
 const result=await readPublishedGuestScorecard(kv,cold);
 assert.equal(result.summary.decided,2);assert.equal(writes,1);
 assert.ok(!JSON.stringify(result).includes('unproven historical row'));
});
test('missing or unavailable source produces no invented results',()=>{
 const x=guestSettledScorecard(null);
 assert.equal(x.summary.hitRatePct,null);
 assert.deepEqual(x.allResults,[]);
});

test('guest Tiffany /bot-hub projection excludes pending, reference and private fields while guestLadderOfficial exposes orange pending AI level',()=>{
 const leg={player:'public example',market:'pts',line:20,secret:'private'};
 const src={level:3,done:2,days:[{day:1,outcome:'HIT',legs:[leg]},{day:2,result:'LOST',legs:[leg]},{day:3,outcome:'PENDING',pendingSlot:true,odds:1.91,legs:[leg]},{day:4,outcome:'MISS',reference:true,legs:[leg]}],pendingPicks:[{day:3,outcome:'PENDING',pendingSlot:true,legs:[leg]}],pendingSlot:{day:3,outcome:'PENDING',pendingSlot:true,legs:[leg]},privateBalance:99};
 const t=guestSettledTiffany(src);
 assert.deepEqual(t.days.map(d=>d.day),[1,2]);
 assert.deepEqual(t.pendingPicks,[]);
 assert.equal(t.privateBalance,undefined);
 assert.equal(t.days[0].legs[0].secret,undefined);

 const ladder=guestLadderOfficial(src);
 assert.equal(ladder.guest,true);
 assert.equal(ladder.locked,false);
 assert.equal(ladder.level,3);
 assert.equal(ladder.done,2);
 assert.deepEqual(ladder.days.map(d=>d.day),[1,2,3]);
 assert.equal(ladder.pendingSlot.day,3);
 assert.equal(ladder.pendingPicks.length,1);
 assert.equal(ladder.pendingPicks[0].legs[0].player,'public example');
 assert.equal(ladder.pendingPicks[0].legs[0].secret,undefined);
 assert.equal(ladder.privateBalance,undefined);
});
test('guest board includes settled aggregates but no account IDs or active run fields',()=>{
 const member={displayName:'Member',id:'ck:private',hits:2,rank:1,record:'2-1',strike:66.7,coins:982,level:4,amount:44,allowCopy:true,ladderRuns:3,ladderWins:1,ladderStrike:33.3};
 const b=guestAggregateLeaderboards({progress:[member],ladderLeaders:[member],activeClimbers:[member]});
 assert.equal(b.progress[0].strike,66.7);
 assert.equal(b.ladder[0].ladderWins,1);
 assert.equal(b.progress[0].id,undefined);
 assert.equal(b.progress[0].coins,undefined);
 assert.equal(b.ladder[0].level,undefined);
 assert.deepEqual(b.activeClimbers,[]);
 assert.ok(!JSON.stringify(b).includes('ck:private'));
});


test('latest fully completed slate only; partial current, missing proof and old schema fail closed',async()=>{
 const past='2026-12-25',today='2026-12-26',complete=date=>({complete:true,slateDate:date,source:'espn_scoreboard_and_boxscore',scheduledGames:2,terminalGames:2,checkedAt:'2026-12-27T06:00:00Z'});
 const map=new Map(),kv={get:async k=>map.get(k),set:async(k,v)=>map.set(k,v)};
 await publishGuestScorecard(kv,{slateDate:past,allResults:[hit,miss],slateCompletion:complete(past)});
 let row={slateDate:today,allResults:[{...hit,player:'UNFINISHED_SLATE'},pending],slateCompletion:null};
 const read=()=>Promise.resolve(row);
 let out=await newestCompletedGuestScorecard(kv,[today,past],read);assert.equal(out.slateDate,past);assert.deepEqual(out.availableDates,[past]);assert.doesNotMatch(JSON.stringify(out),/UNFINISHED_SLATE/);
 await publishGuestScorecard(kv,row);assert.equal(await readPublishedGuestScorecard(kv,row),null);
 map.set('court-kings/public-settled-v1:'+today,{schema:1,projection:guestSettledScorecard(row)});
 assert.equal(await readPublishedGuestScorecard(kv,row),null,'old cache is not slate-wide proof');
 row={...row,allResults:[{...hit,player:'COMPLETED_SLATE'},{...pending,publicSettledEligible:false}],slateCompletion:complete(today)};
 out=await newestCompletedGuestScorecard(kv,[today,past],read);assert.equal(out.slateDate,today);assert.equal(out.allResults.length,1);assert.match(JSON.stringify(out),/COMPLETED_SLATE/);assert.doesNotMatch(JSON.stringify(out),/must not disclose/);
 row={slateDate:today,allResults:[],slateCompletion:complete(today)};out=await newestCompletedGuestScorecard(kv,[today,past],read);assert.equal(out.slateDate,today);assert.deepEqual(out.allResults,[]);assert.equal(out.unavailable,undefined);
 out=await newestCompletedGuestScorecard({get:async()=>null},[today],async()=>({slateDate:today,allResults:[hit]}));assert.equal(out.unavailable,true);assert.equal(out.slateDate,null);assert.deepEqual(out.availableDates,[]);
});

test('a guest can go back to any finished day or all of them, and still never sees an unfinished one',async()=>{
 const complete=date=>({complete:true,slateDate:date,source:'espn_scoreboard_and_boxscore',scheduledGames:2,terminalGames:2,checkedAt:'2026-12-28T06:00:00Z'});
 const map=new Map(),kv={get:async k=>map.get(k),set:async(k,v)=>map.set(k,v)},d=['2026-12-27','2026-12-26','2026-12-25'];
 for(const date of d.slice(1))await publishGuestScorecard(kv,{slateDate:date,allResults:[{...hit,player:'Day '+date},miss],slateCompletion:complete(date)});
 const read=async date=>({slateDate:date,allResults:[{...hit,player:'UNFINISHED_SLATE'},pending],slateCompletion:null}),ask=q=>newestCompletedGuestScorecard(kv,d,read,q);
 for(const [q,want] of [['',d[1]],[d[2],d[2]],[d[0],d[1]],['2020-01-01',d[1]]]){const out=await ask(q);assert.equal(out.slateDate,want,q);assert.deepEqual(out.availableDates,d.slice(1));assert.doesNotMatch(JSON.stringify(out),/UNFINISHED/);}
 const all=await ask('all');assert.deepEqual([all.guest,all.slateDate,all.allResults.length,all.summary.pending],[true,'all',4,0]);assert.deepEqual(all.availableDates,d.slice(1));assert.doesNotMatch(JSON.stringify(all),/UNFINISHED|must not disclose/);
});

test('guestSignalRecords sums settled King and Queen records across completed slates only and never invents numbers',async()=>{
 const d1='2026-12-24',d2='2026-12-25',d3='2026-12-26';
 const complete=date=>({complete:true,slateDate:date,source:'espn_scoreboard_and_boxscore',scheduledGames:2,terminalGames:2,checkedAt:'2026-12-27T06:00:00Z'});
 const map=new Map(),kv={get:async k=>map.get(k),set:async(k,v)=>map.set(k,v)};
 await publishGuestScorecard(kv,{
  slateDate:d1,slateCompletion:complete(d1),allResults:[hit,miss],
  signalsBreakdown:{King:{available:true,allResults:[hit]},Queen:{available:true,allResults:[miss]},Rebound:{available:true,allResults:[other]}}
 });
 const queenHit={...miss,grade:'hit',finalStat:22,player:'Queen 2'};
 await publishGuestScorecard(kv,{
  slateDate:d2,slateCompletion:complete(d2),allResults:[{...hit,player:'King 2'},queenHit,other],
  signalsBreakdown:{King:{available:true,allResults:[{...hit,player:'King 2'}]},Queen:{available:true,allResults:[queenHit]},Rebound:{available:true,allResults:[other]}}
 });
 const unfinished={slateDate:d3,slateCompletion:null,allResults:[{...hit,player:'Unfinished King'},pending],signalsBreakdown:{King:{available:true,allResults:[{...hit,player:'Unfinished King'}]}}};
 const agg=await guestSignalRecords(kv,[d3,d2,d1],async d=>d===d3?unfinished:null);
 assert.equal(agg.guest,true);
 assert.equal(agg.slatesCounted,2);
 assert.equal(agg.from,d1);
 assert.equal(agg.to,d2);
 assert.deepEqual(agg.king,{hits:2,misses:0,decided:2,hitRatePct:100});
 assert.deepEqual(agg.queen,{hits:1,misses:1,decided:2,hitRatePct:50});
 const empty=await guestSignalRecords({get:async()=>null},[d3],async()=>unfinished);
 assert.equal(empty.slatesCounted,0);
 assert.deepEqual(empty.king,{hits:0,misses:0,decided:0,hitRatePct:null});
 assert.deepEqual(empty.queen,{hits:0,misses:0,decided:0,hitRatePct:null});
});

test('public King replay and saved grade count once, including misses, without pending picks', async () => {
 const {replayAdditions}=await import('../king-prop-replay.mjs');
 const replay=saved=>replayAdditions(saved,'2026-12-29');
 const saved={...replay([])[0], publicSettledEligible:true};
 const queens=Array.from({length:13},(_,i)=>({...hit,player:'Fixture '+i,isQueenAltLine:true,openingLine:24.5}));
 const day={slateDate:saved.date,allResults:[saved,pending],signalsBreakdown:{King:{available:true,allResults:[saved,pending]},Queen:{available:true,allResults:queens}}};
 const result=await guestSignalRecords({get:async()=>null},[saved.date],async()=>day,replay);
 assert.deepEqual(result.king,{hits:10,misses:2,decided:12,hitRatePct:83.3});
 assert.equal(result.settledHistory.kingHistory.length,12);
 assert.deepEqual(result.queen,{hits:13,misses:0,decided:13,hitRatePct:100});
 const {alignWeek,freeWeek}=await import('../weekly-access.mjs');
 const now=Date.parse('2026-12-29T20:00:00Z');
 const paid=alignWeek({kingHistory:[],queenHistory:[],signals:{}},result.settledHistory,now);
 for(const week of [result.settledHistory,paid,await freeWeek(paid,now)]){
   const html=renderPropScorecardHtml({scorecardData:{guest:!!week.guest,settledHistory:week},week,selectedSignal:'King'});
   assert.ok(html.includes('83.3%') && html.includes('10 hits · 2 misses'));
   assert.ok(!html.includes('Includes historical replays'));
   assert.ok(html.includes('13 hits · 0 misses'));
   for(const name of ['Daniss Jenkins','Anthony Davis'])assert.ok(html.includes(name),name);
   assert.deepEqual(week.signals.Queen,result.queen);
 }
 assert.doesNotMatch(JSON.stringify(result),/must not disclose/);
});

test('guest King and Queen tabs show the settled history used for totals, without a full slate', async()=>{
 const queen={...miss,side:'over',player:'Queen miss',game:'A @ B'};
 const day={signalsBreakdown:{King:{available:true,allResults:[hit,{...hit,side:'under',player:'Invalid Under'}]},Queen:{available:true,allResults:[queen,pending]}}};
 const records=await guestSignalRecords({get:async()=>null},['2026-12-28'],async()=>day,()=>[]);
 const scorecardData={...guestSettledScorecard(day),settledHistory:records.settledHistory};
 assert.equal(records.settledHistory.queenHistory.length,1);
 assert.equal(records.queen.misses,1);
 assert.equal(records.king.hits,1);
 for(const selectedSignal of ['','King','Queen']){
   const html=renderPropScorecardHtml({scorecardData,selectedSignal});
   assert.doesNotMatch(html,/Full slate|Invalid Under|must not disclose|Previous slate/i);
   assert.ok(html.includes(selectedSignal==='Queen'?'Queen miss':'Public example'));
   assert.ok(!html.includes(selectedSignal==='Queen'?'Public example':'Queen miss'));
 }
});

test('guest weeks begin Monday and end Sunday across New Year on both tabs',()=>{
 const make=(date,player)=>({...hit,side:'over',date,player, snapshotKey:player});
 const list=[make('2026-12-27','Prior Sunday'),make('2026-12-28','Monday pick'),make('2027-01-03','Sunday pick'),make('2027-01-04','Following week')];
 const scorecardData={guest:true,slateDate:'2027-01-04',settledHistory:{guest:true,kingHistory:list,queenHistory:list,signals:{}}};
 for(const selectedSignal of ['King','Queen']){
  const html=renderPropScorecardHtml({scorecardData,selectedSignal,selectedWeek:'2026-12-28'});
  assert.match(html,/Monday pick/);
  assert.match(html,/Sunday pick/);
  assert.doesNotMatch(html,/Prior Sunday|Following week|Choose a results day|Previous slate/);
  assert.match(html,/data-week-start="2026-12-21"/);
  assert.match(html,/data-week-start="2027-01-04"/);
 }
});
