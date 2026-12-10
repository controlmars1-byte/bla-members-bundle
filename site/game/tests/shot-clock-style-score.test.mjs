import test from "node:test";
import assert from "node:assert/strict";
import { PRACTICE_HOOP_Z, makeShotClockPractice } from "../shared/shot-clock-practice.js";
import { practiceScore } from "../shared/shot-clock-style-score.js";

function shoot(d, style, control=()=>0) {
  assert.equal(d.selectStyle(style),true);
  const seen=new Set(), path=[];
  let launched=false;
  for (let i=0;i<170;i++) {
    const take=!launched&&d.read().canLaunch;
    if (take) launched=true;
    d.step({launch:take,steer:control(path.length)});
    const r=d.read();
    if(launched) { seen.add(r.last); path.push(r.position); }
    if(launched&&!r.airborne) break;
  }
  return {seen,path,...d.read()};
}

test("bank hits a board, swish never goes past the rim, crossover uses a steering gate",()=>{
  const d=makeShotClockPractice();d.start();
  const bank=shoot(d,"bank");
  assert.ok(bank.seen.has("purple-bank"));
  assert.ok(bank.path.some(p=>p.z>PRACTICE_HOOP_Z));
  const swish=shoot(d,"swish");
  assert.ok(!swish.seen.has("purple-bank"));
  assert.ok(swish.path.every(p=>p.z<=PRACTICE_HOOP_Z));
  const cross=shoot(d,"crossover",i=>i<16?1:i<24?-1:0);
  assert.ok(cross.seen.has("gate-clear"));
  assert.equal(cross.phase,"passed");
  assert.equal(cross.made,3);
  assert.deepEqual(cross.rank.earned,["swish","bank","crossover"]);
  assert.equal(cross.rank.difficulty,6);
  assert.ok(cross.rank.timeBonus>17*60);
});

test("centering without touching the crossover gate cannot give a basket or style credit",()=>{
  const d=makeShotClockPractice();d.start();
  const miss=shoot(d,"crossover",i=>i<8?1:0);
  assert.ok(miss.seen.has("gate-miss"));
  assert.equal(miss.made,0);
  assert.equal(miss.rank.styles,0);
});

test("a novice can complete with three swishes; replaying one style gives no extra style points",()=>{
  const d=makeShotClockPractice();d.start();
  for(let n=0;n<3;n++) shoot(d,"swish");
  assert.equal(d.read().phase,"passed");
  assert.equal(d.read().made,3);
  assert.equal(d.read().rank.styles,1);
  assert.equal(d.read().rank.difficulty,1);
  d.start();
  assert.equal(d.read().rank.total,0);
});

test("variety outranks speed, difficulty outranks time within equal variety, and exact ticks sort ties",()=>{
  const score=(s,t,passed=true)=>practiceScore(new Set(s),t,passed);
  assert.ok(score(["swish","bank"],0).total>score(["crossover"],1440).total);
  assert.ok(score(["crossover"],0).total>score(["bank"],1440).total);
  assert.ok(score(["swish","crossover"],771).total>score(["swish","crossover"],770).total);
  assert.equal(score(["bank","bank","bad"],Infinity).difficulty,2);
  assert.equal(score(["swish"],100,false).timeBonus,0);
  assert.equal(score(["swish"],9000).timeBonus,1440);
});
