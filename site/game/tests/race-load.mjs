// Opt-in loopback exercise. Server and clients use separate processes.
// No site accounts, production hosts, persistent writes or external traffic.
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import WebSocket from 'ws';
import {createRace} from '../../../lolnba-race.mjs';
import {createLolnbaRoute,SOCKET} from '../../../lolnba-route.mjs';
import {CHARACTERS} from '../shared/characters.js';

import {fork} from 'node:child_process';

if (!process.send) await server();
else await simulate();

async function server() {
  const httpd=http.createServer();
  const sessions=new Map(Array.from({length:100},(_,i)=>["seat="+i,"test"+i]));
  let origin;
  const now=Date.now;
  const race=createRace({now});
  const gate=createLolnbaRoute({
    origin:()=>origin, now, race, verifyMember:req=>sessions.get(req.headers.cookie),
    identify:uid=>({name:uid}), load:()=>null, save:()=>{}, locked:(_,fn)=>fn(),
    award:()=>{}
  });
  const lag=monitorEventLoopDelay({resolution:10});
  gate.install(httpd);
  httpd.listen(0,'127.0.0.1');
  await once(httpd,'listening');
  origin='http://127.0.0.1:'+httpd.address().port;
  const child=fork(new URL(import.meta.url),[],{env:{}});
  try {
    child.send(httpd.address().port);
    const [begin]=await once(child,'message',{signal:AbortSignal.timeout(60000)});
    assert.equal(begin,'measure');
    lag.enable();
    const start=performance.now(), cpu=process.cpuUsage();
    const [data]=await once(child,'message',{signal:AbortSignal.timeout(30000)});
    const seconds=(performance.now()-start)/1000;
    const used=process.cpuUsage(cpu);
    lag.disable();
    const active=race.view('test0').active;
    console.log(JSON.stringify({active,...data,
      serverCpuPercentOfOneCore:(used.user+used.system)/10000/seconds,
      serverRssMiB:process.memoryUsage().rss/1048576,
      serverLoopP95ms:lag.percentile(95)/1e6}));
    assert.equal(active,100);
    assert.equal((await once(child,'exit'))[0],0);
  } finally {
    if(child.exitCode===null) child.kill();
    httpd.close();
  }
}

async function simulate() {
  const [port]=await once(process,'message');
  assert.ok(Number.isInteger(port));
  const origin='http://127.0.0.1:'+port;
  const clients=[], latency=[];
  let moving, bytes=0;
  async function wait(ok) {
    for (let n=0;n<1300;n++) { if(ok()) return; await sleep(25); }
    assert.fail('Race cohort incomplete');
  }

  try {
    for(let i=0;i<100;i++) {
      const cookie='seat='+i;

      const ws=new WebSocket(origin.replace('http','ws')+SOCKET,{headers:{cookie,origin}});
      const p={ws,seq:0,frames:0};
      clients.push(p);
      ws.on('open',()=>ws.send(JSON.stringify({t:'join',avatar:CHARACTERS[i%CHARACTERS.length].id})));
      ws.on('message',raw=>{
        const m=JSON.parse(raw);
        if(m.t==='start') {p.id=m.raceId; p.seat=m.seat; assert.equal(m.roster.length,100);}
        if (!moving) return;
        bytes+=raw.length;
        if (m.t==='field') {
          assert.equal(m.pos.length,100);
          p.frames++;
        }
        if (m.t==='pong') latency.push(performance.now()-m.c);
      });
    }

    await wait(()=>clients.every(p=>p.id));
    assert.equal(new Set(clients.map(p=>p.id)).size,1);
    assert.equal(new Set(clients.map(p=>p.seat)).size,100);
    const start=performance.now();
    process.send("measure");
    moving=setInterval(()=>{
      for (const p of clients) {
        const {ws,id,seat}=p;
        ws.send(JSON.stringify({t:'input',raceId:id,seq:++p.seq,x:Math.sin(seat+p.seq/14),jump:p.seq%29===0}));
        if(p.seq%10===0) ws.send(JSON.stringify({t:'ping',c:performance.now()}));
      }
    },100);
    await sleep(15000);
    const seconds=(performance.now()-start)/1000;

    const hz=clients.map(p=>p.frames/seconds);
    latency.sort((a,b)=>a-b);
    const percentile=q=>latency[Math.floor(latency.length*q)];
    process.send({seconds,minHz:Math.min(...hz),maxHz:Math.max(...hz),
      downstreamKBps:bytes/1000/seconds,pings:latency.length,
      rttMedianMs:percentile(.5),rttP95ms:percentile(.95)});
    assert.ok(hz.every(f=>f>0) && latency.length>=100);
  } finally {
    clearInterval(moving);
    for(const {ws} of clients) ws.terminate();
    process.disconnect();
  }
}
