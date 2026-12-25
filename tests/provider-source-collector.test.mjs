import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';
import {collectExistingProviderSnapshot,collectHydratedProviderSnapshot,confirmRawBdlSelection} from '../provider-source-collector.mjs';
import {createCanonicalQuoteLoaders} from '../canonical-provider-crosswalk.mjs';
import {serverQuoteResolver} from '../authenticated-virtual-slip-adapter.mjs';
const source=readFileSync(new URL('../site/court-kings/pipeline.mjs',import.meta.url),'utf8');
const begin=source.indexOf('export function parseOddsPair('),end=source.indexOf('\n}',begin)+2;
const parseOddsPair=runInNewContext(source.slice(begin,end).replace('export function','function')+'\nparseOddsPair');
const now=Date.parse('2026-12-24T05:38:22Z'),tip='2026-12-24T08:00:00Z';
function setup(){
  // Synthetic raw API response schema. No genuine provider IDs are asserted.
  const providerQuote={source:'BALLDONTLIE',quoteId:'9991',providerEventId:'888',providerPlayerId:'132',vendor:'fixture',quotedAt:new Date(now-1000).toISOString(),market:'pts',side:'over',line:14.5,decimalOdds:1.5,expiresAt:now+60000};
  const item={id:9991,game_id:888,player_id:132,vendor:'fixture',updated_at:providerQuote.quotedAt,prop_type:'points',line_value:14.5,market:{type:'over_under',over_odds:-200,under_odds:150}};
  const prop={id:'fixture',player:'Fixture Player',team:'LAL',market:'pts',side:'over',line:14.5,decimalOdds:1.5,providerQuote};
  const games=[{id:888,visitor_team:{abbreviation:'DEN'},home_team:{abbreviation:'LAL'},datetime:tip}];
  const players=[{id:132,first_name:'Fixture',last_name:'Player',team:{abbreviation:'LAL'}}];
  const scoreboard={scoreboard:{games:[{gameId:'0022600101',awayTeam:{teamTricode:'DEN'},homeTeam:{teamTricode:'LAL'},gameTimeUTC:tip,gameStatus:1}]}};
  const roster={source:'NBA:official-current-roster',complete:true,capturedAt:now-1000,rows:[{id:123,name:'Fixture Player',team:'LAL',active:true,traded:false}]};
  const paths=[];
  const cfg={clock:()=>now,candidateDates:['2026-12-24'],parseOddsPair,
    readBdlPage:async(path,params)=>{paths.push(path);const rows=path==='/v1/games'?games:path==='/v1/players/active'?players:[item];return {ok:true,status:200,json:{data:rows,meta:path==='/v2/odds/player_props'?{per_page:rows.length}:{next_cursor:null}}}},
    readServerSlate:async()=>({props:[prop]}),readOfficialScoreboard:async()=>scoreboard,readOfficialRosterSnapshot:async()=>roster};
  return {cfg,prop,item,paths,roster};
}
test('capture actual existing pipeline field shape and raw quote equality; canonical official identity resolver',async()=>{
  const f=setup(),result=await collectExistingProviderSnapshot(f.cfg);
  assert.equal(result.ok,true);assert.deepEqual(f.paths,['/v1/games','/v1/players/active','/v2/odds/player_props']);
  assert.equal(result.snapshot.selections[0].market,'PTS');
  const loaders=createCanonicalQuoteLoaders({readSnapshot:async()=>result.snapshot,clock:()=>now});
  const resolve=serverQuoteResolver({...loaders,loadCombination:async()=>null,clock:()=>now});
  const q=await resolve({uow:{},quoteIds:['9991'],selectionIds:['fixture'],combinedQuoteId:null});
  assert.equal(q.legs[0].gameId,'0022600101');assert.equal(q.legs[0].playerId,'123');assert.equal(q.legs[0].decimalOdds,1.5);
  // Same raw source ID may offer distinct sides, verify the correct side's price.
  const under={...f.prop,kind:'regular',side:'under',decimalOdds:2.5,providerQuote:{...f.prop.providerQuote,side:'under',decimalOdds:2.5}};
  assert.equal(confirmRawBdlSelection(under,[f.item],now,parseOddsPair).decimalOdds,2.5);
  assert.equal(confirmRawBdlSelection({...under,decimalOdds:1.5,providerQuote:{...under.providerQuote,decimalOdds:1.5}},[f.item],now,parseOddsPair),null);
});
test('401/403 halts immediately, 429 no burst retry, incomplete pages never reuse cache',async()=>{
  for(const status of [401,403,429]){
    const f=setup();let calls=0;f.cfg.readBdlPage=async()=>{calls++;return {ok:false,status,json:{secret:'never exposed'}}};
    const r=await collectExistingProviderSnapshot(f.cfg);assert.deepEqual(r,{ok:false,source:'/v1/games',status:'http-'+status,snapshot:null});assert.equal(calls,1);
  }
  const f=setup();f.cfg.readBdlPage=async()=>({ok:true,status:200,json:{data:[],meta:{}}});
  assert.equal((await collectExistingProviderSnapshot(f.cfg)).status,'incomplete-pagination');
  f.cfg.readBdlPage=async()=>({ok:true,status:200,json:{data:[],meta:{next_cursor:'repeat'}}});
  assert.equal((await collectExistingProviderSnapshot(f.cfg)).status,'invalid-pagination');
});
test('future timestamps like live 07:22 quote observed at 05:38, synthetic IDs, wrong raw market and absent official current roster all fail closed',async()=>{
  const f=setup();const future='2026-12-24T07:22:00Z';
  const sel={...f.prop,kind:'regular',providerQuote:{...f.prop.providerQuote,quotedAt:future,expiresAt:Date.parse(future)+1800000}};
  assert.equal(confirmRawBdlSelection(sel,[{...f.item,updated_at:future}],now,parseOddsPair),null);
  assert.equal(confirmRawBdlSelection({...f.prop,kind:'regular',providerQuote:{...f.prop.providerQuote,quoteId:'espn-synthetic-123'}},[f.item],now,parseOddsPair),null);
  assert.equal(confirmRawBdlSelection({...f.prop,kind:'regular'},[{...f.item,prop_type:'assists'}],now,parseOddsPair),null);
  f.cfg.readOfficialRosterSnapshot=async()=>null;
  assert.equal((await collectExistingProviderSnapshot(f.cfg)).status,'current-roster-or-schedule-unavailable');
  f.cfg.readOfficialRosterSnapshot=async()=>({...f.roster,source:'NBA:season-totals'});
  assert.equal((await collectExistingProviderSnapshot(f.cfg)).status,'current-roster-or-schedule-unavailable');
});


test('no-call hydration adapter requires exact raw wrapper, complete current native data and official crosswalk; unknown trade or missing pair stays closed',async()=>{
 const f=setup(),g={id:888,visitor_team:{abbreviation:'DEN'},home_team:{abbreviation:'LAL'},datetime:tip},player={id:132,first_name:'Fixture',last_name:'Player',team:{abbreviation:'LAL'}};
 Object.assign(f.prop.providerQuote,{rawLineValue:f.item.line_value,rawAmericanOdds:f.item.market.over_odds,providerPropType:f.item.prop_type,providerMarketType:f.item.market.type,expiresAt:Date.parse(f.item.updated_at)+1800000});
 const cache={providerGames:{source:'BALLDONTLIE:/v1/games',capturedAt:now-1000,rows:[g]},providerPlayers:{source:'BALLDONTLIE:/v1/players/active',capturedAt:now-1000,complete:true,rows:[player]},providerOdds:[{source:'BALLDONTLIE:/v2/odds/player_props',capturedAt:now-1000,gameId:888,rows:[f.item]}]};
 const schedule={source:'NBA:official-scoreboard',capturedAt:now-1000,rows:[{gameId:'0022600101',away:'DEN',home:'LAL',tipUTC:tip,status:1}]};
 const cfg={clock:()=>now,parseOddsPair,readExistingRawBdlEvidence:async()=>cache,readExistingServerSlate:async()=>({props:[f.prop]}),readExistingOfficialSchedule:async()=>schedule,readExistingOfficialRoster:async()=>f.roster};
 const r=await collectHydratedProviderSnapshot(cfg);assert.equal(r.ok,true);assert.deepEqual(f.paths,[],'never invokes provider readBdlPage');
 const loaders=createCanonicalQuoteLoaders({readSnapshot:async()=>r.snapshot,clock:()=>now}),resolve=serverQuoteResolver({...loaders,loadCombination:async()=>null,clock:()=>now});
 const q=await resolve({uow:{},quoteIds:['9991'],selectionIds:['fixture'],combinedQuoteId:null});assert.equal(q.legs[0].gameId,'0022600101');assert.equal(q.legs[0].playerId,'123');
 assert.equal(await resolve({uow:{},quoteIds:['9991','missing'],selectionIds:['fixture','second'],combinedQuoteId:'not-quoted'}),null);
 const unknown={...f.roster,rows:[{...f.roster.rows[0],traded:null}]};assert.equal((await collectHydratedProviderSnapshot({...cfg,readExistingOfficialRoster:async()=>unknown})).status,'no-verified-canonical-selection');
 assert.equal((await collectHydratedProviderSnapshot({...cfg,readExistingOfficialSchedule:async()=>null})).status,'current-roster-or-schedule-unavailable');
 const missing=structuredClone(cache);missing.providerPlayers.complete=false;assert.equal((await collectHydratedProviderSnapshot({...cfg,readExistingRawBdlEvidence:async()=>missing})).status,'no-complete-fresh-raw-cache');
 const shifted=structuredClone(cache);shifted.providerOdds[0].rows[0].line_value=14.51;assert.equal((await collectHydratedProviderSnapshot({...cfg,readExistingRawBdlEvidence:async()=>shifted})).status,'no-exact-current-raw-selections');
 const bad=structuredClone(f.prop);delete bad.providerQuote.rawAmericanOdds;assert.equal((await collectHydratedProviderSnapshot({...cfg,readExistingServerSlate:async()=>({props:[bad]})})).status,'no-exact-current-raw-selections');
});
