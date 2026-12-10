import test from "node:test";
import assert from "node:assert/strict";
import {createBdlRateGate,createBdlCountsQuery} from "../bdl-card-counts.mjs";
import {createShadowShotQuery,readApprovedChartCandidate,SHADOW_SOURCE} from "../bdl-chart-shadow.mjs";
const mockJson=(data,status=200,headers)=>new Response(JSON.stringify(data),{status,headers});
const fixturePath="/v1/games/125";
const empty=new URLSearchParams();
const shotParams=new URLSearchParams([["game_ids[]","125"],["player_ids[]","32"],["per_page","100"]]);

test("shares one #207 gate with counts; honors retry, allowlist, same-origin headers", async()=>{
  let ms=0;const started=[],calls=[];
  const gate=createBdlRateGate({now:()=>ms,wait:async n=>{ms+=n;}});
  const shadow=createShadowShotQuery("local-only-token",{now:()=>ms,gate,request:async(u,o)=>{
    started.push(ms); calls.push(o.headers.Authorization);
    assert.equal(u.origin,"https://api.balldontlie.io");assert.equal(o.redirect,"error");
    assert.doesNotMatch(u.href,/local-only-token/);
    return calls.length===1?mockJson({},429,{"Retry-After":"61"}):mockJson({data:[],meta:{}});
  }});
  const counts=createBdlCountsQuery("another-local-token",async()=>{
    started.push(ms);return mockJson({data:[]});
  },gate);
  await shadow(fixturePath,empty);
  await counts("/v1/stats",{});
  assert.deepEqual(started,[20000,81000,96500]);
  assert.deepEqual(shadow.summary(),{attempts:2,http:200});
  await assert.rejects(shadow("//example.org/thing",empty),/provider query unavailable/);
  await assert.rejects(shadow("/nba/v1/shot_charts",new URLSearchParams({...Object.fromEntries(shotParams),extra:"32"})),/provider query unavailable/);
  assert.equal(calls.length,2);
});
test("queued expiry cancels outward request; terminal 403 is not retried",async()=>{
  let requestCount=0,deferred;
  const q=createShadowShotQuery("local-only-token",{deadlineMs:10,
    gate:f=>new Promise(resolve=>{deferred=()=>resolve(f());}),request:async()=>{requestCount++;}});
  const request=q(fixturePath,empty);
  const fire=setTimeout(()=>{},25);
  await assert.rejects(request,/provider unavailable/);
  deferred();clearTimeout(fire);
  await Promise.resolve();await Promise.resolve();
  assert.equal(requestCount,0);
  const gate=createBdlRateGate({startDelayMs:0});
  const bad=createShadowShotQuery("local-only-token",{gate,request:async()=>mockJson({},403)});
  await assert.rejects(bad(fixturePath,empty),/provider unavailable/);
  assert.deepEqual(bad.summary(),{attempts:1,http:403});
});
test("actual retries consume budget; oversized success body is refused",async()=>{
  const held=createShadowShotQuery("local-only-token",{gate:async f=>f(),maxAttempts:1,
    request:async()=>mockJson({data:[]})});
  await held(fixturePath,empty);await assert.rejects(held(fixturePath,empty),/provider unavailable/);
  const huge=createShadowShotQuery("local-only-token",{gate:async f=>f(),
    request:async()=>mockJson({data:"x".repeat(530000)})});
  await assert.rejects(huge(fixturePath,empty),/provider payload unavailable/);
});
test("one complete matching candidate reports only redacted safe metadata, not raw rows or chart inputs",async()=>{
  const card={id:"not-a-public-id",player:"Private Sample",game:"AAA @ BBB",market:"Points",
    tipAEDT:"2026-12-11T00:00:00Z"};
  const target={verified:true,cardId:card.id,player:card.player,game:card.game,tipAt:card.tipAEDT,gameId:123,
    providerDate:"2026-12-10",season:2026,teamId:1,homeTeamId:2,awayTeamId:1,opponentId:2,playerId:32};
  const coverage={scope:"same-season",complete:true,endpoint:"/v1/stats",period:0,playerId:32,season:2026,
    fromDate:"2026-10-01",throughDate:"2026-12-10"};
  const rows=[],games=new Map(),shots=[];
  for(const i of [9,8,7,6,5]){
    const id=100+i,date="2026-12-0"+i;
    const home_team_id=i===9?2:3,visitor_team_id=1;
    const base={id,date,season:2026,status_state:"final"};
    rows.push({game:{...base,home_team_id,visitor_team_id},player:{id:32},team:{id:1},min:"20",fgm:1,fga:1});
    games.set(id,{...base,datetime:date+"T21:00:00Z",home_team:{id:home_team_id},visitor_team:{id:1}});
    shots.push({id:id*10,game_id:id,team_id:1,player_id:32,season:2026,season_type:"regular",
      made:true,shot_zone_basic:"Restricted Area",shot_value:2});
  }
  const context={card,target,coverage,rows,approvedSourceId:"balldontlie"};
  const query=async(p)=>p.startsWith("/v1/games/")?{data:games.get(Number(p.split("/").at(-1)))}:
    {data:shots,meta:{}};
  let verified;
  const r=await readApprovedChartCandidate(context,query,x=>{verified=x;});
  assert.equal(verified?.sourceId,"balldontlie");
  assert.equal(verified?.lastFive?.games,5);
  assert.deepEqual(verified?.headToHead?.zones?.rim,{made:1,attempted:1});
  let refused=false;
  await readApprovedChartCandidate({...context,approvedSourceId:"props.cash"},query,()=>{refused=true;});
  assert.equal(refused,false);
  assert.deepEqual(r,{phase:"shadow-only",source:"balldontlie",eligible:true,reason:"both-windows-green",requests:6,http:null});
  assert.doesNotMatch(JSON.stringify(r),/Private|not-a-public-id|Restricted|shotChart|made/);
  assert.equal((await readApprovedChartCandidate([context],query)).reason,"source-not-approved");
  assert.equal(SHADOW_SOURCE.rawMemberData,false);
});
