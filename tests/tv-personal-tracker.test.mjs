import test from "node:test";
import assert from "node:assert/strict";
import {privateTrackerScope,normalizePersonalTvEntry,personalTvProgress,privateTvWatchStore} from "../tv-personal-tracker.mjs";
const e={gameId:"401900123",playerId:"1234",market:"PRA",side:"over",line:24.5};
const feed={gameId:e.gameId,state:"live",players:[{id:e.playerId,appeared:true,stats:{pts:19,reb:1,ast:5}}]};
test("exact fixture and member scope; no stake, odds, account or settlement copy",()=>{
 assert.notEqual(privateTrackerScope("a"),privateTrackerScope("b"));
 assert.equal(privateTrackerScope("../a"),null);
 assert.deepEqual(normalizePersonalTvEntry({...e,stake:100,coins:5,memberId:"other",odds:2}),e);
 assert.equal(personalTvProgress(e,{...feed,gameId:"401900124"}).actual,null);
});
test("live counts, under and push are display-only; DNP and missing data never fake zero",()=>{
 assert.deepEqual(personalTvProgress(e,feed),{state:"tracking",actual:25,meets:true});
 assert.equal(personalTvProgress({...e,side:"under",line:25},{...feed,state:"final"}).state,"equal");
 assert.equal(personalTvProgress({...e,side:"under",line:26},{...feed,state:"final"}).state,"met");
 assert.equal(personalTvProgress(e,{...feed,state:"final",players:[{...feed.players[0],appeared:false}]}).state,"did-not-play");
 assert.equal(personalTvProgress(e,{...feed,players:[{...feed.players[0],stats:{pts:25,reb:0}}]}).actual,null);
 assert.equal(personalTvProgress({market:"OTHER",gameId:e.gameId,title:"Manual note"},feed).state,"invalid");
});

test("one signed-in member cannot list or remove another member's tracked entries",async()=>{
 const data=new Map(),kv={get:async k=>data.get(k),set:async(k,v)=>{data.set(k,v)}};
 const watch=privateTvWatchStore(kv,{makeId:()=>"example-tracker-id"});
 const added=await watch({signedMemberId:"alice",op:"add",value:{...e,signedMemberId:"bob",stake:100}});
 assert.equal(added.ok,true);
 assert.deepEqual(await watch({signedMemberId:"bob",op:"list",value:{memberId:"alice"}}),{ok:true,entries:[]});
 assert.equal((await watch({signedMemberId:"bob",op:"remove",value:added.entry.id})).ok,false);
 assert.equal((await watch({op:"list",value:{signedMemberId:"alice"}})).ok,false);
 assert.equal((await watch({signedMemberId:"alice",op:"list"})).entries[0].stake,undefined);
});

test("two-point makes/attempts and double doubles use exact official fields",()=>{
 const sample={...feed,players:[{...feed.players[0],stats:{pts:13,reb:10,ast:4,stl:0,blk:1,fgm:7,fg3m:2,fga:15,fg3a:4}}]};
 for(const [market,actual] of [['FG2M',5],['FG2A',11],['DD',2]]){
  assert.equal(personalTvProgress({...e,market,side:'at-least',line:2},sample).actual,actual);
 }
 assert.equal(personalTvProgress({...e,market:'FG2A',side:'over',line:1.5},{...sample,players:[{...sample.players[0],stats:{fga:1,fg3a:3}}]}).actual,null);
});
import {espnTrackerPlayers,trackedGameStatus} from "../site/tv-tracker/stats.mjs";
test("ESPN box-score identity is exact, blank fields stay unknown, and finals are official",()=>{
 const id="401900123", sid="1234", keys=["minutes","points","fieldGoalsMade-fieldGoalsAttempted","threePointFieldGoalsMade-threePointFieldGoalsAttempted"];
 const summary={header:{competitions:[{id}]},boxscore:{players:[{team:{abbreviation:"EX"},statistics:[{keys,athletes:[{athlete:{id:sid,displayName:"Example"},stats:["10","0","3-7","—"]}]}]}]}};
 assert.deepEqual(espnTrackerPlayers(summary,"401900124"),[]);
 const p=espnTrackerPlayers(summary,id)[0];
 assert.equal(p.appeared,true);
 assert.equal(p.stats.pts,0);
 assert.equal(p.stats.fga,7);
 assert.equal(p.stats.fg3a,null);
 assert.equal(trackedGameStatus({state:"post",completed:true,status:"STATUS_CANCELED"}),"unavailable");
 assert.equal(trackedGameStatus({state:"post",completed:true,status:"STATUS_FINAL"}),"final");
});
test("an ESPN active flag alone does not prove all-zero participation",()=>{
 const id="401900123", keys=["minutes","points","fieldGoalsMade-fieldGoalsAttempted","threePointFieldGoalsMade-threePointFieldGoalsAttempted"];
 const summary={header:{competitions:[{id}]},boxscore:{players:[{team:{abbreviation:"EX"},statistics:[{keys,athletes:[{athlete:{id:"1000",displayName:"Example"},active:true,stats:["0","0","0-0","0-0"]}]}]}]}};
 assert.equal(espnTrackerPlayers(summary,id)[0].appeared,null);
});
