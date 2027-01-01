import test from 'node:test';
import assert from 'node:assert/strict';
import { site } from './helpers-lolnba-site.mjs';
import { createHmac,randomBytes } from 'node:crypto';
test('weekly draft: access, receipt transitions, account switch, direct routes and both game sockets',async t=>{
  const secret=randomBytes(24).toString('hex');
  const {origin,door}=await site(t,[],{CK_WEEKLY_DRAFT:'1',CK_WEEKLY_PLAN_ID:'plan_weekly_example',WHOP_WEBHOOK_SECRET:secret,JOIN_EMAIL_TEST_CAPTURE:'1',BLA_LADDER_NO_TIMER:'1'});
  const req=(path,cookie='',data)=>fetch(origin+path,{headers:{origin,cookie,'content-type':'application/json'},redirect:'manual',...data?{method:'POST',body:JSON.stringify(data)}:{}});
  const email='test@weekly.example.com';
  const join=async email=>{
    const started=await req('/api/auth/join/start','',{email});
    assert.equal(started.status,200,await started.text());
    const {emails}=await (await req('/api/auth/join/test-inbox')).json();
    const code=emails.find(r=>r.to===email).code;
    const verified=await req('/api/auth/join/verify','',{email,code});
    assert.equal(verified.status,201,await verified.text());
    return verified.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
  };
  const root=await req('/');
  const markup=await root.text();
  assert.match(markup,/<a href="\/nba\/players">NBA player statistics/);
  assert.match(markup,/canonical" href="https:\/\/court-kingz.com\/"/);
  assert.equal((await req('/props')).headers.get('location'),'/');
  assert.equal((await req('/signup')).status,200);
  for(const p of ['monthly','lifetime','weekly','trial-30d']) assert.equal((await req('/membership/checkout/'+p)).headers.get('location'),'/signup');
  const offer=await (await req('/api/membership')).json();
  assert.equal(offer.checkoutOpen,false);
  assert.deepEqual(offer.plans.map(p=>p.id),['free','weekly']);
  assert.match(offer.plans[1].priceLabel,/First 7 days free.*Day 7 US\$4\.99.*Day 14\+ US\$9\.99 every 7 days/);
  assert.doesNotMatch(JSON.stringify(offer),/2\.99|KINGZMONTH2/);
  assert.deepEqual(await door(''),[false,401,401]);
  const free=await join(email);
  assert.equal((await req('/dashboard',free)).status,200);
  for (const cookie of ['',free]) {
    for(const alias of ['/props','/home','/home.html','/install','/install.html','/landing','/landing.html','/sign-up']){
      const r=await req(alias+'?source=example',cookie);
      assert.equal(r.status,308);
      assert.equal(r.headers.get('location'),(alias==='/props'?'/':'/signup')+'?source=example');
    }
  }
  assert.equal((await req('/',free)).status,302);
  assert.equal((await req('/api/session',free)).status,200);
  assert.deepEqual(await door(free),[true,101,101]);
  const alt=cookie=>req('/api/account/pro-pick',cookie,{ids:['test::alt-1','other::alt-2']}).then(r=>r.status);
  assert.equal(await alt(free),403);
  assert.equal((await req('/api/court-kings/list',free,{item:{id:'row::alt-5'}})).status,403);
  let last=Date.now()-10000;
  const hook=async status=>{
    const body=JSON.stringify({type:'membership.updated',created_at:new Date(++last).toISOString(),data:{status,user:{email},plan_id:'plan_weekly_example',renewal_period_end:new Date(Date.now()+86400000).toISOString()}});
    const id=randomBytes(9).toString('hex'),at=String(Math.floor(Date.now()/1000));
    const sig=createHmac('sha256',secret).update([id,at,body].join('.')).digest('base64');
    const res=await fetch(origin+'/api/whop/webhook',{method:'POST',headers:{'content-type':'application/json','webhook-id':id,'webhook-timestamp':at,'webhook-signature':'v1,'+sig},body});
    assert.equal(res.status,200);
  };
  const other=await join('other@weekly.example.com');
  const self=await (await req('/api/session',free)).json();
  assert.match(await (await req('/dashboard',free)).text(),new RegExp('data-owner="'+encodeURIComponent(self.id)+'"'));
  assert.equal((await req('/foundations/account-scope.js')).status,200);
  const write=cookie=>req('/api/account/state',cookie,{owner:self.id,state:{'ck.stats.watchlist.v1':'["synthetic"]'}});
  assert.equal((await write(free)).status,200);
  assert.equal((await write(other)).status,409);
  assert.doesNotMatch(await (await req('/api/account/state',other)).text(),/synthetic/);
  for(const status of ['trialing','active','past_due','expired']){
    await hook(status);
    // Malformed synthetic requests stop at the existing request-key check for entitled users.
    assert.equal(await alt(free),['trialing','active'].includes(status)?400:403,status);
    assert.equal(await alt(other),403);
    const scope=await req('/api/session?scope=1',free);
    assert.equal(scope.headers.get('set-cookie'),null);
    assert.match(scope.headers.get('cache-control'),/no-store/);
    const current=await scope.json();
    assert.equal(current.premiumSignals,['trialing','active'].includes(status));
    const different=await (await req('/api/session?scope=1',other)).json();
    assert.notEqual(current.id,different.id);
    assert.equal(different.premiumSignals,false);
    assert.equal((await req('/api/session',free)).status,200);
  }
  assert.deepEqual(await door(free),[true,101,101]);
});

test('hosted rollout serves permanent free signup and keeps checkout closed',async t=>{
  const {origin}=await site(t,[],{RENDER:'true',NODE_ENV:'development',BLA_LADDER_NO_TIMER:'1'});
  const offer=await (await fetch(origin+'/api/membership')).json();
  assert.equal(offer.checkoutOpen,false);
  assert.deepEqual(offer.plans.map(p=>p.id),['free','weekly']);
  for(const path of ['/','/signup','/join','/sign-in','/guide/copy-other-members','/guide/ladder-challenge','/guide/short-on-time','/guide/do-your-own-research','/guide/follow-the-kings-props','/get-the-app','/nba-ladder-challenge-guide.html','/what-is-an-nba-player-prop.html','/public-shell.js','/foundations/accounts.js']){
    const response=await fetch(origin+path,{redirect:'manual'});
    assert.equal(response.status,200,path);
    const text=await response.text();
    assert.doesNotMatch(text,/30[- ]day|free month|month two|\$9\.99\/month/i,path);
    if(path==='/signup')assert.match(text,/data-premium-checkout-pending/);
    if(path==='/')assert.match(text,/data-owner="guest"/);
  }
});
