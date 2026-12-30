import test from 'node:test';
import assert from 'node:assert/strict';
import {commitCoinSlip, inCoinTransaction} from '../funded-coin-server.mjs';
const copy=structuredClone;
const leg={id:'p1',quoteId:'q1',line:14.5,decimalOdds:1.5};
const req={destination:'pro',slot:null,idempotencyKey:'k',expectedVersion:0,debitMinor:5000,combinedQuoteId:null,decimalOdds:1.5,legs:[leg]};
function fixture(){
  let data=new Map([['blt/acct/test',{balanceC:10000}]]);
  let serial=Promise.resolve();
  const ctx={
    uid:'test',clock:()=>1000,
    transaction:work=>{
      const go=serial.then(async()=>{
        const map=copy(data),uow={get:async(k,d=null)=>map.has(k)?map.get(k):typeof d==='function'?d():d,put:(k,v)=>map.set(k,v)};
        const value=await work(uow);data=map;return value;
      });serial=go.catch(()=>{});return go;
    },
    resolveQuote:async()=>({verified:true,source:'fixture',legs:[{...leg,playerId:'a',eventId:'game',open:true,kind:'regular',expiresAt:2000,tipAt:3000}],decimalOdds:1.5,expiresAt:2000}),
    prepareDestination:async()=>({destination:'pro',slot:null,locked:false,debitMinor:5000,slipId:'s',stage:uow=>uow.put('fixture/entry',{id:'s'})}),
    bltPost:async(uow,uid,type,amountC,iso,{slipId})=>{
      const a=await uow.get('blt/acct/'+uid);a.balanceC+=amountC;uow.put('blt/acct/'+uid,a);
      return {id:'tx',uid,amountC,slipId};
    }
  };return {ctx, data:()=>data};
}
test('concurrent retry returns one receipt and only one debit, including after cutoff',async()=>{
  const f=fixture();const [a,b]=await Promise.all([commitCoinSlip(req,f.ctx),commitCoinSlip(req,f.ctx)]);
  assert.deepEqual(a,b);assert.equal(a.acknowledgedDebitCoins,50);assert.equal(a.acknowledgedVersion,1);
  assert.equal(f.data().get('blt/acct/test').balanceC,5000);
  f.ctx.clock=()=>4000;assert.deepEqual(await commitCoinSlip(req,f.ctx),a);
  await assert.rejects(commitCoinSlip({...req,debitMinor:1000},f.ctx),/different request/);
});
test('concurrent different requests at one version do not double spend',async()=>{
  const f=fixture();const results=await Promise.allSettled(['a','b'].map(idempotencyKey=>commitCoinSlip({...req,idempotencyKey},f.ctx)));
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(f.data().get('blt/acct/test').balanceC,5000);
});
for(const [label,change] of [
  ['stale quote',f=>f.ctx.clock=()=>2000],
  ['missing provider price',f=>f.ctx.resolveQuote=async()=>null],
  ['altered reported price',f=>f.ctx.resolveQuote=async()=>({verified:false})],
  ['locked slot',f=>f.ctx.prepareDestination=async()=>({locked:true})],
  ['unsupported Both',f=>f.ctx.prepareDestination=async()=>null],
  ['debit stage failure',f=>f.ctx.bltPost=async()=>{throw Error('fixture failure')}],
  ['misreported debit',f=>f.ctx.bltPost=async()=>({id:'tx',uid:'test',amountC:-4999,slipId:'s'})]
]){
  test(label+' leaves receipt, balance and entry untouched',async()=>{
    const f=fixture();change(f);const before=copy(f.data());
    await assert.rejects(commitCoinSlip(label==='unsupported Both'?{...req,destination:'both',slot:3}:req,f.ctx));assert.deepEqual(f.data(),before);
  });
}
test('two distinct alts need a verified matching combined price, not product',async()=>{
  const f=fixture(),other={id:'p2',quoteId:'q2',line:10,decimalOdds:1.3};
  const alt={...req,combinedQuoteId:'bundle',decimalOdds:1.72,legs:[leg,other]};
  const legs=alt.legs.map((x,i)=>({...x,playerId:'a'+i,eventId:'game',kind:'alt',open:true,expiresAt:2000,tipAt:3000}));
  f.ctx.resolveQuote=async()=>({verified:true,source:'fixture',legs,expiresAt:2000,decimalOdds:1.72,combinedQuoteId:'different'});
  await assert.rejects(commitCoinSlip(alt,f.ctx));assert.equal(f.data().size,1);
  f.ctx.resolveQuote=async()=>({verified:true,source:'fixture',legs,expiresAt:2000,decimalOdds:1.72,combinedQuoteId:'bundle'});
  legs[1].playerId=legs[0].playerId;await assert.rejects(commitCoinSlip(alt,f.ctx));legs[1].playerId='b';
  assert.equal((await commitCoinSlip(alt,f.ctx)).acknowledgedVersion,1);
});
test('PG adapter emits no receipt after failed COMMIT and closes its dedicated connection',async()=>{
  const calls=[];
  const db={query:async sql=>{calls.push(sql);if(sql==='COMMIT')throw Error('commit outcome unknown');return []},close:()=>calls.push('close')};
  await assert.rejects(inCoinTransaction(async()=>db,async uow=>{uow.put('fixture/a',1);return {ok:true}}),/unknown/);
  assert.deepEqual(calls.slice(-3),['COMMIT','ROLLBACK','close']);
});
test('PG adapter failure on second staged write rolls back; no success response',async()=>{
  let n=0;const calls=[];
  const db={query:async s=>{calls.push(s);if(s.startsWith('INSERT')&&++n===2)throw Error('write failure');return []},close:()=>calls.push('close')};
  await assert.rejects(inCoinTransaction(async()=>db,async uow=>{uow.put('fixture/a',1);uow.put('fixture/b',2);return {ok:true}}));
  assert.equal(calls.includes('COMMIT'),false);assert.deepEqual(calls.slice(-2),['ROLLBACK','close']);
});
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import {regularProDestination} from '../funded-coin-server.mjs';
// server.mjs boots HTTP on import. Lift these exact tracked declarations only;
// no test replacement for bltPost or bltNewSlip; no server/network boot.
const source=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
const take=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return source.slice(a,b)};
const actual=runInNewContext([
  take('var BK =','var BLT_LOCK'),take('class BltErr','var bltTok'),
  take('var r22 =',';')+';',
  take('async function bltPost','// ---- NBA feeds'),take('function bltNewSlip','async function bltOpenAccount'),
  '({bltPost,bltNewSlip})'
].join('\n'));
const singleContext=()=>{
  const f=fixture();f.data().set('blt/acct/test',{uid:'test',balanceC:10000,months:[]});
  f.data().set('blt/config',{enabled:true});
  const quote=f.ctx.resolveQuote;
  f.ctx.resolveQuote=async args=>{const q=await quote(args);q.legs[0].settlementLeg={playerId:'a',gameId:'game',player:'Fixture Player',market:'PTS',side:'over',lineNum:14.5,odds:1.5,game:'Fixture event'};return q};
  f.ctx.bltPost=actual.bltPost;
  f.ctx.prepareDestination=regularProDestination({clock:f.ctx.clock,makeSlip:actual.bltNewSlip,loadApprovedPlan:async()=>({eligible:true,stakeMinor:5000,capMinor:5000,units:1})});
  return f;
};
test('regular Pro entry uses existing bltPost, open indexes, single pick and versioned replay',async()=>{
  const f=singleContext();
  const [one,two]=await Promise.all([commitCoinSlip(req,f.ctx),commitCoinSlip(req,f.ctx)]);
  assert.deepEqual(one,two);assert.equal(f.data().get('blt/acct/test').balanceC,5000);
  const [tx]=f.data().get('blt/tx/test/1970-01');
  assert.equal(tx.id,one.receiptId);assert.equal(tx.prevC,10000);assert.equal(tx.newC,5000);
  assert.equal(f.data().get('props/picks/test').length,1);
  assert.equal(f.data().get('props/picks/test')[0].ledgerSlipId,tx.slipId);
  assert.equal(f.data().get('blt/slips/test')[0].id,tx.slipId);
  assert.equal(f.data().get('blt/open')[0].slipId,tx.slipId);
});
let PGlite;try{({PGlite}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('embedded PostgreSQL: real regular Pro receipt and rollback of failed second entry',{skip:!PGlite&&'install isolated @electric-sql/pglite to run PostgreSQL proof'},async()=>{
  const db=await PGlite.create();
  try{
    await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
    const f=singleContext();
    const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb)',[k,JSON.stringify(v)]);
    await put('blt/acct/test',f.data().get('blt/acct/test'));await put('blt/config',{enabled:true});
    let stop=false;
    f.ctx.transaction=work=>inCoinTransaction(async()=>({query:async(s,p)=>{
      // Inject only after debit/receipt have been staged, while the actual PG
      // transaction is active. Rollback must undo prior durable SQL statements.
      if(stop&&s.startsWith('INSERT')&&p[0]==='props/picks/test') throw Error('fixture injected destination write failure');
      return (await db.query(s,p)).rows;
    },close:async()=>{}}),work);
    stop=true;await assert.rejects(commitCoinSlip(req,f.ctx),/injected/);
    const all=async()=>new Map((await db.query('SELECT key,value FROM bla_kv')).rows.map(x=>[x.key,x.value]));
    let state=await all();assert.equal(state.size,2);assert.equal(state.get('blt/acct/test').balanceC,10000);
    stop=false;const receipt=await commitCoinSlip(req,f.ctx);assert.equal(receipt.acknowledgedVersion,1);
    assert.deepEqual(await commitCoinSlip(req,f.ctx),receipt);
    state=await all();assert.equal(state.get('blt/acct/test').balanceC,5000);
    assert.equal(state.get('blt/tx/test/1970-01').length,1);
    assert.equal(state.get('blt/tx/test/1970-01')[0].id,receipt.receiptId);
    assert.equal(state.get('props/picks/test').length,1);
    assert.equal(state.get('blt/slip-receipt/test/k').receipt.receiptId,receipt.receiptId);
  }finally{await db.close()}
});
