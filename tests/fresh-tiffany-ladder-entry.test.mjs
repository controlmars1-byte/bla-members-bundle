import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';import {randomBytes,webcrypto} from 'node:crypto';
import {inCoinTransaction} from '../integrated-virtual-slip.mjs';
import {createAuthenticatedFreshTiffanyAdapter,nextEligibleTiffanySlate} from '../fresh-tiffany-ladder-entry.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
const now=Date.parse('2026-12-24T04:45:00Z');
const old={slateId:'day6',scheduleVerified:true,scheduleComplete:true,games:[{gameId:'0022600101',tipAt:now-86400000,status:'final'}],historicalOdds:1.90};
const started={slateId:'day7',scheduleVerified:true,scheduleComplete:true,games:[{gameId:'0022600102',tipAt:now-3600000,status:'in_progress'},{gameId:'0022600103',tipAt:now+3600000,status:'scheduled'}],historicalOdds:1.426};
const future={slateId:'day8',scheduleVerified:true,scheduleComplete:true,games:[{gameId:'0022600104',tipAt:now+72000000,status:'scheduled'}]};
test('next slate requires complete verified official scheduled games; not date or stale pending card',()=>{
  assert.equal(nextEligibleTiffanySlate({slates:[old,started],enteredAt:now,now}),null);
  assert.deepEqual(nextEligibleTiffanySlate({slates:[old,started,future],enteredAt:now,now}),{slateId:'day8',earliestTipAt:future.games[0].tipAt});
  assert.equal(nextEligibleTiffanySlate({slates:[{...future,scheduleComplete:false}],enteredAt:now,now}),null);
  assert.equal(nextEligibleTiffanySlate({slates:[future],enteredAt:now,now:future.games[0].tipAt}),null);
  assert.equal(nextEligibleTiffanySlate({slates:[{...future,games:[{...future.games[0],status:'unknown'}]}],enteredAt:now,now}),null);
});
test('fresh exact 50 at 2% reserves 50 (not 10), waits after tip, history untouched, authenticated/rollback/replay',{skip:!PG&&'requires disposable PG'},async()=>{
  const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
  const uid='ck:user_fixture1',secret=randomBytes(40).toString('hex'),sessions=new Map();
  const native=runInNewContext([
    cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),
    cut('var COOKIE2 =','async function ckIssueSession'),cut('function readCookie','var setCookie'),cut('async function userFrom','// Paid membership checkout'),
    '({bltPost,signSession,userFrom})'
  ].join('\n'),{TextEncoder,TextDecoder,btoa,atob,crypto:webcrypto,ckSessions:sessions,ckRevokedSessions:new Set(),mem:new Map(),blaDiskOn:true,blaDbOn:true,CK_ACCOUNT_PREFIX:'ck:'});
  const sid=randomBytes(24).toString('base64url'),exp=now/1000+3600;
  sessions.set(sid,{id:sid,userId:'user_fixture1',exp});
  const cookie=await native.signSession({sub:'user_fixture1',sid,exp,roles:['member']},secret);
  const db=await PG.create();
  const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
  const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
  await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
  await put('blt/config',{enabled:true});await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});
  await put('blt/acct/'+uid,{uid,balanceC:50000,months:[],playPct:2,linked:true});
  await put('members/'+uid,{id:uid,settings:{unitPct:.02,maxStakePct:2}});
  // Synthetic official archived cards. Do not read or mutate real matches.
  await put('ladder/official/fixture',{day6:old,day7:started});
  let seq=0,chain=Promise.resolve(),fault=false,available=[old,started],feedError=false;
  const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(sql,p)=>{
    if(fault&&sql.startsWith('INSERT')&&p[0]==='ladder/slots/'+uid)throw Error('injected slot save');
    return (await db.query(sql,p)).rows;
  },close:async()=>{}}),work));chain=go.catch(()=>{});return go};
  const handler=createAuthenticatedFreshTiffanyAdapter({transaction,clock:()=>now,bltPost:native.bltPost,makeId:()=> 'entry'+(++seq),ready:async()=>true,entitled:async()=>true,
    userFrom:req=>native.userFrom(req,{sessionSecret:secret},now/1000),sameOrigin:req=>req.headers.get('origin')==='http://fixture.invalid',
    loadUpcomingSlates:async()=>{if(feedError)throw Error('feed unavailable');return available}});
  const req={slot:1,startCoins:50,idempotencyKey:'fresh',expectedVersion:0,expectedSlotVersion:0,source:'tiffany_ai'};
  const post=(payload=req,headers={})=>handler(new Request('http://fixture.invalid/api/test/fresh-ladder',{method:'POST',headers:{origin:'http://fixture.invalid',cookie:'bl_session='+cookie,'content-type':'application/json',...headers},body:JSON.stringify(payload)}));
  try{
    assert.equal((await post(req,{cookie:''})).status,401);
    assert.equal((await post({...req,pendingOdds:1.90})).status,400);
    assert.equal((await post({...req,startCoins:150})).status,409);
    fault=true;assert.equal((await post()).status,409);fault=false;
    assert.equal((await read('blt/acct/'+uid)).balanceC,50000);
    assert.equal(await read('ladder/slots/'+uid),undefined);
    assert.equal(await read('blt/slip-receipt/'+uid+'/fresh'),undefined);
    const [a,b]=await Promise.all([post(),post()]);
    assert.equal(a.status,200);const receipt=await a.json();assert.deepEqual(receipt,await b.json());
    assert.equal(receipt.acknowledgedDebitCoins,50);
    assert.equal(receipt.stage.status,'pending');assert.equal(receipt.stage.eligibleSlateId,null);
    assert.equal((await read('blt/acct/'+uid)).balanceC,45000);
    assert.equal((await read('blt/tx/'+uid+'/2026-12')).length,1);
    const slot=(await read('ladder/slots/'+uid))[0];
    assert.equal(slot.stage,1);assert.equal(slot.waitingFor,'Tiffany’s picks');assert.equal(slot.initialInvestedMinor,5000);
    assert.equal(slot.settledBalanceMinor,5000);assert.equal(slot.lastCompletedLevel,0);assert.equal(slot.decimalOdds,null);assert.deepEqual(slot.legs,[]);
    available=[old,started,future];
    const second=await post({...req,slot:2,startCoins:100,expectedVersion:1,idempotencyKey:'next'});
    assert.equal(second.status,200);assert.equal((await second.json()).stage.eligibleSlateId,'day8');
    assert.equal((await read('blt/acct/'+uid)).balanceC,35000);
    feedError=true;
    const third=await post({...req,slot:3,startCoins:200,expectedVersion:2,idempotencyKey:'third'});
    assert.equal(third.status,200);assert.equal((await third.json()).stage.eligibleSlateId,null);
    assert.equal((await read('blt/acct/'+uid)).balanceC,15000);
    assert.equal((await post({...req,slot:4,startCoins:200,expectedVersion:3,idempotencyKey:'insufficient'})).status,409);
    assert.equal((await read('blt/acct/'+uid)).balanceC,15000);
    assert.deepEqual(await read('ladder/official/fixture'),{day6:old,day7:started});
  }finally{await db.close()}
});
