import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';import {randomBytes,webcrypto} from 'node:crypto';
import {inCoinTransaction} from '../integrated-virtual-slip.mjs';
import {createAuthenticatedDynamicLadderAdapter} from '../authenticated-dynamic-ladder-adapter.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('staged native authenticated dynamic wallet read, ten-run cursor and private exact receipts; all writes fail closed without gates',{skip:!PG&&'requires isolated PGlite'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
 const now=Date.parse('2026-12-24T02:00:00Z'),secret=randomBytes(40).toString('hex'),sessions=new Map(),origin='http://fixture.invalid';
 const native=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),cut('var PLAY_MAX_LEGS','var playRulesOut'),cut('var COOKIE2 =','async function ckIssueSession'),cut('function readCookie','var setCookie'),cut('async function userFrom','// Paid membership checkout'),'({bltPost,signSession,userFrom,playDayStartMs})'].join('\n'),{process:{env:{}},TextEncoder,TextDecoder,btoa,atob,crypto:webcrypto,ckSessions:sessions,ckRevokedSessions:new Set(),mem:new Map(),blaDiskOn:true,blaDbOn:true,CK_ACCOUNT_PREFIX:'ck:'});
 const identity=async(userId)=>{const sid=randomBytes(24).toString('base64url'),exp=now/1000+3600;sessions.set(sid,{id:sid,userId,exp});return await native.signSession({sub:userId,sid,exp,roles:['member']},secret)};
 const alice=await identity('user_alicefixture'),bob=await identity('user_bobfixture'),uid='ck:user_alicefixture',other='ck:user_bobfixture';
 const db=await PG.create();let seq=0,chain=Promise.resolve(),ready=false,entitled=true;
 await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
 const get=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
 const transaction=work=>{const g=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>(await db.query(s,p)).rows,close:async()=>{}}),work));chain=g.catch(()=>{});return g};
 for(const u of [uid,other]){
   await put('blt/acct/'+u,{uid:u,balanceC:0,months:[],playPct:2,linked:true});
   await put('members/'+u,{id:u,settings:{unitPct:.02,maxStakePct:2}});
   await transaction(uow=>native.bltPost(uow,u,'start',100000,new Date(native.playDayStartMs(now)-1000).toISOString(),{ref:'fixture-start:'+u}));
 }
 // Browser-synced state may hold obsolete or forged hints; it cannot fund or change authoritative reads.
 await put('user-state/'+uid,{'ck.walletBalance':'999999999','ck.unitPct':'5','ck.activeRuns':'[{"entryId":"fake"}]'});
 await put('blt/config',{enabled:true});await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});
 const handler=createAuthenticatedDynamicLadderAdapter({transaction,clock:()=>now,bltPost:native.bltPost,makeId:()=> 'dynamic'+(++seq),ready:async()=>ready,entitled:async()=>entitled,accountingDayStart:native.playDayStartMs,
   userFrom:req=>native.userFrom(req,{sessionSecret:secret},now/1000),sameOrigin:req=>req.headers.get('origin')===origin,loadUpcomingSlates:async()=>[],resolveQuote:async()=>null,
   resolveFutureSource:async({uid,source})=>source.kind==='self'&&source.id===uid?{kind:'self',id:uid,verified:true}:null,validateRunSelection:async()=>false});
 const call=(path,body,cookie=alice,where=origin)=>handler(new Request(origin+'/api/test/runs'+path,{method:body===undefined?'GET':'POST',headers:{origin:where,cookie:cookie?'bl_session='+cookie:'','content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 const fresh=(n,version)=>({kind:'join-tiffany',entryId:null,slot:null,expectedVersion:version,expectedSlotVersion:0,idempotencyKey:'join-'+n,startCoins:50,slip:null});
 try{
   assert.equal((await call('')).status,503);ready=true;
   assert.equal((await call('',undefined,'')).status,401);
   assert.equal((await call('',undefined,alice,'https://wrong.invalid')).status,403);
   entitled=false;assert.equal((await call('')).status,403);entitled=true;
   assert.equal((await call('?uid='+encodeURIComponent(other))).status,400);
   assert.equal((await call('/commit',{...fresh(1,0),uid:other})).status,400);
   const before=await (await call('')).json();assert.equal(before.balanceMinor,100000);assert.equal(before.unitMinor,2000);assert.equal(before.daily.capMinor,10000);
   const first=await (await call('/commit',fresh(1,0))).json();assert.equal(first.acknowledgedDebitCoins,50);assert.deepEqual(await (await call('/commit',fresh(1,0))).json(),first);
   for(let n=2;n<=11;n++){const r=await call('/commit',fresh(n,n-1));assert.equal(r.status,200)}
   const page=await (await call('')).json(),second=await (await call('?afterSlot='+page.nextCursor)).json(),b=await (await call('',undefined,bob)).json();
   assert.equal(page.balanceMinor,45000);assert.equal(page.unitMinor,900);assert.equal(page.totalActive,11);assert.equal(page.items.length,10);assert.equal(page.nextCursor,10);assert.equal(second.items.length,1);assert.equal(second.items[0].slot,11);assert.equal(second.nextCursor,null);assert.equal(page.daily.remainingMinor,10000);
   assert.equal(b.balanceMinor,100000);assert.equal(b.totalActive,0);
   assert.equal((await call('/receipt?key=join-1',undefined,bob)).status,404);assert.deepEqual(await (await call('/receipt?key=join-1')).json(),first);
   const r=second.items[0],change={entryId:r.entryId,slot:r.slot,expectedVersion:11,expectedSlotVersion:r.version,idempotencyKey:'swap-source',source:{kind:'self',id:uid}};
   assert.equal((await call('/source',change,bob)).status,409);assert.equal((await call('/source',{...change,source:{...change.source,verified:true}})).status,400);
   const swapped=await (await call('/source',change)).json();assert.equal(swapped.acknowledgedDebitCoins,0);assert.deepEqual(await (await call('/source',change)).json(),swapped);
   const post=await (await call('?afterSlot=10')).json();assert.equal(post.balanceMinor,45000);assert.equal(post.items[0].escrowMinor,5000);assert.equal(post.items[0].nextSource.kind,'self');assert.equal(post.version,12);
   assert.deepEqual(await (await call('/receipt?key=swap-source')).json(),swapped);
   assert.equal((await call('/receipt?key=swap-source',undefined,bob)).status,404);
   // Wrong provider, caller-supplied probability or settlement identity cannot reach ledger.
   const rollover={kind:'rollover',entryId:r.entryId,slot:r.slot,expectedVersion:12,expectedSlotVersion:post.items[0].version,idempotencyKey:'rollover',startCoins:null,slip:{destination:'ladder',legs:[{id:'prop',quoteId:'q',line:14.5,decimalOdds:1.5}],combinedQuoteId:null,decimalOdds:1.5,proMode:null,units:null,expectedProDebitMinor:0,expectedLadderDebitMinor:0}};
   assert.equal((await call('/commit',{...rollover,slip:{...rollover.slip,jointProbability:.9}})).status,400);assert.equal((await call('/commit',rollover)).status,409);
   assert.equal((await get('blt/acct/'+uid)).balanceC,45000);assert.equal(await get('blt/slip-version/'+uid),12);assert.equal(await get('ladder/run-intent/'+uid+'/rollover'),undefined);
 }finally{await db.close()}
});
