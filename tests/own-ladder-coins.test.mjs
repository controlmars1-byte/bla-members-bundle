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

const follow=(w,c,b)=>w.api('ladder/follow',c,b);
const res=(at,status,odds)=>({postedAt:at,tipUTC:at,status,odds,level:1,day:'x'});
const before=(clock,h)=>new Date(+clock-h*3600000).toISOString();
const entry=(clock,o={})=>({following:true,target:A,targetName:'Author',stakePct:1,startCoins:50,coins:50,entryPaid:true,autoPrepare:true,joinedAtLevel:2,joinedAt:before(clock,100),...o});

test('several ladders at once: each takes its own entry, shows on its own, and the limit is seven',async t=>{
  const w=await boot(t,world((clock,tip)=>({['ladder/member-game/'+A]:pending({level:3,stake:200,wins:2},clock,tip)})));
  assert.equal((await follow(w,w.b,{target:'tiffany_ai',coins:50})).status,200);
  const poor=await follow(w,w.b,{target:A,coins:50});assert.equal(poor.status,409,'no Coins, no second ladder');assert.match((await poor.json()).error,/Coins/);
  assert.equal((await follow(w,w.a,{target:'tiffany_ai',coins:50})).status,200);
  assert.deepEqual([(await coins(w,w.a)).balance,(await coins(w,w.a)).inPlay],[450,150],'the own ladder and the joined one both count');
  const twice=await Promise.all([follow(w,w.a,{target:B,coins:50}),follow(w,w.a,{target:B,coins:50})]);
  assert.deepEqual(twice.map(r=>r.status),[200,200]);assert.equal((await coins(w,w.a)).balance,400,'two taps take one entry');
  const v=await (await follow(w,w.a)).json();assert.deepEqual(v.ladders.map(l=>l.target),['tiffany_ai',B]);assert.equal(v.maxLadders,7);
  assert.equal((await follow(w,w.a,{action:'unfollow',target:B})).status,200);assert.equal((await coins(w,w.a)).balance,450,'left before any result, entry back');
  assert.deepEqual((await (await follow(w,w.a)).json()).ladders.map(l=>l.target),['tiffany_ai']);
});

test('a joined ladder pays on settled results after joining, and a miss closes it',async t=>{
  const w=await boot(t,world((clock)=>({['ladder/follow/'+B]:entry(clock),['ladder/member-game/'+A]:{level:6,startCoins:100,stake:500,finished:false,paid:true,wins:4,entryId:'x',lastPickDay:null,pick:null},
    ['ladder/game-results/'+A]:[res(before(clock,120),'HIT',9),...[1.5,1.2,2,1.5].map((o,i)=>res(before(clock,90-i*10),'HIT',o)),res(before(clock,20),'VOID',null)]})));
  let v=await (await follow(w,w.b)).json();
  assert.deepEqual([v.ladders[0].wins,v.ladders[0].myLevel,v.ladders[0].coins,v.ladders[0].canCashOut],[4,6,270,true],'odds from before joining never count');
  const out=await Promise.all([follow(w,w.b,{action:'cashout',target:A}),follow(w,w.b,{action:'cashout',target:A})]);
  assert.deepEqual(out.map(r=>r.status).sort(),[200,409]);
  const m=await coins(w,w.b);assert.deepEqual([m.balance,m.inPlay],[330,0]);

  const x=await boot(t,world((clock)=>({['ladder/follow/'+B]:entry(clock),['ladder/follow-more/'+B]:[entry(clock,{target:'tiffany_ai',joinedAt:before(clock,1),fromDay:7,joinedAtLevel:7})],['ladder/game-results/'+A]:[res(before(clock,90),'HIT',2),res(before(clock,80),'MISS',null)]})));
  v=await (await follow(x,x.b)).json();assert.deepEqual(v.ladders.map(l=>l.target),['tiffany_ai'],'the lost ladder is gone, the other is untouched');
  const c=await coins(x,x.b);assert.deepEqual([c.balance,c.inPlay,c.recent.filter(r=>r.type==='loss').length],[60,50,1]);
});

test('swap keeps the level, hits and coins, and only the new picks count from then on',async t=>{
  const w=await boot(t,world((clock)=>({['ladder/follow/'+B]:entry(clock),['ladder/member-game/'+A]:{level:3,startCoins:100,stake:200,finished:false,paid:true,wins:2,entryId:'2026-12-01T00:00:00.000Z',lastPickDay:null,pick:null},
    ['ladder/game-results/'+A]:[res(before(clock,90),'HIT',2),res(before(clock,80),'HIT',1.5)]})));
  const swap=(c,from,to)=>follow(w,c,{action:'swap',from,to});
  assert.equal((await swap(w.b,A,A)).status,400);assert.equal((await swap(w.b,'tiffany_ai',A)).status,409,'not in that ladder');assert.equal((await swap(w.b,A,'nobody')).status,404);
  const s=await swap(w.b,A,'tiffany_ai');assert.equal(s.status,200,JSON.stringify(await s.clone().json()));
  assert.deepEqual((await s.json()).coins,150);
  let v=(await (await follow(w,w.b)).json()).ladders;assert.deepEqual(v.map(l=>[l.target,l.wins,l.myLevel,l.coins]),[['tiffany_ai',2,4,150]]);
  assert.equal((await swap(w.b,'tiffany_ai','own')).status,200);
  const run=(await (await w.api('ladder/personal?mode=member-game',w.b)).json()).run;assert.deepEqual([run.level,run.wins,run.stake,run.startCoins,run.paid,run.pick],[4,2,150,50,true,null]);
  assert.deepEqual((await (await follow(w,w.b)).json()).ladders,[]);
  assert.equal((await swap(w.b,'own',A)).status,200);
  v=(await (await follow(w,w.b)).json()).ladders;assert.deepEqual(v.map(l=>[l.target,l.wins,l.myLevel,l.coins]),[[A,2,4,150]],'old results are not counted twice');
  assert.equal((await coins(w,w.b)).balance,60,'swapping costs nothing');
});

test('no swap, cash out or refund once the game has started',async t=>{
  const w=await boot(t,world((clock)=>({['ladder/follow/'+B]:entry(clock,{base:{coins:300,wins:4},since:before(clock,5)}),['ladder/member-game/'+A]:pending({level:6,stake:500,wins:4},clock,before(clock,1))})));
  for(const b of [{action:'swap',from:A,to:'tiffany_ai'},{action:'cashout',target:A},{action:'unfollow',target:A}]){const r=await follow(w,w.b,b);assert.equal(r.status,409);assert.match((await r.json()).error,/game has started/);}
  assert.equal((await (await follow(w,w.b)).json()).ladders[0].canSwap,false);
});
