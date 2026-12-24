import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';import {randomBytes,webcrypto} from 'node:crypto';
import {inCoinTransaction} from '../integrated-virtual-slip.mjs';
import {createOfficialTiffanyPublicationAdapter,projectOfficialTiffanyRegistry} from '../official-tiffany-publication.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
const histSrc=readFileSync(new URL('../site/ladder-official.mjs',import.meta.url),'utf8');
const histStart=histSrc.indexOf('export const CK_OFFICIAL_LADDER ='),histEnd=histSrc.indexOf('export const CK_TIFFANY_AI_PICKS',histStart);
const base=runInNewContext(histSrc.slice(histStart,histEnd).replace('export const','const')+'\nCK_OFFICIAL_LADDER');
test('current canonical historical base ends Day6; missing Day7 remains waiting, no invented publication',()=>{
  assert.equal(base.days.at(-1).day,6);
  const v=projectOfficialTiffanyRegistry({baseDays:base.days,state:{revision:0,records:[]}});
  assert.equal(v.level,7);assert.equal(v.pendingSlot.placeholder,true);assert.equal(v.pendingSlot.odds,null);assert.equal(v.alert,null);assert.equal(v.history.length,6);
});
test('native admin durable pre-tip registry: missing/late/valid/void/retry/hit, same display alert settlement',{skip:!PG&&'requires disposable PG'},async()=>{
  const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
  let now=Date.parse('2026-12-24T02:00:00Z'),seq=0,chain=Promise.resolve(),fault=false,played='1',points=16,boxMismatch=false;
  const sessions=new Map(),secret=randomBytes(40).toString('hex');
  const native=runInNewContext([cut('var COOKIE2 =','async function ckIssueSession'),cut('function readCookie','var setCookie'),cut('async function userFrom','// Paid membership checkout'), '({signSession,userFrom})'].join('\n'),
    {TextEncoder,TextDecoder,btoa,atob,crypto:webcrypto,ckSessions:sessions,ckRevokedSessions:new Set(),mem:new Map(),blaDiskOn:true,blaDbOn:true,CK_ACCOUNT_PREFIX:'ck:'});
  const token=async(sub,roles)=>{const sid=randomBytes(24).toString('base64url'),exp=now/1000+86400;sessions.set(sid,{id:sid,userId:sub,exp});return native.signSession({sub,sid,exp,roles},secret)};
  const owner=await token('user_owner1',['member','admin']),member=await token('user_fixture1',['member']);
  const db=await PG.create();await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
  const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
  const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
  await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});
  await put('blt/acct/fixture',{uid:'fixture',balanceC:50000,months:[]});
  const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>{
    if(fault&&s.startsWith('INSERT')&&p[0]==='ladder/official-publications/v1')throw Error('publication write failed');
    return (await db.query(s,p)).rows;
  },close:async()=>{}}),work));chain=go.catch(()=>{});return go};
  let leg,quote;
  const setPick=(n)=>{leg={id:'fixture-'+n,quoteId:'quote-'+n,kind:'regular',source:'fixture',playerId:'123',gameId:'002260'+String(n).padStart(4,'0'),market:'PTS',side:'over',line:14.5,decimalOdds:1.5,open:true,tipAt:now+100000,expiresAt:now+60000};
    quote={verified:true,legs:[leg],combinedQuoteId:null,decimalOdds:1.5,expiresAt:leg.expiresAt}};
  setPick(1);
  const handler=createOfficialTiffanyPublicationAdapter({transaction,clock:()=>now,ready:async()=>true,sameOrigin:r=>r.headers.get('origin')==='http://fixture.invalid',
    userFrom:r=>native.userFrom(r,{sessionSecret:secret},now/1000),isOwner:u=>u.roles.includes('admin'),loadBaseProgress:async()=>({verified:true,done:6}),
    makeId:()=> 'publication'+(++seq),resolveQuote:async()=>quote,
    loadOfficialFinal:async({gameId})=>({source:'NBA:official-boxscore',verified:true,box:{gameId:boxMismatch?'0022609999':gameId,gameStatus:3,homeTeam:{players:[{personId:'123',played,statistics:{points}}]},awayTeam:{players:[]}}})});
  const post=(op,body,cookie=owner)=>handler(new Request('http://fixture.invalid/api/test/official-publication',{method:'POST',headers:{origin:'http://fixture.invalid',cookie:'bl_session='+cookie,'content-type':'application/json'},body:JSON.stringify(body)}),op);
  const request=(revision,key)=>({day:7,expectedRevision:revision,idempotencyKey:key,legs:[{id:leg.id,quoteId:leg.quoteId,line:leg.line,decimalOdds:leg.decimalOdds}],combinedQuoteId:null,decimalOdds:1.5});
  try{
    const missing=await post('verify',{publicationId:'missing',expectedRevision:0});
    assert.equal((await missing.json()).reason,'No immutable pre-tip publication');
    assert.equal((await post('publish',request(0,'member'),member)).status,403);
    assert.equal((await post('publish',{...request(0,'low-price'),decimalOdds:1.49})).status,409);
    assert.equal((await post('publish',{...request(0,'backdate'),postedAt:'2026-12-24T00:00:00Z'})).status,400);
    now+=200000;assert.equal((await post('publish',request(0,'late'))).status,409);
    assert.equal(await read('ladder/official-publications/v1'),undefined);
    setPick(2);fault=true;assert.equal((await post('publish',request(0,'fresh'))).status,409);fault=false;
    assert.equal(await read('ladder/official-publications/v1'),undefined);
    const payload=request(0,'fresh'),[a,b]=await Promise.all([post('publish',payload),post('publish',payload)]);
    assert.equal(a.status,200);const p=await a.json();assert.deepEqual(p,await b.json());assert.equal(p.acknowledgedRevision,1);
    let state=await read('ladder/official-publications/v1'),view=projectOfficialTiffanyRegistry({baseDays:base.days,state});
    assert.equal(view.pendingSlot.publicationId,p.publicationId);assert.equal(view.pendingPicks[0].publicationId,p.publicationId);assert.equal(view.alert.publicationId,p.publicationId);assert.equal(view.alert.postedAt,p.publishedAt);
    now+=200000;boxMismatch=true;assert.equal((await (await post('verify',{publicationId:p.publicationId,expectedRevision:1})).json()).settled,false);boxMismatch=false;
    played='0';const verified=await post('verify',{publicationId:p.publicationId,expectedRevision:1});const v=await verified.json();assert.equal(v.outcome,'VOID');assert.equal(v.memberLedgerChanged,false);
    state=await read('ladder/official-publications/v1');view=projectOfficialTiffanyRegistry({baseDays:base.days,state});assert.equal(view.level,7);assert.equal(view.alert,null);assert.equal(view.pendingSlot.placeholder,true);
    setPick(3);played='1';const p2=await (await post('publish',request(2,'retry'))).json();assert.equal(p2.attempt,2);
    now+=200000;const [h1,h2]=await Promise.all([post('verify',{publicationId:p2.publicationId,expectedRevision:3}),post('verify',{publicationId:p2.publicationId,expectedRevision:3})]);const h=await h1.json();assert.deepEqual(h,await h2.json());assert.equal(h.outcome,'HIT');
    state=await read('ladder/official-publications/v1');view=projectOfficialTiffanyRegistry({baseDays:base.days,state});assert.equal(view.level,8);assert.equal(view.done,7);assert.equal(view.alert,null);
    assert.equal(base.days.at(-1).day,6);assert.equal((await read('blt/acct/fixture')).balanceC,50000);assert.equal(await read('blt/tx/fixture/2026-12'),undefined);
  }finally{await db.close()}
});
