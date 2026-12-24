import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {inCoinTransaction,commitIntegratedVirtualSlip} from '../integrated-virtual-slip.mjs';
import {commitFreshTiffanyEntry} from '../fresh-tiffany-ladder-entry.mjs';
import {attachWaitingTiffanyPick,settleLadderAttempt} from '../ladder-attempt-settlement.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('isolated playable Ladder path: fresh 50, waiting, exact simulated final VOID/HIT/LOSS, rollover, four-win & ten-level hold',{skip:!PG&&'requires disposable PG'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
 const bltPost=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),'bltPost'].join('\n'));
 const db=await PG.create(),uid='fixture';let now=Date.parse('2026-12-24T02:00:00Z'),seq=0,chain=Promise.resolve(),fault=false;
 const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
 const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
 await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});await put('blt/acct/'+uid,{uid,balanceC:50000,months:[],playPct:2});
 const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>{
   if(fault&&s.startsWith('INSERT')&&p[0]==='ladder/slots/'+uid)throw Error('injected settlement slot save failure');
   return (await db.query(s,p)).rows;
 },close:async()=>{}}),work));chain=go.catch(()=>{});return go};
 let leg,quote,published,points=16,played='1',boxIdMismatch=false;
 const setPick=(n,odds=1.5)=>{
  leg={id:'prop'+n,quoteId:'q'+n,line:14.5,decimalOdds:odds,playerId:'123',gameId:'002260'+String(n).padStart(4,'0'),market:'PTS',side:'over',kind:'regular',source:'fixture',open:true,tipAt:now+100000,expiresAt:now+100000};
  quote={verified:true,legs:[leg],expiresAt:leg.expiresAt,decimalOdds:odds,combinedQuoteId:null};
  published={source:'tiffany_ai',status:'PENDING',scheduleVerified:true,scheduleComplete:true,slateId:'slate'+n,earliestTipAt:leg.tipAt,officialGameIds:[leg.gameId],selections:[leg],combinedQuoteId:null,decimalOdds:odds};
 };
 setPick(1);const ctx={uid,transaction,bltPost,clock:()=>now,makeId:()=> 'id'+(++seq),authorizeAccount:async()=>true,
   resolveQuote:async()=>quote,loadUpcomingSlates:async()=>[]};
 const slot=async(n=1)=>(await read('ladder/slots/'+uid)).find(x=>x.slot===n);
 const version=async()=>await read('blt/slip-version/'+uid);
 const loadFinal=async({gameId})=>({source:'NBA:official-boxscore',verified:true,box:{gameId:boxIdMismatch?'0022609999':gameId,gameStatus:3,homeTeam:{players:[{personId:'123',played,statistics:{points}}]},awayTeam:{players:[]}}});
 const settle=async(entry)=>settleLadderAttempt({uid,slot:entry.slot,entryId:entry.entryId,attemptVersion:entry.version,transaction,clock:()=>now,loadOfficialFinal:loadFinal});
 const next=async(n,entrySlot=1)=>{
   const current=await slot(entrySlot);setPick(n);
   return commitIntegratedVirtualSlip({destination:'ladder',slot:entrySlot,expectedVersion:await version(),expectedSlotVersion:current.version,idempotencyKey:'stage'+entrySlot+'-'+n,legs:[leg],combinedQuoteId:null,decimalOdds:leg.decimalOdds,proMode:null,units:null,ladderAction:'stage',ladderEntryCoins:null,expectedProDebitMinor:0,expectedLadderDebitMinor:0},ctx);
 };
 try{
   const first=await commitFreshTiffanyEntry({slot:1,startCoins:50,idempotencyKey:'fresh',expectedVersion:0,expectedSlotVersion:0,source:'tiffany_ai'},ctx);
   assert.equal(first.acknowledgedDebitCoins,50);assert.equal((await read('blt/acct/'+uid)).balanceC,45000);
   const attach=()=>attachWaitingTiffanyPick({uid,slot:1,expectedVersion:1,expectedSlotVersion:1,idempotencyKey:'attach',transaction,clock:()=>now,loadPublishedPick:async()=>published,resolveQuote:ctx.resolveQuote});
   const goodQuote=quote,goodPublished=published;
   quote={...quote,decimalOdds:1.49,legs:[{...leg,decimalOdds:1.49}]};published={...published,decimalOdds:1.49,selections:[{...leg,decimalOdds:1.49}]};assert.deepEqual(await attach(),{ok:false,waiting:true});
   quote=goodQuote;published=goodPublished;
   published.earliestTipAt=now-1;assert.deepEqual(await attach(),{ok:false,waiting:true});
   published.earliestTipAt=now+100000;const a=await attach();assert.equal(a.acknowledgedDebitCoins,0);assert.deepEqual(await attach(),a);assert.equal((await slot()).stage,1);
   let entry=await slot();now+=200000;boxIdMismatch=true;assert.match((await settle(entry)).reason,/Exact/);boxIdMismatch=false;
   played='0';const v=await settle(entry);assert.equal(v.outcome,'VOID');assert.equal(v.escrowMinor,5000);assert.equal(v.lastCompletedLevel,0);assert.deepEqual(await settle(entry),v);
   assert.equal((await slot()).settledAttempts.length,1);assert.equal((await slot()).settledStages.length,0);
   played='1';await next(2);entry=await slot();assert.equal(entry.stage,1);
   now+=200000;fault=true;await assert.rejects(settle(entry),/injected/);fault=false;
   assert.equal((await slot()).escrowMinor,5000);
   const [h,r]=await Promise.all([settle(entry),settle(entry)]);assert.deepEqual(h,r);assert.equal(h.outcome,'HIT');assert.equal(h.escrowMinor,7500);assert.equal(h.lastCompletedLevel,1);
   for(let level=2;level<=10;level++){
     await next(level+1);entry=await slot();assert.equal(entry.stage,level);assert.equal(entry.stakeMinor,entry.escrowMinor);
     now+=200000;const hit=await settle(entry);assert.equal(hit.lastCompletedLevel,level);assert.equal(hit.cashoutEligible,level>=4);
   }
   assert.equal((await slot()).status,'completed_pending_release');assert.equal((await slot()).settledStages.length,10);
   // No automatic payout to wallet even after 10 verified synthetic hits.
   assert.equal((await read('blt/acct/'+uid)).balanceC,45000);assert.equal((await read('blt/tx/'+uid+'/2026-12')).length,1);
   await assert.rejects(next(12));
   const second=await commitFreshTiffanyEntry({slot:2,startCoins:100,idempotencyKey:'fresh2',expectedVersion:await version(),expectedSlotVersion:0,source:'tiffany_ai'},ctx);
   assert.equal(second.acknowledgedDebitCoins,100);
   setPick(20);const attach2=await attachWaitingTiffanyPick({uid,slot:2,expectedVersion:await version(),expectedSlotVersion:1,idempotencyKey:'attach2',transaction,clock:()=>now,loadPublishedPick:async()=>published,resolveQuote:ctx.resolveQuote});
   assert.equal(attach2.acknowledgedDebitCoins,0);points=3;now+=200000;const loss=await settle(await slot(2));assert.equal(loss.outcome,'LOSS');assert.equal(loss.escrowMinor,0);
   assert.equal((await read('blt/acct/'+uid)).balanceC,35000);assert.equal((await read('blt/tx/'+uid+'/2026-12')).length,2);
 }finally{await db.close()}
});
