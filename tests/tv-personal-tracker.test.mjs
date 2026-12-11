import test from "node:test";
import assert from "node:assert/strict";
import {privateTrackerScope,normalizePersonalTvEntry,personalTvProgress} from "../tv-personal-tracker.mjs";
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
 assert.equal(personalTvProgress({market:"OTHER",gameId:e.gameId,title:"Manual note"},feed).state,"manual");
});
