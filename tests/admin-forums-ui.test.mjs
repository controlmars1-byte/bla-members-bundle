// Actual signed-in roles in a synthetic disposable server: Forum admin-only, member Live Chat unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium }=await import('playwright').catch(()=>({chromium:null}));
const ROOT=fileURLToPath(new URL('../',import.meta.url));
test('Hub shows member Live Chat alone and the existing Forums only to verified admins', {skip:!chromium&&'Playwright required',timeout:90000},async t=>{
 const probe=createServer();await new Promise(r=>probe.listen(0,r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const origin='http://localhost:'+port,adminEmail='hub-admin@example.com';
 const server=spawn(process.execPath,['server.mjs'],{cwd:ROOT,env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',BLA_DATA_DIR:mkdtempSync(join(tmpdir(),'ck-admin-hub-')),PORT:String(port),SITE_ORIGIN:origin,SESSION_SECRET:randomBytes(36).toString('base64url'),ADMIN_EMAILS:adminEmail,WHOP_TEST_PAID_EMAILS:'*@example.com',BLA_LADDER_NO_TIMER:'1',BLA_NBA_SCOREBOARD_URL:'http://127.0.0.1:9/none.json',DATA_SEED:gzipSync(JSON.stringify({career:{startDate:'2026-12-01',startBankroll:100,bets:[]},kv:{'members/index':[]}})).toString('base64')}});
 t.after(()=>server.kill('SIGKILL'));let out='';server.stdout.on('data',d=>out+=d);server.stderr.on('data',d=>out+=d);
 for(let i=0;i<300&&!out.includes('members server up');i++)await new Promise(r=>setTimeout(r,50));assert.match(out,/members server up/);
 const browser=await chromium.launch();t.after(()=>browser.close().catch(()=>{}));
 for(const [email,admin] of [['hub-member@example.com',false],[adminEmail,true]]){
   const signup=await fetch(origin+'/api/auth/signup',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email,displayName:admin?'Hub Admin':'Hub Member',password:'correct-horse'})});
   assert.equal(signup.status,201,await signup.clone().text());
   const cookie=signup.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
   const setup=await fetch(origin+'/api/account/welcome-setup',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({username:admin?'ForumAdmin':'ForumMember',coins:500,pct:2,aiPrompt:'Synthetic admin forum access test.'})});assert.equal(setup.status,200);
   assert.equal((await(await fetch(origin+'/api/profile',{headers:{cookie}})).json()).admin,admin);
   assert.equal((await(await fetch(origin+'/api/notifications',{headers:{cookie}})).json()).forumAdmin,admin);
   const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:900}});
   await context.addCookies(signup.headers.getSetCookie().map(s=>{const [name,...v]=s.split(';')[0].split('=');return{name,value:v.join('='),url:origin};}));
   // Seed only a stale saved Forum tab; access must be derived from the verified server role.
   await context.addInitScript(()=>sessionStorage.setItem('bla.forum','lines'));
   const page=await context.newPage(),requests=[];
   page.on('request',r=>{const u=new URL(r.url());if(u.origin===origin&&u.pathname.startsWith('/api/forum'))requests.push(u.pathname);});
   await page.goto(origin+'/hub#/?member=forums');
   const hub=page.getByTestId('forums');await hub.waitFor();
   if(admin){
     await hub.getByRole('button',{name:'Line comparing',exact:true}).waitFor();
     await page.waitForFunction(()=>!!document.querySelector('[data-testid="forum-new"]'));
   }else{
     await page.getByTestId('live-chat').waitFor();
     assert.equal(await hub.getByRole('button',{name:'Line comparing',exact:true}).count(),0);
     assert.equal(await hub.getByRole('button',{name:"+EV pick'em",exact:true}).count(),0);
     assert.equal(await hub.getByRole('button',{name:'Middling',exact:true}).count(),0);
     assert.equal(await page.getByTestId('forum-new').count(),0);
     assert.equal(requests.length,0,'ordinary member UI cannot request Forum');
   }
   assert.ok(await hub.getByRole('button',{name:'Live +EV chat',exact:true}).isVisible());
   // Use the existing actual desktop Settings navigation; direct nested hash is not a public route.
   await page.setViewportSize({width:1280,height:900});await page.goto(origin+'/dashboard#/?member=court-kings');
   await page.locator('.mb-side-i').filter({hasText:'Settings'}).click();await page.getByTestId('settings-tab-tools').click();
   assert.equal(await page.getByTestId('admin-forum-nav').count(),admin?1:0);
   assert.equal(await page.getByTestId('lolnba-nav').count(),admin?1:0);
   if(admin)assert.equal(await page.getByTestId('admin-forum-nav').getAttribute('href'),'/hub#/?member=forums');
   await page.goto(origin+'/settings');
   if(admin){await page.getByTestId('standalone-admin-forum').waitFor();assert.ok(await page.getByTestId('standalone-admin-games').isVisible());}
   else{assert.equal(await page.getByTestId('standalone-admin-forum').isVisible(),false);assert.equal(await page.getByTestId('standalone-admin-games').isVisible(),false);}
   await context.close();
 }
 const guest=await browser.newContext({serviceWorkers:'block'});const page=await guest.newPage();await page.goto(origin+'/hub#/?member=forums');
 assert.equal(await page.getByTestId('live-chat').count(),0);assert.equal(await page.getByTestId('forum-new').count(),0);await guest.close();
});
