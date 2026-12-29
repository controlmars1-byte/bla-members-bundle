import test from 'node:test';
import assert from 'node:assert/strict';
import {cacheSessionSlate} from '../site/court-kings/slate-session-cache.mjs';

test('small live slate preserves the existing cache format, price, and row order', () => {
  const slate={ props:[{id:'b',odds:1.72},{id:'a',odds:null}] };
  let saved;cacheSessionSlate(()=>({setItem:(key,value)=>{assert.equal(key,'k');saved=JSON.parse(value);}}),'k',slate);
  assert.deepEqual(saved.data,slate); assert.ok(Number.isFinite(saved.at));
});
test('oversized slate bypasses serialization and clears only the old slate entry', () => {
  let serialized=false;const slate={props:Array(1501),toJSON(){serialized=true;}};
  const removed=[];cacheSessionSlate(()=>({removeItem:key=>removed.push(key)}),'k',slate);
  assert.deepEqual(removed,['k']);assert.equal(serialized,false);assert.equal(slate.props.length,1501);
});
test('storage denial or quota exhaustion cannot block displaying the live slate', () => {
  const removed=[];cacheSessionSlate(()=>({setItem(){throw Error('QuotaExceededError')},removeItem:k=>removed.push(k)}),'k',{props:[]});
  assert.deepEqual(removed,['k']);assert.doesNotThrow(()=>cacheSessionSlate(()=>{throw Error('SecurityError')},'k',{props:[]}));
});
