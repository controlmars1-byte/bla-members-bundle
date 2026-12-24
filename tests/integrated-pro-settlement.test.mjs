import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {inCoinTransaction,commitIntegratedVirtualSlip} from '../integrated-virtual-slip.mjs';
import {settleIntegratedPro,exactOfficialLegResult} from '../integrated-pro-settlement.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
const l={id:'one',quoteId:'q1',line:14.5,decimalOdds:1.5,playerId:'123',gameId:'0022600101',market:'PTS',side:'over',kind:'alt',source:'fixture',open:true};
const other={...l,id:'two',quoteId:'q2',line:8.5,decimalOdds:1.6,playerId:'456',gameId:'0022600102'};
const box=(leg,points,played='1')=>({gameId:leg.gameId,gameStatus:3,homeTeam:{players:[{personId:leg.playerId,played,statistics:{points}}]},awayTeam:{players:[]}});
test('exact official result refuses missing/ambiguous identity, not-final or incomplete stat',()=>{
  assert.equal(exactOfficialLegResult(l,box(l,20)).result,'WON');
  assert.equal(exactOfficialLegResult(l,box(l,10)).result,'LOST');
  assert.equal(exactOfficialLegResult(l,box(l,null,'0')).result,'VOID');
  for(const b of [{...box(l,20),gameId:other.gameId},{...box(l,20),gameStatus:2},box(other,20),
    box(l,undefined),{...box(l,20),homeTeam:{players:[...box(l,20).homeTeam.players,...box(l,20).homeTeam.players]}}])assert.equal(exactOfficialLegResult(l,b),null);
});
test('actual PG: accepted combined price, final exact IDs, rollback, one settlement receipt on replay',{skip:!PG&&'requires disposable PG'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
 const bltPost=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),'bltPost'].join('\n'));
 const db=await PG.create(),uid='fixture';let now=Date.parse('2026-12-24T02:00:00Z'),seq=0,chain=Promise.resolve(),fault=false;
 const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
 const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
 await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});
 await put('blt/acct/'+uid,{uid,balanceC:50000,months:[],playPct:3});
 const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>{
   if(fault&&s.startsWith('INSERT')&&p[0]==='blt/slips/'+uid)throw Error('injected settlement history failure');
   return (await db.query(s,p)).rows;
 },close:async()=>{}}),work));chain=go.catch(()=>{});return go};
 const qlegs=[l,other].map(x=>({...x,tipAt:now+100000,expiresAt:now+100000}));
 const req={destination:'pro',slot:null,expectedSlotVersion:null,expectedVersion:0,idempotencyKey:'pair',legs:[l,other],combinedQuoteId:'combined',decimalOdds:2.2,proMode:'units',units:2,ladderAction:null,ladderEntryCoins:null,expectedLadderDebitMinor:0,expectedProDebitMinor:3000};
 const ctx={uid,transaction,bltPost,clock:()=>now,makeId:()=> 'id'+(++seq),authorizeAccount:async()=>true,resolveQuote:async()=>({verified:true,legs:qlegs,expiresAt:now+100000,decimalOdds:2.2,combinedQuoteId:'combined'})};
 try{
   await commitIntegratedVirtualSlip(req,ctx);const slip=(await read('blt/slips/'+uid))[0];
   assert.equal((await read('blt/acct/'+uid)).balanceC,47000);
   now+=300000;let snapshots=[box(l,20),box(other,10,'0')];
   const settle=()=>settleIntegratedPro({uid,slipId:slip.id,transaction,bltPost,clock:()=>now,loadOfficialFinal:async({gameId})=>({source:'NBA:official-boxscore',verified:true,box:snapshots.find(x=>x.gameId===gameId)})});
   assert.match((await settle()).reason,/partial-void/);assert.equal((await read('blt/acct/'+uid)).balanceC,47000);
   snapshots=[box(l,20),box(other,10)];fault=true;await assert.rejects(settle(),/injected/);fault=false;
   assert.equal((await read('blt/acct/'+uid)).balanceC,47000);assert.equal((await read('blt/slips/'+uid))[0].status,'open');
   const [a,b]=await Promise.all([settle(),settle()]);assert.deepEqual(a,b);
   assert.equal(a.payoutMinor,6600);assert.equal(a.pnlMinor,3600);assert.equal(a.outcome,'WON');assert.equal(a.acknowledgedVersion,2);
   assert.equal((await read('blt/acct/'+uid)).balanceC,53600); // accepted 2.20, not 1.5*1.6=2.40
   assert.equal((await read('blt/tx/'+uid+'/2026-12')).length,2);
   assert.equal((await read('blt/slips/'+uid))[0].settlement.txId,a.txId);
 }finally{await db.close()}
});
