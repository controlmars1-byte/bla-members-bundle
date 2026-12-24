import test from 'node:test';
import assert from 'node:assert/strict';
import {bdlQuoteProvenance,readOnlyQuoteFields} from '../site/court-kings/provider-quote-provenance.mjs';
const nowMs=Date.parse('2026-12-23T20:10:00Z');
const row={id:5002,game_id:888,player_id:132,vendor:'FanDuel',updated_at:'2026-12-23T20:05:00Z',market:{type:'over_under',over_odds:-110,under_odds:-115},line_value:'21.5',prop_type:'points'};
const input={line:21.5,side:'over',market:'pts',decimalOdds:1.91,nowMs};
test('provider IDs and source date preserved, not settlement identity or funding eligibility',()=>{
 const p=bdlQuoteProvenance(row,888,input);
 assert.deepEqual(p,{source:'BALLDONTLIE',quoteId:'5002',quotedAt:row.updated_at,providerEventId:'888',providerPlayerId:'132',vendor:'FanDuel',market:'pts',side:'over',line:21.5,decimalOdds:1.91,expiresAt:Date.parse(row.updated_at)+30*60*1000});
 assert.equal(p.eventId,undefined);assert.equal(p.playerId,undefined);assert.equal(p.coinEligible,undefined);
 assert.equal(readOnlyQuoteFields(p,nowMs).quoteId,'5002');
});
test('never infer missing ID, event, vendor or timestamp; reject wrong event, future and stale quotes',()=>{
 for(const change of [{id:null},{game_id:null},{game_id:999},{player_id:null},{vendor:''},{updated_at:null},{updated_at:'tomorrow'},{updated_at:'2026-12-23T20:11:00Z'},{updated_at:'2026-12-23T19:40:00Z'}]){
   const bad={...row,...change};assert.equal(bdlQuoteProvenance(bad,888,input),null);
 }
 assert.deepEqual(readOnlyQuoteFields(null,nowMs),{quoteId:null,quotedAt:null,providerQuote:null});
});
test('cache hydration cannot extend quote lifetime; sides retain exact identity',()=>{
 const p=bdlQuoteProvenance(row,888,{...input,side:'under',decimalOdds:1.87});
 assert.equal(p.side,'under');assert.equal(p.decimalOdds,1.87);
 assert.deepEqual(readOnlyQuoteFields(p,p.expiresAt),{quoteId:null,quotedAt:null,providerQuote:null});
 const milestone={...row,market:{type:'milestone',odds:-390}};
 assert.equal(bdlQuoteProvenance(milestone,888,{...input,side:'under'}),null);
});

test('actual BDL fallback pipeline preserves exact source fields for both prices while unbound quotes stay read-only',async()=>{
 const {createCourtKingsSlateService}=await import('../site/court-kings/pipeline.mjs');
 let clock=nowMs;
 const fake=async url=>{
   const u=String(url);
   const ok=data=>({ok:true,status:200,json:async()=>data});
   if(u.includes('balldontlie.io')&&u.includes('/v1/games'))return ok({data:[{id:888,datetime:'2026-12-24T03:00:00Z',status_state:'scheduled',visitor_team:{abbreviation:'DEN'},home_team:{abbreviation:'LAL'}}]});
   if(u.includes('balldontlie.io')&&u.includes('/v1/players/active'))return ok({data:[{id:132,first_name:'Test',last_name:'Player',position:'G',team:{abbreviation:'LAL'}}],meta:{next_cursor:null}});
   if(u.includes('balldontlie.io')&&u.includes('/v2/odds/player_props'))return ok({data:[row,{...row,id:5003,updated_at:undefined,line_value:'14'}]});
   return ok({events:[],data:[],items:[],meta:{next_cursor:null}});
 };
 const svc=createCourtKingsSlateService({fetchImpl:fake,getBdlKey:()=> 'fixture-key',now:()=>new Date(clock),ttlMs:1});
 const kv={get:async()=>null};
 let slate=await svc.buildSlate({kv,forceRefresh:true});
 for(const side of ['over','under']){
   const p=slate.props.find(p=>p.side===side);
   assert.ok(p);assert.equal(p.coinEligible,false);assert.equal(p.quoteId,'5002');assert.equal(p.providerQuote.side,side);
   assert.equal(p.providerQuote.decimalOdds,p.decimalOdds);assert.equal(p.providerQuote.providerEventId,'888');
   assert.equal(p.providerQuote.providerPlayerId,'132');assert.equal(p.providerQuote.eventId,undefined);
 }
 const over=slate.props.find(p=>p.side==='over');
 assert.ok(over.queenAltLine,'display-only alt with missing time remains visible');
 assert.equal(over.queenAltLine.quoteId,null);assert.equal(over.queenAltLine.quotedAt,null);
 clock=Date.parse(row.updated_at)+30*60*1000+1;
 slate=await svc.buildSlate({kv,forceRefresh:true});
 assert.ok(slate.props.length);assert.ok(slate.props.every(p=>!p.quoteId&&!p.providerQuote&&!p.coinEligible));
});
