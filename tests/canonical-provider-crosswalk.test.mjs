import {test} from 'node:test';import assert from 'node:assert/strict';
import {canonicalizeProviderSelection,createCanonicalQuoteLoaders} from '../canonical-provider-crosswalk.mjs';
import {serverQuoteResolver} from '../authenticated-virtual-slip-adapter.mjs';
const now=Date.parse('2026-12-24T02:00:00Z'),tip='2026-12-24T03:00:00Z';
function fixture(){
  // Synthetic provider IDs and official roster records. Never real quote evidence.
  const providerQuote={source:'BALLDONTLIE',quoteId:'9991',providerEventId:'888',providerPlayerId:'132',vendor:'fixture',quotedAt:new Date(now-1000).toISOString(),market:'PTS',side:'over',line:14.5,decimalOdds:1.5,expiresAt:now+10000};
  const selection={id:'fixture-over',kind:'regular',providerQuote,player:'Fixture Player',team:'LAL',market:'PTS',side:'over',line:14.5,decimalOdds:1.5};
  return {selection,selections:[selection],
    providerGames:{source:'BALLDONTLIE:/v1/games',capturedAt:now-500,rows:[{id:888,visitor_team:{abbreviation:'DEN'},home_team:{abbreviation:'LAL'},datetime:tip}]},
    providerPlayers:{source:'BALLDONTLIE:/v1/players/active',capturedAt:now-500,rows:[{id:132,first_name:'Fixture',last_name:'Player',team:{abbreviation:'LAL'}}]},
    officialSchedule:{source:'NBA:official-scoreboard',capturedAt:now-500,rows:[{gameId:'0022600101',away:'DEN',home:'LAL',tipUTC:tip,status:1}]},
    officialRoster:{source:'NBA:official-current-roster',capturedAt:now-500,complete:true,rows:[{id:123,name:'Fixture Player',team:'LAL',active:true,traded:false}]},now};
}
test('canonical crosswalk accepts exact source rows and uniquely matched official event/player only',()=>{
 const f=fixture(),r=canonicalizeProviderSelection(f);assert.equal(r.mapping.officialGameId,'0022600101');assert.equal(r.mapping.officialPlayerId,'123');assert.equal(r.quote.quoteId,'9991');
 for(const mutate of [
   x=>x.selection.providerQuote.quoteId='bdl-888-132',x=>delete x.selection.providerQuote.quotedAt,
   x=>x.selection.providerQuote.quotedAt=new Date(now-2000000).toISOString(),x=>x.selection.side='under',
   x=>x.providerGames.rows[0].datetime='2026-12-24T03:01:00Z',x=>x.providerGames.rows[0].visitor_team.abbreviation='LAL',
   x=>x.providerPlayers.source='analytics-cache',x=>x.providerPlayers.rows[0].team.abbreviation='DEN',
   x=>x.officialSchedule.rows[0].status=2,x=>x.officialSchedule.rows.push({...x.officialSchedule.rows[0],gameId:'0022600102'}),
   x=>x.officialRoster.rows[0].name='F Player',x=>x.officialRoster.rows[0].traded=true,x=>x.officialRoster.rows[0].active=false,
   x=>x.officialRoster.rows.push({...x.officialRoster.rows[0],id:124,team:'DEN'}),x=>x.officialRoster.complete=false,
   x=>x.officialSchedule.capturedAt=now-600000
 ]){const a=fixture();mutate(a);assert.equal(canonicalizeProviderSelection(a),null)}
});
test('quote resolver binds same provider quote ID to exact selection side, and fails closed without evidence',async()=>{
 const f=fixture();const under={...f.selection,id:'fixture-under',side:'under',providerQuote:{...f.selection.providerQuote,side:'under'}};
 f.selections.push(under);
 const make=snap=>serverQuoteResolver({...createCanonicalQuoteLoaders({readSnapshot:async()=>snap,clock:()=>now}),loadCombination:async()=>null,clock:()=>now});
 const resolve=make(f);
 const over=await resolve({uow:{},quoteIds:['9991'],selectionIds:['fixture-over'],combinedQuoteId:null});
 assert.equal(over.legs[0].side,'over');assert.equal(over.legs[0].id,'fixture-over');
 const u=await resolve({uow:{},quoteIds:['9991'],selectionIds:['fixture-under'],combinedQuoteId:null});assert.equal(u.legs[0].side,'under');
 assert.equal(await resolve({uow:{},quoteIds:['9991'],selectionIds:['missing'],combinedQuoteId:null}),null);
 assert.equal(await resolve({uow:{},quoteIds:['9991'],combinedQuoteId:null}),null);
 assert.equal(await make({...f,providerGames:null})({uow:{},quoteIds:['9991'],selectionIds:['fixture-over'],combinedQuoteId:null}),null);
});
