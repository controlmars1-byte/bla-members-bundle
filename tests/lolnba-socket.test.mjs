import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import {createRace,COUNTDOWN_MS} from '../lolnba-race.mjs';
import {createLolnbaRoute,SOCKET} from '../lolnba-route.mjs';
import {CHARACTERS} from '../site/game/shared/characters.js';

test('origin, seat identity, duplicate tabs, late queue, grants and revocation', {timeout:30000}, async t=>{
  const httpd=http.createServer(), members=new Set(['one','two','three']), store=new Map(), awards=[];
  let at=200000, base;
  const now=()=>at, race=createRace({now});
  const route=createLolnbaRoute({origin:()=>base, now, race, checkEvery:1000,
    verifyMember:async req=>members.has(req.headers.cookie)?req.headers.cookie:null,
    identify:async uid=>({name:uid+'@example.com',staff:false}),
    load:key=>store.get(key),save:(key,value)=>store.set(key,value),locked:(_,f)=>f(),
    award:async row=>awards.push(row)});
  route.install(httpd);
  httpd.listen(0,'127.0.0.1');
  await once(httpd,'listening');
  base='http://127.0.0.1:'+httpd.address().port;
  const sockets=[];
  const open=(cookie,origin=base)=>{
    const ws=new WebSocket(base.replace('http','ws')+SOCKET,{headers:{cookie,origin}});
    ws.rows=[];
    ws.on('message',b=>ws.rows.push(JSON.parse(b.toString())));
    sockets.push(ws);
    return ws;
  };
  t.after(()=>{ for(const ws of sockets) ws.terminate(); httpd.close(); });
  for (const [cookie,origin,status] of [['bad',base,401],['one','http://other.invalid',403]]) {
    const ws=open(cookie,origin);
    assert.match((await once(ws,'error'))[0].message,new RegExp(String(status)));
  }
  async function wait(check) {
    for(let i=0;i<200;i++) { if (check()) return; await delay(20); }
    assert.fail('Expected race event');
  }
  const join=async uid=>{
    const ws=open(uid);
    await once(ws,'open');
    ws.send(JSON.stringify({t:'join',avatar:CHARACTERS[0].id,uid:'other',bot:true}));
    await wait(()=>ws.rows.some(m=>m.state==='queued'));
    return ws;
  };
  const old=await join('one');
  const a=await join('one'),b=await join('two');
  await wait(()=>old.readyState===3);
  at+=COUNTDOWN_MS;
  await wait(()=>b.rows.some(m=>m.t==='start'));
  const c=await join('three');
  assert.deepEqual(race.heat.racers.map(p=>p.uid),['one','two']);
  at+=100;
  await wait(()=>a.rows.some(m=>m.t==='field'));
  assert.ok(!c.rows.some(m=>m.t==='field'));
  assert.doesNotMatch(JSON.stringify(a.rows),/example\.com|"uid"|cookie/);
  members.delete('two');
  await wait(()=>b.readyState===3);
  assert.equal(race.clock.forMember('two').state,'idle');
  const p=race.heat.seats.get('one');
  p.collected.add(0); p.sim.finished=true; p.sim.finishTime=100;
  await wait(()=>awards.length>0);
  assert.deepEqual(awards.map(a=>[a.uid,a.tokens]),[['one',1]]);
  assert.equal(race.clock.forMember('one').state,'racing');
});
