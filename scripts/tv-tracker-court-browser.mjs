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

const root=fileURLToPath(new URL('../',import.meta.url)), disk=await mkdtemp(join(tmpdir(),'ck-tv-private-storage-'));
const password='local-tracker-test-only';
const hash=()=>{const salt=randomBytes(16);return ['pbkdf2-sha256',100000,salt.toString('base64url'),pbkdf2Sync(password,salt,100000,32,'sha256').toString('base64url')].join('$')};
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
const origin='http://127.0.0.1:'+port;
const env={...process.env,PORT:String(port),SITE_ORIGIN:origin,SESSION_SECRET:randomBytes(36).toString('base64url'),
 BLA_DATA_DIR:disk,DATA_SEED:gzipSync(Buffer.from(JSON.stringify({career:{startDate:'2026-12-01',startBankroll:100,bets:[]},kv:{}}))).toString('base64'),
 TEST_MEMBER_USER:'tracker-a@example.com',TEST_MEMBER_PASSWORD_HASH:hash(),
 TEST_MEMBER_USER_2:'tracker-b@example.com',TEST_MEMBER_PASSWORD_HASH_2:hash(),
 BALLDONTLIE_API_KEY:''};
const start=()=>new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env,stdio:['ignore','pipe','pipe']});
 const timer=setTimeout(()=>{child.kill();reject(Error('test server did not start'))},15000);
 child.once('exit',n=>{clearTimeout(timer);reject(Error('test server exited '+n))});
 child.stdout.on('data',d=>{if(String(d).includes('members server up')){clearTimeout(timer);resolve(child)}});
});
const stop=child=>new Promise(resolve=>{if(!child||child.exitCode!=null)return resolve();child.once('exit',resolve);child.kill()});
const tracker='/api/tv/personal-tracker', form='/live?my-tracker=1#/live', tv='/live?tv=1&layout=5&style=f#/live?tv=1';
const game='901234567', player='7766554';
const keys=['minutes','points','rebounds','assists','steals','blocks','fieldGoalsMade-fieldGoalsAttempted','threePointFieldGoalsMade-threePointFieldGoalsAttempted'];
let attempts=7,state='in',slateHasGame=true,child,browser;
const feed=async context=>context.route('https://site.api.espn.com/**',async route=>{
 const url=new URL(route.request().url());
 if(url.pathname.endsWith('/scoreboard')){
  const status={type:{state,completed:state==='post',name:state==='post'?'STATUS_FINAL':state==='pre'?'STATUS_SCHEDULED':'STATUS_IN_PROGRESS'},period:state==='post'?4:2,displayClock:'05:22'};
  const event={id:game,date:new Date().toISOString(),status,competitions:[{competitors:[
   {homeAway:'away',team:{id:'1',abbreviation:'AAA'},score:'30'},
   {homeAway:'home',team:{id:'2',abbreviation:'BBB'},score:'35'}]}]};
  return route.fulfill({json:{events:slateHasGame?[event]:[]}});
 }
 if(url.pathname.endsWith('/summary')&&url.searchParams.get('event')===game)
  return route.fulfill({json:{header:{competitions:[{id:game,competitors:[]}]},boxscore:{players:[{team:{abbreviation:'AAA'},statistics:[{keys,athletes:[
   {athlete:{id:player,displayName:'Example Player'},stats:['12','10','10','3','0','0',`4-${attempts}`,'1-2']}]}]}]}}});
 return route.fulfill({json:{events:[]}});
});
try {
 child=await start();
 browser=await chromium.launch(process.env.CK_TRACKER_CHROMIUM?{executablePath:process.env.CK_TRACKER_CHROMIUM}:{});
 const members=await Promise.all([browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'}),browser.newContext({...devices['Pixel 7'],serviceWorkers:'block'})]);
 const anon=await browser.newContext();
 assert.equal((await anon.request.get(origin+tracker)).status(),401);
 assert.equal((await anon.request.get(origin+tracker+'/progress')).status(),401);
 const anonPage=await anon.newPage();
 await anonPage.goto(origin+form);
 assert.equal(await anonPage.getByTestId('my-tv-tracker').count(),0);
 for(const [i,ctx] of members.entries()){
  await feed(ctx);
  // Browser projection fixture. The separately tested server resolver owns upstream/cache checks.
  await ctx.route(origin+tracker+'/progress',async route=>{
   const saved=(await (await ctx.request.get(origin+tracker)).json()).entries??[];
   const phase=state==='post'?'final':'live';
   return route.fulfill({json:{rows:saved.map(entry=>({id:entry.id,phase,
    state:phase==='final'?'met':'tracking',actual:attempts-2,source:'balldontlie',observedAt:new Date().toISOString()}))}});
  });
  const response=await ctx.request.post(origin+'/api/auth/test-login',{headers:{origin},data:{username:'tracker-'+(i?'b':'a')+'@example.com',password}});
  assert.equal(response.status(),200);
 }
 const [a,b]=members, before=await (await a.request.get(origin+'/api/home')).json();
 const pa=await a.newPage(),pb=await b.newPage(), faults=[];
 pa.on('pageerror',error=>faults.push(error.message));
 pb.on('pageerror',error=>faults.push(error.message));
 await pa.bringToFront();
 await pa.goto(origin+form);
 await pa.getByRole('heading',{name:'My Tracker'}).waitFor();
 const add=pa.getByRole('button',{name:'Add to TV Mode'});
 assert.equal(await add.isDisabled(),true);
 assert.equal((await a.request.post(origin+tracker,{headers:{origin},data:{gameId:game,playerId:player,market:'FG2A',side:'over'}})).status(),400);
 await pa.getByLabel('Game',{exact:true}).selectOption(game);
 await pa.getByLabel('Player',{exact:true}).selectOption(player);
 await pa.getByLabel('Stat',{exact:true}).selectOption('FG2A');
 await pa.getByLabel('Target type').selectOption('over');
 assert.equal(await add.isDisabled(),true);
 await pa.getByLabel('Stat line').fill('3.5');
 assert.equal(await add.isEnabled(),true);
 await add.click();
 await pa.getByRole('status').getByText('Added to your private TV Mode tracker.').waitFor();
 await pa.getByText('5 so far',{exact:true}).waitFor();
 const saved=(await (await a.request.get(origin+tracker)).json()).entries;
 assert.equal(saved.length,1);
 assert.equal((await a.request.get(origin+tracker)).headers()['cache-control'],'no-store');
 assert.equal((await (await b.request.get(origin+tracker)).json()).entries.length,0);
 const bobProgress=await b.request.get(origin+tracker+'/progress?memberId=tracker-a%40example.com');
 assert.equal(bobProgress.headers()['cache-control'],'private, no-store');
 assert.deepEqual(await bobProgress.json(),{rows:[]});
 assert.equal((await b.request.delete(origin+tracker,{headers:{origin},data:{id:saved[0].id}})).status(),404);
 await pb.goto(origin+form);
 await pb.getByRole('heading',{name:'My Tracker'}).waitFor();
 assert.equal(await pb.getByText('Example Player',{exact:true}).count(),0);
 assert.equal(await pb.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await pa.bringToFront();
 await pa.goto(origin+tv);
 const court=pa.getByRole('region',{name:'My Tracker court-side'});
 await pa.locator('.l5-right').getByRole('region',{name:'My Tracker court-side'}).waitFor({timeout:10000});
 await pa.getByRole('region',{name:'Private My Tracker props',exact:true}).locator('[data-tone="hit"] .ck-tv-count-circle').getByText('5',{exact:true}).waitFor();
 const tabList=pa.getByRole('tablist',{name:'Prop list',exact:true});
 assert.equal(await tabList.getByRole('tab').count(),3);
 await tabList.getByRole('tab',{name:'My Bets',exact:true}).click();
 await pa.getByText('Nothing selected from AI Watching or Today’s Picks on this device yet.',{exact:true}).waitFor();
 assert.equal(await pa.getByRole('region',{name:'Private My Tracker props',exact:true}).count(),0);
 await tabList.getByRole('tab',{name:'Tiffany’s Bets',exact:true}).click();
 assert.equal(await pa.getByRole('tabpanel',{name:'Tiffany’s Bets',exact:true}).isVisible(),true);
 await tabList.getByRole('tab',{name:'My Tracker',exact:true}).click();
 await court.locator('[data-tone="hit"] .ck-tv-count-circle').getByText('5',{exact:true}).waitFor();
 await court.locator('[data-tone="hit"] .ck-tv-count-circle').getByText('5',{exact:true}).waitFor();
 const strip=pa.getByRole('region',{name:'My Tracker'});
 await pa.locator('.tv-member-strip').waitFor();
 await strip.getByRole('button',{name:'My Tracker (1)',exact:true}).click();
 await strip.getByText('5 so far',{exact:true}).waitFor();
 await strip.getByText('AAA 30 · BBB 35',{exact:true}).waitFor();
 attempts=9;
 await strip.getByText('7 so far',{exact:true}).waitFor();
 await court.locator('[data-tone="hit"] .ck-tv-count-circle').getByText('7',{exact:true}).waitFor();
 await pa.getByRole('region',{name:'Private My Tracker props',exact:true}).locator('[data-tone="hit"] .ck-tv-count-circle').getByText('7',{exact:true}).waitFor();
 state='post';
 await strip.getByText('Final stat: 7',{exact:true}).waitFor();
 slateHasGame=false;
 await pa.reload();
 await strip.getByRole('button',{name:'My Tracker (1)',exact:true}).click();
 await strip.getByText('Final: target reached',{exact:true}).waitFor();
 await new Promise(r=>setTimeout(r,1500));
 await stop(child);child=await start();
 await pa.reload();
 await strip.getByRole('button',{name:'My Tracker (1)',exact:true}).waitFor();
 const after=await (await a.request.get(origin+'/api/home')).json();
 assert.deepEqual(after.entries,before.entries);
 assert.deepEqual(after.career,before.career);
 assert.deepEqual(faults,[]);
 slateHasGame=true;
 state='in';
 await pa.goto(origin+tv.replace('layout=5&style=f','layout=1&style=d'));
 await pa.waitForFunction(()=>document.documentElement.dataset.tvStyle==='d');
 const neon=pa.getByRole('region',{name:'My Tracker live prop circles'});
 await neon.getByRole('button',{name:/Example Player.*target reached.*7/}).waitFor();
 assert.equal(await pa.locator('.l1-others').count(),0);
 assert.equal(await neon.locator('[data-tone="hit"] .ck-tv-neon-ring').innerText(),'7');
 assert.equal(await pa.locator('.tv-shell').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');
 await neon.getByRole('button',{name:/Example Player/}).click();
 await pa.locator('.l1-score').getByText('30 – 35',{exact:true}).waitFor();
 await pa.getByRole('tab',{name:'My Bets',exact:true}).click();
 await pa.getByRole('region',{name:'My Bets live prop circles'}).getByText('No live props to show in My Bets.').waitFor();
 assert.equal(await pa.getByRole('region',{name:'My Tracker live prop circles'}).count(),0);
 await pa.getByRole('tab',{name:'Tiffany’s Bets',exact:true}).click();
 await pa.getByRole('region',{name:'Tiffany’s Bets live prop circles'}).waitFor();
 assert.equal(await pa.getByRole('region',{name:'My Tracker live prop circles'}).count(),0);
 await pa.goto(origin+form);
 await pa.getByRole('button',{name:'Remove',exact:true}).click();
 await pa.getByText('No personal entries yet.',{exact:true}).waitFor();
 await pa.emulateMedia({reducedMotion:'reduce'});
 await pa.goto(origin+'/dashboard');
 await pa.locator('#ck-public-nav nav:not(.ck-nav-drawer) a[href="/challenge-center"]:visible, .mb-side button:visible').filter({hasText:/^Challenge Center$/i}).first().click();
 await pa.waitForURL(url=>url.origin===origin&&url.pathname==='/challenge-center');
 await pa.locator('[data-rocket-ladder-board]').waitFor();
 const cards=pa.locator('#tiffany-last-three');
 const actualDay4=cards.locator('[data-ladder-day="4"][data-outcome="HIT"]');
 // One stack per run: the latest recorded day is in front, so step back to Day 4.
 const day4Card=cards.locator('details:has([data-ladder-day="4"])');
 assert.ok(Number(await cards.locator('[data-run="current"] details:not([hidden]) [data-ladder-day]').getAttribute('data-ladder-day'))>4,'latest day is in front');
 while(!await day4Card.isVisible()) await cards.locator('[data-run="current"] [data-lp-step="1"]').click();
 await day4Card.locator(':scope > summary').click(); // Compact cards open to the full original details.
 await actualDay4.locator('[data-parlay-leg]').first().waitFor();
 assert.equal(await actualDay4.locator('[data-parlay-leg]').count(),2);
 assert.match(await actualDay4.innerText(),/Walker Kessler/);
 assert.match(await actualDay4.innerText(),/Victor Wembanyama/);


 // Exercise the archived reveal interaction with four fictional rows in a
 // separate test browser, not by resetting the real ladder to a prior date.
 // The legacy renderer embeds the feed at build time instead of fetching JSON.
 const historical=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 await feed(historical);
 const historicalLogin=await historical.request.post(origin+'/api/auth/test-login',{headers:{origin},data:{username:'tracker-a@example.com',password}});
 assert.equal(historicalLogin.status(),200);
 const legacy=await historical.newPage();
 await legacy.goto(origin+'/index.html#/?member=court-kings');
 const memberScript=await legacy.locator('script[type="module"][src^="/assets/index-"]').getAttribute('src');
 const bundlePath=new URL(memberScript,origin).pathname;
 await legacy.goto('about:blank'); // force a document load, not a hash-only navigation
 const sampleLegs=[{player:'Fixture Centre',market:'Double-double',line:'Yes'},{player:'Fixture Forward',market:'Made two-pointers',line:'8+',availability:'Questionable'}];
 const fixtureDays=[
  {day:1,date:'2026-12-01',result:'WON'}, {day:2,date:'2026-12-02',result:'WON'},
  {day:3,date:'2026-12-03',result:'PENDING',statResult:'HIT',legs:['Fixture completed leg']},
  {day:4,date:'2026-12-04',result:'PENDING',publishToMembers:true,trackingOnly:true,trackingLegs:sampleLegs}];
 const dataSource=/(name:[\w$]+,goalAud:[\w$]+,totalDays:[\w$]+,startDate:[\w$]+,startStakeAud:[\w$]+,source:[\w$]+,days:)[\w$]+(?=\})/g;
 const original=await historical.request.get(origin+bundlePath);
 assert.equal(original.status(),200);
 const asset=await original.text();
 assert.equal([...asset.matchAll(dataSource)].length,1,'find exactly one embedded ladder dataset, never change rendering or access code');
 assert.ok(!asset.includes('Fixture Centre'));
 const fixtureBundle=asset.replace(dataSource,(_,prefix)=>prefix+JSON.stringify(fixtureDays));
 let fixtureLoads=0;
 await historical.route(url=>url.origin===origin&&url.pathname===bundlePath,async route=>{
  fixtureLoads++;
  await route.fulfill({contentType:'text/javascript',headers:{'cache-control':'no-store'},body:fixtureBundle});
 });
 await legacy.goto(origin+'/index.html#/?member=ladder');
 const rocket=legacy.getByTestId('rocket-ladder'),launch=rocket.getByRole('button',{name:'PRESS NOW',exact:true});
 await launch.waitFor();assert.equal(fixtureLoads,1);assert.equal(await launch.isEnabled(),true);
 assert.equal(await rocket.getAttribute('data-verified-outcome'),'won');
 assert.equal(await rocket.getByText('DAY 4 PICK',{exact:true}).count(),0);
 assert.equal(await rocket.getByTestId('rk-slip').getByText(/Fixture Centre|Fixture Forward/).count(),0,'future legs must not leak before launch');
 await launch.click();
 await rocket.getByText('DAY 4 PICK',{exact:true}).waitFor();
 await rocket.getByText('Combined odds unavailable · tracking only',{exact:true}).waitFor();
 await rocket.getByText(/Fixture Centre.*Double-double/).waitFor();
 await rocket.getByTestId('rk-slip').getByText(/Fixture Forward.*8\+ Made two-pointers.*Questionable/).waitFor();
 assert.equal(await rocket.getByText('DAY 3 COMPLETE',{exact:true}).count(),0);
 assert.equal(await rocket.getAttribute('data-verified-outcome'),'pending');
 await legacy.reload();
 await rocket.getByText('DAY 4 PICK',{exact:true}).waitFor();
 assert.equal(fixtureLoads,2,'reload uses the same historical data');
 await historical.close();
 assert.equal(await (await a.request.get(origin+bundlePath)).text(),asset,'unchanged real application asset');
 assert.equal(await actualDay4.getAttribute('data-outcome'),'HIT');
 console.log('My Tracker: member form and TV page, live-to-final stats, required fields, mobile form, durable reload/restart, two-account isolation, no bankroll changes; current Challenge Center HIT history and isolated historical two-leg reveal/reload');
} finally {
 await browser?.close();
 await stop(child);
 await rm(disk,{force:true,recursive:true});
}
