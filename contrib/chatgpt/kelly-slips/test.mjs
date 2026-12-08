import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT=dirname(fileURLToPath(import.meta.url));
const source=readFileSync(join(ROOT,"server.js"),"utf8");
const helpers={
  str:(v,n=200)=>typeof v==="string"?v.trim().slice(0,n):"",
  clean:(v,n=200)=>typeof v==="string"?v.trim().replace(/[<>]/g,"").slice(0,n):"",
  num2:(v)=>{if(v===null||v===undefined||v==="")return null;const n=Number(v);return Number.isFinite(n)?n:null;}
};
const {psValidateMiddle,psKellyPlan}=vm.runInNewContext(source+";({psValidateMiddle,psKellyPlan})",helpers);
const middle={sport:"NBA",competition:"NBA",subject:"EXAMPLE Player points",market:"PTS",over:{line:20.5,dec:1.91,book:"Sportsbet"},under:{line:21,dec:1.91,book:"Bet365"}};

test("middle validation accepts whole/half lines and complete books",()=>{
  assert.equal(psValidateMiddle(middle,Date.parse("2026-12-08T00:00:00Z")).error,undefined);
});
test("middle validation rejects reversed lines and two half lines",()=>{
  assert.match(psValidateMiddle({...middle,under:{...middle.under,line:20}},0).error,/Under line/);
  assert.match(psValidateMiddle({...middle,over:{...middle.over,line:20.5},under:{...middle.under,line:21.5}},0).error,/whole number/);
});
test("middle validation locks a linked game at tip-off",()=>{
  const m={...middle,game:{label:"EXAMPLE @ EXAMPLE",tipUTC:"2026-12-08T10:00:00Z"}};
  assert.match(psValidateMiddle(m,Date.parse("2026-12-08T10:00:00Z")).error,/already started/);
});
test("Kelly requires four valid joint probabilities summing to 100%",()=>{
  const slip={over:{dec:1.91},under:{dec:1.91}};
  assert.match(psKellyPlan(slip,1000,[.3,.25,.25],.25).error,/four joint/);
  assert.match(psKellyPlan(slip,1000,[.3,.25,.25,.25],.25).error,/add to 100/);
});
test("fractional Kelly uses a positive joint edge and caps fraction at one half",()=>{
  const slip={over:{dec:2},under:{dec:2}};
  const plan=psKellyPlan(slip,1000,[.3,.25,.25,.2],.25);
  assert.equal(plan.error,undefined);
  assert.equal(plan.fraction,.25);
  assert.ok(plan.selectedExposure<=plan.fullKellyExposure*.250001);
  assert.ok(plan.totalStake>0 && plan.totalStake<=1000);
  assert.match(psKellyPlan(slip,1000,[.3,.25,.25,.2],.75).error,/limited to 1\/2/);
});
test("Kelly refuses a non-positive edge",()=>{
  const slip={over:{dec:2},under:{dec:2}};
  assert.match(psKellyPlan(slip,1000,[.25,.25,.25,.25],.25).error,/no positive Kelly edge/);
});

test("Kelly approval is hard-disabled until a verified probability source is implemented",()=>{
  assert.ok(source.includes('if (sizing === "kelly") return deny(403, "Kelly is currently disabled:'));
});
