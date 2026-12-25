import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {inCoinTransaction,commitIntegratedVirtualSlip} from '../integrated-virtual-slip.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('isolated PG: Both commits two distinct debits once; full rollback; slot escrow; two-alt rules and Kelly gated',{skip:!PG&&'requires disposable PG'},async()=>{
  const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
  const bltPost=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),'bltPost'].join('\n'));
  const db=await PG.create();
  let seq=0,serial=Promise.resolve(),fault=false,now=Date.parse('2026-12-24T02:00:00Z'),quoteMode='regular',calibrated=false;
  const uid='fixture';const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
  const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
  await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
  await put('blt/acct/'+uid,{uid,balanceC:50000,months:[],playPct:3});
  const l1={id:'p1',quoteId:'q1',line:14.5,decimalOdds:1.5,playerId:'123',gameId:'0022600101',market:'PTS',side:'over',source:'fixture',open:true,kind:'regular',tipAt:now+500000,expiresAt:now+500000};
  const l2={...l1,id:'p2',quoteId:'q2',playerId:'456',line:8.5,decimalOdds:1.6};
  const req={destination:'both',slot:1,expectedVersion:0,expectedSlotVersion:0,idempotencyKey:'key1',legs:[l1],combinedQuoteId:null,decimalOdds:1.5,proMode:'units',units:1.5,ladderAction:'fresh',ladderEntryCoins:50,expectedProDebitMinor:2250,expectedLadderDebitMinor:5000};
  const ctx={uid,clock:()=>now,bltPost,makeId:()=> 'id'+(++seq),authorizeAccount:async()=>true,
    resolveQuote:async({quoteIds})=>{
      const multi=quoteMode==='alt';
      return {verified:true,legs:multi?[{...l1,kind:'alt'},{...l2,kind:'alt'}]:[l1],expiresAt:l1.expiresAt,decimalOdds:multi?2.4:1.5,combinedQuoteId:multi?'multi':null,jointProbability:.6,probabilityCalibrated:calibrated,probabilitySource:'fixture'};
    },
    transaction:work=>{const go=serial.then(()=>inCoinTransaction(async()=>({query:async(sql,p)=>{
      if(fault&&sql.startsWith('INSERT')&&p[0]==='ladder/slots/'+uid)throw Error('inject ladder write');
      return (await db.query(sql,p)).rows;
    },close:async()=>{}}),work));serial=go.catch(()=>{});return go}
  };
  const go=r=>commitIntegratedVirtualSlip(r,ctx);
  try{
    await assert.rejects(go({...req,decimalOdds:1.49,legs:[{...l1,decimalOdds:1.49}]}),/at least 1.50/);
    fault=true;await assert.rejects(go(req),/inject/);fault=false;
    assert.equal((await read('blt/acct/'+uid)).balanceC,50000);
    assert.equal(await read('blt/slips/'+uid),undefined);assert.equal(await read('ladder/slots/'+uid),undefined);
    assert.equal(await read('blt/slip-receipt/'+uid+'/key1'),undefined);
    const [a,b]=await Promise.all([go(req),go(req)]);assert.deepEqual(a,b);
    assert.equal(a.acknowledgedDebitCoins,72.5);assert.equal(a.debits.proMinor,2250);assert.equal(a.debits.ladderMinor,5000);
    assert.notEqual(a.debits.proTxId,a.debits.ladderTxId);assert.equal(a.acknowledgedSlotVersion,1);
    assert.equal((await read('blt/acct/'+uid)).balanceC,42750);
    assert.equal((await read('blt/tx/'+uid+'/2026-12')).length,2);
    await assert.rejects(go({...req,units:1}),/changed intent/);
    await assert.rejects(go({...req,idempotencyKey:'new',expectedVersion:1}),/Maximum|occupied/);
    const slots=await read('ladder/slots/'+uid);
    // Fixture represents a separately confirmed settled slot escrow and readiness;
    // no result synthesized by this transaction.
    slots[0]={...slots[0],status:'ready',escrowMinor:7500,lastCompletedLevel:1};
    await put('ladder/slots/'+uid,slots);
    const next={...req,destination:'ladder',expectedVersion:1,expectedSlotVersion:1,idempotencyKey:'stage',proMode:null,units:null,expectedProDebitMinor:0,ladderAction:'stage',ladderEntryCoins:null,expectedLadderDebitMinor:0};
    const roll=await go(next);assert.equal(roll.acknowledgedDebitCoins,0);assert.equal(roll.debits.ladderTxId,null);assert.equal(roll.stage.stakeMinor,7500);assert.equal(roll.stage.stage,2);
    assert.equal((await read('blt/acct/'+uid)).balanceC,42750);
    const pro={...req,destination:'pro',slot:null,expectedSlotVersion:null,expectedVersion:2,idempotencyKey:'alt',ladderAction:null,ladderEntryCoins:null,expectedLadderDebitMinor:0,proMode:'units',units:2,expectedProDebitMinor:2565,legs:[l1,l2],combinedQuoteId:'multi',decimalOdds:2.4};
    await assert.rejects(go(pro));
    quoteMode='alt';
    await assert.rejects(go({...pro,legs:[l1],combinedQuoteId:null,decimalOdds:1.5}));
    await assert.rejects(go({...pro,proMode:'kelly-half',units:null}),/Calibrated/);
    await assert.rejects(go({...pro,units:2.01}),/between/);
    const pair=await go(pro);assert.equal(pair.acknowledgedDebitCoins,25.65);
    const updated=await read('blt/acct/'+uid);
    calibrated=true;
    const f=(.6*2.4-1)/(2.4-1)*.5;
    const k=await go({...pro,expectedVersion:3,idempotencyKey:'kelly',proMode:'kelly-half',units:null,expectedProDebitMinor:Math.floor(updated.balanceC*f)});
    assert.equal(k.debits.proMinor,Math.floor(updated.balanceC*f));assert.equal(k.debits.ladderMinor,0);
    // Full Kelly uses independently calibrated fixture probability, never leg product.
const balance=(await read('blt/acct/'+uid)).balanceC;
const full=await go({...pro,expectedVersion:4,idempotencyKey:'kelly-full',proMode:'kelly-full',units:null,expectedProDebitMinor:Math.floor(balance*((.6*2.4-1)/(2.4-1)))});
assert.equal(full.debits.proMinor,Math.floor(balance*((.6*2.4-1)/(2.4-1))));
quoteMode='regular';
const fresh={...next,idempotencyKey:'slot',expectedSlotVersion:0,ladderAction:'fresh',ladderEntryCoins:50,expectedLadderDebitMinor:5000};
let version=5;
for(let slot=2;slot<=5;slot++){
  await go({...fresh,idempotencyKey:'slot'+slot,slot,expectedVersion:version++});
}
assert.equal((await read('ladder/slots/'+uid)).length,5);
await assert.rejects(go({...fresh,idempotencyKey:'sixth',slot:6,expectedVersion:version}));
await assert.rejects(go({...fresh,idempotencyKey:'occupied',slot:5,expectedVersion:version}),/occupied/);
const low='low';await put('blt/acct/'+low,{uid:low,balanceC:4000,months:[],playPct:3});
await assert.rejects(commitIntegratedVirtualSlip({...req,idempotencyKey:'low-funds',expectedProDebitMinor:180},{...ctx,uid:low}),/Insufficient/);
assert.equal((await read('blt/acct/'+low)).balanceC,4000);
assert.equal(await read('blt/tx/'+low+'/2026-12'),undefined);
assert.equal(await read('ladder/slots/'+low),undefined);
const lower={...l1,decimalOdds:1.49};
const onlyPro=await commitIntegratedVirtualSlip({...req,destination:'pro',slot:null,expectedSlotVersion:null,idempotencyKey:'low-pro',legs:[lower],decimalOdds:1.49,proMode:'units',units:1,expectedProDebitMinor:120,ladderAction:null,ladderEntryCoins:null,expectedLadderDebitMinor:0},{...ctx,uid:low,resolveQuote:async()=>({verified:true,legs:[lower],expiresAt:lower.expiresAt,decimalOdds:1.49,combinedQuoteId:null})});
assert.equal(onlyPro.acknowledgedDebitCoins,1.2);
quoteMode='alt';
now+=600000;
await assert.rejects(go({...pro,expectedVersion:version,idempotencyKey:'expired'}),/locked/);
  }finally{await db.close()}
});
