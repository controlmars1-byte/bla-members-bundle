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

test('pair price requires exact trusted source selections, safe source time and explicit calibrated joint evidence',async()=>{
 const f=fixture(),q1={...f.selection.providerQuote,quoteId:'9991'},q2={...q1,quoteId:'9992',providerPlayerId:'133',line:9.5,decimalOdds:1.25};
 f.selection.kind='alt';f.selection.providerQuote=q1;
 const second={...f.selection,id:'fixture-second',player:'Second Fixture',line:9.5,decimalOdds:1.25,providerQuote:q2};f.selections.push(second);
 f.providerPlayers.rows.push({id:133,first_name:'Second',last_name:'Fixture',team:{abbreviation:'LAL'}});
 f.officialRoster.rows.push({id:124,name:'Second Fixture',team:'LAL',active:true,traded:false});
 const both=[f.selection,second],selectionIds=both.map(l=>l.id),quoteIds=both.map(l=>l.providerQuote.quoteId),combinedQuoteId='synthetic-combo-evidence';
 const selections=both.map(l=>({selectionId:l.id,...Object.fromEntries(['quoteId','providerEventId','providerPlayerId','vendor','market','side','line','decimalOdds','quotedAt'].map(k=>[k,l.providerQuote[k]]))}));
 const c={verified:true,source:'synthetic-fixture',priceEvidence:'provider-combined',evidenceId:'fixture-only',vendor:'fixture',quoteId:combinedQuoteId,quotedAt:new Date(now-1000).toISOString(),expiresAt:now+10000,decimalOdds:1.71,legSelections:selections,
 probabilityEvidence:{calibrated:true,source:'synthetic-joint-model',evidenceId:'synthetic-calibration',combinedQuoteId,decimalOdds:1.71,selectionIds,jointProbability:.65,asOf:new Date(now-1000).toISOString()}};
 const make=(combo,snap=f)=>serverQuoteResolver({...createCanonicalQuoteLoaders({readSnapshot:async()=>snap,clock:()=>now}),loadCombination:async()=>combo,clock:()=>now});
 const req={uow:{},quoteIds,selectionIds,combinedQuoteId};
 const resolved=await make(c)(req);assert.equal(resolved.decimalOdds,1.71);assert.notEqual(resolved.decimalOdds,1.5*1.25);assert.equal(resolved.probabilityCalibrated,true);assert.equal(resolved.jointProbability,.65);
 for(const mutate of [
   x=>delete x.priceEvidence,x=>x.priceEvidence='individual-product',x=>delete x.evidenceId,x=>delete x.legSelections,x=>x.legSelections[0].side='under',
   x=>x.legSelections[0].line=13.5,x=>x.legSelections[0].selectionId='different',x=>x.legSelections[1].providerPlayerId='132',
   x=>x.legSelections[0].decimalOdds=1.4,x=>x.legSelections[0].quotedAt=new Date(now-2000).toISOString(),
   x=>x.vendor='other',x=>x.quotedAt=new Date(now+1).toISOString(),x=>x.quotedAt=new Date(now-1800001).toISOString(),
   x=>x.expiresAt=now,x=>x.legSelections[1]=x.legSelections[0]
 ]){const bad=structuredClone(c);mutate(bad);assert.equal(await make(bad)(req),null)}
 assert.equal(await make(null)(req),null);
 for(const mutate of [x=>delete x.probabilityEvidence,x=>x.probabilityEvidence.combinedQuoteId='wrong',x=>x.probabilityEvidence.selectionIds=['wrong',selectionIds[1]],x=>x.probabilityEvidence.decimalOdds=1.8,x=>x.probabilityEvidence.asOf=new Date(now+1).toISOString(),x=>x.probabilityEvidence.jointProbability=1]){
   const bad=structuredClone(c);mutate(bad);const q=await make(bad)(req);assert.ok(q);assert.equal(q.probabilityCalibrated,false);assert.equal(q.jointProbability,null);
 }
});
