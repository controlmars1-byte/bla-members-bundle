import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const win = {};
new Function('window', readFileSync(new URL('../site/gemini/ladder-hud.js', import.meta.url),'utf8'))(win);
const {slotLedgerModel: model, paintSlotLedgerHud: paint, UNAVAILABLE: U} = win.CKLadderHud;
const stage = {stage:1,receiptId:'r1',outcome:'HIT',stakeMinor:5000,returnMinor:7500,decimalOdds:1.5,priceVerified:true};
const snap = {slot:1,entryId:'new-entry',version:4,complete:true,historyComplete:true,lastCompletedLevel:1,
initialInvestedMinor:5000,settledBalanceMinor:7500,netPrincipalAdjustmentMinor:0,settledStages:[stage],
pending:{stage:2,status:'PENDING',quoteVerified:true,quoteId:'server-q1',decimalOdds:1.4,stakeMinor:7500}};
test('settled values separate from orange pending projection',()=>{
 const m=model(snap,1);
 assert.equal(m.invested,'50.00 coins'); assert.equal(m.balance,'75.00 coins'); assert.equal(m.profit,'+25.00 coins');
 assert.equal(m.multiplier,'1.50×'); assert.equal(m.lastCompletedLevel,1);
 assert.deepEqual(m.pending,{tone:'orange',label:'Pending · if win (projection only)',balance:'105.00 coins',profit:'+55.00 coins',multiplier:'2.10×'});
});
test('swap principal does not masquerade as earned gain; re-entry begins with independent basis and history',()=>{
 const swapped=model({...snap,entryId:'swap',lastCompletedLevel:2,settledBalanceMinor:107500,netPrincipalAdjustmentMinor:100000,pending:null},1);
 assert.equal(swapped.profit,'+25.00 coins'); assert.equal(swapped.multiplier,'1.50×');
 const fresh=model({...snap,entryId:'re-entry',lastCompletedLevel:0,initialInvestedMinor:20000,settledBalanceMinor:20000,settledStages:[],pending:null},1);
 assert.equal(fresh.profit,'+0.00 coins');assert.equal(fresh.multiplier,'1.00×');
});
test('unknown or wrong slot no borrowed legacy values or inferred completion',()=>{
 for(const x of [null,{...snap,slot:2},{...snap,complete:false},{...snap,entryId:null}]){
  const m=model(x,1);assert.equal(m.invested,U);assert.equal(m.balance,U);assert.equal(m.lastCompletedLevel,null);
 }
 assert.equal(model(snap,6).balance,U);
});
test('missing or unverified stage price, duplicate receipt, pending stage in history prevent earned multiplier and projection',()=>{
 for(const stages of [[{...stage,priceVerified:false}],[{...stage,decimalOdds:null}],[stage,stage],[{...stage,outcome:'PENDING'}]]){
  const m=model({...snap,settledStages:stages},1);assert.equal(m.multiplier,U);assert.equal(m.pending,null);
 }
 assert.equal(model({...snap,netPrincipalAdjustmentMinor:null},1).profit,U);
});
test('pending wrong stage, missing quote, or HIT/VOID cannot project',()=>{
 for(const pending of [{...snap.pending,quoteVerified:false},{...snap.pending,quoteId:null},{...snap.pending,stage:3},{...snap.pending,status:'HIT'},{...snap.pending,status:'VOID'}]){
  const m=model({...snap,pending},1);assert.equal(m.pending,null);assert.equal(m.balance,'75.00 coins');
 }
});
test('presentation helper paints settled and separate orange pending box, no action controls',()=>{
 const doc={createElement(tag){return {tag,ownerDocument:doc,children:[],style:{},setAttribute(k,v){this[k]=v;},append(e){this.children.push(e);},replaceChildren(){this.children=[];}};}};
 const el=doc.createElement('div');paint(el,model(snap,1));assert.equal(el.children.length,2);
 assert.match(el.children[0].children[0].textContent,/Last completed court: 1/);
 assert.match(el.children[1].textContent,/projection only.*105\.00 coins/);
 assert.equal(el.children[1].style.color,'#fbbf24');
});
