import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCelebration} from '../site/gemini/hand-celebration.mjs';
const base={room:'fixture-alpha',hand:31,stage:'done',won:true,reducedMotion:false};
test('a final winning hand starts once, no replay after timeout or reconnect',()=>{
 const x=createCelebration();const win=x.update(base);assert.equal(win.play,true);assert.equal(win.mode,'animated');
 assert.equal(x.update(base).play,false);x.clear();assert.equal(x.update(base).active,false)
});
test('next deal clears the effect and stale results stay stale',()=>{
 const x=createCelebration();x.update(base);
 assert.equal(x.update({...base,hand:32,stage:'turn'}).active,false);
 assert.equal(x.update(base).active,false);assert.equal(x.update({...base,hand:32}).play,true);
 const old=x.update(base);assert.equal(old.play,false);assert.equal(old.hand,32)
});
test('no celebration for a loss or a nonfinal hand, no conversion of prior losses',()=>{
 const x=createCelebration();
 assert.equal(x.update({...base,stage:'river'}).play,false);
 assert.equal(x.update({...base,won:false}).active,false);assert.equal(x.update(base).play,false)
});
test('rooms use different result identities and cannot replay on revisit',()=>{
 const x=createCelebration();x.update(base);assert.equal(x.update({...base,room:'fixture-beta'}).play,true);
 assert.equal(x.update(base).play,false)
});
test('reduced motion is static, including mid-animation changes',()=>{
 const x=createCelebration();assert.equal(x.update({...base,reducedMotion:true}).mode,'static');
 const y=createCelebration();y.update(base);assert.equal(y.update({...base,reducedMotion:true}).mode,'static');assert.equal(y.update(base).mode,'static')
});
test('reject malformed results',()=>{
 for(const patch of [{room:' '},{stage:null},{hand:0},{hand:1.5},{won:1},{reducedMotion:'yes'}])
 assert.throws(()=>createCelebration().update({...base,...patch}))
});

import { PokerTable } from '../lobby-poker.mjs';
test('the same table keeps its visual identity across views but a reused number starts fresh', () => {
  const first = new PokerTable(1), second = new PokerTable(1);
  const key = first.view('one').roomKey;
  assert.ok(typeof key === 'string' && key.length);
  assert.equal(first.view('two').roomKey, key);
  assert.notEqual(second.view('one').roomKey, key);
  const fx = createCelebration();
  assert.equal(fx.update({...base, room: key}).play, true);
  fx.clear();
  assert.equal(fx.update({...base, room: key}).play, false);
  assert.equal(fx.update({...base, room: second.view('one').roomKey}).play, true);
});
