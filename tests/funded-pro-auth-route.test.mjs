// Offline-only HTTP test. Never mounted by server.mjs. The only listen
// address is loopback, the DB is a freshly allocated embedded PG instance,
// and cookie secrets and accounts are generated here, never read from env.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {randomBytes,webcrypto} from 'node:crypto';
import {createServer} from 'node:http';
import {currentProPlan} from '../current-pro-plan.mjs';
import {commitCoinSlip,inCoinTransaction,regularProDestination} from '../funded-coin-server.mjs';
let PGlite;try{({PGlite}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('offline authenticated regular Pro route: actual session, policy, SQL receipt, exclusion and rollback',{skip:!PGlite&&'requires disposable embedded PG'},async()=>{
  const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const take=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
  const db=await PGlite.create();
  const secret=randomBytes(48).toString('hex'), now=Date.now();
  const uid='ck:user_fixture1',other='ck:user_fixture2';
  const sessions=new Map(),revoked=new Set();
  const actual=runInNewContext([
    take('var BK =','var BLT_LOCK'),take('class BltErr','var bltTok'),take('var r22 =',';')+';',
    take('async function bltPost','// ---- NBA feeds'),take('function bltNewSlip','async function bltOpenAccount'),
    take('var PLAY_MAX_LEGS','var playRulesOut'),
    take('var COOKIE2 =','async function ckIssueSession'),take('function readCookie','var setCookie'),
    take('async function userFrom','// Paid membership checkout'),
    '({bltPost,bltNewSlip,playDayState,playDayStartMs,signSession,userFrom})'
  ].join('\n'),{process:{env:{}},TextEncoder,TextDecoder,btoa,atob,crypto:webcrypto,ckSessions:sessions,ckRevokedSessions:revoked,mem:new Map(),blaDiskOn:false,blaDbOn:true,CK_ACCOUNT_PREFIX:'ck:'});
  const token=async(sub,roles=['member'])=>{
    const sid=randomBytes(24).toString('base64url'),exp=Math.floor(now/1000)+3600;
    sessions.set(sid,{id:sid,userId:sub,exp});
    return actual.signSession({sub,sid,exp,roles},secret);
  };
  const cookie=await token('user_fixture1'),otherCookie=await token('user_fixture2'),guest=await token('user_community',['community']);
  const leg={id:'fixture-prop',quoteId:'fixture-quote',line:14.5,decimalOdds:1.5};
  const quote={...leg,playerId:'p1',eventId:'0022600101',open:true,kind:'regular',expiresAt:now+120000,tipAt:now+600000,
    settlementLeg:{playerId:'p1',gameId:'0022600101',player:'Fixture Player',market:'PTS',side:'over',lineNum:14.5,odds:1.5}};
  const req={destination:'pro',slot:null,idempotencyKey:'key1',expectedVersion:0,debitMinor:100,combinedQuoteId:null,decimalOdds:1.5,legs:[leg]};
  await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
  const put=async(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
  for(const k of [uid,other])await put('blt/acct/'+k,{uid:k,balanceC:10000,months:[],playPct:1});
  await put('blt/config',{enabled:true,playRules:true});
  await put('fixture/quote/'+leg.quoteId,quote);
  let chain=Promise.resolve(),fault=false,funded=true;
  const tx=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(sql,p)=>{
    if(fault&&sql.startsWith('INSERT')&&p[0].startsWith('props/picks/'))throw Error('injected');
    return (await db.query(sql,p)).rows;
  },close:async()=>{}}),work));chain=go.catch(()=>{});return go};
  const server=createServer(async(raw,res)=>{
    const send=(code,data)=>{res.writeHead(code,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data))};
    if(raw.method!=='POST')return send(405,{});
    if(raw.headers.origin!==origin)return send(403,{});
    const request={headers:new Headers(raw.headers)};
    const user=await actual.userFrom(request,{sessionSecret:secret},Math.floor(now/1000));
    if(!user)return send(401,{});
    if(!user.roles.includes('member')||![uid,other].includes(user.id))return send(403,{});
    if(raw.url==='/api/props/picks'||raw.url==='/api/blt/slips')return send(409,{error:'Legacy writer excluded from isolated funded harness'});
    if(raw.url!=='/api/test/funded-regular-pro'||!funded)return send(404,{});
    try{
      let body='';for await(const chunk of raw)body+=chunk;
      const input=JSON.parse(body);
      if(input.uid!==undefined)throw Error('Client identity not accepted');
      const clock=()=>now;
      const result=await commitCoinSlip(input,{uid:user.id,clock,transaction:tx,bltPost:actual.bltPost,
        resolveQuote:async({uow,ids})=>{
          if(ids.length!==1)return null;
          const q=await uow.get('fixture/quote/'+ids[0]);if(!q)return null;
          return {verified:true,source:'fixture',decimalOdds:q.decimalOdds,legs:[q],expiresAt:q.expiresAt};
        },
        prepareDestination:regularProDestination({clock,makeSlip:actual.bltNewSlip,loadApprovedPlan:async({uow,uid,account,requestedMinor})=>{
          const slips=await uow.get('blt/slips/'+uid,()=>[]);
          const policy=await actual.playDayState(uow,uid,account,slips,now,2);
          return currentProPlan({account,slips,dayStartMs:actual.playDayStartMs(now),requestedMinor});
        }})
      });return send(200,result);
    }catch{return send(409,{error:'No funded receipt'})}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const post=async(payload=req,t=cookie,path='/api/test/funded-regular-pro',o=origin)=>{
    const r=await fetch(origin+path,{method:'POST',headers:{origin:o,cookie:t?'bl_session='+t:'','content-type':'application/json'},body:JSON.stringify(payload)});
    return {status:r.status,body:await r.json()};
  };
  const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
  try{
    assert.equal((await post(req,null)).status,401);
    assert.equal((await post(req,guest)).status,403);
    assert.equal((await post(req,cookie,undefined,'https://example.invalid')).status,403);
    assert.equal((await post({...req,uid:other})).status,409);
    assert.equal((await post({...req,debitMinor:5000})).status,409);
    assert.equal((await post({...req,decimalOdds:2})).status,409);
    assert.equal((await post({...req,destination:'both',slot:1})).status,409);
    assert.equal((await post(req,cookie,'/api/props/picks')).status,409);
    fault=true;assert.equal((await post()).status,409);assert.equal((await read('blt/acct/'+uid)).balanceC,10000);
    assert.equal(await read('blt/slip-receipt/'+uid+'/key1'),undefined);
    assert.equal(await read('props/picks/'+uid),undefined);
    fault=false;
    const [a,b]=await Promise.all([post(),post()]);
    assert.equal(a.status,200);assert.deepEqual(a,b);
    assert.equal(a.body.acknowledgedDebitCoins,1);
    assert.equal((await read('blt/acct/'+uid)).balanceC,9900);
    assert.equal((await read('blt/acct/'+other)).balanceC,10000);
    assert.equal((await read('props/picks/'+uid)).length,1);
    assert.equal((await read('blt/tx/'+uid+'/'+new Date(now).toISOString().slice(0,7))).length,1);
    // Cross-account reuse must never return the first member's receipt.
    const separate=await post(req,otherCookie);assert.equal(separate.status,200);assert.notEqual(separate.body.receiptId,a.body.receiptId);
    assert.equal((await read('blt/acct/'+other)).balanceC,9900);
    // New 500-coin account, 3% saved: settled credits affect the next quote,
// never pending estimates. Replays are not counted a second time.
await put('blt/acct/'+other,{uid:other,balanceC:50000,months:[],playPct:3});
await put('blt/slips/'+other,[]);
await put('props/picks/'+other,[]);
const first=await post({...req,idempotencyKey:'plan-a',expectedVersion:1,debitMinor:1500},otherCookie);
assert.equal(first.status,200);
const second=await post({...req,idempotencyKey:'plan-b',expectedVersion:2,debitMinor:925},otherCookie);
assert.equal(second.status,200);
assert.deepEqual(await post({...req,idempotencyKey:'plan-b',expectedVersion:2,debitMinor:925},otherCookie),second);
assert.equal((await post({...req,idempotencyKey:'plan-c',expectedVersion:3,debitMinor:100},otherCookie)).status,409);
assert.equal((await read('blt/acct/'+other)).balanceC,47575);
await put('fixture/quote/'+leg.quoteId,{...quote,expiresAt:now-1000});
    assert.equal((await post({...req,idempotencyKey:'stale',expectedVersion:1})).status,409);
    funded=false;assert.equal((await post()).status,404);
  }finally{await new Promise(r=>server.close(r));await db.close()}
});
