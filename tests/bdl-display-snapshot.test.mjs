import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshStatSnapshot} from '../bdl-display-snapshot.mjs';
import {applyVerifiedDisplay,cardFingerprint} from '../bdl-active-research.mjs';
const t=Date.parse('2026-12-10T22:30:00Z');
const card={id:'sample',player:'Example Player',game:'AAX @ BBX',market:'Points',line:'Over 19.5',
  tipAEDT:'2026-12-11T00:00:00Z',odds:1.6};
const values={fingerprint:cardFingerprint(card),fields:{exactSplits:{l5:{hit:4,of:5}},statSamples:{l5:{games:5,pushes:0}},
  h2h:0,h2hSample:1,matchupGrade:'A',odds:4,shotChartInputs:{private:'never store'}}};
const base={cards:new Map([['sample',values]]),summary:{ready:1}};
const empty=()=>({cards:new Map(),summary:{ready:0}});
function makeStore(){let value;return {get:async()=>value,set:async(_,v)=>{value=v;},value:()=>value};}
test('durably save display-only verified values, show immediately on restart, preserve on provider failure',async()=>{
 const store=makeStore();
 await refreshStatSnapshot({store,rows:[card],now:()=>t,durable:true,refresh:async()=>base,install(){}});
 assert.doesNotMatch(JSON.stringify(store.value()),/matchupGrade|odds|shotChartInputs/);
 const installs=[];
 await refreshStatSnapshot({store,rows:[card],now:()=>t+10000,durable:true,refresh:async()=>{
   assert.equal(installs.length,1);return empty();
 },install:m=>installs.push(m)});
 assert.equal(applyVerifiedDisplay(card,installs.at(-1).get('sample'),t).exactSplits.l5.hit,4);
 assert.equal(applyVerifiedDisplay(card,installs.at(-1).get('sample'),t).h2h,0);
 assert.equal(store.value().entries[0].verifiedAt,t);
});
test('do not restore onto changed lines, duplicate IDs or expired cards',async()=>{
 const store=makeStore(), rows=[card];
 await refreshStatSnapshot({store,rows,now:()=>t,durable:true,refresh:async()=>base,install(){}});
 for(const [next,when] of [[[card,card],t],[[{...card,line:'Over 20.5'}],t],[rows,t+8*3600000]]){
  await refreshStatSnapshot({store,rows:next,now:()=>when,durable:true,refresh:async()=>empty(),install:m=>assert.equal(m.size,0)});
 }
});
test('no new storage use on file-only or memory deployments; DB errors do not block verified stats',async()=>{
 const store={get:async()=>{throw Error('get');},set:async()=>{throw Error('set');}};
 for(const durable of [false,true])await refreshStatSnapshot({store,rows:[card],now:()=>t,durable,
    refresh:async()=>base,install:m=>assert.equal(m.get('sample'),values)});
});
