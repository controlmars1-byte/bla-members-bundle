const {chromium}=await import('playwright').catch(()=>({}));
import test from 'node:test';
import assert from 'node:assert/strict';
import { site } from './helpers-lolnba-site.mjs';
import { createHmac,randomBytes } from 'node:crypto';
test('signed records refresh independently of premium filters and survive temporary failure',{skip:!chromium,timeout:90000},async t=>{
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
  let last=Date.now()-10000;
  const hook=async status=>{
    const body=JSON.stringify({type:'membership.updated',created_at:new Date(++last).toISOString(),data:{status,user:{email},plan_id:'plan_weekly_example',renewal_period_end:new Date(Date.now()+86400000).toISOString()}});
    const id=randomBytes(9).toString('hex'),at=String(Math.floor(Date.now()/1000));
    const sig=createHmac('sha256',secret).update([id,at,body].join('.')).digest('base64');
    const res=await fetch(origin+'/api/whop/webhook',{method:'POST',headers:{'content-type':'application/json','webhook-id':id,'webhook-timestamp':at,'webhook-signature':'v1,'+sig},body});
    assert.equal(res.status,200);
  };
 const slate={games:[{gameKey:'MIA-MEM',away:'MIA',home:'MEM',tipISO:new Date(Date.now()+86400000).toISOString(),propCount:1}],counts:{},rosterPositions:{},espnPlayerIds:{},props:[{id:'fixture-points',player:'EXAMPLE Player',team:'MEM',opp:'MIA',game:'MIA @ MEM',gameKey:'MIA-MEM',market:'Points',side:'over',line:20.5,decimalOdds:2,tipUTC:new Date(Date.now()+86400000).toISOString(),tipISO:new Date(Date.now()+86400000).toISOString(),dvpRank:29,hits:7,misses:3,sampleSize:10,avgMinutes:32,logs:Array.from({length:5},(_,i)=>({date:new Date(Date.now()-(i+1)*86400000).toISOString().slice(0,10),opp:'EXA',minutes:32,stat:i<4?23:18})),zones:{rim:{fga:37,oppRank:26},paint:{fga:60,oppRank:28},midRange:{fga:40,oppRank:29},aboveArc:{fga:104,oppRank:28}}}],updated:new Date().toISOString()};
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});t.after(()=>browser.close())
const cookie=await join(email)
for(const role of ['free','paid','guest']){
if(role==='paid')await hook('active')
const c=await browser.newContext({viewport:{width:1440,height:940},serviceWorkers:'block'})
if(role!=='guest')await c.addCookies(cookie.split('; ').map(pair=>({name:pair.split('=')[0],value:pair.slice(pair.indexOf('=')+1),url:origin+'/'})))
let count=0,fail=false
await c.route('**/*',async r=>{
const u=new URL(r.request().url())
if(u.origin!==origin)return r.abort()
if(u.pathname==='/api/court-kings/slate')return r.fulfill({json:{...slate,premiumSignals:role==='paid'}})
if(u.pathname==='/api/public/signal-records'){
count++
if((await r.request().allHeaders()).cookie)throw Error('unexpected cookie')
if(fail)return r.fulfill({status:503,json:{}})
return r.fulfill({json:{guest:true,ok:true,kingIncludesReplay:true,from:'2026-12-20',to:'2026-12-28',king:{hits:10,misses:2,decided:12},queen:{hits:13,misses:count-1,decided:12+count}}})
}
return r.continue()
})
const p=await c.newPage();p.setDefaultTimeout(8000)
await p.goto(origin+(role==='guest'?'/':'/dashboard#/?member=court-kings'),{waitUntil:'domcontentloaded'})
await p.locator('.cks-grid').first().waitFor()
for(const width of [1440,390]){
await p.setViewportSize({width,height:940});await p.waitForTimeout(1400)
const strip=p.locator('.ck-prog3d-extras');
if(role==='guest'){assert.equal(count,0);assert.equal(await strip.count(),0);continue}
await strip.locator('.is-hit').first().waitFor({state:'attached'})
assert.deepEqual(await strip.locator('.is-hit').allTextContents(),['Hits 13','Hits 10'])
assert.deepEqual(await strip.locator('.is-miss').allTextContents(),['Misses 0','Misses 2'])
assert.doesNotMatch(await strip.locator('a').first().getAttribute('title'),/2026-12|\bET\b/)
for(const text of await strip.locator('a').allTextContents())assert.doesNotMatch(text,/2026-12|\bET\b|replay/i)
assert.match(await strip.locator('a').last().textContent(),/83\.3%/)
if(width===1440){assert.equal(await p.getByRole('button',{name:/^(King Props|Queen Alt Lines)$/i}).count(),role==='paid'?2:1);assert.equal(await p.getByRole('button',{name:/^Queen Alt Lines$/i}).count(),role==='paid'?1:0)}
}
if(role!=='guest'){
const tick=()=>p.evaluate(()=>{const now=Date.now();Date.now=()=>now+61000;window.dispatchEvent(new Event("ck:coins-change"))})
fail=true;await tick()
await p.locator('.ck-prog3d-extras .is-hit').first().waitFor({state:'detached'})
fail=false;await tick()
await p.locator('.ck-prog3d-extras .is-miss').first().waitFor({state:'attached'})
assert.equal(await p.locator('.ck-prog3d-extras .is-miss').first().textContent(),'Misses 2')
}
await c.close()
}
})
