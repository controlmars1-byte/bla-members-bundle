import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fork } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import WebSocket from 'ws';

// Run the real storage adapter on a unique temp directory with two local test
// users. No production configuration, outside accounts or network services.
const worker = process.env.TEST_RACE_RESTART_CHILD;
if (worker && process.send) {
  const {siteRace, COUNTDOWN_MS}=await import('../lolnba-race.mjs');
  await import('../server.mjs');
  process.on('message',async cmd=>{
    if (cmd==='state') process.send(siteRace.view('test').active);
    if (cmd!=='settle') return;
    // The round starts once the server has confirmed that saving works.
    const due=Date.now()+COUNTDOWN_MS+100;
    for (let i=0;i<200 && !siteRace.heat;i++) { siteRace.advance(due); await wait(5); }
    assert.equal(siteRace.heat.racers.length,2);
    for (const p of siteRace.heat.racers) {
      p.collected.add(0);
      p.sim.finished=true;
      p.sim.finishTime=p.seat;
    }
  });
} else if (!worker) {
  test('race tokens survive an immediate process stop after the result, restart and shared ledger writes',
    {timeout:55000},async t=>{
      const dir=await mkdtemp(join(tmpdir(),'private-race-test-'));
      const reserve=net.createServer();
      reserve.listen(0,'127.0.0.1');
      await once(reserve,'listening');
      const port=reserve.address().port,origin='http://127.0.0.1:'+port;
      await new Promise(r=>reserve.close(r));
      const emails=['first@race.example.com','second@race.example.com'];
      const random=()=>randomBytes(32).toString('base64url');
      const env={PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:origin,SESSION_SECRET:random(),
        NODE_ENV:'test', BLA_DATA_DIR:dir,TEST_RACE_RESTART_CHILD:'yes',
        DATA_SEED:gzipSync(JSON.stringify({kv:{},career:{bets:[]}})).toString('base64'),
        WHOP_TEST_PAID_EMAILS:emails.join(',')};
      const sockets=[],cookies=[];
      let child;
      t.after(async()=>{
        for(const ws of sockets) ws.terminate();
        if(child && child.exitCode===null && child.signalCode===null) {
          child.kill(); await once(child,'exit');
        }
        await rm(dir,{recursive:true,force:true});
      });
      async function until(check) {
        for(let i=0;i<500;i++) { if(check())return; await wait(20); }
        assert.fail('Timed out waiting for the isolated members server');
      }
      async function boot(){
        child=fork(new URL(import.meta.url),[],{env,silent:true,execArgv:[]});
        let ready=false;
        child.stdout.on('data',b=>{if(String(b).includes('members server up'))ready=true;});
        child.stderr.resume();
        await until(()=>ready);
        child.send('state');
        assert.equal((await once(child,'message'))[0],0);
      }
      async function tokens(cookie,post=false) {
        const res=await fetch(origin+'/api/ladder/tokens',{headers:{cookie,origin,'Content-Type':'application/json'},
          ...(post?{method:'POST',body:'{"events":[]}'}:{})});
        assert.equal(res.status,200);
        return (await res.json()).me.tokens;
      }
      await boot();
      for (const email of emails) {
        const res=await fetch(origin+'/api/auth/signup',{method:'POST',headers:{origin,'Content-Type':'application/json'},
          body:JSON.stringify({email,displayName:'Test racer '+cookies.length,password:random()})});
        assert.equal(res.status,201);
        const cookie=res.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
        cookies.push(cookie);
        assert.equal(await tokens(cookie),0);
      }
      await wait(500);
      for (const [i,signal] of ['SIGKILL','SIGTERM'].entries()) {
        sockets.length=0;
        let results=0;
        for (const cookie of cookies) {
          const ws=new WebSocket(origin.replace('http','ws')+'/api/lolnba/socket',{headers:{origin,cookie}});
          sockets.push(ws);
          ws.on('message',raw=>{
            const m=JSON.parse(raw);
            if(m.t==='lobby' && m.state==='queued') ws.queued=true;
            if(m.t==='result') { assert.equal(m.tokens,1); if(++results===2) child.kill(signal); }
          });
          await once(ws,'open');
          ws.send(JSON.stringify({t:'join',avatar:'bloop'}));
        }
        await until(()=>sockets.every(s=>s.queued));
        const exit=once(child,'exit');
        child.send('settle');
        await exit;
        assert.equal(results,2);
        const saved=JSON.parse(await readFile(join(dir,'bla-members-kv.json'),'utf8'));
        const rows=Object.entries(saved.kv).filter(([key])=>key.startsWith('ladder/tokens/')).map(([,row])=>row);
        assert.deepEqual(rows.map(row=>row.tokens),[i+1,i+1],signal);
        assert.ok(rows.every(row=>new Set(row.raceAwards).size===i+1));
        await boot();
        for (const cookie of cookies) assert.equal(await tokens(cookie,true),i+1);
      }
    });
}
