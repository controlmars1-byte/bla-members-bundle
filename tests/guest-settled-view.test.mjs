import test from 'node:test';
import assert from 'node:assert/strict';
import { guestSettledScorecard, publishGuestScorecard, readPublishedGuestScorecard } from '../site/court-kings/guest-settled-view.mjs';
const hit={publicSettledEligible:true,grade:'hit',player:'Public example',line:17.5,finalStat:18,secret:'no'};
const miss={publicSettledEligible:true,grade:'miss',player:'Public example 2',line:19.5,finalStat:17};
const pending={publicSettledEligible:true,grade:'pending',player:'must not disclose'};
test('guest scorecard projects only settled hit/miss, never pending or private fields',()=>{
 const data={allResults:[hit,miss,pending,{grade:'void'},{grade:'hit',player:'private mixed row'},{grade:'miss',publicSettledEligible:false,player:'private classified row'}],hits:[hit],secret:'no',signalsBreakdown:{King:{available:true,allResults:[hit,pending]},Private:{available:true,allResults:[pending]}}};
 const x=guestSettledScorecard(data);
 assert.equal(x.allResults.length,2);
 assert.equal(x.summary.decided,2);
 assert.equal(x.summary.hitRatePct,50);
 assert.equal(x.signalsBreakdown.King.summary.pending,0);
 assert.equal(x.signalsBreakdown.King.hits.length,1);
 assert.equal(x.signalsBreakdown.Private,undefined);
 assert.equal(x.allResults[0].secret,undefined);
 assert.ok(!JSON.stringify(x).includes('must not disclose'));
 assert.equal(data.allResults.length,6);
 assert.ok(!JSON.stringify(x).includes('private mixed row'));
 assert.ok(!JSON.stringify(x).includes('private classified row'));
});
test('completed public projection survives a cold read; guest read never writes and incomplete results cannot publish',async()=>{
 const map=new Map();let writes=0;
 const kv={get:async k=>map.get(k),set:async(k,v)=>{writes++;map.set(k,v)}};
 const partial={slateDate:'2026-12-01',allResults:[hit,pending]};
 await publishGuestScorecard(kv,partial);assert.equal(writes,0);
 await publishGuestScorecard(kv,{slateDate:partial.slateDate,allResults:[hit,miss,{grade:'hit',player:'unproven historical row'}]});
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

import { guestSettledTiffany, guestAggregateLeaderboards } from '../site/court-kings/guest-settled-view.mjs';
test('guest Tiffany projection excludes pending, reference and private fields',()=>{
 const leg={player:'public example',market:'pts',line:20,secret:'private'};
 const t=guestSettledTiffany({days:[{day:1,outcome:'HIT',legs:[leg]},{day:2,result:'LOST',legs:[leg]},{day:3,outcome:'PENDING',legs:[leg]},{day:4,outcome:'MISS',reference:true,legs:[leg]}],pendingPicks:[leg],privateBalance:99});
 assert.deepEqual(t.days.map(d=>d.day),[1,2]);
 assert.deepEqual(t.pendingPicks,[]);
 assert.equal(t.privateBalance,undefined);
 assert.equal(t.days[0].legs[0].secret,undefined);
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
