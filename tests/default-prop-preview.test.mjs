import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveDefaultProp} from '../site/court-kings/default-prop-preview.mjs';
const elite=(id,score)=>({id,score,isPinnedTopGroup:true});
const king=(id,score)=>({id,score,isKingSignal:true,isPinnedTopGroup:true});
test('verified King Signal takes precedence over higher Elite or unqualified scores',()=>{
 const rows=[elite('first',99),king('low',75),king('high',90),{id:'other',score:100}];
 assert.equal(resolveDefaultProp(rows,new Set(['low','high'])).id,'high');
});
test('without verified King Signal, select greatest Elite score, never an unqualified row',()=>{
 const rows=[elite('first',60),elite('best',81.2),{id:'unverified',score:95,isKingSignal:true}];
 assert.equal(resolveDefaultProp(rows,new Set()).id,'best');
});
test('displayed score ties retain ranking order; unavailable rows cannot win',()=>{
 assert.equal(resolveDefaultProp([elite('none',null),elite('first',75.51),elite('second',75.54)],new Set()).id,'first');
 assert.equal(resolveDefaultProp([elite('none',null),{id:'ordinary',score:100}],new Set()),null);
 assert.equal(resolveDefaultProp([],new Set()),null);
});
