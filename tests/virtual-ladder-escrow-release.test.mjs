import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {inCoinTransaction,commitIntegratedVirtualSlip} from '../integrated-virtual-slip.mjs';
import {settleLadderAttempt} from '../ladder-attempt-settlement.mjs';
import {releaseVirtualLadderEscrow} from '../virtual-ladder-escrow-release.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('verified Level10 only completion releases virtual escrow once; early, corrupted or partial history and rollback fail closed',{skip:!PG&&'requires isolated PGlite'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
 const bltPost=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),'bltPost'].join('\n'));
 const db=await PG.create(),uid='virtual-level10-fixture';let now=Date.parse('2026-12-24T02:00:00Z'),seq=0,chain=Promise.resolve(),fault=false;
 const get=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
 const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
 await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});await put('blt/acct/'+uid,{uid,balanceC:0,months:[],playPct:2});
 const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>{if(fault&&s.startsWith('INSERT')&&p[0]==='ladder/slots/'+uid)throw Error('fixture release slot write failed');return(await db.query(s,p)).rows},close:async()=>{}}),work));chain=go.catch(()=>{});return go};
 const entry=async()=> (await get('ladder/slots/'+uid))[0],version=async()=>await get('blt/slip-version/'+uid)||0,balance=async()=> (await get('blt/acct/'+uid)).balanceC;
 const ctx={uid,transaction,bltPost,clock:()=>now,makeId:()=> 'release-fixture-'+(++seq),authorizeAccount:async()=>true};
 let amount=5000;const releaseReq=async()=>{const e=await entry();return {entryId:e.entryId,slot:1,expectedVersion:await version(),expectedSlotVersion:e.version,idempotencyKey:'completion',reason:'completion'}};
 try{
   await transaction(uow=>bltPost(uow,uid,'start',50000,new Date(now-1000).toISOString(),{ref:'fixture-start'}));
   for(let level=1;level<=10;level++){
     const leg={id:'prop'+level,quoteId:'q'+level,line:14.5,decimalOdds:1.5,playerId:'123',gameId:'002260'+String(level).padStart(4,'0'),market:'PTS',side:'over',kind:'regular',source:'fixture',open:true,tipAt:now+100000,expiresAt:now+100000};
     const req={destination:'ladder',slot:1,expectedVersion:await version(),expectedSlotVersion:level===1?0:(await entry()).version,idempotencyKey:'stage'+level,legs:[leg],combinedQuoteId:null,decimalOdds:1.5,proMode:null,units:null,ladderAction:level===1?'fresh':'stage',ladderEntryCoins:level===1?50:null,expectedProDebitMinor:0,expectedLadderDebitMinor:level===1?5000:0};
     await commitIntegratedVirtualSlip(req,{...ctx,resolveQuote:async()=>({verified:true,legs:[leg],expiresAt:leg.expiresAt,decimalOdds:1.5,combinedQuoteId:null})});
     if(level===10)await assert.rejects(releaseVirtualLadderEscrow(await releaseReq(),ctx),/not eligible/);
     const e=await entry();now+=200000;
     const settled=await settleLadderAttempt({uid,slot:1,entryId:e.entryId,attemptVersion:e.version,transaction,clock:()=>now,loadOfficialFinal:async({gameId})=>({source:'NBA:official-boxscore',verified:true,box:{gameId,gameStatus:3,homeTeam:{players:[{personId:'123',played:'1',statistics:{points:16}}]},awayTeam:{players:[]}}})});
     amount=Math.round(amount*1.5);assert.equal(settled.escrowMinor,amount);assert.equal(await balance(),45000);
     if(level===4){await assert.rejects(releaseVirtualLadderEscrow({...await releaseReq(),reason:'after-four'},ctx),/Invalid/);await assert.rejects(releaseVirtualLadderEscrow(await releaseReq(),ctx),/not eligible/)}
   }
   const e=await entry();assert.equal(e.lastCompletedLevel,10);assert.equal(e.status,'completed_pending_release');
   const request=await releaseReq(),copy=structuredClone(e);e.settledStages[5].returnMinor+=1;await put('ladder/slots/'+uid,[e]);await assert.rejects(releaseVirtualLadderEscrow(request,ctx),/inconsistent/);await put('ladder/slots/'+uid,[copy]);
   fault=true;await assert.rejects(releaseVirtualLadderEscrow(request,ctx),/fixture release/);fault=false;assert.equal(await balance(),45000);assert.equal((await entry()).escrowMinor,amount);
   const [a,b]=await Promise.all([releaseVirtualLadderEscrow(request,ctx),releaseVirtualLadderEscrow(request,ctx)]);assert.deepEqual(a,b);assert.equal(a.virtualOnly,true);assert.equal(a.releasedMinor,amount);assert.equal(await balance(),45000+amount);assert.equal((await entry()).escrowMinor,0);assert.equal((await entry()).status,'released');
   const journal=await get('blt/tx/'+uid+'/2026-12');assert.equal(journal.filter(t=>t.type==='ladder-release').length,1);
   await assert.rejects(releaseVirtualLadderEscrow({...request,idempotencyKey:'changed'},ctx),/already released/);
 }finally{await db.close()}
});
