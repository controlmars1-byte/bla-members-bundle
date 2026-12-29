// UI-only integration test on a synthetic origin. Run: node scripts/challenge-picker-browser.mjs
// Optional offline mirrors: CK_QA_TAILWIND_JS and CK_QA_THREE_JS point to the page's declared CDN assets.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const site=fileURLToPath(new URL('../site/',import.meta.url));
const origin='http://ladder.test';
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH || undefined,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const members=Array.from({length:14},(_,i)=>({id:'fixture-'+(i+1), displayName:'Test Member '+(i+1), rank:i+1, level:7, coins:50}));
const official={id:'tiffany_ai',displayName:'AI Tiffany',rank:0,level:6};
const expectedWrite={method:'POST',path:'/api/ladder/follow',query:'',type:'application/json',body:'{"action":"disable-auto-prepare"}'};
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
try{
  for(const [width,height,isMobile] of [[1280,800,false],[360,740,true]]){
    const ctx=await browser.newContext({viewport:{width,height},isMobile,hasTouch:isMobile,deviceScaleFactor:1});
    try{
      const page=await ctx.newPage(), writes=[], reads=[], errors=[];
      let signed=true, failFirstOff=true;
      let follow={following:true,target:'fixture-1',startCoins:100,coins:126,autoPrepare:true};
      const untouchedFollow={...follow,autoPrepare:false};
      const account={bankroll:421,started:true,startCoins:100,allowCopy:true};
      let state='full';
      page.on('pageerror',err=>errors.push(err.message));
      await ctx.route('**/*',async route=>{
        const req=route.request(), u=new URL(req.url());
        if(u.origin!==origin){
          const assets={
            'https://cdn.tailwindcss.com/':process.env.CK_QA_TAILWIND_JS,
            'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js':process.env.CK_QA_THREE_JS,
            'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js':process.env.CK_QA_THREE_JS,
          };
          if(Object.hasOwn(assets,u.href)) return assets[u.href]
            ? route.fulfill({path:assets[u.href],contentType:'text/javascript',headers:{'access-control-allow-origin':'*'}})
            : route.continue();
          return route.abort();
        }
        if(req.method()!=='GET') {
          const wire={method:req.method(),path:u.pathname,query:u.search,type:req.headers()['content-type'],body:req.postData()};
          writes.push(wire);
          if(!signed || JSON.stringify(wire)!==JSON.stringify(expectedWrite)) return route.fulfill({status:405,json:{}});
          if(failFirstOff){failFirstOff=false;return route.fulfill({status:503,json:{}});}
          follow={...follow,autoPrepare:false};
          return route.fulfill({json:{following:true,autoPrepare:false}});
        }
        if(u.pathname.startsWith('/api/')){
          reads.push(u.pathname);
          if(u.pathname==='/api/live-events') return route.fulfill({status:204,body:''});
          if(u.pathname==='/api/public/leaderboards'){
            if(state==='unavailable') return route.fulfill({status:503,json:{}});
            const rows=state==='empty'?[]:state==='changed'?members.slice(1):members;
            return route.fulfill({json:{ladderLeaders:[official,...rows.slice().reverse(),
              {id:'example',displayName:'Example without a rank',demo:true,rank:1}], tiffany:official,progress:[],activeClimbers:[],allTimeFinishers:[]}});
          }
          if(u.pathname==='/api/ladder/official') return route.fulfill({json:{level:6,days:[]}});
          if(u.pathname==='/api/session') return route.fulfill({status:signed?200:401,json:signed?{username:'Test Member'}:{}});
          if(u.pathname==='/api/ladder/follow') return route.fulfill({status:signed?200:401,json:signed?follow:{}});
          if(u.pathname==='/api/ladder/personal') return route.fulfill({status:signed?200:401,json:signed?account:{}});
          return route.fulfill({json:{}});
        }
        const path=resolve(site,'.'+(u.pathname==='/challenge-center'?'/challenge-center.html':u.pathname));
        if(!path.startsWith(site)) return route.abort();
        try{ return await route.fulfill({body:await readFile(path),contentType:types[extname(path)] || 'application/octet-stream'}); }
        catch {return route.fulfill({status:404,body:''});}
      });
      await page.goto(origin+'/challenge-center',{waitUntil:'load'});
      await page.waitForFunction(()=>document.querySelector('#hud-fps-tier')?.textContent.startsWith('Tier 6'));
      const picker=page.locator('[data-ladder-picker]'), member=picker.locator('select');
      const source=n=>picker.locator('[name="ladder-view-source"][value="'+n+'"]');
      const amount=n=>picker.locator('[name="ladder-view-coins"][value="'+n+'"]');
      assert.equal(await picker.getByRole('heading',{name:'Top 11 ladder leaderboard'}).count(),1);
      assert(await source('tiffany_ai').isChecked() && await amount(50).isChecked());
      assert(!(await member.isVisible()));
      await source('member').check();
      await page.waitForFunction(()=>document.querySelector('#ladder-top-member')?.options.length===12);
      assert.deepEqual(await member.locator('option').evaluateAll(opts=>opts.slice(1).map(o=>o.value)),members.slice(0,11).map(x=>x.id));
      await member.selectOption('fixture-1');
      for(const coins of [100,150,50,150]) {await amount(coins).check();assert(await amount(coins).isChecked());}
      await page.evaluate(()=>window.CKChallengeLadder.refresh());
      assert.equal(await member.inputValue(),'fixture-1'); assert(await amount(150).isChecked());
      await source('tiffany_ai').check(); assert(!(await member.isVisible()));
      await source('member').check(); assert.equal(await member.inputValue(),'fixture-1');
      const card=await picker.boundingBox(), canvas=await page.locator('#ladder-canvas').boundingBox();
      assert(card.x>=0 && card.x+card.width<=width+1 && card.height<400 && canvas.width>0);
      if(isMobile) assert(canvas.y>card.y+card.height); else assert(canvas.x>card.x+card.width);
      for(const input of await picker.locator('input').all()){ const box=await input.boundingBox();assert(box.width>=44 && box.height>=44); }
      if(process.env.CK_QA_CAPTURE) await picker.screenshot({path:resolve(process.env.CK_QA_CAPTURE,'ladder-picker-'+width+'.png')});
      const board=page.locator('[data-compact-leaderboard]');
      assert.equal(await board.getByRole('heading',{name:'Top 11 preview'}).count(),1);
      assert.equal(await board.locator('#challenge-rocket-lb tr').count(),11);
      assert.equal(await board.locator('#challenge-pro-lb tr').count(),15);
      await board.getByRole('tab',{name:'Professional Bettors'}).click();
      assert(await board.getByRole('heading',{name:'Top 15 preview'}).isVisible());
      await board.getByRole('tab',{name:'Ladder Challenge'}).click();
      assert(await board.getByRole('heading',{name:'Top 11 preview'}).isVisible());
      assert.equal(await page.locator('.ladder-follow-panel, #follow-member, #btn-follow-tiffany, #auto-prepare, #btn-start-ladder').count(),0);
      assert.equal(await board.getByRole('link',{name:'View Full Leaderboard'}).getAttribute('href'),'/leaderboard');
      assert.equal(await page.getByRole('heading',{name:'AI LADDER CHALLENGE PROPS'}).count(),1);
      if(isMobile) await page.locator('header.ck-page-nav [data-signed-out]').waitFor({state:'hidden'});
      const prefs=page.locator('[data-ladder-preferences]');
      assert(await prefs.isVisible());
      assert.equal(await page.locator('#header-balance').textContent(),'421');
      assert.equal(await picker.locator('[data-ladder-preferences]').count(),0);
      const off=prefs.getByRole('button',{name:'Turn off auto-preparation',exact:true});
      const status=prefs.locator('[data-ladder-auto-prep-status]');
      const optout=prefs.getByRole('link',{name:'Manage your active follow or opt out'});
      assert(!(await off.isVisible())); // Closed disclosure, no off control outside it.
      await prefs.locator('summary')[isMobile?'tap':'click']();
      assert(await off.isVisible());
      assert(await prefs.getByRole('button',{name:'Turn off sharing'}).isVisible());
      assert.equal(await optout.getAttribute('href'),'/leaderboard#lb-unfollow');
      assert.deepEqual(writes,[]); // Viewing, changing amounts, and opening preferences are read-only.
      if(process.env.CK_QA_CAPTURE) await prefs.screenshot({path:resolve(process.env.CK_QA_CAPTURE,'ladder-auto-off-before-'+width+'.png')});
      await off[isMobile?'tap':'click']();
      await page.getByText(/Could not confirm the change/).waitFor();
      assert(await off.isEnabled());
      assert(await off.isVisible());
      assert.deepEqual(writes,[expectedWrite]);
      await off[isMobile?'tap':'click']();
      await page.getByText(/Auto-preparation is off. You’re still following./).waitFor();
      assert(!(await off.isVisible()));
      assert(await optout.isVisible());
      assert.deepEqual(follow,untouchedFollow);
      assert.equal(await page.locator('#header-balance').textContent(),'421');
      if(process.env.CK_QA_CAPTURE) await prefs.screenshot({path:resolve(process.env.CK_QA_CAPTURE,'ladder-auto-off-confirmed-'+width+'.png')});
      await page.evaluate(()=>window.CKChallengeLadder.refresh());
      assert(!(await off.isVisible()));
      assert(await optout.isVisible());
      assert(await page.getByText(/You’re still following/).isVisible());
      assert.deepEqual(writes,[expectedWrite,expectedWrite]);
      for(const [next,label] of [['changed','Choose a member'],['empty','No ranked members yet'],['unavailable','Member rankings unavailable']]){
        state=next;await page.evaluate(()=>window.CKChallengeLadder.refresh());
        assert.equal(await member.inputValue(),'');assert.equal(await member.locator('option').first().textContent(),label);
        assert.equal(await member.isDisabled(),next!=='changed');
        assert(await amount(150).isChecked());
      }
      follow={following:false,target:null};
      await page.evaluate(()=>window.CKChallengeLadder.refresh());
      assert(await prefs.isVisible()); // A separate existing sharing preference can still be managed.
      assert(!(await off.isVisible()) && !(await optout.isVisible()));
      assert.equal(await status.textContent(),'');
      signed=false;
      await page.evaluate(()=>window.CKChallengeLadder.refresh());
      assert(!(await prefs.isVisible()));
      await page.locator('#stop-ladder-auto-prepare').evaluate(button=>button.click());
      assert(!reads.includes('/api/ladder/auto-slip'),'no slip data or preparation request');
      assert.deepEqual(writes,[expectedWrite,expectedWrite]);assert.deepEqual(errors,[]);
      console.log(width+'×'+height+': PASS; Top 11 + 50/100/150 stay read-only; explicit OFF body only; failed request retry; success preserves follow, coins and Opt Out; no control for guest or inactive follow; no slip requests.');
    }finally{await ctx.close();}
  }
}finally{await browser.close();}
