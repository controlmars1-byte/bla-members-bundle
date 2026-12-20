import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source=readFileSync(new URL("./server.js",import.meta.url),"utf8");
const context={
  BLT_MAX_START_C:100000000,
  bltId:(prefix,ms)=>prefix+String(ms),
  bltTok:c=>c/100,
  bltName:v=>String(v||"").toLowerCase().replace(/[^a-z]/g,""),
  bltMarket:v=>v,
  clean:(v,n)=>String(v||"").trim().slice(0,n),
  BK:{acct:uid=>"acct/"+uid,tx:(uid,mo)=>"tx/"+uid+"/"+mo,markets:"markets",slips:uid=>"slips/"+uid},
  K:{research:"research",rocket:uid=>"rocket/"+uid},
  listedFixture:[{key:"lebronjames",market:"PTS",side:"over",lineNum:25.5,odds:1.91,game:"BOS @ NYK"}],
  bltListed:()=>context.listedFixture,
  bltGames:async()=>[{gameId:"g1",game:"BOS @ NYK",status:1,tipUTC:"2026-12-09T00:00:00.000Z"}],
  bltLegs:(raw)=>({legs:raw.map(x=>({...x,gameId:"g1",tipUTC:"2026-12-09T00:00:00.000Z"})),error:null})
};
vm.runInNewContext(source,context);

test("entry price defaults to 50 Coins and rejects lower stored config",async()=>{
  const kv={get:async()=>({entryC:1000})};
  const cfg=await context.lcConfig(kv);
  assert.equal(cfg.entryC,5000);
});
test("admin entry price configuration cannot be below 50 Coins",()=>{
  assert.match(source,/entryC<LC_MIN_ENTRY_C/);
  assert.match(source,/LC_MIN_ENTRY_C=5000/);
});
test("the ladder contains ten named levels and Orbit is level six",()=>{
  assert.equal(context.LC_LEVEL_COUNT,10);
  assert.equal(context.LC_ORBIT_LEVEL,6);
  assert.equal(context.LC_LEVEL_NAMES[5],"Orbit");
  assert.equal(context.LC_LEVEL_NAMES[9],"Victory");
});
test("leg count is limited to one or two",()=>{
  assert.equal(context.LC_MAX_LEGS,2);
  assert.match(source,/raw.length>LC_MAX_LEGS/);
});
test("entry rollover compounds the exact server-listed decimal odds and rejects unsafe totals",()=>{
  const entry={rolloverC:5000};
  const legs=[{odds:1.5},{odds:2}];
  assert.equal(context.lcCanRoll(entry,legs).next,15000);
  assert.equal(context.lcCanRoll({rolloverC:Number.MAX_SAFE_INTEGER},[{odds:2}]).ok,false);
});
test("first attempt keeps an immutable original selection snapshot",()=>{
  const legs=[{player:"A",odds:1.8,gameId:"g1"}];
  const attempt=context.lcMakeAttempt(1,legs,"2026-12-08T10:00:00.000Z","2026-12-08");
  attempt.legs[0].odds=2.1;
  assert.equal(attempt.originalLegs[0].odds,1.8);
  assert.equal(attempt.editHistory.length,0);
  assert.equal(attempt.status,"open");
});
test("one skipped day is counted once and a third missed day expires the entry",()=>{
  const entry={status:"active",currentLevel:2,skipDays:0,lastActivityDate:"2026-12-08",skipThroughDate:"2026-12-08",deadlineDate:"2026-12-20",attempts:[{level:1,status:"won"}]};
  assert.equal(context.lcSyncMissed(entry,"2026-12-10","2026-12-10T10:00:00Z"),true);
  assert.equal(entry.skipDays,1);
  assert.equal(entry.skipThroughDate,"2026-12-09");
  assert.equal(context.lcSyncMissed(entry,"2026-12-10","2026-12-10T11:00:00Z"),false);
  assert.equal(entry.skipDays,1);
  context.lcSyncMissed(entry,"2026-12-11","2026-12-11T10:00:00Z");
  assert.equal(entry.skipDays,2);
  context.lcSyncMissed(entry,"2026-12-12","2026-12-12T10:00:00Z");
  assert.equal(entry.skipDays,3);
  assert.equal(entry.status,"expired");
});
test("an open attempt is not counted as a missed day or expired while its games settle",()=>{
  const entry={status:"active",currentLevel:1,skipDays:0,lastActivityDate:"2026-12-01",skipThroughDate:"2026-12-01",deadlineDate:"2026-12-02",attempts:[{level:1,status:"open"}]};
  assert.equal(context.lcSyncMissed(entry,"2026-12-20","2026-12-20T10:00:00Z"),false);
  assert.equal(entry.status,"active");
  assert.equal(entry.skipDays,0);
});
test("a closed entry with no open attempt expires at the 12-day deadline",()=>{
  const entry={status:"active",currentLevel:2,skipDays:0,lastActivityDate:"2026-12-08",skipThroughDate:"2026-12-08",deadlineDate:"2026-12-20",attempts:[{level:1,status:"won"}]};
  assert.equal(context.lcSyncMissed(entry,"2026-12-20","2026-12-20T10:00:00Z"),true);
  assert.equal(entry.status,"expired");
});
test("daily edit history, tip-off lock and one-edit-per-Melbourne-day guards exist server-side",()=>{
  assert.match(source,/entry\.editDates\|\|\[\]\)\.includes\(today\)/);
  assert.match(source,/A selection is locked at its game's tip-off/);
  assert.match(source,/All selections have locked at tip-off/);
  assert.match(source,/attempt\.editHistory\.push/);
});
test("entry creation and following are idempotent and use the existing Coins ledger",()=>{
  assert.match(source,/lcRequestsKey/);
  assert.match(source,/member-ladder:entry:/);
  assert.match(source,/bltPost\(uow,user\.id,"stake",-entry\.entryC/);
  assert.match(source,/You already have an active entry for this ladder/);
});
test("only existing listed props and open Tiffany_AI markets supply odds",()=>{
  assert.match(source,/const match=listed\.find/);
  assert.match(source,/odds:match\.odds/);
  assert.match(source,/x=>x\.id===String\(item\.marketId\)&&x\.status==="open"/);
  assert.match(source,/odds:market\.odds/);
  assert.match(source,/const v=bltLegs\(normalized,games,nowMs\)/);
});
test("a losing level ends the ladder; the win payout only posts after level ten",()=>{
  assert.match(source,/if\(outcome==="LOST"\)/);
  assert.match(source,/entry\.currentLevel>LC_LEVEL_COUNT/);
  assert.match(source,/member-ladder:payout:/);
  assert.match(source,/entry\.status="completed"/);
});
test("followers have independent entry records and do not modify creator templates",()=>{
  assert.match(source,/isCreator:false/);
  assert.match(source,/if\(!entry\.isCreator\|\|!entry\.templateId/);
  assert.match(source,/lcEntryKey\(user\.id,entryId\)/);
});
test("member templates become public after Orbit and Top 3 eligibility is checked",()=>{
  assert.match(source,/entry\.currentLevel>LC_ORBIT_LEVEL/);
  assert.match(source,/previous completed week's Top 3/);
  assert.match(source,/sourceType==="top3"/);
});
test("the original official Rocket Ladder record is still returned separately",()=>{
  assert.match(source,/blaRocketLevelsOf\(await kv2\.get\(K\.rocket\(user\.id\)\)\)/);
  assert.match(source,/officialRecord/);
});

test("entry IDs and ledger references are deterministic for retry-safe charges",()=>{
  assert.match(source,/function lcStableId/);
  assert.match(source,/lcStableId\("LCE",user\.id,requestId\)/);
  assert.match(source,/member-ladder:entry:"\+user\.id\+":"\+requestId/);
  assert.match(source,/lcFindTxRef\(uow,user\.id,entryRef/);
});
test("final payout checks the existing ledger reference before posting",()=>{
  assert.match(source,/const priorPayout=await lcFindTxRef/);
  assert.match(source,/member-ladder:payout:/);
  assert.match(source,/slipId:entry\.id/);
});
test("entry creation parses the request body only once",()=>{
  assert.match(source,/if\(route==="ladders\/create"\)[\s\S]*?return lcCreate\(req,user,kv2,fetchDeps,now\)/);
});

test("member-supplied odds are ignored; listed selection odds are authoritative",async()=>{
  const kv={get:async key=>key==="research"?{}:key==="markets"?[]:null};
  const result=await context.lcResolveLegs([{player:"LeBron James",market:"PTS",side:"over",lineNum:25.5,game:"BOS @ NYK",odds:99}],kv,{fetchJson:async()=>{}},Date.parse("2026-12-08T10:00:00Z"));
  assert.equal(result.error,undefined);
  assert.equal(result.legs[0].odds,1.91);
});
test("Tiffany_AI selections use the open market's stored odds, not client odds",async()=>{
  const market={id:"m1",status:"open",player:"LeBron James",market:"PTS",side:"over",lineNum:25.5,odds:2.1,game:"BOS @ NYK"};
  const kv={get:async key=>key==="research"?{}:key==="markets"?[market]:null};
  const result=await context.lcResolveLegs([{marketId:"m1",odds:99}],kv,{fetchJson:async()=>{}},Date.parse("2026-12-08T10:00:00Z"));
  assert.equal(result.error,undefined);
  assert.equal(result.legs[0].odds,2.1);
});
test("a prop not present in the current listed selection set is rejected",async()=>{
  const kv={get:async key=>key==="research"?{}:key==="markets"?[]:null};
  const result=await context.lcResolveLegs([{player:"Unknown Player",market:"PTS",side:"over",lineNum:25.5,game:"BOS @ NYK"}],kv,{fetchJson:async()=>{}},Date.parse("2026-12-08T10:00:00Z"));
  assert.match(result.error,/Only selections currently shown/);
});
test("stable entry IDs and ledger reference lookup survive retries",async()=>{
  const a=context.lcStableId("LCE","member-1","request-12345678");
  assert.equal(a,context.lcStableId("LCE","member-1","request-12345678"));
  assert.notEqual(a,context.lcStableId("LCE","member-2","request-12345678"));
  const data={"acct/u1":{months:["2026-11","2026-12"]},"tx/u1/2026-11":[{ref:"prior-ref",amountC:-5000}]};
  const uow={get:async(key,fallback)=>Object.prototype.hasOwnProperty.call(data,key)?data[key]:fallback};
  const tx=await context.lcFindTxRef(uow,"u1","prior-ref","2026-11","2026-12-08T10:00:00Z");
  assert.equal(tx.amountC,-5000);
});
