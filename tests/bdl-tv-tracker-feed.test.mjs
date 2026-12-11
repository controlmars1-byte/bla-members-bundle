import test from 'node:test';
import assert from 'node:assert/strict';
import {createBdlTrackerFeed} from '../bdl-tv-tracker-feed.mjs';
import {privateTvWatchStore} from '../tv-personal-tracker.mjs';

const gameId='401900123',playerId='1234',away='SAS',home='BOS',when='2026-12-12T01:00:00.000Z';
const mockGame={id:991,date:'2026-12-11',datetime:when,season:2026,status_state:'in_progress',postponed:false,
 home_team:{id:11,abbreviation:home},visitor_team:{id:20,abbreviation:away}};
const athlete={athlete:{id:playerId,displayName:'Victor Wembanyama'},stats:[]};
const summary={header:{id:gameId,competitions:[{id:gameId,date:when,
 competitors:[{homeAway:'away',team:{abbreviation:'SA'}},{homeAway:'home',team:{abbreviation:home}}]}]},
 boxscore:{players:[{team:{abbreviation:'SA'},statistics:[{keys:[],athletes:[athlete]}]}]}};
const player={player:{id:9991,first_name:'Victor',last_name:'Wembanyama'},team:{id:20},min:'31:05',
 game:{id:991,date:'2026-12-11',season:2026,status_state:'in_progress',postponed:false,home_team_id:11,visitor_team_id:20},
 fgm:10,fg3m:2,fga:17,fg3a:5,pts:27,reb:11,ast:2,stl:0,blk:4};
const entry={id:'alpha-entry',gameId,playerId,market:'FG2M',side:'at-least',line:8};
const fixture=()=>{
 let now=Date.parse(when)+60000,games=[mockGame],espn=summary,stats={data:[player]},calls=[];
 const project=createBdlTrackerFeed('fake-local-key',{now:()=>now,liveTtl:8000,request:async (u,o)=>{
  calls.push([u.pathname,u.search,o.headers]);assert.equal(o.redirect,'error');
  if(u.hostname==='site.api.espn.com'){assert.equal(o.headers.Authorization,undefined);return Response.json(espn);}
  assert.equal(o.headers.Authorization,'fake-local-key');
  if(u.pathname==='/v1/games')return Response.json({data:games});
  if(u.pathname==='/v1/stats'){assert.equal(u.searchParams.get('game_ids[]'),'991');return Response.json(stats);}
  assert.fail('unexpected path');
 }});
 return {project,calls,addTime:x=>now+=x,setNow:x=>now=x,feed:g=>stats=g,slate:g=>games=g,espn:x=>espn=x};
};
test('exact game, player and stat; box cache is shared even across concurrent private users',async()=>{
 const x=fixture();
 const kv=new Map(),store=privateTvWatchStore({get:async id=>kv.get(id),set:async(id,v)=>kv.set(id,v)},
   {makeId:(()=>{let n=0;return ()=>n++?'second-own-id':'first-own-id';})()});
 await store({signedMemberId:'a',op:'add',value:entry});
 await store({signedMemberId:'b',op:'add',value:{...entry,market:'REB',line:1}});
 const own=async who=>x.project((await store({signedMemberId:who,op:'list'})).entries);
 const [[a],[b],empty]=await Promise.all([own('a'),own('b'),own('c')]);
 assert.equal(a.id,'first-own-id');assert.equal(a.actual,8);assert.equal(a.source,'balldontlie');
 assert.equal(b.id,'second-own-id');assert.equal(b.actual,11);assert.equal(a.observedAt,b.observedAt);assert.deepEqual(empty,[]);
 assert.deepEqual(x.calls.map(c=>c[0]),['/apis/site/v2/sports/basketball/nba/summary','/v1/games','/v1/stats']);
 assert.match(x.calls[1][1],/2026-12-11.*2026-12-12/);
 await own('a');assert.equal(x.calls.length,3);
 x.addTime(8001);await Promise.all([own('a'),own('b')]);assert.equal(x.calls.filter(c=>c[0]==='/v1/stats').length,2);
});
test('missing keys/rows/uncertain minutes cannot return zero or declare DNP',async()=>{
 const empty=createBdlTrackerFeed('',{request:async()=>assert.fail('must not fetch')});assert.equal((await empty([entry]))[0].actual,null);
 for(const pv of [{...player,fgm:null},{...player,min:'0:00'},{...player,min:null}]){
  const x=fixture();x.feed({data:[pv]});
  assert.equal((await x.project([entry]))[0].actual,null);
 }
 const x=fixture();x.feed({data:[{...player,reb:0}]});
 const [out]=await x.project([{...entry,market:'REB'}]);assert.equal(out.actual,0);
 const y=fixture();y.feed({data:[]});assert.equal((await y.project([entry]))[0].phase,'unavailable');
});
test('ambiguous, reversed, wrong tip, wrong game and player or team fail closed',async()=>{
 for(const change of [{datetime:'2026-12-12T01:01:00Z'},{home_team:mockGame.visitor_team,visitor_team:mockGame.home_team},
   {postponed:true}]){
  const x=fixture();x.slate([{...mockGame,...change}]);assert.equal((await x.project([entry]))[0].actual,null);
  assert.equal(x.calls.some(c=>c[0]==='/v1/stats'),false);
 }
 const x=fixture();x.slate([mockGame,{...mockGame,id:998}]);assert.equal((await x.project([entry]))[0].actual,null);
 for(const v of [[{...player,team:{id:11}}],[{...player,player:{...player.player,last_name:'Wemby'}}],
    [player,{...player,player:{...player.player,id:9992}}],[{...player,game:{...player.game,id:111}}]]){
  const y=fixture();y.feed({data:v});assert.equal((await y.project([entry]))[0].actual,null);
 }
 const z=fixture();z.espn({...summary,header:{...summary.header,id:'401999000'}});
 assert.equal((await z.project([entry]))[0].actual,null);assert.equal(z.calls.length,1);
});
test('scheduled skips stats; final holds longer; canceled and no-source refresh clear display',async()=>{
 const pre=fixture();pre.setNow(Date.parse(when)-60000);pre.slate([{...mockGame,status_state:'scheduled'}]);
 assert.equal((await pre.project([entry]))[0].phase,'pregame');assert.equal(pre.calls.length,2);
 pre.addTime(61000);assert.equal((await pre.project([entry]))[0].phase,'live');assert.equal(pre.calls.length,4);
 const y=fixture();y.feed({data:[{...player,game:{...player.game,status_state:'final'}}]});
 assert.equal((await y.project([entry]))[0].state,'met');
 y.addTime(59000);await y.project([entry]);assert.equal(y.calls.filter(c=>c[0]==='/v1/stats').length,1);
 const z=fixture();await z.project([entry]);z.addTime(8001);z.feed({data:[],meta:{next_cursor:8}});
 assert.equal((await z.project([entry]))[0].actual,null);
});
test('a saved prior-day two-point attempts row resolves by game ID independent of today slate',async()=>{
 const x=fixture();x.setNow(Date.parse(when)+5*86400000);
 x.slate([{...mockGame,status_state:'final'}]);x.feed({data:[{...player,game:{...player.game,status_state:'final'}}]});
 const [row]=await x.project([{...entry,market:'FG2A',line:12,side:'at-least'}]);
 assert.equal(row.phase,'final');assert.equal(row.actual,12);assert.equal(row.state,'met');
 assert.ok(x.calls.find(c=>c[0]==='/v1/games').at(1).includes('2026-12-11'));
});
