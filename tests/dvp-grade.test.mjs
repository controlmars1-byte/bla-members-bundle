import test from 'node:test';
import assert from 'node:assert/strict';
import {dvpGrade,dvpMark} from '../site/court-kings/dvp-grade.mjs';
test('each of thirty allowance ranks maps to the approved three-rank band',()=>{
 const all=Array.from({length:30},(_,i)=>dvpGrade(i+1).label);
 assert.deepEqual(all,['F−','F','E','D','C','C+','B','B+','A','A+'].flatMap(x=>[x,x,x]));
 assert.match(dvpMark(20),/Opponent allowance grade B/);
});
test('unavailable grades cannot be mistaken for a difficult or easy opponent',()=>{
 for(const n of [null,undefined,'20',0,31,1.5,NaN]) {assert.equal(dvpGrade(n),null);assert.equal(dvpMark(n),'—');}
});
