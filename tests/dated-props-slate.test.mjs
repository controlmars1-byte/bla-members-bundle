import test from 'node:test';
import assert from 'node:assert/strict';
import {datedPropsView,easternDay,nextEasternMidnight,observeEasternMidnight} from '../site/daily-props/slate.mjs';
const midnight=Date.parse('2026-12-12T05:00:00Z');
const q={source:'approved-fixture',verified:true,mainMarket:true,state:'scheduled',gameId:'sas-bos',playerId:'vw',
 player:'Victor Wembanyama',game:'SAS @ BOS',market:'PTS',side:'over',line:25.5,book:'FixtureBook',odds:1.87,
 tipUTC:'2026-12-13T01:00:00Z',verifiedAt:'2026-12-12T04:57:00Z'};
const view=(rows,now)=>datedPropsView(rows,{now,approvedSources:['approved-fixture']});
test('one source slate swaps exactly once at US Eastern midnight, without copies',()=>{
 const next={...q,gameId:'next',tipUTC:'2026-12-14T01:00:00Z'};
 const rows=[q,next],before=view(rows,midnight-1),after=view(rows,midnight);
 assert.equal(before.today.date,'2026-12-11');assert.equal(before.tomorrow.date,'2026-12-12');
 assert.equal(before.tomorrow.rows.length,1);assert.equal(before.tomorrow.rows[0].odds,1.87);
 assert.deepEqual(after.today.rows,before.tomorrow.rows);assert.equal(after.tomorrow.rows[0].gameId,'next');
 assert.equal(before.nextBoundaryAt,midnight);
 assert.equal(rows.length,2);assert.equal(easternDay(midnight-1),'2026-12-11');
});
test('spring/fall DST boundaries calculate 23- and 25-hour local days',()=>{
 assert.equal(nextEasternMidnight(Date.parse('2026-03-08T05:00:00Z')),Date.parse('2026-03-09T04:00:00Z'));
 assert.equal(nextEasternMidnight(Date.parse('2026-11-01T04:00:00Z')),Date.parse('2026-11-02T05:00:00Z'));
});
test('alternate, unverified, unsupported sources, and closed markets are not shown; stale/missing odds never guessed',()=>{
 const raw=[{...q,id:'alternate',mainMarket:false},{...q,id:'bogus',verified:false},
  {...q,source:'unsupported'},{...q,state:'in_progress'},{...q,market:'Unknown'},
  {...q,book:'Other eligible verified source',odds:null},{...q,market:'REB',odds:1.95,verifiedAt:'2026-12-12T04:24:00Z'}];
 const rows=view(raw,midnight).today.rows;
 assert.equal(rows.length,2);
 assert.equal(rows.every(x=>x.odds===null&&x.quoteStatus==='unavailable'),true);
 assert.equal(view([{...q,verifiedAt:'2026-12-12T06:00:00Z'}],midnight).today.rows.length,0);
});
test('per-book exact-scoped dedup keeps the latest quote and does not hide other side/market/shop',()=>{
 const rows=view([q,{...q,odds:1.94,verifiedAt:'2026-12-12T04:59:00Z'},
  {...q,side:'under'},{...q,book:'Another eligible book'},{...q,market:'3PM'}],midnight).today.rows;
 assert.equal(rows.length,4);assert.equal(rows.find(x=>x.book===q.book&&x.side==='over'&&x.market==='PTS').odds,1.94);
});
test('observer fires once at Eastern midnight and does not duplicate on focus or old timer callback',()=>{
 let now=midnight-1,n=0;const calls=[],timers=new Map();
 const watch=observeEasternMidnight((date,boundary)=>calls.push([date,boundary]),{
   now:()=>now,setTimer:(cb,delay)=>{timers.set(++n,{cb,delay});return n;},clearTimer:id=>timers.delete(id)
 });
 const first=timers.get(n);assert.equal(first.delay,1);
 now=midnight;first.cb();watch.recheck();first.cb();
 assert.deepEqual(calls,[['2026-12-12',midnight+86400000]]);assert.equal(timers.size,1);
 watch.stop();assert.equal(timers.size,0);
});
import {createDatedPropsSource} from '../dated-props-source.mjs';
test('trusted source config is explicit, defaults empty, never exposes unapproved records or fields',()=>{
 for(const [data,sources] of [['',q.source],['bad JSON',q.source],[JSON.stringify([q]),'']]){
  assert.deepEqual(createDatedPropsSource(data,sources)(midnight).today.rows,[]);
 }
 const out=createDatedPropsSource(JSON.stringify([{...q,bookSecret:'do not serialize'},{...q,source:'other',gameId:'ignore'}]),q.source)(midnight);
 assert.equal(out.sourceConfigured,true);assert.equal(out.today.rows.length,1);
 assert.doesNotMatch(JSON.stringify(out),/do not serialize|ignore/);
 assert.equal(out.today.rows[0].quoteExpiresAt,Date.parse(q.verifiedAt)+15*60000);
});
