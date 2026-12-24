import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';import {randomBytes,webcrypto} from 'node:crypto';
import {inCoinTransaction} from '../integrated-virtual-slip.mjs';
import {createAuthenticatedVirtualSlipAdapter,serverQuoteResolver,changeVirtualUnitPct} from '../authenticated-virtual-slip-adapter.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('authenticated adapter + protected key role test in disposable PG',{skip:!PG&&'requires isolated PGlite'},async()=>{
  const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
  const now=Date.parse('2026-12-24T02:00:00Z'),uid='ck:user_fixture1',secret=randomBytes(40).toString('hex'),sessions=new Map();
  const native=runInNewContext([
    cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),
    cut('var PLAY_MAX_LEGS','var playRulesOut'),cut('var COOKIE2 =','async function ckIssueSession'),cut('function readCookie','var setCookie'),cut('async function userFrom','// Paid membership checkout'),
    '({bltPost,signSession,userFrom,playDayStartMs})'
  ].join('\n'),{process:{env:{}},TextEncoder,TextDecoder,btoa,atob,crypto:webcrypto,ckSessions:sessions,ckRevokedSessions:new Set(),mem:new Map(),blaDiskOn:true,blaDbOn:true,CK_ACCOUNT_PREFIX:'ck:'});
  const sid=randomBytes(24).toString('base64url'),exp=now/1000+3600;
  sessions.set(sid,{id:sid,userId:'user_fixture1',exp});
  const cookie=await native.signSession({sub:'user_fixture1',sid,exp,roles:['member']},secret);
  const db=await PG.create();
  const read=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
  const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[k,JSON.stringify(v)]);
  await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now()); CREATE ROLE ck_atomic NOLOGIN; CREATE ROLE ck_legacy NOLOGIN; GRANT SELECT,INSERT,UPDATE,DELETE ON bla_kv TO ck_atomic,ck_legacy');
  await put('blt/config',{enabled:true});
  await put('whop/topup-payments',{fixture:'no-topup'});
  await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});
  await put('blt/acct/'+uid,{uid,balanceC:50000,months:['2026-12'],playPct:2,linked:true});
  await put('members/'+uid,{id:uid,settings:{unitPct:.02,maxStakePct:2}});
  await put('blt/tx/'+uid+'/2026-12',[{id:'start-fixture',uid,type:'start',amountC:50000,prevC:0,newC:50000,at:new Date(now-86400000).toISOString(),ref:'start:'+uid}]);
  // Local disposable migration proof. Existing production role owns its DB
  // and MUST be separated/withdrawn during approved real cutover; no prod SQL.
  await db.exec(`
    CREATE FUNCTION protected_coin_key(k text) RETURNS boolean LANGUAGE SQL IMMUTABLE AS $$
      SELECT k ~ '^(blt/|ladder/|rocket/|props/picks/|members/|members$|whop/topup-payments$)' $$;
    CREATE FUNCTION guard_coin_writer() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF current_user <> 'ck_atomic' AND
        ((TG_OP <> 'INSERT' AND protected_coin_key(OLD.key)) OR (TG_OP <> 'DELETE' AND protected_coin_key(NEW.key))) THEN
        RAISE EXCEPTION 'Protected Coin key requires atomic writer';
      END IF;
      IF TG_OP='DELETE' THEN RETURN OLD; END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER coin_guard BEFORE INSERT OR UPDATE OR DELETE ON bla_kv FOR EACH ROW EXECUTE FUNCTION guard_coin_writer();
  `);
  const transaction=work=>inCoinTransaction(async()=>{await db.exec('SET ROLE ck_atomic');return {query:async(s,p)=>(await db.query(s,p)).rows,close:async()=>{await db.exec('RESET ROLE')}}},work);
  let seq=0,ready=false,mapping=true,entitled=true,fresh=true;
  const provider={selectionId:'prop',source:'BALLDONTLIE',quoteId:'quote',providerEventId:'bdl-game',providerPlayerId:'bdl-player',vendor:'synthetic-fixture',quotedAt:new Date(now-1000).toISOString(),expiresAt:now+60000,kind:'regular',market:'PTS',side:'over',line:14.5,decimalOdds:1.5};
  const resolveQuote=serverQuoteResolver({clock:()=>now,loadQuote:async()=>({...provider,quotedAt:fresh?provider.quotedAt:new Date(now-2000000).toISOString()}),loadOfficialMapping:async()=>mapping?{verified:true,providerEventId:provider.providerEventId,providerPlayerId:provider.providerPlayerId,officialGameId:'0022600101',officialPlayerId:'123',evidence:'synthetic fixture',tipAt:now+120000,status:'scheduled'}:null,loadCombination:async()=>null});
  const handler=createAuthenticatedVirtualSlipAdapter({transaction,resolveQuote,clock:()=>now,bltPost:native.bltPost,makeId:()=> 'id'+(++seq),ready:async()=>ready,entitled:async()=>entitled,accountingDayStart:native.playDayStartMs,
    userFrom:req=>native.userFrom(req,{sessionSecret:secret},now/1000),sameOrigin:req=>req.headers.get('origin')==='http://fixture.invalid'});
  const req={destination:'pro',slot:null,expectedVersion:0,expectedSlotVersion:null,idempotencyKey:'one',legs:[{id:'prop',quoteId:'quote',decimalOdds:1.5,line:14.5}],combinedQuoteId:null,decimalOdds:1.5,proMode:'units',units:1,ladderAction:null,ladderEntryCoins:null,expectedProDebitMinor:1000,expectedLadderDebitMinor:0};
  const post=(payload=req,headers={})=>handler(new Request('http://fixture.invalid/api/test/coins',{method:'POST',headers:{origin:'http://fixture.invalid',cookie:'bl_session='+cookie,'content-type':'application/json',...headers},body:JSON.stringify(payload)}));
  try{
    // Legacy writer can persist unrelated keys; direct queued wallet snapshot,
    // insert, delete and protected-to-unprotected rename must be rejected in DB.
    await db.exec('SET ROLE ck_legacy');
    await put('unrelated/example',{ok:1});
    for(const sql of [
      "UPDATE bla_kv SET value='{}' WHERE key='blt/acct/ck:user_fixture1'",
      "INSERT INTO bla_kv VALUES('ladder/slots/ck:user_fixture1','[]',now())",
      "DELETE FROM bla_kv WHERE key='blt/config'",
      "UPDATE bla_kv SET key='unprotected' WHERE key='members/ck:user_fixture1'",
      "UPDATE bla_kv SET value='{ }' WHERE key='whop/topup-payments'",
      "DELETE FROM bla_kv WHERE key='whop/topup-payments'",
      "UPDATE bla_kv SET key='whop/topup-payments' WHERE key='unrelated/example'"
    ])await assert.rejects(db.exec(sql),/Protected Coin key/);
    await db.exec('RESET ROLE');
    assert.equal((await post()).status,503);ready=true;
    assert.equal((await post(req,{cookie:''})).status,401);
    assert.equal((await post(req,{origin:'https://wrong.invalid'})).status,403);
    entitled=false;assert.equal((await post()).status,403);entitled=true;
    assert.equal((await post({...req,uid:'other'})).status,400);
    assert.equal((await post({...req,jointProbability:.9})).status,400);
    mapping=false;assert.equal((await post()).status,409);mapping=true;
    fresh=false;assert.equal((await post()).status,409);fresh=true;
    assert.equal((await read('blt/acct/'+uid)).balanceC,50000);
    const first=await post();assert.equal(first.status,200);const receipt=await first.json();assert.equal(receipt.acknowledgedDebitCoins,10);
    assert.equal((await read('blt/acct/'+uid)).balanceC,49000);
    await assert.rejects(changeVirtualUnitPct({uid,pct:6,expectedVersion:1,transaction}));
    const set=await changeVirtualUnitPct({uid,pct:3,expectedVersion:1,transaction});assert.equal(set.acknowledgedVersion,2);
    assert.equal((await read('members/'+uid)).settings.unitPct,.03);
    assert.equal((await read('blt/acct/'+uid)).playPct,3);
    const next=await post({...req,idempotencyKey:'two',expectedVersion:2,units:.5,expectedProDebitMinor:735});
    assert.equal(next.status,200);assert.equal((await next.json()).acknowledgedDebitCoins,7.35);
    const slips=await read('blt/slips/'+uid);assert.equal(slips[0].stakeC,1000);assert.equal(slips[0].pro.unitPct,2);assert.equal(slips[1].stakeC,735);assert.equal(slips[1].pro.unitPct,3);
    assert.equal((await post({...req,idempotencyKey:'three',expectedVersion:3,units:.01,expectedProDebitMinor:1})).status,409);
    assert.equal((await read('blt/acct/'+uid)).balanceC,48265);
  }finally{await db.close()}
});
