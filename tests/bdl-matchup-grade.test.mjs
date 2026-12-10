import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCkMatchupGrade as grade} from '../bdl-matchup-grade.mjs';
const b={playerId:100,opponentId:2,gameId:900,date:'2026-12-10',season:2026,position:'PG',market:'Points',threshold:19.5,side:'over'};
const gm=(i)=>({id:i+10,date:'2026-11-'+(11+i),season:2026,status_state:'final',postseason:false,postponed:false,home_team:{id:2},visitor_team:{id:3}});
function source(value){
 const games=Array.from({length:10},(_,i)=>gm(i));
 const box=(game,player,value)=>({game,player:{id:player,position:'G'},team:{id:3},min:'32:00',fga:17,fta:6,turnover:2,ast:6,pts:value,reb:3});
 return {source:'balldontlie',complete:true,opponentGames:games,
   targetRows:games.map(g=>box(g,100,20)),comparisonRows:games.flatMap((g,i)=>[box(g,201,value(i)),box(g,202,value(i))])};
}
test('show A B or C from independently matched results across both windows',()=>{
 assert.equal(grade(b,source(()=>25)).grade,'A');
 assert.equal(grade(b,source(i=>i%2?25:15)).grade,'B');
 assert.equal(grade(b,source(()=>15)).grade,'C');
});
test('insufficient matches, missing fields, or no source remain ungraded',()=>{
 const s=source(()=>25);
 for(const x of [{...s,source:'unknown'},{...s,complete:false},
   {...s,comparisonRows:s.comparisonRows.map(r=>({...r,min:'27:59'}))},
   {...s,comparisonRows:s.comparisonRows.map(r=>({...r,ast:null}))},
   {...s,comparisonRows:s.comparisonRows.map(r=>({...r,player:{...r.player,position:'C'}}))}])assert.equal(grade(b,x),null);
});
test('uses exact line, preserves pushes and never backfills a missing opponent box',()=>{
 const s=source(()=>20);
 assert.equal(grade({...b,threshold:20},s),null);
 assert.equal(grade({...b,side:'under'},s).grade,'C');
 assert.equal(grade({...b,market:'PR',threshold:22.5},s).grade,'A');
 assert.equal(grade(b,{...s,comparisonRows:s.comparisonRows.slice(2)}),null);
});
test('bounded provider adapter reads one opponent schedule and the ten matching game IDs',async()=>{
 const {readOneCkMatchupGrade}=await import('../bdl-matchup-grade.mjs'), s=source(()=>25), calls=[];
 const actual=await readOneCkMatchupGrade(b,s.targetRows,async(path,args)=>{
   calls.push({path,args});
   if(path==='/v1/games')return s.opponentGames;
   if(path==='/v1/stats')return s.comparisonRows;
   throw Error('unexpected path');
 });
 assert.equal(actual.grade,'A');
 assert.equal(calls.length,2);
 assert.deepEqual(calls[0].args.team_ids,[b.opponentId]);
 assert.deepEqual(calls[1].args.game_ids,s.opponentGames.map(g=>g.id));
 assert.equal(await readOneCkMatchupGrade(b,s.targetRows,async()=>{throw Error('provider unavailable');}),null);
});
