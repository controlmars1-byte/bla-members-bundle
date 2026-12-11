import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pbkdf2Sync,randomBytes} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {chromium,devices} from 'playwright';
import {tomorrowMelbourne,tomorrowPropsKey,normalizeTomorrowRows} from '../tv-tomorrows-props.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), disk=await mkdtemp(join(tmpdir(),'ck-tv-private-storage-'));
const password='local-tracker-test-only';
const hash=()=>{const salt=randomBytes(16);return ['pbkdf2-sha256',100000,salt.toString('base64url'),pbkdf2Sync(password,salt,100000,32,'sha256').toString('base64url')].join('$')};
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
const origin='http://127.0.0.1:'+port;
const game='901234567', player='7766554';
const now=new Date(), slateDay=tomorrowMelbourne(now), gameTip=new Date(slateDay+'T03:00:00Z').toISOString();
const rows=normalizeTomorrowRows([{gameId:game,playerId:player,market:'FG2A',side:'over',line:3.5,odds:1.94,
 book:'pointsbet',observed:now.toISOString(),tip:gameTip,playerLabel:'Example Player',gameLabel:'AAA at BBB'}],{date:slateDay,now});
const env={...process.env,PORT:String(port),SITE_ORIGIN:origin,SESSION_SECRET:randomBytes(36).toString('base64url'),
 BLA_DATA_DIR:disk,DATA_SEED:gzipSync(Buffer.from(JSON.stringify({career:{startDate:'2026-12-01',startBankroll:100,bets:[]},kv:{[tomorrowPropsKey(slateDay)]:{rows}}}))).toString('base64'),
 TEST_MEMBER_USER:'tracker-a@example.com',TEST_MEMBER_PASSWORD_HASH:hash(),
 TEST_MEMBER_USER_2:'tracker-b@example.com',TEST_MEMBER_PASSWORD_HASH_2:hash(),
 BALLDONTLIE_API_KEY:'',HATERPICKS_API_KEY:''};
const start=()=>new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env,stdio:['ignore','pipe','pipe']});
 const timer=setTimeout(()=>{child.kill();reject(Error('test server did not start'))},15000);
 child.once('exit',n=>{clearTimeout(timer);reject(Error('test server exited '+n))});
 child.stdout.on('data',d=>{if(String(d).includes('members server up')){clearTimeout(timer);resolve(child)}});
});
const stop=child=>new Promise(resolve=>{if(!child||child.exitCode!=null)return resolve();child.once('exit',resolve);child.kill()});
const tracker='/api/tv/personal-tracker', form='/live?my-tracker=1#/live', tv='/live?tv=1&layout=5&style=f#/live?tv=1';
const keys=['minutes','points','rebounds','assists','steals','blocks','fieldGoalsMade-fieldGoalsAttempted','threePointFieldGoalsMade-threePointFieldGoalsAttempted'];
let attempts=7,state='in',child,browser;
const feed=async context=>context.route('https://site.api.espn.com/**',async route=>{
 const url=new URL(route.request().url());
 if(url.pathname.endsWith('/scoreboard')){
  const status={type:{state,completed:state==='post',name:state==='post'?'STATUS_FINAL':state==='pre'?'STATUS_SCHEDULED':'STATUS_IN_PROGRESS'},period:state==='post'?4:2,displayClock:'05:22'};
  const event={id:game,date:gameTip,status,competitions:[{competitors:[
   {homeAway:'away',team:{id:'1',abbreviation:'AAA'},score:'30'},
   {homeAway:'home',team:{id:'2',abbreviation:'BBB'},score:'35'}]}]};
  return route.fulfill({json:{events:[event]}});
 }
 if(url.pathname.endsWith('/summary')&&url.searchParams.get('event')===game)
  return route.fulfill({json:{header:{competitions:[{id:game,competitors:[]}]},boxscore:{players:[{team:{abbreviation:'AAA'},statistics:[{keys,athletes:[
   {athlete:{id:player,displayName:'Example Player'},stats:['12','10','10','3','0','0',`4-${attempts}`,'1-2']}]}]}]}}});
 return route.fulfill({json:{events:[]}});
});
try {
 child=await start();
 browser=await chromium.launch(process.env.CK_TRACKER_CHROMIUM?{executablePath:process.env.CK_TRACKER_CHROMIUM}:{});
 const members=await Promise.all([browser.newContext({viewport:{width:1440,height:900}}),browser.newContext(devices['Pixel 7'])]);
 const anon=await browser.newContext();
 assert.equal((await anon.request.get(origin+tracker)).status(),401);
 const anonPage=await anon.newPage();
 await anonPage.goto(origin+form);
 assert.equal(await anonPage.getByTestId('my-tv-tracker').count(),0);
 for(const [i,ctx] of members.entries()){
  await feed(ctx);
  const response=await ctx.request.post(origin+'/api/auth/test-login',{headers:{origin},data:{username:'tracker-'+(i?'b':'a')+'@example.com',password}});
  assert.equal(response.status(),200);
 }
 const [a,b]=members, before=await (await a.request.get(origin+'/api/home')).json();
 const pa=await a.newPage(),pb=await b.newPage(), faults=[];
 pa.on('pageerror',error=>faults.push(error.message));
 pb.on('pageerror',error=>faults.push(error.message));
 await pa.goto(origin+form);
 await pb.goto(origin+form);
 await pa.getByRole('heading',{name:'My Tracker'}).waitFor();
 await pb.getByRole('heading',{name:'My Tracker'}).waitFor();
 const add=pa.getByRole('button',{name:'Add to TV Mode'});
 assert.equal(await add.isDisabled(),true);
 assert.equal((await a.request.post(origin+tracker,{headers:{origin},data:{gameId:game,playerId:player,market:'FG2A',side:'over'}})).status(),400);
 await pa.getByLabel('Game',{exact:true}).selectOption(game);
 await pa.getByLabel('Player',{exact:true}).selectOption(player);
 await pa.getByLabel('Stat',{exact:true}).selectOption('FG2A');
 await pa.getByLabel('Target type').selectOption('over');
 assert.equal(await add.isDisabled(),true);
 await pa.getByLabel('Stat line').selectOption('3.5');
 assert.equal(await add.isEnabled(),true);
 await pa.getByText('Listed at 1.94 · PointsBet',{exact:true}).waitFor();
 assert.equal((await a.request.post(origin+tracker,{headers:{origin},data:{catalogId:rows[0].id,gameId:game,playerId:player,market:'FG2A',side:'over',line:4.5}})).status(),400);
 assert.equal((await a.request.put(origin+'/api/tv/tomorrows-props',{headers:{origin},data:{date:slateDay,rows}})).status(),403);
 await add.click();
 await pa.getByRole('status').getByText('Added to your private TV Mode tracker.').waitFor();
 await pa.getByText('5 so far',{exact:true}).waitFor();
 const saved=(await (await a.request.get(origin+tracker)).json()).entries;
 assert.equal(saved.length,1);
 assert.equal(saved[0].odds,undefined);
 assert.equal(saved[0].book,undefined);
 assert.equal((await a.request.get(origin+tracker)).headers()['cache-control'],'no-store');
 assert.equal((await (await b.request.get(origin+tracker)).json()).entries.length,0);
 assert.equal((await b.request.delete(origin+tracker,{headers:{origin},data:{id:saved[0].id}})).status(),404);
 assert.equal(await pb.getByRole('region',{name:'Saved entries'}).getByText('Example Player',{exact:true}).count(),0);
 await pb.getByText('Browse 1 available lines',{exact:true}).click();
 await pb.getByRole('button',{name:'Use this line'}).click();
 assert.equal(await pb.getByRole('button',{name:'Add to TV Mode'}).isEnabled(),true);
 assert.equal(await pb.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await pa.goto(origin+tv);
 const strip=pa.getByRole('region',{name:'My Tracker'});
 await strip.getByText('My Tracker (1)',{exact:true}).click();
 await strip.getByText('5 so far',{exact:true}).waitFor();
 await strip.getByText('AAA 30 · BBB 35',{exact:true}).waitFor();
 attempts=9;
 await strip.getByText('7 so far',{exact:true}).waitFor();
 state='post';
 await strip.getByText('Final stat: 7',{exact:true}).waitFor();
 await pa.reload();
 await strip.getByText('My Tracker (1)',{exact:true}).click();
 await strip.getByText('Final: target reached',{exact:true}).waitFor();
 await new Promise(r=>setTimeout(r,1500));
 await stop(child);child=await start();
 await pa.reload();
 await strip.getByText('My Tracker (1)',{exact:true}).waitFor();
 const after=await (await a.request.get(origin+'/api/home')).json();
 assert.deepEqual(after.entries,before.entries);
 assert.deepEqual(after.career,before.career);
 assert.deepEqual(faults,[]);
 await pa.goto(origin+form);
 await pa.getByRole('button',{name:'Remove',exact:true}).click();
 await pa.getByText('No personal entries yet.',{exact:true}).waitFor();
 console.log('My Tracker: member form and TV page, live-to-final stats, required fields, mobile form, durable reload/restart, two-account isolation, no bankroll changes');
} finally {
 await browser?.close();
 await stop(child);
 await rm(disk,{force:true,recursive:true});
}
