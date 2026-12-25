import test from 'node:test';
import assert from 'node:assert/strict';
import {unitHundredths,reconcileShadow,inspectLegacyPick} from '../site/court-kings/playcoin-shadow.mjs';

test('unit examples use current verified balance; missing balance or saved pct stays unavailable',()=>{
 assert.equal(unitHundredths(50000,300),1500);
 assert.equal(unitHundredths(100000,300),3000);
 assert.equal(unitHundredths(null,300),null);
 assert.equal(unitHundredths(50000,null),null);
 assert.equal(unitHundredths(10005,300),300);
});
test('reservation and cancellation reconcile exactly without mutating opening values',()=>{
 const opening={available:50000,proEscrow:0};
 const reserve={key:'accept:example:pro',debit:'available',credit:'proEscrow',amount:1500};
 const cancel={key:'cancel:example:pro',debit:'proEscrow',credit:'available',amount:1500};
 assert.deepEqual(reconcileShadow(opening,[reserve]),{available:48500,proEscrow:1500});
 assert.deepEqual(reconcileShadow(opening,[reserve,cancel]),opening);
 assert.deepEqual(opening,{available:50000,proEscrow:0});
 assert.throws(()=>reconcileShadow(opening,[reserve,reserve]),/Duplicate/);
 assert.throws(()=>reconcileShadow(opening,[{...reserve,amount:50001}]),/Insufficient/);
 assert.throws(()=>reconcileShadow(opening,[{...reserve,amount:1.5}]),/Malformed/);
 assert.throws(()=>reconcileShadow(opening,[{...reserve,credit:'unknown'}]),/Unknown/);
});
test('legacy manual result and fallback odds cannot fabricate audit evidence',()=>{
 assert.deepEqual(inspectLegacyPick({id:'old',units:2,odds:1.91,result:'WON'}),{id:'old',units:2,verifiedStake:null,verifiedOdds:null,certifiedResult:null});
});
