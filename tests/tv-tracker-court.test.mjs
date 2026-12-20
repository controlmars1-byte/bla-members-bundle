import assert from 'node:assert/strict';
import test from 'node:test';
import {trackerCircle,liveTrackerProjection,selectedTvPicks,parseTvPick,tvPickGame} from '../site/tv-tracker/ui.mjs';
const now=Date.parse('2026-12-11T01:30:00Z');
const row={phase:'live',state:'tracking',source:'balldontlie',observedAt:new Date(now).toISOString(),actual:2};
test('verified exact live milestones turn green while live, not final',()=>{
 assert.deepEqual(trackerCircle({side:'at-least',line:2},row,now),{count:2,tone:'hit',label:'Live: target reached'});
 assert.equal(trackerCircle({side:'over',line:2},row,now).tone,'pending');
 assert.equal(trackerCircle({side:'under',line:3},row,now).tone,'pending');
 assert.equal(trackerCircle({side:'over',line:1.5},{...row,source:'espn'},now).tone,'hit');
});
test('unverified live stats never become a count or a miss; verified final only',()=>{
 assert.equal(trackerCircle({side:'at-least',line:2},{...row,source:null},now).count,null);
 assert.equal(trackerCircle({side:'at-least',line:2},row,now+31000).tone,'pending');
 assert.equal(trackerCircle({side:'at-least',line:3},{...row,phase:'final',state:'not-met'},now).tone,'miss');
 assert.equal(trackerCircle({side:'at-least',line:3},{...row,phase:'final',state:'equal'},now).tone,'pending');
});

test('shares exact ESPN fallback without guessing and always prefers verified BALLDONTLIE',()=>{
 const e={id:'test1',gameId:'401234567',playerId:'123',market:'FG3M',side:'at-least',line:2};
 const g={id:e.gameId,state:'in',trackerPlayers:[{id:e.playerId,appeared:true,stats:{fg3m:2}}]};
 const r=liveTrackerProjection([e],null,[g],now,now).get(e.id);
 assert.equal(r.source,'espn');assert.equal(trackerCircle(e,r,now).tone,'hit');
 assert.equal(liveTrackerProjection([e],null,[{...g,id:'401234999'}],now,now).has(e.id),false);
 assert.equal(liveTrackerProjection([e],null,[g],now-31000,now).has(e.id),false);
 const b={...row,actual:4};assert.equal(liveTrackerProjection([e],new Map([[e.id,b]]),[g],now,now).get(e.id),b);
});

test('My Bets shows only selections from AI Watching or Today’s Picks',()=>{
 const p={key:'fixture',player:'Example Player',market:'Threes',line:'2+'};
 const actual=selectedTvPicks([{...p,src:'watch',stake:50,odds:3},{...p,key:'fixture2',src:'pick'},{...p,src:'manual'},{...p,src:'watch',ticked:false}]);
 assert.deepEqual(actual.map(x=>x.source),['AI Watching','Today’s Picks']);
 assert.ok(actual.every(x=>!('stake' in x)&&!('odds' in x)));
});
test('My Bets circles accept stored market codes and display tip strings',()=>{
 assert.deepEqual(parseTvPick({player:'Example Player',market:'FG2A',side:'over',line:'Over 3.5',lineNum:3.5}),{playerName:'Example Player',market:'FG2A',side:'over',line:3.5});
 assert.equal(parseTvPick({player:'Example Player',market:'Two-point attempts',side:'over',line:'Over 3.5',lineNum:3.5}).market,'FG2A');
 const live=[{id:'901234567',away:'AAA',home:'BBB',start:'2026-12-20T05:30:00.000Z'}];
 assert.equal(tvPickGame({tip:'Sun 20 Dec · 5:30pm AEDT',game:'AAA @ BBB'},live).id,'901234567');
 assert.equal(tvPickGame({tip:'2026-12-20T05:30:00.000Z',game:'AAA @ BBB'},live).id,'901234567');
});
