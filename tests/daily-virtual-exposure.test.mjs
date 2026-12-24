import {test} from 'node:test';import assert from 'node:assert/strict';import {dailyExposureDecision} from '../daily-virtual-exposure.mjs';
const at='2026-12-25T02:00:00Z',now=Date.parse(at),dayStartMs=Date.parse('2026-12-25T00:00:00Z');
const policy={verified:true,denominator:'opening-settled',scope:'pro-only',voidTreatment:'retain-accepted'};
const accept=(i,n,outcome='PENDING')=>({receiptId:'r'+i,acceptedAt:at,proMinor:n,ladderMinor:0,outcome});
const calc=(args={})=>dailyExposureDecision({policy,currentSettledMinor:50000,openingSettledMinor:50000,dayStartMs,now,accepted:[],proMinor:1000,ladderMinor:0,...args});
test('10% ceiling, unlimited pick count; exactly cap allowed and one minor unit over refused',()=>{
 const four=[0,1,2,3].map(i=>accept(i,1000));const fifth=calc({accepted:four,proMinor:1000,currentSettledMinor:46000});
 assert.equal(fifth.eligible,true);assert.equal(fifth.capMinor,5000);assert.equal(fifth.remainingMinor,1000);
 assert.equal(calc({accepted:four,proMinor:1001,currentSettledMinor:46000}).eligible,false);
 const tiny=Array.from({length:40},(_,i)=>accept(i,100));assert.equal(calc({accepted:tiny,proMinor:100,currentSettledMinor:46000}).eligible,true);
 assert.equal(calc({accepted:tiny,proMinor:100,currentSettledMinor:46000}).acceptedCount,40);
});
test('explicit denominator choices produce different remaining room; unresolved policy blocks',()=>{
 const accepted=[accept(0,1000)];
 assert.equal(calc({accepted,currentSettledMinor:49000}).remainingMinor,4000);
 assert.equal(calc({accepted,currentSettledMinor:49000,policy:{...policy,denominator:'current-settled'}}).remainingMinor,3900);
 assert.equal(calc({policy:{verified:false}}).eligible,false);
 assert.equal(calc({policy:{verified:true,denominator:'opening-settled'}}).eligible,false);
});
test('explicit Ladder and VOID choices, duplicate receipt and future records fail closed',()=>{
 const both={receiptId:'both',acceptedAt:at,proMinor:1000,ladderMinor:5000,outcome:'PENDING'};
 assert.equal(calc({accepted:[both]}).usedMinor,1000);
 assert.equal(calc({accepted:[both],policy:{...policy,scope:'pro-and-fresh-ladder'}}).eligible,false);
 const v=accept(1,1000,'VOID');
 assert.equal(calc({accepted:[v]}).usedMinor,1000);
 assert.equal(calc({accepted:[v],policy:{...policy,voidTreatment:'exclude-verified-void'}}).eligible,false);
 assert.equal(calc({accepted:[{...v,voidVerified:true}],policy:{...policy,voidTreatment:'exclude-verified-void'}}).usedMinor,0);
 assert.equal(calc({accepted:[both,both]}).eligible,false);
 assert.equal(calc({accepted:[{...both,acceptedAt:'2026-12-25T03:00:00Z'}]}).eligible,false);
});
