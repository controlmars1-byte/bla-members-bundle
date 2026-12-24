import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {inCoinTransaction} from '../integrated-virtual-slip.mjs';
import {commitDynamicRun,changeDynamicFutureSource,listDynamicActiveRuns} from '../dynamic-ladder-runs.mjs';
import {settleLadderAttempt} from '../ladder-attempt-settlement.mjs';
import {confirmedProDailyGate} from '../daily-virtual-exposure.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('native PG dynamic run count based on wallet, stable 10-item cursor, exact CAS and zero-debit source swap', {skip:!PG&&'requires disposable PG'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
 const native=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),cut('var PLAY_MAX_LEGS','var playRulesOut'),'({bltPost,playDayStartMs})'].join('\n'),{process:{env:{}}});
 const db=await PG.create(),uid='fixture-many-runs';let now=Date.parse('2026-12-25T02:00:00Z'),seq=0,chain=Promise.resolve(),fault=false,quoteOk=true;
 const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
 const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb)',[k,JSON.stringify(v)]);
 await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});await put('blt/acct/'+uid,{uid,balanceC:0,months:[],playPct:2,promoC:0,adjustC:0});
 const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>{if(fault&&s.startsWith('INSERT')&&p[0]==='ladder/slots/'+uid)throw Error('injected slot persistence failure');return(await db.query(s,p)).rows},close:async()=>{}}),work));chain=go.catch(()=>{});return go};
 const balance=async()=> (await read('blt/acct/'+uid)).balanceC,version=async()=>await read('blt/slip-version/'+uid)||0,rows=async()=>await read('ladder/slots/'+uid)||[];
 const current=async()=>({balance:await balance(),version:await version(),rows:await rows()});
 const ctx={uid,transaction,bltPost:native.bltPost,authorizeAccount:async()=>true,makeId:()=> 'dynamic'+(++seq),clock:()=>now,loadUpcomingSlates:async()=>[],requireDailyExposure:true,dailyExposureGate:x=>confirmedProDailyGate({...x,dayStartMs:native.playDayStartMs(now),now}),resolveFutureSource:async({source})=>source.kind==='top20'&&source.id!=='leader-eligible'?null:{kind:source.kind,id:source.id,verified:true},validateRunSelection:async({entry,quote})=>quote?.verified===true&&entry.nextSource?.kind==='self'};
 const fresh=async key=>({kind:'join-tiffany',expectedVersion:await version(),idempotencyKey:key,entryId:null,slot:null,expectedSlotVersion:0,startCoins:50});
 const pick=n=>({id:'prop'+n,quoteId:'q'+n,kind:'regular',source:'fixture',playerId:String(100+n),gameId:'002260'+String(n).padStart(4,'0'),market:'PTS',side:'over',line:14.5,decimalOdds:1.5,open:true,tipAt:now+100000,expiresAt:now+100000});
 let leg=pick(1);ctx.resolveQuote=async()=>({verified:quoteOk,legs:[leg],combinedQuoteId:null,decimalOdds:1.5,expiresAt:leg.expiresAt});
 const quoteSlip=(destination='ladder',proMinor=0,ladderMinor=0)=>({destination,legs:[leg],combinedQuoteId:null,decimalOdds:1.5,proMode:destination==='both'?'units':null,units:destination==='both'?1:null,expectedProDebitMinor:proMinor,expectedLadderDebitMinor:ladderMinor});
 try{
   await transaction(uow=>native.bltPost(uow,uid,'start',105000,new Date(native.playDayStartMs(now)-1000).toISOString(),{ref:'fixture-start'}));
   const first=await fresh('start-1'),[a,b]=await Promise.all([commitDynamicRun(first,ctx),commitDynamicRun(first,ctx)]);assert.deepEqual(a,b);assert.equal(await balance(),100000);
   const second=await fresh('start-2'),race={...second,idempotencyKey:'race-other'};
   const outcomes=await Promise.allSettled([commitDynamicRun(second,ctx),commitDynamicRun(race,ctx)]);assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
   for(let i=3;i<=20;i++)await commitDynamicRun(await fresh('start-'+i),ctx);
   assert.equal(await balance(),5000);assert.equal((await rows()).length,20);
   const page1=listDynamicActiveRuns(await rows()),page2=listDynamicActiveRuns(await rows(),{afterSlot:page1.nextCursor});
   assert.equal(page1.totalActive,20);assert.deepEqual(page1.items.map(r=>r.slot),Array.from({length:10},(_,i)=>i+1));assert.deepEqual(page2.items.map(r=>r.slot),Array.from({length:10},(_,i)=>11+i));assert.equal(page2.nextCursor,null);
   const run=(await rows())[19],change={entryId:run.entryId,slot:run.slot,expectedVersion:await version(),expectedSlotVersion:run.version,idempotencyKey:'switch-20',source:{kind:'self',id:uid}};
   const before=await current();await assert.rejects(changeDynamicFutureSource({...change,entryId:'wrong'},ctx));await assert.rejects(changeDynamicFutureSource({...change,source:{kind:'top20',id:'not-eligible'}},ctx));
   const c=await changeDynamicFutureSource(change,ctx);assert.deepEqual(await changeDynamicFutureSource(change,ctx),c);assert.equal(c.acknowledgedDebitCoins,0);assert.equal(await balance(),before.balance);
   const ready=(await rows())[19];assert.equal(ready.escrowMinor,run.escrowMinor);assert.equal(ready.lastCompletedLevel,run.lastCompletedLevel);assert.deepEqual(ready.settledStages,run.settledStages);
   const r={kind:'rollover',entryId:run.entryId,slot:20,expectedVersion:await version(),expectedSlotVersion:ready.version,idempotencyKey:'rollover20',startCoins:null,slip:quoteSlip()};
   quoteOk=false;await assert.rejects(commitDynamicRun(r,ctx));quoteOk=true;const rolled=await commitDynamicRun(r,ctx);assert.equal(rolled.acknowledgedDebitCoins,0);assert.equal(await balance(),5000);
   const pending=(await rows())[19];await assert.rejects(changeDynamicFutureSource({...change,idempotencyKey:'pending-change',expectedVersion:await version(),expectedSlotVersion:pending.version},ctx));
   now+=200000;const hit=await settleLadderAttempt({uid,slot:20,entryId:pending.entryId,attemptVersion:pending.version,transaction,clock:()=>now,dynamicRuns:true,loadOfficialFinal:async({gameId})=>({source:'NBA:official-boxscore',verified:true,box:{gameId,gameStatus:3,homeTeam:{players:[{personId:leg.playerId,played:'1',statistics:{points:16}}]},awayTeam:{players:[]}}})});
   assert.equal(hit.escrowMinor,7500);assert.equal(await balance(),5000);
   // 50 remaining, Both needs 50 Ladder + 1 Pro, insufficient. No partial ledger.
   leg=pick(2);const fail={kind:'start-slip',entryId:null,slot:null,expectedSlotVersion:0,expectedVersion:await version(),idempotencyKey:'both-insufficient',startCoins:50,slip:quoteSlip('both',100,5000)};
   const checkpoint=await current();await assert.rejects(commitDynamicRun(fail,ctx),/Insufficient/);assert.deepEqual(await current(),checkpoint);
   const single={...fail,idempotencyKey:'start-21',slip:quoteSlip('ladder',0,5000)};
   fault=true;await assert.rejects(commitDynamicRun(single,ctx),/injected/);fault=false;assert.deepEqual(await current(),checkpoint);
   const last=await commitDynamicRun(single,ctx);assert.equal(last.stage.slot,21);assert.equal(await balance(),0);
   await assert.rejects(commitDynamicRun(await fresh('start-22'),ctx));assert.equal((await rows()).length,21);
 }finally{await db.close()}
});
