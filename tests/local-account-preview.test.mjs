import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,symlinkSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {previewEnabled} from '../local-account-preview.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
test('preview rejects production settings and is off by default',()=>{
  assert.equal(previewEnabled({SITE_ORIGIN:'http://localhost:1234'}),false);
  for(const origin of ['https://court-kingz.com','https://www.court-kingz.com','https://bla-members-backup.onrender.com','http://invalid.example']){
    assert.equal(previewEnabled({CK_LOCAL_ACCOUNTS:'staging',SITE_ORIGIN:origin}),false);
  }
});
test('sign-up, sign-in, verified lifetime grant, wallet limits and revocation on a disposable database',async(t)=>{
  // No inherited external credentials; all storage, email and entities are isolated.
  const {DatabaseSync}=await import('node:sqlite');
  const dir=mkdtempSync(join(tmpdir(),'ck-local-preview-'));
  for(const f of ['server.mjs','lolnba-route.mjs','site','local-account-preview.mjs','local-account-preview.html']) {
    if(f==='server.mjs')writeFileSync(join(dir,f),readFileSync(join(root,f)));else symlinkSync(join(root,f),join(dir,f));
  }
  const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));
  const base='http://127.0.0.1:'+port,file=join(dir,'private.db'), secret=randomBytes(40).toString('hex');
  const child=spawn(process.execPath,['server.mjs'],{cwd:dir,env:{PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:base,SESSION_SECRET:secret,DATA_SEED:gzipSync(JSON.stringify({career:{startDate:'2026-12-01',startBankroll:100,bets:[]},kv:{}})).toString('base64'),CK_LOCAL_ACCOUNTS:'staging',CK_LOCAL_SQLITE_TEST:file,NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
  t.after(async()=>{if(child.exitCode===null){const end=once(child,'exit');child.kill();await end;}});
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/local-account')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready,'staging server started');
  const api=(route,data,cookie='')=>fetch(base+'/api/'+route,{method:data===undefined?'GET':'POST',headers:{origin:base,'content-type':'application/json',cookie},body:data===undefined?undefined:JSON.stringify(data)});
  const fp={username:'SkyPilot',displayName:'Sky Pilot',password:randomBytes(18).toString('hex')};
  const ins=await api('local-account/signup',{...fp,role:'admin',lifetime:true});
  assert.equal(ins.status,201);const free=ins.headers.get('set-cookie').split(';')[0],who=await ins.json();
  assert.equal(who.member,false);assert.equal(who.name,'Sky Pilot');assert.equal((await api('local-account/session',undefined,free)).status,200);
  assert.equal((await api('account/my-coins',undefined,free)).status,401);assert.equal((await api('account/coin-add',{coins:100},free)).status,401);
  assert.equal((await api('local-account/login',{...fp,password:'incorrect-password'})).status,401);
  const freeLogin=await api('local-account/login',fp);assert.equal(freeLogin.status,200);assert.equal((await freeLogin.json()).member,false);
  assert.equal((await fetch(base+'/dashboard',{headers:{cookie:free},redirect:'manual'})).status,302);
  const db=new DatabaseSync(file);t.after(()=>db.close());
  const grant=db.prepare('UPDATE ck_local_preview_accounts SET lifetime=?,verified_email=? WHERE id=?');
  grant.run(1,'verified-local@example.invalid',who.id); // Simulate owner-only offline grant, not an app request.
  const logged=await api('local-account/login',fp);assert.equal(logged.status,200);
  assert.equal((await logged.json()).member,true);const member=logged.headers.get('set-cookie').split(';')[0];
  const sess=await api('session',undefined,member);assert.deepEqual((await sess.json()).roles,['member']);
  assert.equal((await fetch(base+'/dashboard',{headers:{cookie:member},redirect:'manual'})).status,200);
  assert.equal((await api('local-account/signup',fp,member)).status,409,'existing member session untouched');
  const first=await api('account/my-coins',undefined,member);assert.equal((await first.json()).chosen,false);
  assert.equal((await api('account/welcome-setup',{coins:500,pct:2,username:'SkyPilot'},member)).status,200);
  assert.equal((await api('account/coin-add',{coins:100},member)).status,200);
  const coin=await api('account/my-coins',undefined,member);const wallet=await coin.json();assert.equal(wallet.balance,600);assert.equal(wallet.maxCoins,10000);
  assert.equal((await api('account/coin-add',{coins:9500},member)).status,409);
  // Never elevate an already issued free session on grant. Revoking expires the member session.
  assert.equal((await api('account/my-coins',undefined,free)).status,401);
  grant.run(0,null,who.id);assert.equal((await api('account/my-coins',undefined,member)).status,401);
  assert.equal((await api('local-account/logout',{},free)).status,200);
  assert.equal((await api('local-account/session',undefined,free)).status,401);
});
