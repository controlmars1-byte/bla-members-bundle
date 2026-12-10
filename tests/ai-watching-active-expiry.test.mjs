import assert from "node:assert/strict";
import {test} from "node:test";
import {ckAwExposure,ckAwFreshSlate,ckAwRecentFinalGames} from "../site/assets/ck-aw-active-expiry-v1.js";
const hr=3600000, stamp="2034-01-03T23:00:00Z", end="2034-01-04T01:00:00Z", ended=Date.parse(end);
const row={game:"GSW at NYK",gameDate:"2034-01-04",alertedAt:"2034-01-03T20:00:00Z"};
const final={id:"900000001",away:"GS",home:"NY",start:stamp,completed:true,state:"post",status:"STATUS_FINAL",
  verifiedFinalEnd:{eventId:"900000001",endedAt:end,verified:true,source:"official-espn-final-record"}};
test("final card remains less than six hours, game remains less than 24, and no midnight timer",()=>{
  for(const delta of [0,hr,6*hr-1])assert.equal(ckAwExposure(row,[final],ended+delta).card,true);
  assert.equal(ckAwExposure(row,[final],ended+6*hr).card,false);
  assert.equal(ckAwExposure(row,[final],ended+24*hr-1).game,true);
  assert.equal(ckAwExposure(row,[final],ended+24*hr).game,false);
  assert.deepEqual(ckAwRecentFinalGames([row,row],[final],ended+6*hr),[{id:final.id,game:"GSW @ NYK"}]);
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
test("verified live and upcoming preserved; exact scheduled identity only, not inferred from day",()=>{
  const scheduled={...final,state:"pre",status:"STATUS_SCHEDULED",completed:false};
  const inProgress={...final,state:"in",status:"STATUS_IN_PROGRESS",completed:false};
  assert.equal(ckAwExposure(row,[scheduled],Date.parse(stamp)-hr).reason,"upcoming");
  assert.equal(ckAwExposure({game:row.game,tipAEDT:stamp},[inProgress],Date.parse(stamp)+hr).reason,"live");
  assert.equal(ckAwExposure({...row,game:"NYK @ GSW"},[inProgress],ended).card,false);
  assert.equal(ckAwExposure({...row,gameDate:"2034-01-03"},[inProgress],ended).card,false);
  assert.equal(ckAwExposure({...row,espnEventId:"900000002"},[inProgress],ended).card,false);
  assert.equal(ckAwExposure({game:row.game,tip:"Tonight"},[scheduled],Date.parse(stamp)-hr).card,false);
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
