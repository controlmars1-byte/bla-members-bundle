import test from 'node:test';import assert from 'node:assert/strict';
import {currentProPlan} from '../current-pro-plan.mjs';
const d='2026-12-24T00:00:00Z',dayStartMs=Date.parse(d),make=(balanceC,stakeC=[])=>({account:{balanceC,playPct:3},slips:stakeC.map(n=>({stakeC:n,createdAt:d})),dayStartMs});
test('owner example: current balance recalculates daily cap; accepted first stake unchanged',()=>{
  assert.equal(currentProPlan(make(50000)).stakeMinor,1500);
  const second=currentProPlan(make(48500,[1500]));assert.equal(second.stakeMinor,925);assert.equal(second.roomMinor,925);
  assert.equal(currentProPlan({...make(48500,[1500]),requestedMinor:926}).eligible,false);
  assert.equal(currentProPlan({...make(48500,[1500]),requestedMinor:500}).stakeMinor,500);
  assert.equal(currentProPlan(make(47575,[1500,925])).eligible,false);
});
test('configured % and fractional cents floor, no overspend',()=>{
  assert.equal(currentProPlan({...make(100019),account:{balanceC:100019,playPct:2}}).stakeMinor,2000);
  assert.equal(currentProPlan({...make(100),requestedMinor:200}).eligible,false);
  assert.equal(currentProPlan({...make(50000),requestedMinor:-1}).eligible,false);
  const prior={stakeC:1500,createdAt:'2026-12-23T23:59:59Z'};
  assert.equal(currentProPlan({...make(50000),slips:[prior]}).stakeMinor,1500);
});
test('confirmed settled credits affect next cap; pending potential is ignored',()=>{const a=make(48500,[1500]);a.slips[0].potentialC=100000;assert.equal(currentProPlan(a).stakeMinor,925);a.account.balanceC=51500;assert.equal(currentProPlan(a).stakeMinor,1075);a.slips.push({stakeC:925,createdAt:d});assert.equal(currentProPlan(a).eligible,false);});
