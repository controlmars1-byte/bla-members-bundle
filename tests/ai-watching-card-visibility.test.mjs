import test from 'node:test';
import assert from 'node:assert/strict';
import {researchCardVisibility as view} from '../ai-watching-card-visibility.mjs';
const card={game:'EXA @ EXH',tipAEDT:'2026-12-11T11:00:00+11:00'};
const gm={id:'0022600023',away:'EXA',home:'EXH',tipUTC:'2026-12-11T00:00:00Z'};
const tip=Date.parse(gm.tipUTC),finalAt='2026-12-11T02:40:00Z',end=Date.parse(finalAt),two=7200000;
test('card and chart are read-only at tip and remain for two hours after final',()=>{
 assert.deepEqual(view(card,null,tip-1),{visible:true,readOnly:false,until:tip});
 assert.deepEqual(view(card,{...gm,state:'live'},tip),{visible:true,readOnly:true,until:null});
 assert.deepEqual(view(card,{...gm,state:'final',finalAt},end+two-1),{visible:true,readOnly:true,until:end+two});
 assert.equal(view(card,{...gm,state:'final',finalAt},end+two).visible,false);
});
test('no guessing final time or matching the wrong game',()=>{
 for(const g of [null,{...gm,away:'XYZ',state:'live'},{...gm,tipUTC:'2026-12-12T00:00:00Z',state:'live'},
  {...gm,state:'postponed'},{...gm,state:'final'},{...gm,state:'final',finalAt:'2026-12-12T02:40:00Z'}])
  assert.equal(view(card,g,tip+1000).visible,false);
});
