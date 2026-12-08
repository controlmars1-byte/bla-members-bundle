import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const source=readFileSync(new URL("./server.js",import.meta.url),"utf8");
const api=vm.runInNewContext(source+";({LP_LEVELS,lpAchievementData,lpRewardPlan})");
test("Launch Pad preserves the ten existing Rocket Ladder level names",()=>{
  assert.deepEqual(Array.from(api.LP_LEVELS,x=>x.name),["Starter","Ignition","Blue Flame","Reinforced Hull","Twin Engines","Orbit","Advanced Flight","Hyperdrive","Elite","Victory"]);
});
test("achievements map existing completed levels and dates without inventing progress",()=>{
  const levels=[{level:1,at:"2026-12-08T10:00:00Z",slip:{date:"2026-12-08"}},{level:2,at:"2026-12-09T10:00:00Z",slip:{date:"2026-12-09"}}];
  const a=api.lpAchievementData(levels);
  assert.equal(a[0].status,"completed");
  assert.equal(a[0].achievedAt,"2026-12-08T10:00:00Z");
  assert.equal(a[1].status,"completed");
  assert.equal(a[2].status,"next");
  assert.equal(a[3].status,"locked");
});
test("Orbit activates 5X only for challenge and achievement reward types",()=>{
  const levels=Array.from({length:6},(_,i)=>({level:i+1}));
  assert.equal(api.lpRewardPlan(10,"challenge",levels).total,50);
  assert.equal(api.lpRewardPlan(10,"achievement",levels).total,50);
  assert.equal(api.lpRewardPlan(10,"stake",levels).total,10);
  assert.equal(api.lpRewardPlan(10,"payout",levels).total,10);
  assert.equal(api.lpRewardPlan(10,"challenge",levels.slice(0,5)).total,10);
});
test("reward helper rejects invalid or non-integer bases",()=>{
  assert.ok(api.lpRewardPlan(-1,"challenge",[]).error);
  assert.ok(api.lpRewardPlan(1.5,"challenge",[]).error);
});
test("server route contains explicit one-time Victory claim gate and existing Coin ledger posting",()=>{
  assert.match(source,/currentLevels\.length < LP_LEVELS\.length/);
  assert.match(source,/current\.victoryClass50OptInAt/);
  assert.match(source,/current\.victoryClaimedAt/);
  assert.match(source,/bltPost\(uow,uid,"promo",LP_VICTORY_BONUS_C/);
});

test("reward helper rejects unsafe multiplied totals",()=>{
  const levels=Array.from({length:6},(_,i)=>({level:i+1}));
  assert.ok(api.lpRewardPlan(Number.MAX_SAFE_INTEGER,"challenge",levels).error);
});
