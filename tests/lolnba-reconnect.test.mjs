import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { spawnSync } from 'node:child_process';
import WebSocket from 'ws';
import { createRace, COUNTDOWN_MS, siteRace } from '../lolnba-race.mjs';
import { createLolnbaRoute, SOCKET } from '../lolnba-route.mjs';

async function fixture(t) {
  const server=http.createServer();
  let time=100000,origin,fail=false;
  const now=()=>time,race=createRace({now}),peers=[],paid=new Set(),receipts=[];
  const route=createLolnbaRoute({origin:()=>origin,race,now,
    verifyMember:r=>r.headers.cookie,identify:uid=>({name:uid}),
    load:()=>null,save:()=>{},locked:(_,fn)=>fn(),
    award:async row=>{paid.add(row.raceId+'/'+row.uid);receipts.push(row);},
    confirmAwards:async()=>{if(fail)throw Error('Temporary store failure');}
  });
  route.install(server);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  origin='http://127.0.0.1:'+server.address().port;
  t.after(()=>{for(const p of peers)p.terminate();server.close();});
  async function until(fn) {
    for(let i=0;i<150;i++){if(fn())return;await delay(10);}
    assert.fail('Expected race transition');
  }
  async function open(cookie,join=false) {
    const p=new WebSocket(origin.replace('http','ws')+SOCKET,{headers:{cookie,origin}});
    peers.push(p);
    p.rows=[];
    p.on('message',v=>p.rows.push(JSON.parse(v)));
    await once(p,'open');
    await until(()=>p.rows.some(m=>m.t==='lobby'));
    if(join) {
      p.send(JSON.stringify({t:'join',avatar:'bloop'}));
      await until(()=>p.rows.some(m=>m.state==='queued'));
    }
    return p;
  }
  async function disconnect(p) {
    p.close();
    await once(p,'close');
    await delay(50);
  }
  const first=await open('one',true),second=await open('two',true);
  time+=COUNTDOWN_MS;
  await until(()=>second.rows.some(m=>m.t==='start'));
  const finish=(uid,sec)=>{
    const r=race.heat.seats.get(uid);
    r.sim.finished=true;
    r.sim.finishTime=sec;
    r.collected.add(0);
  };
  return {first,second,race,paid,receipts,finish,open,until,disconnect,step:ms=>{time+=ms;},failure:on=>{fail=on;}};
}

test('a short disconnect restores the exact seat, input sequence and heat', async t=>{
  const f=await fixture(t), id=f.race.id, me=f.race.heat.seats.get('one');
  f.first.send(JSON.stringify({t:'input',seq:24,raceId:id,x:1}));
  await f.until(()=>me.seq===24);
  await f.disconnect(f.first);
  f.step(2500);
  const back=await f.open('one');
  f.step(120);
  await f.until(()=>back.rows.some(m=>m.t==='self'));
  const start=back.rows.find(m=>m.t==='start'), own=back.rows.find(m=>m.t==='self');
  assert.equal(start.seat,me.seat);
  assert.equal(start.raceId,id);
  assert.equal(own.seq,24);
  back.send(JSON.stringify({t:'input',seq:25,raceId:id,x:-1}));
  await f.until(()=>me.seq===25);
  assert.equal(me.input.x,-1);
  assert.equal(f.race.heat.racers.length,2);
});

test('after grace an unfinished entrant can only queue for the next heat', async t=>{
  const f=await fixture(t);
  await f.disconnect(f.first);
  f.step(10001);
  await f.until(()=>f.race.clock.forMember('one').state==='idle');
  const back=await f.open('one',true);
  f.step(250);
  await delay(70);
  assert.equal(f.race.clock.forMember('one').state,'queued');
  assert.ok(back.rows.every(m=>!['start','field','self'].includes(m.t)));
});

test('a finisher losing connectivity keeps the completed place and award',async t=>{
  const f=await fixture(t);
  f.finish('one',55);
  await f.disconnect(f.first);
  f.step(11000);
  await delay(100);
  f.finish('two',70);
  await f.until(()=>f.second.rows.some(m=>m.t==='result'));
  assert.equal(f.second.rows.find(m=>m.t==='result').place,2);
  assert.equal(f.receipts.filter(r=>r.uid==='one'&&r.place===1).length,1);
  await f.until(()=>f.race.clock.forMember('one').state==='idle');
});

test('storage failure withholds confirmation and retries the same award IDs',async t=>{
  const f=await fixture(t);
  f.failure(true);f.finish('one',12);f.finish('two',13);
  const receipts=()=>f.second.rows.filter(m=>m.t==='result').map(m=>m.tokens);
  await f.until(()=>receipts().length);
  assert.deepEqual(receipts(),[null]);
  f.failure(false);f.step(5001);
  await f.until(()=>receipts().length===2);
  assert.deepEqual(receipts(),[null,1]);
  assert.equal(f.paid.size,2);
  assert.equal(f.receipts.length,4);
});

test('one singleton per Node process, separate processes have separate fields',async()=>{
  assert.equal(siteRace,(await import('../lolnba-race.mjs')).siteRace);
  const url=new URL('../lolnba-race.mjs',import.meta.url).href;
  const one=()=>spawnSync(process.execPath,['--input-type=module','-e',
    'import {siteRace, COUNTDOWN_MS} from '+JSON.stringify(url)+';'+
    'siteRace.join("one","bloop");siteRace.join("two","bloop");siteRace.advance(Date.now()+COUNTDOWN_MS+1);'+
    'console.log(siteRace.view("one").active,siteRace.id)'],{env:{},encoding:'utf8',timeout:10000});
  const a=one(), b=one();
  for (const r of [a,b]) {assert.equal(r.status,0);assert.match(r.stdout,/^2 [0-9a-f-]+/);}
  assert.notEqual(a.stdout,b.stdout);
  assert.equal(siteRace.clock.forMember('one').state,'idle');
});
