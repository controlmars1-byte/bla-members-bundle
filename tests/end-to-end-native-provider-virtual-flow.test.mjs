import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';import {randomBytes,webcrypto} from 'node:crypto';
import {inCoinTransaction} from '../integrated-virtual-slip.mjs';
import {collectHydratedProviderSnapshot} from '../provider-source-collector.mjs';
import {createCanonicalQuoteLoaders} from '../canonical-provider-crosswalk.mjs';
import {serverQuoteResolver} from '../authenticated-virtual-slip-adapter.mjs';
import {createAuthenticatedDynamicLadderAdapter} from '../authenticated-dynamic-ladder-adapter.mjs';
import {settleIntegratedPro} from '../integrated-pro-settlement.mjs';
import {settleLadderAttempt} from '../ladder-attempt-settlement.mjs';
let PG;try{({PGlite:PG}=await import('@electric-sql/pglite'))}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e}
test('end-to-end native fixture: existing raw cache + official IDs + independent pair + authenticated Both + exact final once',{skip:!PG&&'requires isolated PGlite'},async()=>{
 const src=readFileSync(new URL('../server.mjs',import.meta.url),'utf8'),cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
 const pipeline=readFileSync(new URL('../site/court-kings/pipeline.mjs',import.meta.url),'utf8'),begin=pipeline.indexOf('export function parseOddsPair('),end=pipeline.indexOf('\n}',begin)+2;
 const parseOddsPair=runInNewContext(pipeline.slice(begin,end).replace('export function','function')+'\nparseOddsPair');
 let now=Date.parse('2026-12-24T02:00:00Z'),seq=0,chain=Promise.resolve(),pairPresent=false,partialVoid=true,wrongFinal=false;
 const secret=randomBytes(40).toString('hex'),sessions=new Map(),origin='http://native-fixture.invalid',uid='ck:user_fixturepair';
 const native=runInNewContext([cut('var BK =','var BLT_LOCK'),cut('class BltErr','var bltTok'),cut('async function bltPost','// ---- NBA feeds'),cut('var PLAY_MAX_LEGS','var playRulesOut'),cut('var COOKIE2 =','async function ckIssueSession'),cut('function readCookie','var setCookie'),cut('async function userFrom','// Paid membership checkout'),'({bltPost,signSession,userFrom,playDayStartMs})'].join('\n'),{process:{env:{}},TextEncoder,TextDecoder,btoa,atob,crypto:webcrypto,ckSessions:sessions,ckRevokedSessions:new Set(),mem:new Map(),blaDiskOn:true,blaDbOn:true,CK_ACCOUNT_PREFIX:'ck:'});
 const sid=randomBytes(24).toString('base64url'),exp=now/1000+3600;sessions.set(sid,{id:sid,userId:'user_fixturepair',exp});const cookie=await native.signSession({sub:'user_fixturepair',sid,exp,roles:['member']},secret);
 const db=await PG.create();await db.exec('CREATE TABLE bla_kv(key text PRIMARY KEY,value jsonb NOT NULL,updated_at timestamptz DEFAULT now())');
 const put=(k,v)=>db.query('INSERT INTO bla_kv(key,value) VALUES($1,$2::jsonb)',[k,JSON.stringify(v)]);
 const get=async k=>(await db.query('SELECT value FROM bla_kv WHERE key=$1',[k])).rows[0]?.value;
 const transaction=work=>{const go=chain.then(()=>inCoinTransaction(async()=>({query:async(s,p)=>(await db.query(s,p)).rows,close:async()=>{}}),work));chain=go.catch(()=>{});return go};
 await put('blt/acct/'+uid,{uid,balanceC:0,months:[],playPct:2,linked:true});await put('members/'+uid,{id:uid,settings:{unitPct:.02,maxStakePct:2}});await put('blt/config',{enabled:true});await put('blt/atomic-writer-mode',{mode:'atomic-fixture-v2'});
 await transaction(uow=>native.bltPost(uow,uid,'start',50000,new Date(native.playDayStartMs(now)-1000).toISOString(),{ref:'fixture-start'}));
 const initialNow=now,quotedAt=new Date(now-1000).toISOString(),expiresAt=Date.parse(quotedAt)+1800000,tipUTC=new Date(now+300000).toISOString();
 const rows=[{id:9991,game_id:888,player_id:132,vendor:'fixture-vendor',updated_at:quotedAt,prop_type:'points',line_value:15,market:{type:'milestone',odds:-200}},
             {id:9992,game_id:888,player_id:133,vendor:'fixture-vendor',updated_at:quotedAt,prop_type:'points',line_value:10,market:{type:'milestone',odds:-400}}];
 const p=(r,n)=>{const dec=parseOddsPair(r.market.odds).decimalOdds,lin=r.line_value-.5;return {id:'selection-'+n,player:'Fixture Player '+n,team:'LAL',market:'pts',side:'over',line:20,decimalOdds:1.9,queenAltLine:{side:'over',market:'pts',line:lin,decimalOdds:dec,providerQuote:{source:'BALLDONTLIE',quoteId:String(r.id),providerEventId:'888',providerPlayerId:String(r.player_id),vendor:r.vendor,quotedAt,market:'pts',side:'over',line:lin,decimalOdds:dec,expiresAt,rawLineValue:r.line_value,rawAmericanOdds:r.market.odds,providerPropType:r.prop_type,providerMarketType:r.market.type}}}};
 const slate={props:rows.map((r,i)=>p(r,i+1))},game={id:888,visitor_team:{abbreviation:'DEN'},home_team:{abbreviation:'LAL'},datetime:tipUTC,status_state:'scheduled'},players=[{id:132,first_name:'Fixture',last_name:'Player 1',team:{abbreviation:'LAL'}},{id:133,first_name:'Fixture',last_name:'Player 2',team:{abbreviation:'LAL'}}];
 const cache={providerGames:{source:'BALLDONTLIE:/v1/games',capturedAt:now-1000,rows:[game]},providerPlayers:{source:'BALLDONTLIE:/v1/players/active',capturedAt:now-1000,complete:true,rows:players},providerOdds:[{source:'BALLDONTLIE:/v2/odds/player_props',capturedAt:now-1000,gameId:888,rows}]};
 const schedule={source:'NBA:official-scoreboard',capturedAt:now-1000,rows:[{gameId:'0022600101',away:'DEN',home:'LAL',tipUTC,status:1}]};
 const roster={source:'NBA:official-current-roster',capturedAt:now-1000,complete:true,rows:[{id:123,name:'Fixture Player 1',team:'LAL',traded:false,active:true},{id:124,name:'Fixture Player 2',team:'LAL',traded:false,active:true}]};
 const collector={readExistingRawBdlEvidence:async()=>cache,readExistingServerSlate:async()=>slate,readExistingOfficialSchedule:async()=>schedule,readExistingOfficialRoster:async()=>roster,parseOddsPair,clock:()=>now};
 const loaders=createCanonicalQuoteLoaders({readSnapshot:async()=>{const r=await collectHydratedProviderSnapshot(collector);return r.ok?r.snapshot:null},clock:()=>now});
 const quoteId='synthetic-combined-verified',combo={verified:true,source:'fixture-only',priceEvidence:'provider-combined',evidenceId:'fixture-independent-price',vendor:'fixture-vendor',quoteId,quotedAt,expiresAt,decimalOdds:1.71,
    legSelections:slate.props.map(r=>{const x=r.queenAltLine.providerQuote;return {selectionId:r.id,quoteId:x.quoteId,providerEventId:x.providerEventId,providerPlayerId:x.providerPlayerId,vendor:x.vendor,market:'PTS',side:x.side,line:x.line,decimalOdds:x.decimalOdds,quotedAt:x.quotedAt}})};
 const resolveQuote=serverQuoteResolver({...loaders,loadCombination:async()=>pairPresent?combo:null,clock:()=>now});
 const handler=createAuthenticatedDynamicLadderAdapter({transaction,clock:()=>now,bltPost:native.bltPost,makeId:()=> 'pair-fixture-'+(++seq),ready:async()=>true,entitled:async()=>true,accountingDayStart:native.playDayStartMs,
   userFrom:req=>native.userFrom(req,{sessionSecret:secret},now/1000),sameOrigin:req=>req.headers.get('origin')===origin,loadUpcomingSlates:async()=>[],resolveQuote,resolveFutureSource:async()=>null,validateRunSelection:async()=>false});
 const call=(path,body)=>handler(new Request(origin+'/api/test/runs'+path,{method:body===undefined?'GET':'POST',headers:{origin,cookie:'bl_session='+cookie,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 const req={kind:'start-slip',entryId:null,slot:null,expectedVersion:0,expectedSlotVersion:0,idempotencyKey:'fixture-both',startCoins:50,slip:{destination:'both',legs:slate.props.map(r=>({id:r.id,quoteId:r.queenAltLine.providerQuote.quoteId,line:r.queenAltLine.line,decimalOdds:r.queenAltLine.decimalOdds})),combinedQuoteId:quoteId,decimalOdds:1.71,proMode:'units',units:1,expectedProDebitMinor:1000,expectedLadderDebitMinor:5000}};
 const wallet=async()=> (await get('blt/acct/'+uid)).balanceC;
 try{
   assert.equal((await call('/commit',req)).status,409);assert.equal(await wallet(),50000);
   pairPresent=true;assert.equal((await call('/commit',{...req,slip:{...req.slip,decimalOdds:1.875}})).status,409);assert.equal(await wallet(),50000);
   const accepted=await call('/commit',req);assert.equal(accepted.status,200);const receipt=await accepted.json();assert.equal(receipt.acknowledgedDebitCoins,60);assert.notEqual(receipt.debits.proTxId,receipt.debits.ladderTxId);assert.equal(await wallet(),44000);assert.deepEqual(await(await call('/commit',req)).json(),receipt);
   const slip=(await get('blt/slips/'+uid))[0],run=(await get('ladder/slots/'+uid))[0];
   assert.equal(slip.odds,1.71);assert.deepEqual(slip.legs.map(l=>l.playerId),['123','124']);assert.ok(slip.legs.every(l=>l.gameId==='0022600101'));
   now=initialNow+400000;
   const loadOfficialFinal=async({gameId})=>({source:'NBA:official-boxscore',verified:true,box:{gameId:wrongFinal?'0022609999':gameId,gameStatus:3,homeTeam:{players:[{personId:'123',played:'1',statistics:{points:16}},{personId:'124',played:partialVoid?'0':'1',statistics:{points:12}}]},awayTeam:{players:[]}}});
   const settlePro=()=>settleIntegratedPro({uid,slipId:slip.id,transaction,loadOfficialFinal,bltPost:native.bltPost,clock:()=>now});
   const settleRun=()=>settleLadderAttempt({uid,slot:run.slot,entryId:run.entryId,attemptVersion:run.version,transaction,loadOfficialFinal,clock:()=>now,dynamicRuns:true});
   wrongFinal=true;assert.equal((await settlePro()).settled,false);assert.equal((await settleRun()).settled,false);wrongFinal=false;
   assert.equal((await settlePro()).settled,false);assert.equal((await settleRun()).settled,false);assert.equal(await wallet(),44000); // partial VOID holds both until authoritative adjusted quote
   partialVoid=false;const a=await settlePro(),b=await settleRun();assert.equal(a.payoutMinor,1710);assert.equal(b.escrowMinor,8550);assert.equal(await wallet(),45710);
   assert.deepEqual(await settlePro(),a);assert.deepEqual(await settleRun(),b);assert.equal(await wallet(),45710);
   const final=await(await call('')).json();assert.equal(final.balanceMinor,45710);assert.equal(final.daily.usedMinor,1000);assert.equal(final.daily.capMinor,5000);assert.equal(final.items[0].escrowMinor,8550);assert.equal(final.items[0].lastCompletedLevel,1);
 }finally{await db.close()}
});
