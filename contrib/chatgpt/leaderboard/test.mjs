import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source=readFileSync(new URL("./server.js",import.meta.url),"utf8");
const api=vm.runInNewContext(source+";({lbPeriodInfo,lbInPeriod,lbSelectionKey,LB_RANK_TYPES})");
const now=Date.parse("2026-12-08T12:00:00.000Z"); // 23:00 in Melbourne

test("daily, weekly, monthly and season periods use Melbourne calendar boundaries",()=>{
  const day=api.lbPeriodInfo("day",now);
  const week=api.lbPeriodInfo("week",now);
  const month=api.lbPeriodInfo("month",now);
  const season=api.lbPeriodInfo("season",now);
  assert.equal(day.key,"2026-12-08");
  assert.equal(week.key,"2026-12-07");
  assert.equal(month.key,"2026-12");
  assert.equal(season.key,"2026");
  assert.equal(api.lbPeriodInfo("week",now,"previous").startDate,"2026-11-30");
  assert.equal(api.lbPeriodInfo("month",now,"previous").startDate,"2026-11-01");
  assert.equal(api.lbPeriodInfo("season",now,"previous").startDate,"2025-10-01");
});
test("previous periods are closed and current periods remain live",()=>{
  assert.equal(api.lbPeriodInfo("day",now).closed,false);
  assert.equal(api.lbPeriodInfo("day",now,"previous").closed,true);
  assert.equal(api.lbPeriodInfo("week",now,"previous").closed,true);
});
test("transactions are assigned by Australia/Melbourne local date across UTC midnight",()=>{
  const day=api.lbPeriodInfo("day",now);
  assert.equal(api.lbInPeriod("2026-12-08T12:00:00.000Z",day),true);
  assert.equal(api.lbInPeriod("2026-12-08T14:00:00.000Z",day),false);
});
test("only earned BP transaction categories can count; admin adjustments are excluded",()=>{
  assert.equal(api.LB_RANK_TYPES.has("rocket"),true);
  assert.equal(api.LB_RANK_TYPES.has("weekly"),true);
  assert.equal(api.LB_RANK_TYPES.has("challenge"),true);
  assert.equal(api.LB_RANK_TYPES.has("adjust"),false);
  assert.equal(api.LB_RANK_TYPES.has("publish"),false);
  assert.equal(api.LB_RANK_TYPES.has("boost"),false);
});
test("listed prop key is deterministic and includes player, market, side, line and game",()=>{
  const x={key:"player",market:"Points",side:"over",lineNum:24.5,game:"BOS @ NYK"};
  assert.equal(api.lbSelectionKey(x),api.lbSelectionKey({...x}));
  assert.notEqual(api.lbSelectionKey(x),api.lbSelectionKey({...x,lineNum:25.5}));
});
test("server enforces closed-period top-three eligibility and one proposal per member",()=>{
  assert.match(source,/if\(!info\.closed\)return deny\(409/);
  assert.match(source,/if\(!top3\.some\(x=>x\.uid===user\.id\)\)return deny\(403/);
  assert.match(source,/if\(proposals\.some\(x=>x\.uid===user\.id\)\)return deny\(409/);
});
test("public leaderboard rows remove internal member IDs",()=>{
  assert.match(source,/const publicRows=rows\.map\(\(\{uid,\.\.\.row\}\)=>row\)/);
  assert.match(source,/rows:publicRows/);
});

test("invalid calendar dates and months are rejected",()=>{
  assert.equal(api.lbPeriodInfo("day",now,"2026-02-31"),null);
  assert.equal(api.lbPeriodInfo("month",now,"2026-13"),null);
});
test("ranking sums positive eligible BP only and never uses Coins balances",async()=>{
  const context={
    BPK:{members:"bp/members",acct:u=>"bp/acct/"+u,tx:(u,mo)=>"bp/tx/"+u+"/"+mo},
    BK:{slips:u=>"blt/slips/"+u},
    K:{profile:u=>"profile/"+u},
    blaNames:async(kv,ids)=>id=>id==="u1"?"@king":"@queen"
  };
  vm.runInNewContext(source,context);
  const store={
    "bp/members":["u1","u2"],
    "bp/acct/u1":{months:["2026-12"],balance:999999},
    "bp/acct/u2":{months:["2026-12"],balance:1},
    "bp/tx/u1/2026-12":[{amount:5,type:"rocket",at:"2026-12-08T12:00:00Z"},{amount:100,type:"adjust",at:"2026-12-08T12:00:00Z"}],
    "bp/tx/u2/2026-12":[{amount:10,type:"weekly",at:"2026-12-08T12:00:00Z"}],
    "profile/u1":{username:"king"},"profile/u2":{username:"queen"},
    "blt/slips/u1":[],"blt/slips/u2":[]
  };
  const kv={get:async key=>store[key]??null};
  const info={startDate:"2026-12-08",endDate:"2026-12-09"};
  const rows=await context.lbBuild(kv,info);
  assert.equal(rows[0].username,"queen");
  assert.equal(rows[0].points,10);
  assert.equal(rows[1].username,"king");
  assert.equal(rows[1].points,5);
});
