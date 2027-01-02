import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePropLineNba, matchPropLineToSlate, createPropLineNbaSource } from '../propline-nba-ingestion.mjs';
import { fillMissingSupplementalQueenOffers } from '../site/court-kings/pipeline.mjs';

const now = Date.parse('2027-01-01T00:00:00Z');
const iso = ms => new Date(ms).toISOString();
const game = {state:'pre',espnGameId:'123',gameKey:'UTA-BOS',home:'BOS',away:'UTA',tipISO:iso(now+7200000)};
const player = {espnPlayerId:'42',playerKey:'sampleplayer',name:'Sample Player',team:'BOS',status:'Active'};
const rosters = {byId:new Map([['42',player]])};
const outcome = {name:'5+ Assists',description:'Sample Player',price:-150,player_id:'nba:synthetic',player_team:'Boston Celtics',last_seen_at:iso(now-60000)};
const raw = (o=outcome, lineType='milestone') => [{id:'e',sport_key:'basketball_nba',home_team:'Boston Celtics',away_team:'Utah Jazz',commence_time:game.tipISO,live:false,bookmakers:[{key:'fanduel',markets:[{key:'player_assists',line_type:lineType,outcomes:[o]}]}]}];
const key = 'sampleplayer|UTA-BOS|ast';
const pool = () => matchPropLineToSlate(normalizePropLineNba(raw(),now),[game],rosters,now);

test('explicit milestone threshold, timestamp, source identity and decimal conversion', () => {
 const q = pool().get(key)[0];
 assert.equal(q.line,4.5); assert.equal(q.side,'over'); assert.equal(q.sourceLineType,'milestone');
 assert.equal(q.playerId,'42'); assert.equal(q.eventId,'123'); assert.equal(q.quotedAt,outcome.last_seen_at);
 assert.equal(q.decimalOdds,1+100/150);
});

test('no inferred line type, stale/future quotes, conflicting types, wrong side or team', () => {
 for (const [o,t] of [[outcome,null],[{...outcome,last_seen_at:iso(now-900000)},'milestone'],
 [{...outcome,last_seen_at:iso(now+1)},'milestone'],[{...outcome,line_type:'main'},'milestone'],
 [{...outcome,player_team:'Phoenix Suns'},'milestone'],[{...outcome,name:'Under',point:4.5},'alternate']]) {
  assert.equal(matchPropLineToSlate(normalizePropLineNba(raw(o,t),now),[game],rosters,now).size,0);
 }
 assert.equal(matchPropLineToSlate(normalizePropLineNba(raw(),now),[{...game,espnGameId:'x',tipISO:iso(now+9000000)}],rosters,now).size,0);
 const ambiguous={byId:new Map([['42',player],['43',{...player,espnPlayerId:'43'}]])};
 assert.equal(matchPropLineToSlate(normalizePropLineNba(raw(),now),[game],ambiguous,now).size,0);
});

test('default off and missing key never contact provider',async()=>{
 let n=0;
 const fetchImpl=async()=>{n++;throw Error('unexpected')};
 for (const cfg of [{enabled:()=>false,getKey:()=>'x'},{enabled:()=>true,getKey:()=>''}]) {
  assert.equal((await createPropLineNbaSource({...cfg,fetchImpl,clock:()=>now})({games:[game],rosters})).size,0);
 }
 assert.equal(n,0);
});

test('one shared bulk call; no forced refresh in window; expired or failed data is not reused',async()=>{
 let n=0, t=now;
 const source=createPropLineNbaSource({enabled:()=>true,getKey:()=>'synthetic-test',clock:()=>t,
 fetchImpl:async(url,options)=>{
  n++; assert.equal(url.pathname,'/v1/sports/basketball_nba/odds');
  assert.equal(url.searchParams.get('markets').includes('player_assists'),true);
  assert.ok(url.searchParams.get('bookmakers').split(',').includes('fanduel'));
  assert.ok(!url.searchParams.get('bookmakers').split(',').includes('all'));
  assert.equal(options.headers['X-API-Key'],'synthetic-test');
  if(n>1) throw Error('synthetic failure');
  return {ok:true,headers:{get:()=>null},json:async()=>raw()};
 }});
 const input={games:[game],rosters};
 const [a,b]=await Promise.all([source(input),source(input)]);
 assert.equal(a.size,1); assert.equal(b.size,1); assert.equal(n,1);
 await source(input); assert.equal(n,1);
 t+=900000; assert.equal((await source(input)).size,0); assert.equal(n,2);
 await source(input); assert.equal(n,2);
});

test('reported daily reserve pauses refresh',async()=>{
 let n=0,t=now;
 const source=createPropLineNbaSource({enabled:()=>true,getKey:()=>'synthetic-test',clock:()=>t,
 fetchImpl:async()=>{n++;return {ok:true,headers:{get:k=>k==='X-Daily-Remaining'?'99':null},json:async()=>raw()};}});
 const input={games:[game],rosters};
 await source(input); t+=900000; assert.equal((await source(input)).size,0); assert.equal(n,1);
});

test('fill only missing matching alternate, retain original regular line and occupied group',()=>{
 const row={id:'r',playerKey:player.playerKey,gameKey:game.gameKey,market:'ast',side:'over',line:6.5,espnPlayerId:'42',espnGameId:'123',logs:[]};
 const original={...row,queenAltLine:{line:4.5,decimalOdds:1.4,source:'Existing'}};
 fillMissingSupplementalQueenOffers([original],pool(),new Map([[game.gameKey,game]]),now);
 assert.equal(original.queenAltLine.source,'Existing');
 const missing={...row};
 fillMissingSupplementalQueenOffers([missing],pool(),new Map([[game.gameKey,game]]),now);
 assert.equal(missing.line,6.5); assert.equal(missing.queenAltLine?.source,'PropLine');
 assert.equal(missing.queenAltLine.sourceLineType,'milestone');
 assert.equal(missing.altLines,undefined);
 const wrong={...row,espnPlayerId:'999'};
 fillMissingSupplementalQueenOffers([wrong],pool(),new Map([[game.gameKey,game]]),now);
 assert.equal(wrong.queenAltLine,undefined);
});

test('fail closed when decoded provider body exceeds finite cap, no fast retry',async()=>{
 let n=0, cancelled=false;
 const source=createPropLineNbaSource({enabled:()=>true,getKey:()=>'synthetic-test',clock:()=>now,
 fetchImpl:async()=>{n++; return {ok:true, headers:{get:k=>k==='content-length'?'999999999':null},
 body:{cancel:async()=>{cancelled=true}},json:async()=>{throw Error('must not parse oversized body');}};}});
 const input={games:[game],rosters};
 assert.equal((await source(input)).size,0); assert.equal(cancelled,true);
 assert.equal((await source(input)).size,0); assert.equal(n,1);
});
