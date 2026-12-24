import {test} from 'node:test';import assert from 'node:assert/strict';
import {regularPropUnitPlan} from '../regular-prop-unit-plan.mjs';
const selection={gameId:'0022600101',playerId:'123',market:'PTS',line:20.5,side:'over'};
const plan=(units,accepted=[],account={balanceC:50000,playPct:3},prop=selection)=>regularPropUnitPlan({account,selection:prop,accepted,units});
test('saved signup 3%, current available balance, fractional units',()=>{
  assert.equal(plan(1.5).stakeMinor,2250);
  assert.equal(plan(1.5).stakeMinor,2250);
  assert.equal(plan(1.51).eligible,false);
  assert.equal(plan(0).eligible,false);
  assert.equal(plan(-1).eligible,false);
  assert.equal(plan(1.005).eligible,false);
  assert.equal(plan(1.5,[],{balanceC:50750,playPct:3}).stakeMinor,2283);
  assert.equal(plan(1.5,[],{balanceC:50000,playPct:5}).stakeMinor,3750);
  assert.equal(plan(1.5,[],{balanceC:50000,playPct:6}).eligible,false);
});
test('cumulative 1.5 units across line/side changes and earlier accepted entries',()=>{
  const a=[{selection,units:1}];
  assert.equal(plan(.5,a,{balanceC:47750,playPct:3},{...selection,line:19.5}).stakeMinor,716);
  assert.equal(plan(.51,a,{balanceC:47750,playPct:3},{...selection,side:'under'}).eligible,false);
  assert.equal(plan(1.5,a,{balanceC:47750,playPct:3},{...selection,market:'REB'}).eligible,true);
  assert.equal(plan(1,[{selection,units:1.5,result:'VOID'}]).eligible,false);
});
test('fails closed if prior exposure or canonical identity cannot be reconciled',()=>{
  assert.equal(plan(1,[{selection:{market:'PTS'},units:1}]).eligible,false);
  assert.equal(plan(1,[],{balanceC:99,playPct:5}).eligible,false);
  assert.equal(plan(1,[],{balanceC:50000,playPct:3,frozen:true}).eligible,false);
  assert.equal(plan(1,[],undefined,{...selection,playerId:''}).eligible,false);
});
