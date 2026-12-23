import test from 'node:test';
import assert from 'node:assert/strict';
import { paceMeterView } from '../site/court-kings/pace-meter.mjs';
const show = (teamPace,paceChange) => paceMeterView({paceAvailable:true,teamPace,paceChange});
test('center normal, distinguish team trips from points, show relative speed',()=>{
  assert.equal(show(100.4,1.1).headline,'1.1% faster than usual');
  assert.match(show(100.4,1.1).trips,/1.1 more turns with the ball per team/);
  assert.equal(show(110,-2.2).headline,'2.0% slower than usual');
  assert.ok(show(110,-2.2).marker<50);
  assert.equal(show(100,0).marker,50);
  assert.equal(show(100,0).speed,'Normal');
  assert.equal(show(100,20).headline,'20.0% faster than usual');
  assert.ok(show(100,20).marker<100);
});
test('missing pace never appears normal',()=>{
  for(const b of [null,{}, {paceAvailable:false,teamPace:100,paceChange:0}, {paceAvailable:true,teamPace:0,paceChange:0}]) assert.equal(paceMeterView(b),null);
  assert.equal(show(102,NaN),null);
});
