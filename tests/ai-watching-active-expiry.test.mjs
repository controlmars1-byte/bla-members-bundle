import assert from "node:assert/strict";
import {test} from "node:test";
import {ckAwExposure,ckAwFreshSlate,ckAwNextDeadline,ckAwRecentFinalGames} from "../site/assets/ck-aw-active-expiry-v1.js";
const hr=3600000, stamp="2034-01-03T23:00:00Z", end="2034-01-04T01:00:00Z", ended=Date.parse(end);
const row={game:"GSW at NYK",gameDate:"2034-01-04",alertedAt:"2034-01-03T20:00:00Z"};
const final={id:"900000001",away:"GS",home:"NY",start:stamp,completed:true,state:"post",status:"STATUS_FINAL",
  verifiedFinalEnd:{eventId:"900000001",endedAt:end,verified:true,source:"official-espn-final-record"}};
test("post-tip cards never remain active; only verified final game headers retain the 24-hour clock",()=>{
  for(const delta of [0,hr,6*hr,24*hr-1])assert.equal(ckAwExposure(row,[final],ended+delta).card,false);
  assert.equal(ckAwExposure(row,[final],ended+24*hr-1).game,true);
  assert.equal(ckAwExposure(row,[final],ended+24*hr).game,false);
  assert.deepEqual(ckAwRecentFinalGames([row,row],[final],ended),[{id:final.id,game:"GSW @ NYK"}]);
  assert.deepEqual(ckAwRecentFinalGames([row],[final],ended+24*hr),[]);
});
test("official status without a verified end, absent/ambiguous data, and elapsed tips with no final fail closed",()=>{
  const {verifiedFinalEnd,...timestampMissing}=final;
  for(const games of [[],[timestampMissing],[final,final],[{...final,completed:false}],
      [{...final,verifiedFinalEnd:{...verifiedFinalEnd,endedAt:stamp}}],
      [{...final,verifiedFinalEnd:{...verifiedFinalEnd,source:"estimated"}}],
      [{...final,verifiedFinalEnd:{...verifiedFinalEnd,eventId:"900000002"}}],
      [{...final,verifiedFinalEnd:{...verifiedFinalEnd,endedAt:"2034-02-31T00:00:00.000Z"}}],
      [{...final,state:"pre",status:"STATUS_SCHEDULED"}]]) {
    assert.equal(ckAwExposure({...row,tipAEDT:stamp},games,ended+hr).card,false);
    assert.equal(ckAwExposure(row,games,ended+hr).game,false);
  }
});
test("verified pregame only: live, halftime and elapsed scheduled tip remove the active card",()=>{
  const scheduled={...final,state:"pre",status:"STATUS_SCHEDULED",completed:false};
  const inProgress={...final,state:"in",status:"STATUS_IN_PROGRESS",completed:false};
  const halftime={...inProgress,status:"STATUS_HALFTIME"};
  const start=Date.parse(stamp);
  assert.equal(ckAwExposure(row,[scheduled],start-1).card,true);
  assert.equal(ckAwExposure(row,[scheduled],start).card,false);
  assert.equal(ckAwExposure(row,[scheduled],start).reason,"unverified","A timer does not claim the game started");
  assert.equal(ckAwExposure(row,[inProgress],start-1).card,false,"Actual live status overrides a future scheduled timestamp");
  assert.equal(ckAwExposure({game:row.game,tipAEDT:stamp},[inProgress],start+hr).reason,"live");
  assert.equal(ckAwExposure(row,[halftime],start+hr).card,false);
  assert.equal(ckAwExposure({...row,game:"NYK @ GSW"},[scheduled],start-1).card,false);
  assert.equal(ckAwExposure({...row,gameDate:"2034-01-03"},[scheduled],start-1).card,false);
  assert.equal(ckAwExposure({...row,espnEventId:"900000002"},[scheduled],start-1).card,false);
  assert.equal(ckAwExposure({game:row.game,tip:"Tonight"},[scheduled],start-1).card,false);
});
test("native UI schedules expiry at the known pregame deadline, not at midnight or a polling boundary",()=>{
  const scheduled={...final,state:"pre",status:"STATUS_SCHEDULED",completed:false};
  const start=Date.parse(stamp);
  assert.equal(ckAwNextDeadline([scheduled],start-1500,null,start-1100),start);
  assert.equal(ckAwNextDeadline([scheduled],start-1500,"unavailable",start-1100),null);
  const earlier=Date.parse(stamp)-180000;
  assert.equal(ckAwNextDeadline([scheduled],earlier,null,earlier+100),earlier+120001);
});
test("a feed outage or an aged observation cannot keep a game labeled live or upcoming",()=>{
  const live={...final,state:"in",status:"STATUS_IN_PROGRESS",completed:false,verifiedFinalEnd:undefined};
  const observed=ended-2000,slate=[live,final];
  assert.deepEqual(ckAwFreshSlate(slate,observed,null,ended),slate);
  for(const x of [[null,null],[observed,"network unavailable"],[ended+1,null],[ended-120001,null]]){
    assert.deepEqual(ckAwFreshSlate(slate,...x,ended),[final]);
    assert.equal(ckAwExposure(row,ckAwFreshSlate([live],...x,ended),ended).card,false);
  }
});
