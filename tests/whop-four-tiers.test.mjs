import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {mkdtempSync,writeFileSync,readFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';import{join}from'node:path';import{fileURLToPath}from'node:url';
import {TIERS,BUSINESS,classify,lookupTier} from '../whop-four-tiers.mjs';
const now=Date.now(),userId='user_Fixture123';
const mk=(t,over={})=>({user_id:userId,account_id:BUSINESS,plan_id:t.planId,product_id:t.productId,status:'active',created_at:new Date(now-86400000).toISOString(),renewal_period_end:new Date(now+10*86400000).toISOString(),...over});
test('four tiers strictly match account, plan, product and user; expiry denied',async()=>{
 for(const t of TIERS){assert.equal(classify(mk(t),userId,t,now).role,t.id==='free-stats'?'stats':'member');assert.equal(classify(mk(t,{user_id:'user_Other'}),userId,t,now),null);assert.equal(classify(mk(t,{account_id:'biz_wrong'}),userId,t,now),null);assert.equal(classify(mk(t,{plan_id:'plan_wrong'}),userId,t,now),null);assert.equal(classify(mk(t,{product_id:'prod_wrong'}),userId,t,now),null);assert.equal(classify(mk(t,{status:'canceled'}),userId,t,now),null);}
 const trial=TIERS[1],monthly=TIERS[2];assert.equal(classify(mk(trial,{created_at:new Date(now-30*86400000).toISOString()}),userId,trial,now),null);assert.equal(classify(mk(trial,{created_at:null}),userId,trial,now),null);assert.equal(classify(mk(monthly,{renewal_period_end:new Date(now).toISOString()}),userId,monthly,now),null);
 const fetchPage=async({tier})=>({data:tier.id==='trial-30d'?[mk(tier,{created_at:new Date(now-31*86400000).toISOString()})]:tier.id==='free-stats'?[mk(tier)]:[]});
 assert.equal((await lookupTier({userId,fetchPage,fetchAccess:async()=>({has_access:true}),now})).role,'stats');
 assert.equal(await lookupTier({userId,fetchPage,fetchAccess:async()=>({has_access:false}),now}),null);
 assert.equal(await lookupTier({userId,fetchPage:async()=>null,fetchAccess:async()=>({has_access:true}),now}),null);
});
test('isolated HTTP sign-in with PKCE/state and all four checkout and tier fixtures',async(t)=>{
 const root=fileURLToPath(new URL('..',import.meta.url)),dir=mkdtempSync(join(tmpdir(),'ck-whop4-'));
 for(const f of ['server.mjs','whop-four-tiers.mjs','site','lolnba-route.mjs'])symlinkSync(join(root,f),join(dir,f));
 const fixtures=TIERS.map((tier,i)=>({...mk(tier),user_id:'user_Test'+i})); 
 // Closed fixture transport; every Whop request intercepted, no live API calls or actual charges.
 const preload=join(dir,'mock.mjs');writeFileSync(preload,`const original=globalThis.fetch;const fixtures=${JSON.stringify(fixtures)};globalThis.fetch=async (url,opts)=>{const u=new URL(String(url));if(u.hostname!=="api.whop.com")return new Response("blocked",{status:503});const json=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json"}});if(u.pathname==="/oauth/token"){const b=JSON.parse(opts.body);if(!b.code_verifier||!/^fixture[0-3]$/.test(b.code))return new Response("",{status:401});return json({access_token:"fixture_token_"+b.code.at(-1)})}if(u.pathname==="/oauth/userinfo"){const i=opts.headers.authorization.at(-1);return json({sub:"user_Test"+i,email:"fixture"+i+"@example.invalid",email_verified:true,name:"Test "+i})}if(u.pathname==="/api/v1/memberships")return json({data:fixtures.filter(r=>r.user_id===u.searchParams.get("user_id")&&r.plan_id===u.searchParams.get("plan_id")&&r.account_id===u.searchParams.get("account_id"))});if(u.pathname.includes("/access/"))return json({has_access:fixtures.some(r=>u.pathname.endsWith(r.user_id+"/access/"+r.product_id))});return new Response("",{status:404})};`);
 const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));const base='http://127.0.0.1:'+port;
 const child=spawn(process.execPath,['--import',preload,'server.mjs'],{cwd:dir,env:{PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:base,SESSION_SECRET:randomBytes(40).toString('hex'),DATA_SEED:gzipSync(JSON.stringify({career:{startDate:'2026-12-01',startBankroll:100,bets:[]},kv:{}})).toString('base64'),CK_WHOP_TIER_MODE:'four',WHOP_CLIENT_ID:'app_fixture',WHOP_API_KEY:'fixture',WHOP_REDIRECT_URI:base+'/auth/callback'},stdio:'ignore'});
 t.after(()=>child.kill());let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/membership')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready);
 const req=(path,cookie='',opts={})=>fetch(base+path,{redirect:'manual',...opts,headers:{cookie,origin:base,...opts.headers}});
 const membership=await(await req('/api/membership')).json();assert.deepEqual(membership.plans.map(x=>x.id),TIERS.map(x=>x.id));
 const html=await(await req('/signup')).text();
 for(let i=0;i<4;i++){const tier=TIERS[i];assert.ok(html.includes(tier.name));assert.equal((await req(tier.checkoutPath)).headers.get('location'),tier.checkoutUrl);
 const start=await req('/auth/whop'),location=new URL(start.headers.get('location')),oauth=start.headers.get('set-cookie').split(';')[0];assert.equal(location.searchParams.get('code_challenge_method'),'S256');assert.ok(location.searchParams.get('state'));assert.ok(location.searchParams.get('code_challenge'));
 const bad=await req('/auth/callback?code=fixture'+i+'&state=wrong',oauth);assert.match(bad.headers.get('location'),/reason=whop/);
 const callback=await req('/auth/callback?code=fixture'+i+'&state='+location.searchParams.get('state'),oauth);assert.equal(callback.headers.get('location'),i===0?'/free-stats':'/dashboard');
 const signed=callback.headers.getSetCookie().find(c=>c.startsWith('bl_session=')).split(';')[0];const session=await(await req('/api/session',signed)).json();assert.deepEqual(session.roles,[i===0?'stats':'member']);
 const coin=await req('/api/account/my-coins',signed);assert.equal(coin.status,i===0?403:200);
 if(i===0){assert.equal((await req('/api/props/picks',signed)).status,403);assert.equal((await req('/api/tiffany-ai/alerts',signed)).status,403);assert.equal((await req('/api/account/coin-add',signed,{method:'POST',headers:{'content-type':'application/json'},body:'{"coins":100}'})).status,403);assert.match(await(await req('/free-stats',signed)).text(),/Member picks and Play Coins locked/);}
 }
 assert.equal((await req('/membership/checkout/season')).headers.get('location'),TIERS[3].checkoutUrl);assert.equal((await req('/membership/checkout/trial-24h')).headers.get('location'),TIERS[1].checkoutUrl);
});
