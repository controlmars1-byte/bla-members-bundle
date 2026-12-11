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
import {easternDay,nextEasternMidnight} from '../site/daily-props/slate.mjs';
import {createDatedPropsSource} from '../dated-props-source.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), disk=await mkdtemp(join(tmpdir(),'ck-props-browser-'));
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
const origin='http://127.0.0.1:'+port, path='/api/props/dated-slate';
const password='local-props-test-only',salt=randomBytes(16);
const hash=['pbkdf2-sha256','100000',salt.toString('base64url'),pbkdf2Sync(password,salt,100000,32,'sha256').toString('base64url')].join('$');
const iso=t=>new Date(t).toISOString();
const playRow=(player,tip,asOf)=>({source:'browser-fixture',verified:true,mainMarket:true,state:'scheduled',
 gameId:player+'-game',playerId:player+'-player',player,game:'EXA @ EXB',market:'PTS',side:'over',
 line:19.5,book:'Example priced source',odds:1.92,tipUTC:iso(tip),verifiedAt:iso(asOf)});
const now=Date.now(),actualBoundary=nextEasternMidnight(now);
const envRows=[playRow('Approved Synthetic Tomorrow',actualBoundary+600000,now)];
const payload={career:{startDate:'2026-01-01',startBankroll:100,bets:[]},kv:{}};
const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{PATH:process.env.PATH,NODE_ENV:'test',
 PORT:String(port),SITE_ORIGIN:origin,SESSION_SECRET:randomBytes(48).toString('base64url'),
 DATA_SEED:gzipSync(Buffer.from(JSON.stringify(payload))).toString('base64'),BLA_DATA_DIR:disk,BLA_BLT_NO_TIMER:'1',
 TEST_MEMBER_USER:'test-props@example.com',TEST_MEMBER_PASSWORD_HASH:hash,
 BLA_DATED_MAIN_PROPS:JSON.stringify(envRows),BLA_DATED_MAIN_PROPS_SOURCES:'browser-fixture'
},stdio:['ignore','pipe','pipe']});
let browser;
try{
 await new Promise((yes,no)=>{const timer=setTimeout(()=>no(Error('local test server not ready')),10000);
  child.stdout.on('data',x=>{if(String(x).includes('members server up')){clearTimeout(timer);yes();}});
  child.once('exit',n=>{clearTimeout(timer);no(Error('local test server exited '+n));});
 });
 browser=await chromium.launch(process.env.CK_PROPS_CHROMIUM?{executablePath:process.env.CK_PROPS_CHROMIUM}:{});
 const anonymous=await browser.newContext();
 assert.equal((await anonymous.request.get(origin+path)).status(),401);
 await anonymous.close();
 const midnight=Date.parse('2031-12-02T05:00:00Z');
 for(const [name,opts] of [['desktop',{viewport:{width:1440,height:900}}],['phone',devices['Pixel 7']]]){
  const context=await browser.newContext({...opts,serviceWorkers:'block'});
  const response=await context.request.post(origin+'/api/auth/test-login',{headers:{origin},data:{username:'test-props@example.com',password}});
  assert.equal(response.status(),200);
  const actual=await context.request.get(origin+path);
  assert.equal(actual.headers()['cache-control'],'private, no-store');
  assert.equal((await actual.json()).tomorrow.rows[0].player,'Approved Synthetic Tomorrow');
  assert.equal((await context.request.post(origin+path,{headers:{origin},data:{}})).status(),405);
  const fixedRows=[playRow('Synthetic promotes tonight',midnight+3600000,midnight-60000),
   playRow('Synthetic next tomorrow',midnight+26*3600000,midnight-60000)];
  const source=createDatedPropsSource(JSON.stringify(fixedRows),'browser-fixture');
  let sourceNow=midnight-2500, reads=0;
  await context.route(origin+path,route=>{reads++;return route.fulfill({json:source(sourceNow)});});
  await context.route(url=>url.origin!==origin,route=>route.fulfill({json:{events:[],boxscore:{players:[],teams:[]}},headers:{'access-control-allow-origin':'*'}}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:midnight-4000});
  await page.clock.pauseAt(midnight-2500);
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  const nav=page.locator(name==='phone'?'.mb-tabbar':'.mb-side');
  await nav.getByRole('button',{name:'AI Watching',exact:true}).click();
  const panel=page.getByTestId('dated-props');
  const today=panel.getByRole('button',{name:'Today’s Props',exact:true}),tomorrow=panel.getByRole('button',{name:'Tomorrow’s Props',exact:true});
  await panel.getByTestId('dated-props-empty').getByText('No verified main lines or prices are available for this date.').waitFor();
  await tomorrow.click();
  await panel.getByText('Synthetic promotes tonight · Points · Over 19.5',{exact:true}).waitFor();
  await panel.getByText(/1.92 decimal/).waitFor();
  assert.equal(await panel.getByTestId('dated-props-main').getByRole('button').count(),0);
  await today.click();
  const calls=reads;
  sourceNow=midnight+100;
  await page.clock.runFor(2600);
  await panel.getByText('Synthetic promotes tonight · Points · Over 19.5',{exact:true}).waitFor();
  assert.match(await panel.getByTestId('dated-props-label').innerText(),/Today’s Props.*US Eastern/i);
  assert.equal(reads-calls,1);
  await tomorrow.click();
  await panel.getByText('Synthetic next tomorrow · Points · Over 19.5',{exact:true}).waitFor();
  assert.equal(await panel.getByText('Synthetic promotes tonight · Points · Over 19.5',{exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  assert.equal(easternDay(midnight), '2031-12-02');
  console.log(name+' verified priced read-only slate, exact Eastern midnight rotation, member gate and no page errors');
  await context.close();
 }
}finally{
 await browser?.close();child.kill();await rm(disk,{recursive:true,force:true});
}
