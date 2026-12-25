// A member's own ladder on the Coins ledger: entry, miss, cash out, Level 10 and retries, through the real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { mkdtemp,rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pbkdf2Sync,randomBytes } from 'node:crypto';

const box={gameId:'0022601234'};
const A='ck:user_BLATESTER1', B='ck:user_BLAMEMBER2';
async function boot(t,make) {
  const root=fileURLToPath(new URL('../',import.meta.url)); const temp=await mkdtemp(join(tmpdir(),'ck-game-'));
  t.after(()=>rm(temp,{recursive:true,force:true}));
  const today=new Date();today.setUTCHours(0,0,0,0);today.setUTCDate(today.getUTCDate()+1);
  const eventTip=today.toISOString(), clock=new Date(+today-3600000);
  let status=1, points=20;
  const mock=createServer((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(req.url==='/schedule'?{scoreboard:{games:[{gameId:'0022601234',gameTimeUTC:eventTip,gameStatus:status,homeTeam:{teamTricode:'LAL'},awayTeam:{teamTricode:'BOS'}}]}}:{game:{...box,gameStatus:status,homeTeam:{players:[{name:'Test Star',played:'1',statistics:{points}}]}}}));});
  mock.listen(0,'127.0.0.1');await once(mock,'listening');t.after(()=>{mock.closeAllConnections();mock.close();});
  const feed='http://127.0.0.1:'+mock.address().port;const reserve=createServer();reserve.listen(0,'127.0.0.1');await once(reserve,'listening');const port=reserve.address().port;await new Promise(r=>reserve.close(r));
  const origin='http://localhost:'+port,seed={career:{startDate:'2026-01-01',startBankroll:100,bets:[]},kv:make(clock,eventTip)};
  const salt=randomBytes(16), hash='pbkdf2-sha256$100000$'+salt.toString('base64url')+'$'+pbkdf2Sync('synthetic-test-only',salt,100000,32,'sha256').toString('base64url');
  const secret=randomBytes(40).toString('hex');
  const launch=(clock)=>spawn(process.execPath,['server.mjs'],{cwd:root,env:{PATH:process.env.PATH,HOME:temp,NODE_ENV:'test',BLA_DATA_DIR:temp,DATA_SEED:gzipSync(JSON.stringify(seed)).toString('base64'),WHOP_TEST_PAID_EMAILS:'*@example.com',SESSION_SECRET:secret,TEST_MEMBER_USER:'Author@example.com',TEST_MEMBER_PASSWORD_HASH:hash,TEST_MEMBER_USER_2:'Reader@example.com',TEST_MEMBER_PASSWORD_HASH_2:hash,BLA_TEST_NOW:clock.toISOString(),BLA_BLT_NO_CACHE:'1',BLA_NBA_SCOREBOARD_URL:feed+'/schedule',BLA_NBA_BOX_URL:feed+'/box/{id}',BLA_LADDER_NO_TIMER:'1',PORT:String(port),SITE_ORIGIN:origin},stdio:['ignore','pipe','pipe']});
  let child=launch(clock);
  t.after(async()=>{if(child.exitCode===null && child.signalCode===null){const stopped=once(child,'exit');child.kill();await stopped;}});
  let log='';child.stderr.on('data',b=>log+=b);child.stdout.on('data',b=>log+=b);
  for(let i=0;i<120&&!log.includes('members server up');i++)await new Promise(r=>setTimeout(r,50));
  assert.match(log,/members server up/);
  const api=(path,cookie,b)=>fetch(origin+'/api/'+path,{method:b?'POST':'GET',headers:{origin,cookie:cookie||'','content-type':'application/json'},...(b?{body:JSON.stringify(b)}:{})});
  async function sign(name){const r=await api('auth/signup','',{email:name+'@example.com',displayName:name,password:'synthetic-test-only'});assert.equal(r.status,201);return r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');}
  const login=async name=>{const r=await api('auth/test-login','',{username:name+'@example.com',password:'synthetic-test-only'});assert.equal(r.status,200);return r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');};
  const a=await login('Author'),b=await login('Reader');
  return { a,b,origin,api,set:(s,p)=>{status=s;points=p;}, relaunch:async()=>{const closed=once(child,'exit');child.kill('SIGTERM');await closed;child=launch(new Date(+today+4*3600000));let l='';child.stdout.on('data',x=>l+=x);child.stderr.on('data',x=>l+=x);for(let i=0;i<120&&!l.includes('members server up');i++)await new Promise(r=>setTimeout(r,50));assert.match(l,/members server up/);return [await login('Author'),await login('Reader')];} };
}
const acct=(uid,balanceC,at)=>({uid,createdAt:at,balanceC,frozen:false,months:[],promoC:0,adjustC:0,startC:balanceC,linked:true});
const world=(extra)=>(clock,eventTip)=>({'members/index':[A,B],['profile/'+A]:{displayName:'Author'},['profile/'+B]:{displayName:'Reader'},'blt/config':{enabled:true,playRules:true,startBalanceC:50000},'blt/members':[A,B],
  ['blt/acct/'+A]:acct(A,50000,clock.toISOString()),['blt/acct/'+B]:acct(B,6000,clock.toISOString()),
  'research/latest':{props:[{id:'one',player:'Test Star',market:'points',game:'BOS @ LAL',tipUTC:eventTip,line:12.5,odds:1.6}]},...extra(clock,eventTip)});
const pending=(o,clock,eventTip)=>({startCoins:100,finished:false,paid:true,entryId:'2026-12-01T00:00:00.000Z',lastPickDay:'2026-12-20',...o,pick:{day:'2026-12-20',level:o.level,status:'PENDING',postedAt:clock.toISOString(),stake:o.stake,shared:true,odds:1.6,legs:[{id:'one',gameId:'0022601234',tipUTC:eventTip,player:'Test Star',market:'PTS',side:'over',lineNum:12.5,odds:1.6}]}});
const own=(w,c,x)=>w.api('ladder/personal',c,{mode:'member-game',...x});
const coins=async(w,c)=>(await w.api('account/my-coins',c)).json();

test('entering takes the Coins once, a miss ends the run, and the next entry is paid again',async t=>{
  const w=await boot(t,world(()=>({})));
  assert.equal((await coins(w,w.a)).balance,500);
  const start=await own(w,w.a,{action:'start',startCoins:100});assert.equal(start.status,200,JSON.stringify(await start.clone().json()));
  let m=await coins(w,w.a);assert.deepEqual([m.balance,m.inPlay,m.recent[0].type,m.recent[0].amount],[400,100,'stake',-100]);
  assert.equal((await own(w,w.a,{action:'start',startCoins:100})).status,409);assert.equal((await coins(w,w.a)).balance,400,'a second tap takes nothing');
  const poor=await own(w,w.b,{action:'start',startCoins:100});assert.equal(poor.status,409);assert.match((await poor.json()).error,/You need 100 Coins/);assert.equal((await coins(w,w.b)).balance,60);
  assert.equal((await (await w.api('ladder/personal?mode=member-game',w.b)).json()).run,null,'no ladder opens without its entry');
  assert.equal((await own(w,w.a,{action:'cashout'})).status,409,'nothing to cash out yet');
  const pick=await own(w,w.a,{action:'picks',ids:['one']});assert.equal(pick.status,200,JSON.stringify(await pick.clone().json()));
  assert.equal((await coins(w,w.a)).balance,400,'a pick on a paid ladder costs nothing more');
  w.set(3,5);const [a]=await w.relaunch();
  const run=(await (await w.api('ladder/personal?mode=member-game',a)).json()).run;
  assert.deepEqual([run.finished,run.lost,run.pick.status],[true,true,'MISS']);
  m=await coins(w,a);assert.deepEqual([m.balance,m.inPlay,m.progress.pnl],[400,0,-100]);
  await w.api('ladder/personal?mode=member-game',a);assert.equal((await coins(w,a)).recent.filter(x=>x.type==='loss').length,1,'settled once');
  assert.equal((await own(w,a,{action:'reset',startCoins:50})).status,200);assert.equal((await coins(w,a)).balance,350);
});

test('after four hits the whole run can be cashed out once; an old free ladder pays its entry with its first pick',async t=>{
  const w=await boot(t,world((clock,tip)=>({['ladder/member-game/'+A]:pending({level:4,stake:300,wins:3},clock,tip),['ladder/member-game/'+B]:{level:1,startCoins:50,stake:50,finished:false,lastPickDay:null,pick:null}})));
  assert.equal((await own(w,w.a,{action:'cashout'})).status,409);
  assert.equal((await own(w,w.b,{action:'picks',ids:['one']})).status,200);
  assert.deepEqual([(await coins(w,w.b)).balance,(await coins(w,w.b)).inPlay],[10,50]);
  w.set(3,20);const [a]=await w.relaunch();
  const run=(await (await w.api('ladder/personal?mode=member-game',a)).json()).run;
  assert.deepEqual([run.level,run.wins,run.stake,run.canCashOut],[5,4,480,true]);
  assert.equal((await coins(w,a)).balance,500,'winnings ride until cash out');
  const both=await Promise.all([own(w,a,{action:'cashout'}),own(w,a,{action:'cashout'})]);
  assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);
  assert.equal((await coins(w,a)).balance,980);
});

test('a hit on Level 10 finishes the ladder and pays it into the balance',async t=>{
  const w=await boot(t,world((clock,tip)=>({['ladder/member-game/'+A]:pending({level:10,stake:1000,wins:9},clock,tip)})));
  w.set(3,20);const [a]=await w.relaunch();
  const run=(await (await w.api('ladder/personal?mode=member-game',a)).json()).run;
  assert.deepEqual([run.finished,run.lost===true,run.pick.status],[true,false,'HIT']);
  const mc=await coins(w,a);assert.equal(mc.balance,2100,JSON.stringify([mc,run]));
  await w.api('ladder/personal?mode=member-game',a);assert.equal((await coins(w,a)).balance,2100,'paid once');
});
