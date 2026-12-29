import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGameChat} from '../lolnba-chat.mjs';
const one = {uid:'secret-1',name:'private@example.com'}, two = {uid:'secret-2',name:'Two'};
const mod = {uid:'secret-3',name:'Mod',staff:true};
function fixture() {
  let at = 100000, n = 0, pending = Promise.resolve();
  const store = new Map();
  const options = {load:k=>structuredClone(store.get(k)),save:(k,d)=>store.set(k,structuredClone(d)),
    locked:(k,f) => pending=pending.then(f), now:()=>at};
  const chat = createGameChat(options);
  const say = (text, nonce='submission'+n++) => chat.handle(one,'race',{t:'say',text,nonce});
  return {chat,say,advance:ms=>at+=ms,options,store};
}
test('private rooms, no identity leak, member report/deletion and staff controls', async()=>{
  const {chat,say}=fixture();
  assert.equal((await say('https://a.com')).reply.error,'Plain text only');
  await say('Hello\u202e court');
  const a=await chat.snapshot(one,'race'), id=a.messages[0].id;
  assert.equal(a.messages[0].text,'Hello court');
  assert.ok(!JSON.stringify(a).match(/secret|@|submission/));
  assert.equal((await chat.snapshot(two,'hoops')).messages.length,0);
  for (const t of ['block','del','report','report']) await chat.handle(two,'race',{t,id,staff:true});
  assert.equal(await chat.blocked(one.uid),false);
  assert.equal((await chat.snapshot(mod,'race')).review.length,1);
  assert.equal((await chat.snapshot(two,'race')).review,undefined);
  await chat.handle(mod,'race',{t:'review',id,action:'dismiss'});
  await chat.handle(one,'race',{t:'del',id});
  assert.equal((await chat.snapshot(mod,'race')).messages.length,0);
});
test('retry, double send and ordinary throttle do not cause removal',async()=>{
  const {chat,say,advance}=fixture();
  await say('Hi','submissionABC');
  for(let i=0;i<12;i++) assert.deepEqual(await say('Hi','submissionABC'),{});
  assert.equal((await say('Hi')).reply.error,'Please slow down');
  advance(1001);
  assert.equal((await say('Okay')).changed,true);
  assert.equal(await chat.blocked(one.uid),false);
});
test('separate bursts yield one warning and one persisted review entry, only staff can restore',async()=>{
  const {chat,say,advance,options,store}=fixture();
  const burst=()=>Promise.all(Array.from({length:8},()=>say('Same')));
  assert.equal((await burst()).filter(x=>x.reply?.t==='warning').length,1);
  assert.equal(await chat.blocked(one.uid),false);
  advance(11000);
  assert.equal((await burst()).filter(x=>x.blocked===one.uid).length,1);
  const after=createGameChat(options);
  assert.equal(await after.blocked(one.uid),true);
  const {review}=await after.snapshot(mod,'race');
  assert.equal(review.length,1);
  assert.equal((await after.snapshot(one,'hoops')).t,'blocked');
  const action={t:'review',id:review[0].id,action:'restore'};
  await after.handle(two,'race',action);
  assert.ok(await after.blocked(one.uid));
  await after.handle(mod,'race',action);
  assert.equal(await after.blocked(one.uid),false);
  assert.ok([...store.keys()].every(k=>k.startsWith('games/chat/')));
});
