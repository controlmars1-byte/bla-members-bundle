import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, pbkdf2Sync } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import WebSocket from 'ws';

test('TV Mode views are numbered 1-6 and View 2 is the Ladder Split', async () => {
  const js = await readFile(new URL('../site/assets/index-e710ec1d32.js', import.meta.url), 'utf8');
  const client = await readFile(new URL('../site/tv-pairing/client.mjs', import.meta.url), 'utf8');
  const remote = await readFile(new URL('../site/tv-pairing/remote.mjs', import.meta.url), 'utf8');
  assert.match(js, /n:1,label:"Slip"\},\{n:2,label:"Ladder"\},\{n:3,label:"Grid"\},\{n:4,label:"Focus"\},\{n:5,label:"Split"\},\{n:6,label:"Multi"/);
  assert.match(js, /t===0\|\|t===1\|\|t===2\|\|t===3\|\|t===4\|\|t===5\|\|t===6/);
  assert.doesNotMatch(js, /t===2\?1/);
  assert.match(js, /ck-tv-ladder-split/);
  assert.match(js, /data-ck-ladder-panel/);
  assert.match(js, /function ckLadderSplit\(\)/);
  assert.match(js, /hideLower:!0/);
  assert.match(js, /blaTvBox,\{id:"ladder"/);
  assert.match(js, /l===2\?a\.jsx\(ckLadderSplit,\{\}\)/);
  assert.doesNotMatch(client, /Confirm phone/);
  assert.match(remote, /Views 1/);
  assert.match(remote, /Quick-slip/);
  assert.match(remote, /NBA League Pass/);
  assert.match(remote, /NBA on Prime Video/);
  assert.match(remote, /Kayo Sports/);
  assert.match(remote, /Prime Video/);
  assert.doesNotMatch(remote, /Tracking only/);
  assert.doesNotMatch(remote, /Controls the paired TV/);
  const css = await readFile(new URL('../site/tv-pairing/pair.css', import.meta.url), 'utf8');
  assert.match(css, /data-remote-style="c"/);
  assert.match(css, /data-remote-style="d"/);
  assert.match(css, /translateY\(3px\)/);
  const html = await readFile(new URL('../site/tv-pairing/connect.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /Share only the saved player picks/);
  assert.match(html, /ck-watch-box|connect\.mjs/);
});

test('auto-confirm pairing, phone remote, persistence, and phone-only disconnect', {timeout:22000}, async () => {
  const temp=await mkdtemp(join(tmpdir(),'ck-tv-pair-local-'));
  const local=createServer();local.listen(0,'127.0.0.1');await once(local,'listening');
  const {port}=local.address();await new Promise(done=>local.close(done));
  const origin='http://127.0.0.1:'+port, base='/api/tv-pairing/';
  const user='pair-preview-a@example.test', user2='pair-preview-b@example.test', pw='synthetic-qr-fixture-only';
  const salt=randomBytes(16);
  const hash=['pbkdf2-sha256',100000,salt.toString('base64url'),pbkdf2Sync(pw,salt,100000,32,'sha256').toString('base64url')].join('$');
  const data=gzipSync(Buffer.from(JSON.stringify({kv:{},career:{startDate:'2026-12-01',startBankroll:100,bets:[]}}))).toString('base64');
  const child=spawn(process.execPath,['server.mjs'],{env:{
    PATH:process.env.PATH,NODE_ENV:'test',BLA_LADDER_NO_TIMER:'1',BLA_BLT_NO_TIMER:'1',
    CK_TV_PAIRING:'1',SITE_ORIGIN:origin,SESSION_SECRET:randomBytes(36).toString('base64url'),
    PORT:String(port),DATA_SEED:data,BLA_DATA_DIR:temp,TEST_MEMBER_USER:user,
    TEST_MEMBER_PASSWORD_HASH:hash,TEST_MEMBER_USER_2:user2,TEST_MEMBER_PASSWORD_HASH_2:hash,
  },stdio:['ignore','pipe','pipe']});
  const stopped=once(child,'exit'), peers=[];
  const post=(route,b={},cookie='',src=origin)=>fetch(origin+route,{method:'POST',headers:{origin:src,cookie,'content-type':'application/json'},body:JSON.stringify(b)});
  const x=(route,b,c,src)=>post(base+route,b,c,src);
  function cookie(r,name){return r.headers.getSetCookie().find(line=>!name||line.startsWith(name+'='))?.split(';')[0];}
  async function login(username){
    const resp=await post('/api/auth/test-login',{username,password:pw});assert.equal(resp.status,200);return cookie(resp);
  }
  async function tvSession(cookieString) {
    const res=await x('start',{},cookieString);
    assert.equal(res.status,201);assert.equal(res.headers.get('cache-control'),'private, no-store');
    assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
    const data=await res.json();assert.match(data.qr,/^data:image\/png;base64,/);
    assert.deepEqual(Object.keys(data).sort(),['code','connectUrl','expiresAt','qr']);
    return {data, tv:cookieString+'; '+cookie(res,'ck_tv_display')};
  }
  function receiver(auth){
    const ws=new WebSocket(origin.replace('http:','ws:')+base+'socket',{origin,headers:{cookie:auth}});
    const queue=[], pending=[];
    peers.push(ws);
    ws.on('error',()=>{});ws.on('message',data=>{const msg=JSON.parse(data);const take=pending.shift();if(take)take(msg);else queue.push(msg);});
    const next=()=>queue.length?Promise.resolve(queue.shift()):new Promise(resolve=>pending.push(resolve));
    return {ws,next};
  }
  try {
    for(let i=0;i<90;i++){
      try{if((await fetch(origin)).ok)break;}catch{}
      if(child.exitCode!=null)throw Error('Local app failed to start.');
      await new Promise(r=>setTimeout(r,80));
    }
    assert.equal((await fetch(origin+'/live?tv=1',{redirect:'manual'})).status,302);
    const a=await login(user),phone=await login(user),b=await login(user2);
    const tvPage=await fetch(origin+'/live?tv=1&layout=5&style=f',{headers:{cookie:a}});
    assert.equal(tvPage.status,200);assert.match(await tvPage.text(),/\/assets\/index-.*\.js/);
    const phonePage=await fetch(origin+'/tv-connect');assert.equal(phonePage.status,200);assert.match(await phonePage.text(),/Court Kingz TV Remote/);
    assert.equal((await x('start')).status,401);
    assert.equal((await x('start',{},a,'https://invalid.example')).status,403);
    const sample={id:'LOCAL_P123',player:'Example Hooper',game:'AAA vs BBB',market:'PTS',marketLabel:'Points',
      tvMarket:'PTS',side:'over',line:21.5,decimalOdds:1.89,bookmaker:'NEVER_SHARE_BOOK',stake:999};
    assert.equal((await post('/api/court-kings/list',{item:sample},phone)).status,201);
    const first=await tvSession(a),second=await tvSession(b);
    assert.notEqual(first.data.code,second.data.code);
    const tv=receiver(first.tv), other=receiver(second.tv);
    assert.equal((await tv.next()).open,false);assert.equal((await other.next()).open,false);
    assert.equal((await x('join',{code:first.data.code},b)).status,410);
    const joined=await (await x('join',{code:first.data.code},phone)).json();
    assert.match(joined.phone,/^[A-Za-z0-9_-]{43}$/);
    assert.equal(joined.stage,'paired');
    const pairedMsg=await tv.next();
    assert.equal(pairedMsg.paired,true);
    assert.equal(pairedMsg.pending,false);
    assert.equal((await x('join',{code:first.data.code},a)).status,410);
    const restored=await (await x('tv-state',{},first.tv)).json();
    assert.equal(restored.paired,true);
    const selection={phone:joined.phone,open:true,ids:[sample.id]};
    assert.equal((await x('send',selection,b)).status,410);
    assert.equal((await x('send',{...selection,ids:['invented-id']},phone)).status,409);
    assert.equal((await x('send',selection,phone)).status,200);
    const shown=await tv.next();
    assert.deepEqual(shown.picks,[{player:sample.player,market:'Points',line:21.5,side:'over'}]);
    assert.equal(shown.open,true);assert.equal(shown.revision,1);
    assert.deepEqual((await (await x('tv-state',{},second.tv)).json()).picks,[]);
    const same=await (await x('send',selection,phone)).json();assert.equal(same.revision,1);
    const remote=await (await x('remote',{phone:joined.phone,cmd:'view',value:2},phone)).json();
    assert.equal(remote.remote.view,2);
    const viewMsg=await tv.next();
    assert.equal(viewMsg.remote.view,2);
    assert.equal((await (await x('remote',{phone:joined.phone,cmd:'size',value:'l'},phone)).json()).remote.size,'l');
    await tv.next();
    assert.equal((await (await x('remote',{phone:joined.phone,cmd:'style',value:'d'},phone)).json()).remote.style,'d');
    await tv.next();
    const tvSync=await (await x('tv-sync',{style:'c',view:5,size:'m'},first.tv)).json();
    assert.equal(tvSync.remote.style,'c');
    assert.equal(tvSync.remote.view,5);
    assert.equal((await tv.next()).remote.style,'c');
    assert.equal((await (await x('phone-state',{phone:joined.phone},phone)).json()).remote.style,'c');
    assert.equal((await x('tv-sync',{style:'c'},b)).status,410);
    assert.equal((await (await x('remote',{phone:joined.phone,cmd:'stream',value:'kayo'},phone)).json()).remote.stream,'kayo');
    await tv.next();
    assert.equal((await (await x('remote',{phone:joined.phone,cmd:'sleep',value:15},phone)).json()).remote.sleep,15);
    await tv.next();
    assert.equal((await (await x('remote',{phone:joined.phone,cmd:'sound',value:true},phone)).json()).remote.sound,true);
    await tv.next();
    const slipped=await (await x('remote',{phone:joined.phone,cmd:'quickSlip',value:true},phone)).json();
    assert.equal(slipped.remote.quickSlip,1);
    await tv.next();
    assert.equal((await x('remote',{phone:joined.phone,cmd:'view',value:2},b)).status,410);
    const closed=once(tv.ws,'close');tv.ws.close();await closed;
    assert.equal((await x('send',{...selection,open:false,ids:[]},phone)).status,409);
    const resumed=receiver(first.tv);const resumedState=await resumed.next();
    assert.equal(resumedState.paired,true);assert.equal(resumedState.open,true);
    assert.deepEqual(resumedState.picks,shown.picks);
    assert.equal((await (await x('tv-state',{},first.tv)).json()).paired,true);
    assert.equal((await x('send',{...selection,open:false,ids:[]},phone)).status,200);
    assert.deepEqual((await resumed.next()).picks,[]);
    const end=once(resumed.ws,'close');
    assert.equal((await x('phone-end',{phone:joined.phone},phone)).status,200);
    assert.equal((await end)[0],4001);
    assert.equal((await x('phone-state',{phone:joined.phone},phone)).status,410);
    assert.equal((await x('tv-state',{},first.tv)).status,410);
  }finally{
    for(const ws of peers)ws.terminate();
    child.kill();await stopped;await rm(temp,{recursive:true,force:true});
  }
});
