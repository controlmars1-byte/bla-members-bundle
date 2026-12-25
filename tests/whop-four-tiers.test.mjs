import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {mkdtempSync,writeFileSync,readFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';import{join}from'node:path';import{fileURLToPath}from'node:url';
import {TIERS,BUSINESS,classify,lookupTier,freeTop20,aggregateRate} from '../whop-four-tiers.mjs';
const now=Date.now(),userId='user_Fixture123';
const mk=(t,over={})=>({id:"mem_"+t.id.replace(/-/g,""),user_id:userId,account_id:BUSINESS,plan_id:t.planId,product_id:t.productId,status:'active',created_at:new Date(now-86400000).toISOString(),renewal_period_end:new Date(now+10*86400000).toISOString(),...over});
test('three tiers exact match, one first trial ever; paid overlap survives expiry',async()=>{
 for(const t of TIERS){assert.equal(classify(mk(t),userId,t,now).role,'member');assert.equal(classify(mk(t,{user_id:'user_Other'}),userId,t,now),null);assert.equal(classify(mk(t,{account_id:'biz_wrong'}),userId,t,now),null);assert.equal(classify(mk(t,{plan_id:'plan_wrong'}),userId,t,now),null);assert.equal(classify(mk(t,{product_id:'prod_wrong'}),userId,t,now),null);assert.equal(classify(mk(t,{variant_id:'plan_conflict'}),userId,t,now),null);assert.equal(classify(mk(t,{account:{id:'biz_conflict'}}),userId,t,now),null);assert.equal(classify(mk(t,{status:'canceled'}),userId,t,now),null);}
 const trial=TIERS[0],monthly=TIERS[1];assert.equal(classify(mk(trial,{created_at:new Date(now-30*86400000).toISOString()}),userId,trial,now),null);assert.equal(classify(mk(trial,{created_at:null}),userId,trial,now),null);assert.equal(classify(mk(monthly,{renewal_period_end:new Date(now).toISOString()}),userId,monthly,now),null);
 const page=data=>({data,page_info:{has_next_page:false}});
 const fetchPage=async({tier})=>page(tier.id==='trial-30d'?[mk(tier,{created_at:new Date(now-31*86400000).toISOString(),status:"expired"})]:[]);
 const accept=async()=>true,access=async()=>({has_access:true});
 assert.equal(await lookupTier({userId,fetchPage,fetchAccess:access,recordFirstTrial:accept,now}),null);
 assert.equal(await lookupTier({userId,fetchPage:async()=>null,fetchAccess:access,recordFirstTrial:accept,now}),null);
 for(const stronger of ['monthly','lifetime']){
  const multiple=async({tier})=>tier.id===stronger?page([mk(tier)]):fetchPage({tier});
  const selected=await lookupTier({userId,fetchPage:multiple,fetchAccess:access,recordFirstTrial:accept,now});
  assert.equal(selected.tier,stronger);assert.equal(selected.planId,TIERS.find(x=>x.id===stronger).planId);assert.ok(selected.membershipId.startsWith('mem_'));
 }
 const active=mk(trial),old=mk(trial,{id:"mem_Old",created_at:new Date(now-31*86400000).toISOString(),status:"expired"});
 let durable=null;const recordFirstTrial=async rec=>{if(!durable)durable=rec;return JSON.stringify(durable)===JSON.stringify(rec)};
 const current=async({tier})=>page(tier.id===trial.id?[active]:[]);
 assert.equal(await lookupTier({userId,fetchPage:current,fetchAccess:access,now}),null);
 assert.equal((await lookupTier({userId,fetchPage:current,fetchAccess:access,recordFirstTrial,now})).membershipId,active.id);
 const replacement=async({tier})=>page(tier.id===trial.id?[{...active,id:"mem_Retry"}]:[]);
 assert.equal(await lookupTier({userId,fetchPage:replacement,fetchAccess:access,recordFirstTrial,now}),null);
 const paged=async({tier,after})=>tier.id!==trial.id?page([]):after?page([old]):{data:[active],page_info:{has_next_page:true,end_cursor:"next"}};
 let seen=null;assert.equal(await lookupTier({userId,fetchPage:paged,fetchAccess:access,recordFirstTrial:async r=>{seen=r;return true},now}),null);assert.equal(seen.membershipId,"mem_Old");
 const incomplete=async({tier})=>tier.id===trial.id?{data:[active]}:page([]);
 assert.equal(await lookupTier({userId,fetchPage:incomplete,fetchAccess:access,recordFirstTrial:accept,now}),null);
 assert.ok(!TIERS.some(t=>t.id==="free-stats"));
});
test('free ranking exposes aggregates only; no subscription',()=>{
 const rows=Array.from({length:22},(_,i)=>({rank:i+1,id:'m'+i,followable:true,hits:1}));
 assert.equal(freeTop20(rows,'m0').length,19);assert.equal(freeTop20([{...rows[0],staff:true},{...rows[1],hits:0}],null).length,0);
 assert.equal(aggregateRate([{status:'HIT',player:'private'},{status:'MISS'},{status:'VOID'},{status:'PENDING'}]),50);

});
test('isolated HTTP sign-in with PKCE/state and three checkout and archived membership fixtures',async(t)=>{
 const root=fileURLToPath(new URL('..',import.meta.url)),dir=mkdtempSync(join(tmpdir(),'ck-whop4-'));
 for(const f of ['server.mjs','whop-four-tiers.mjs','site','lolnba-route.mjs'])symlinkSync(join(root,f),join(dir,f));
 const fixtures=TIERS.map((tier,i)=>{const row=mk(tier);return {...row,user_id:'user_Test'+(i+1),account:{id:BUSINESS},variant_id:tier.planId,current_period_end:row.renewal_period_end,account_id:undefined,plan_id:undefined,renewal_period_end:undefined};});
 // Closed fixture transport; every Whop request intercepted, no live API calls or actual charges.
 const changed=join(dir,'replacement-marker');const preload=join(dir,'mock.mjs');writeFileSync(preload,`import {existsSync} from 'node:fs';const original=globalThis.fetch;const fixtures=${JSON.stringify(fixtures)};globalThis.fetch=async (url,opts)=>{const u=new URL(String(url));const rows=existsSync(${JSON.stringify(changed)})?fixtures.map(r=>r.user_id==="user_Test1"?{...r,id:"mem_RepeatedTrial"}:r):fixtures;if(u.hostname!=="api.whop.com")return new Response("blocked",{status:503});const json=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json"}});if(u.pathname==="/oauth/token"){const b=JSON.parse(opts.body);if(!b.code_verifier||!/^fixture[0-3]$/.test(b.code))return new Response("",{status:401});return json({access_token:"fixture_token_"+b.code.at(-1)})}if(u.pathname==="/oauth/userinfo"){const i=opts.headers.authorization.at(-1);return json({sub:"user_Test"+i,email:"fixture"+i+"@example.invalid",email_verified:true,name:"Test "+i})}if(u.pathname==="/api/v1/memberships")return json({data:rows.filter(r=>r.user_id===u.searchParams.get("user_id")&&r.variant_id===u.searchParams.get("variant_id")&&r.account.id===u.searchParams.get("account_id")&&r.product_id===u.searchParams.get("product_id")),page_info:{has_next_page:false}});if(u.pathname.includes("/access/"))return json({has_access:rows.some(r=>u.pathname.endsWith(r.user_id+"/access/"+r.product_id))});return new Response("",{status:404})};`);
 const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['--import',preload,'server.mjs'],{cwd:dir,env:{PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:base,SESSION_SECRET:randomBytes(40).toString('hex'),DATA_SEED:gzipSync(JSON.stringify({career:{startDate:'2026-12-01',startBankroll:100,bets:[]},kv:{'members/index':['ck:user_ranked1','ck:user_ranked2'],'profile/ck:user_ranked1':{displayName:'Fixture One'},'profile/ck:user_ranked2':{displayName:'Fixture Two'},'ladder/member-game/ck:user_ranked1':{level:3,paid:true,stake:1234},'ladder/member-game/ck:user_ranked2':{level:2,paid:true,stake:3456},'ladder/game-results/ck:user_ranked1':[{status:'HIT',player:'DO_NOT_EXPOSE',odds:1.99},{status:'MISS'}],'ladder/game-results/ck:user_ranked2':[{status:'HIT'}]}})).toString('base64'),CK_WHOP_TIER_MODE:'four',CK_WHOP_CHECKOUTS_APPROVED:'on',CK_TRIAL_HISTORY_SQLITE:join(dir,'first-trial.sqlite'),WHOP_CLIENT_ID:'app_fixture',WHOP_API_KEY:'fixture',WHOP_REDIRECT_URI:base+'/auth/callback'},stdio:'ignore'});
 t.after(()=>child.kill());let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/membership')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready);
 const req=(path,cookie='',opts={})=>fetch(base+path,{redirect:'manual',...opts,headers:{cookie,origin:base,...opts.headers}});
 const membership=await(await req('/api/membership')).json();assert.deepEqual(membership.plans.map(x=>x.id),TIERS.map(x=>x.id));
 const signIn=await(await req('/sign-in')).text();assert.doesNotMatch(signIn,/Not a member yet|See the plans and join|Guides and FAQ/);for(const label of ['Sign in with Whop','Sign in with Google','Sign in with Apple','Sign in with Email'])assert.ok(signIn.includes(label));
 const html=await(await req('/signup')).text();assert.doesNotMatch(html,/id="ai-bet-prep"|id="ai-bet-prompt"|data-ai-prep-one-step/);
 const home=await(await req('/')).text();assert.match(home,/href="\/signup" class="ck-cta-primary"/);assert.match(home,/href="\/sign-in"/);
 for(const path of ['/signup','/sign-in','/public-shell.js','/foundations/accounts.js']){
   const body=await(await req(path)).text();assert.doesNotMatch(body,/Lifetime Free Stats Account|US\$19\.95|US\$149|Yearly Season Pass|24-Hour Free Trial|yearly season pass|plan_jKZMb0qknNC6N|plan_xMdXNopVjP0Wc/);
 }

 assert.doesNotMatch(html,/Lifetime Free Stats Account/);assert.equal((await req('/stats/free')).headers.get('location'),'/signup');
 for(let i=0;i<4;i++){const tier=TIERS[i-1];if(tier){assert.ok(html.includes(tier.name));assert.equal((await req(tier.checkoutPath)).headers.get('location'),tier.checkoutUrl);}
 const start=await req('/auth/whop'),location=new URL(start.headers.get('location')),oauth=start.headers.get('set-cookie').split(';')[0];assert.equal(location.searchParams.get('code_challenge_method'),'S256');assert.ok(location.searchParams.get('state'));assert.ok(location.searchParams.get('code_challenge'));
 const bad=await req('/auth/callback?code=fixture'+i+'&state=wrong',oauth);assert.match(bad.headers.get('location'),/reason=whop/);
 const callback=await req('/auth/callback?code=fixture'+i+'&state='+location.searchParams.get('state'),oauth);if(i===0){assert.match(callback.headers.get('location'),/reason=membership/);assert.ok(!callback.headers.getSetCookie().some(c=>c.startsWith('bl_session=')));continue;}assert.equal(callback.headers.get('location'),'/member-welcome');
 const signed=callback.headers.getSetCookie().find(c=>c.startsWith('bl_session=')).split(';')[0];const session=await(await req('/api/session',signed)).json();assert.deepEqual(session.roles,['member']);
 const coin=await req('/api/account/my-coins',signed);assert.equal(coin.status,200);
 const {chromium}=await import('playwright').catch(()=>({chromium:null}));
 if(chromium && process.env.CK_TEST_HTTP_ONLY!=="1" && i===1){
   const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
   try{for(const viewport of [{width:390,height:844},{width:1280,height:800}]){
     const context=await browser.newContext({viewport});
     try{
       const split=signed.indexOf('=');await context.addCookies([{name:signed.slice(0,split),value:signed.slice(split+1),url:base}]);
       const page=await context.newPage();await page.goto(base+'/member-welcome');
         const dialog=page.getByRole('dialog');await dialog.waitFor({state:'visible'});
         assert.ok(await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}));
         await dialog.getByLabel('AI research prompt').waitFor();
         await dialog.getByRole('button',{name:'Continue'}).focus();await page.keyboard.press('Enter');
         await dialog.getByLabel('Leaderboard username').waitFor();
         assert.equal(await dialog.getByLabel('Unit percentage').inputValue(),'2');
         const coins=dialog.getByLabel('Starting Play Coins');assert.equal(await coins.getAttribute('min'),'100');assert.equal(await coins.getAttribute('max'),'10000');
         await dialog.getByRole('button',{name:'Back'}).focus();await page.keyboard.press('Enter');await dialog.getByLabel('AI research prompt').waitFor();
     }finally{await context.close();}
   }}finally{await browser.close();}
 }

 {const welcome=await(await req('/api/whop-tier/welcome',signed)).json();assert.equal(welcome.pending,true);assert.match(await(await req('/member-welcome',signed)).text(),/Review NBA statistics/);
 const finish=()=>req('/api/whop-tier/welcome',signed,{method:'POST',headers:{'content-type':'application/json'},body:'{"done":true}'});
 assert.equal((await finish()).status,409);
 const save=(coins,pct,username)=>req('/api/account/welcome-setup',signed,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({coins,pct,username})});
 assert.equal((await save(10001,2,'Tester'+i)).status,400);
 assert.equal((await save(500,6,'Tester'+i)).status,400);
 assert.equal((await save(500,2,'admin')).status,409);
 const saved=await save(500,2,'Tester'+i);assert.equal(saved.status,200);assert.deepEqual((await saved.json()).saved,{coins:500,pct:2,username:'Tester'+i});
 const done=await finish();assert.equal(done.status,200);assert.equal((await finish()).status,200);assert.equal((await req('/member-welcome',signed)).headers.get('location'),'/dashboard');
 if(i===1){const{DatabaseSync}=await import('node:sqlite');const ledger=new DatabaseSync(join(dir,'first-trial.sqlite'));const first=ledger.prepare('SELECT user_id,membership_id,first_started_at FROM ck_trial_history').get();assert.equal(first.user_id,'user_Test1');assert.equal(first.membership_id,'mem_trial30d');
 writeFileSync(changed,'1');assert.equal((await req('/api/account/my-coins',signed)).status,401);
 const fresh=await req('/auth/whop'),loc=new URL(fresh.headers.get('location')),oc=fresh.headers.get('set-cookie').split(';')[0];const repeated=await req('/auth/callback?code=fixture1&state='+loc.searchParams.get('state'),oc);assert.match(repeated.headers.get('location'),/reason=membership/);
 assert.deepEqual(ledger.prepare('SELECT user_id,membership_id,first_started_at FROM ck_trial_history').get(),first);ledger.close();}

 }


 }
 assert.equal((await req('/membership/checkout/season')).headers.get('location'),TIERS[2].checkoutUrl);assert.equal((await req('/membership/checkout/trial-24h')).headers.get('location'),TIERS[0].checkoutUrl);
});

test('four-tier checkout holds without explicit approval, including direct aliases',async(t)=>{
 const root=fileURLToPath(new URL('..',import.meta.url));
 const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:base,SESSION_SECRET:randomBytes(40).toString('hex'),DATA_SEED:gzipSync(JSON.stringify({career:{startDate:'2026-12-01',startBankroll:100,bets:[]},kv:{}})).toString('base64'),CK_WHOP_TIER_MODE:'four'},stdio:'ignore'});
 t.after(()=>child.kill());let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/membership')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready);
 const offer=await(await fetch(base+'/api/membership')).json();assert.equal(offer.checkoutOpen,false);assert.ok(offer.plans.every(p=>p.checkoutUrl===undefined));
 for(const path of [...TIERS.map(t=>t.checkoutPath),'/membership/checkout','/membership/checkout/season','/membership/checkout/trial-24h']){const r=await fetch(base+path,{redirect:'manual'});assert.equal(r.headers.get('location'),'/signup?membership=hold');}
 const html=await(await fetch(base+'/signup')).text();assert.match(html,/Checkout on hold/);assert.doesNotMatch(html,/href="\/membership\/checkout\/monthly"|href="https:\/\/whop.com\/checkout/);
});
