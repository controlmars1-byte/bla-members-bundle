import test from 'node:test';
import assert from 'node:assert/strict';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';
const hit={grade:'hit',player:'Public example',line:17.5,finalStat:18,secret:'no'};
const miss={grade:'miss',player:'Public example 2',line:19.5,finalStat:17};
const pending={grade:'pending',player:'must not disclose'};
test('guest scorecard projects only settled hit/miss, never pending or private fields',()=>{
 const data={allResults:[hit,miss,pending,{grade:'void'}],hits:[hit],secret:'no',signalsBreakdown:{King:{available:true,allResults:[hit,pending]},Private:{available:true,allResults:[pending]}}};
 const x=guestSettledScorecard(data);
 assert.equal(x.allResults.length,2);
 assert.equal(x.summary.decided,2);
 assert.equal(x.summary.hitRatePct,50);
 assert.equal(x.signalsBreakdown.King.summary.pending,0);
 assert.equal(x.signalsBreakdown.King.hits.length,1);
 assert.equal(x.signalsBreakdown.Private,undefined);
 assert.equal(x.allResults[0].secret,undefined);
 assert.ok(!JSON.stringify(x).includes('must not disclose'));
 assert.equal(data.allResults.length,4);
});
test('missing or unavailable source produces no invented results',()=>{
 const x=guestSettledScorecard(null);
 assert.equal(x.summary.hitRatePct,null);
 assert.deepEqual(x.allResults,[]);
});
