import test from "node:test";
import assert from "node:assert/strict";
import { makeShotClockPractice } from "../shared/shot-clock-practice.js";

function aim(drill) {
  const {position:{x}}=drill.read();
  return Math.abs(x) <= .052 ? 0 : -Math.sign(x);
}

test("the real bank-shot pad gives three fair opportunities in one drill", () => {
  const d=makeShotClockPractice(), events=new Set();
  d.start();
  for (let i=0;i<420&&d.read().phase==="active";i++) {
    const {canLaunch}=d.read();
    d.step({launch:canLaunch,steer:aim(d)});
    events.add(d.read().last);
  }
  assert.ok(events.has("purple-launch") && events.has("purple-bank") && events.has("purple-score"));
  assert.equal(d.read().phase,"passed");
  assert.equal(d.read().made,3);
  assert.equal(d.read().attempts,3);
  assert.ok(d.read().remainingTicks>17*60);
});

test("ignoring marked offsets is a real miss, then restart cancels an airborne shot", () => {
  const d=makeShotClockPractice();
  d.start();
  for(let i=0;i<180;i++) d.step({launch:d.read().canLaunch});
  assert.equal(d.read().attempts,3);
  assert.equal(d.read().made,1);
  assert.equal(d.read().airborne,true);
  d.start();
  assert.equal(d.read().made,0);
  assert.equal(d.read().airborne,false);
  assert.equal(d.read().position.x,0);
  assert.equal(d.read().remainingTicks,1440);
});

test("side challenge expires and will not take a late shot", () => {
  const d=makeShotClockPractice();
  d.start();
  for(let i=0;i<1440;i++) d.step();
  assert.equal(d.read().phase,"expired");
  d.step({launch:true});
  assert.equal(d.read().attempts,0);
});
