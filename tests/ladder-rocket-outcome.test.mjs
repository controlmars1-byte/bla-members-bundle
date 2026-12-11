import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../site/assets/index-e710ec1d32.js',import.meta.url),'utf8');
const start=s.indexOf('function ckRocketOutcome('),end=s.indexOf('function blaRocketArt(',start);
assert.ok(start>=0&&end>start);
const {ckRocketOutcome,ckLadderTvActive}=vm.runInNewContext(s.slice(start,end)+'\n({ckRocketOutcome,ckLadderTvActive})');
test('only the published final result can change pending rocket colour',()=>{
 assert.equal(ckRocketOutcome('pending',false),'pending');
 assert.equal(ckRocketOutcome(undefined,false),'pending');
 assert.equal(ckRocketOutcome('won',false),'won');
 assert.equal(ckRocketOutcome('lost',false),'lost');
 assert.equal(ckRocketOutcome('pending',true),'lost');
 assert.match(s,/tier,tone:rocketTone/);
 assert.match(s,/"data-hit":rocketTone==="won"\?"1":"0"/);
 assert.doesNotMatch(s,/\brocketHit\b/, "no reference to the removed pre-verification value");
 assert.match(s,/t\.reset\?0:done\+1/);
});
test('already-published pending entries survive midnight without exposing the next unrevealed card',()=>{
 const d={date:'2026-12-11',result:'PENDING',slipLegs:[{}]};
 assert.equal(ckLadderTvActive(d,'2026-12-12',false),true);
 assert.equal(ckLadderTvActive(d,'2026-12-10',false),false);
 assert.equal(ckLadderTvActive(d,'2026-12-12',true),false);
 assert.equal(ckLadderTvActive({...d,result:'LOST'},'2026-12-12',false),false);
});
