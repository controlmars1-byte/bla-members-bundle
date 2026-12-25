import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {inCoinTransaction,commitIntegratedVirtualSlip} from '../integrated-virtual-slip.mjs';
import {confirmedProDailyGate,readProDailyLedger} from '../daily-virtual-exposure.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('real disposable ledger: 10% fixed opening cap, voids count, Both atomic, replay not counted', {skip:!PG&&'requires disposable PG'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
 const native=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),cut('var PLAY_MAX_LEGS','var playRulesOut'),'({bltPost,playDayStartMs})'].join('\n'),{process:{env:{}}});
 const db=await PG.create(),uid='fixture';let now=Date.parse('2026-12-25T02:00:00Z'),seq=0,chain=Promise.resolve();
 const dayStartMs=native.playDayStartMs(now);
 const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
 const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
 await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 await put('blt/acct/'+uid,{uid,balanceC:0,months:[],playPct:2,promoC:0,adjustC:0});
 const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>(await db.query(s,p)).rows,close:async()=>{}}),work));chain=go.catch(()=>{});return go};
 const pick=n=>({id:'prop'+n,quoteId:'q'+n,kind:'regular',source:'fixture',playerId:String(100+n),gameId:'002260'+String(n).padStart(4,'0'),market:'PTS',side:'over',line:14.5,decimalOdds:1.5,open:true,tipAt:now+100000,expiresAt:now+100000});
 try{
   await transaction(async uow=>{
     await native.bltPost(uow,uid,'start',50000,new Date(dayStartMs-1000).toISOString(),{ref:'start:fixture'});
     const slips=[];
     for(let n=1;n<=4;n++){
       const id='prior'+n,at=new Date(dayStartMs+n*1000).toISOString();
       await native.bltPost(uow,uid,'stake',-1000,at,{slipId:id,ref:'stake:'+id,audit:{source:'Pro Bettor'}});
       await native.bltPost(uow,uid,'void',1000,at,{slipId:id,ref:'void:'+id});
       slips.push({id,uid,kind:'single',createdAt:at,stakeC:1000,status:'void',pro:{units:1},legs:[pick(n)]});
     }
     uow.put('blt/slips/'+uid,slips);
   });
   const history=await transaction(async uow=>readProDailyLedger({uow,uid,account:await uow.get('blt/acct/'+uid),dayStartMs,now}));
   assert.equal(history.openingSettledMinor,50000);assert.equal(history.accepted.length,4);
   const req={destination:'both',slot:1,expectedVersion:0,expectedSlotVersion:0,idempotencyKey:'both',legs:[pick(5)],combinedQuoteId:null,decimalOdds:1.5,proMode:'units',units:1,ladderAction:'fresh',ladderEntryCoins:50,expectedProDebitMinor:1000,expectedLadderDebitMinor:5000};
   const ctx={uid,transaction,clock:()=>now,bltPost:native.bltPost,makeId:()=> 'id'+(++seq),authorizeAccount:async()=>true,
     resolveQuote:async({selectionIds})=>{const n=Number(selectionIds[0].replace('prop',''));return {verified:true,legs:[pick(n)],combinedQuoteId:null,decimalOdds:1.5,expiresAt:now+100000}},
     requireDailyExposure:true,dailyExposureGate:args=>confirmedProDailyGate({...args,dayStartMs,now})};
   const [a,b]=await Promise.all([commitIntegratedVirtualSlip(req,ctx),commitIntegratedVirtualSlip(req,ctx)]);
   assert.deepEqual(a,b);assert.equal(a.debits.proMinor,1000);assert.equal(a.debits.ladderMinor,5000);
   assert.equal((await read('blt/acct/'+uid)).balanceC,44000);
   const next={...req,destination:'pro',slot:null,expectedSlotVersion:null,expectedVersion:1,idempotencyKey:'over',legs:[pick(6)],ladderAction:null,ladderEntryCoins:null,expectedLadderDebitMinor:0,expectedProDebitMinor:880};
   await assert.rejects(commitIntegratedVirtualSlip(next,ctx),/Daily 10%/);
   assert.equal((await read('blt/acct/'+uid)).balanceC,44000);
   assert.equal((await read('blt/slips/'+uid)).length,5);assert.equal((await read('ladder/slots/'+uid)).length,1);
   assert.equal(await read('blt/slip-receipt/'+uid+'/over'),undefined);
   const alt1={...pick(7),kind:'alt'},alt2={...pick(8),kind:'alt'};
   for(const mode of ['kelly-full','kelly-half']){
     const fraction=(.65*2.2-1)/(2.2-1)*(mode==='kelly-half'?.5:1);
     const k={...next,idempotencyKey:mode,legs:[alt1,alt2],combinedQuoteId:'verified-combined',decimalOdds:2.2,proMode:mode,units:null,expectedProDebitMinor:Math.floor(44000*fraction)};
     const kctx={...ctx,resolveQuote:async()=>({verified:true,legs:[alt1,alt2],combinedQuoteId:'verified-combined',decimalOdds:2.2,expiresAt:now+100000,probabilityCalibrated:true,jointProbability:.65,probabilitySource:'fixture'})};
     await assert.rejects(commitIntegratedVirtualSlip(k,kctx),/Daily 10%/);
     assert.equal(await read('blt/slip-receipt/'+uid+'/'+mode),undefined);
   }
   const after=await transaction(async uow=>confirmedProDailyGate({uow,uid,account:await uow.get('blt/acct/'+uid),proMinor:0,ladderMinor:0,dayStartMs,now}));
   assert.equal(after.capMinor,5000);assert.equal(after.usedMinor,5000);assert.equal(after.remainingMinor,0);
 }finally{await db.close()}
});
