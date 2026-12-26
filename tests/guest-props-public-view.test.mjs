import test from 'node:test';
import assert from 'node:assert/strict';
import { guestScorers, guestResultRows } from '../site/court-kings/guest-props.js';

test('guest scorer view is exactly 50 by official PPG, safe fields, tie rank and no private payload',()=>{
  const players=Array.from({length:51},(_,i)=>({id:i+1,name:'Scorer '+(i+1),team:'DEN',GP:20,PTS:1000-i*10,secret:'PRIVATE'}));
  players[1].PTS=players[0].PTS;players[2].PTS=players[0].PTS;
  players.unshift({id:100,GP:0,PTS:99999,name:'Invalid'});
  const top=guestScorers({guest:true,players});
  assert.equal(top.length,50);
  assert.deepEqual(top.slice(0,4).map(p=>p.rank),[1,1,1,4]);
  assert.deepEqual(top.slice(0,3).map(p=>p.id),[1,2,3]);
  assert.ok(!JSON.stringify(top).includes('PRIVATE'));assert.deepEqual(guestScorers({players}),[]);
});

test('guest results only render verified completed outcomes agreeing with real stat; omit filter fields',()=>{
 const base={player:'A',marketLabel:'Points',game:'DEN @ LAL',side:'over',line:20.5,finalStat:25,grade:'hit',passedChecks:['PRIVATE'],bookmaker:'SECRET',originalScore:95};
 const data={guest:true,allResults:[base,{...base,player:'B',finalStat:20,grade:'miss'},{...base,player:'pending',grade:'pending'},{...base,player:'wrong',finalStat:18},{...base,player:'void',grade:'void'}]};
 const rows=guestResultRows(data);
 assert.deepEqual(rows.map(r=>[r.player,r.grade]),[['A','hit'],['B','miss']]);
 assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|SECRET|originalScore|passedChecks/);
 assert.deepEqual(guestResultRows({...data,guest:false}),[]);
});
