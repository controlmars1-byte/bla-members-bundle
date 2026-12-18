import test from 'node:test';
import assert from 'node:assert/strict';
import {gradeComparedMatchup as grade} from '../ck-matchup/compare-own-opening-lines.mjs';
const games=[10,9,8,7,6,5,4,3,2,1],base={games,opponentId:21,market:'Assists',side:'over',position:'SG',preGameLineSource:'verified-opening-lines'};
const rows=ps=>ps.map(([gameId,actual,ownOpeningLine],i)=>({...base,gameId,actual,ownOpeningLine,playerId:i+100,
 minutes:30,openedAt:10,tipAt:20,lineVerified:true,eligibleComparable:true}));
test('mixed synthetic examples produce B and C',()=>{
 assert.equal(grade(base,rows([[10,34,32.5],[9,35,34.5],[8,32,33.5],[5,34,34.5],[4,31,34.5]])).grade,'B');
 assert.equal(grade(base,rows([[10,54,51.5],[9,49,45.5],[8,41,53.5],[5,44,51.5],[4,46,49.5]])).grade,'C');
});
test('mixed synthetic sample is B and a clean hit sample is A',()=>{
 const d=rows([[10,36,35.5],[9,34,35.5],[8,36,39.5],[5,38,35.5],[4,38,36.5],[3,38,39.5],[2,38,38.5],[1,32,35.5]]);
 assert.equal(grade(base,d).grade,'B');
 assert.equal(grade(base,d.map(r=>({...r,actual:r.ownOpeningLine+2}))).grade,'A');
});
test('candidate’s separate line does not change matchup grade; missing comparables do not default to C',()=>{
 const d=rows([[10,34,32.5],[9,35,34.5],[8,32,33.5],[5,34,34.5],[4,31,34.5]]);
 assert.deepEqual(grade({...base,candidateLine:19.5},d),grade({...base,candidateLine:24.5},d));
 assert.equal(grade(base,d.map(r=>({...r,lineVerified:false}))),null);
 assert.equal(grade(base,d.map(r=>({...r,position:'PG'}))),null);
 assert.equal(grade(base,d.map(r=>({...r,openedAt:r.tipAt}))),null);
});
