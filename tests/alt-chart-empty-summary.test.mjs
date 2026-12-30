import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const { chromium } = await import('playwright').catch(() => ({}));

test('the empty alternate log summary cannot fall back to the regular hit rate or beginner summary',()=>{
 const js=readFileSync(resolve(ROOT,'site/court-kings/board.js'),'utf8');
 assert.match(js,/evaluatedLogs\.length\s*\? '0\/0 decided'\s*: activeLineMode === 'alt'\s*\? 'Awaiting game logs'\s*: isBeginner\s*\? esc\(describeRecentTargetHistory\(selected\)\)\s*: selected\.hitPct/);
});

test('real Props chart toggles exact Over lines, excludes push/void/unavailable, and does not borrow the regular percentage after logs disappear', {skip:!chromium}, async()=>{
 const now=Date.now(), tip=new Date(now+86400000).toISOString();
 const logs=[17,18,25,26,30,null].map((stat,i)=>({date:new Date(now-(i+1)*86400000).toISOString().slice(0,10),minutes:i===4?0:32,opp:'DEN',stat,...(i===4?{void:true}:{})}));
 const id='fixture-alt-chart-accuracy';
 const prop={ id,player:'Chart Test Player',playerKey:'charttestplayer',team:'LAL',opp:'DEN',game:'DEN @ LAL',gameKey:'DEN-LAL',market:'pts',marketLabel:'Points',side:'over',line:25.5,decimalOdds:1.91,americanOdds:'-110',bookmaker:'Fixture',source:'Fixture',tipISO:tip,dvpRank:25,hitPct:25,l10Pct:25,logs,queenAltLine:{line:17.5,targetLine:17.85,reductionPct:31.4,decimalOdds:1.25,americanOdds:'-400',bookmaker:'Fixture'}};
 const slate={games:[{gameKey:'DEN-LAL',away:'DEN',home:'LAL',tipISO:tip,propCount:1}],counts:{},rosterPositions:{},espnPlayerIds:{},props:[prop],updated:new Date(now).toISOString()};
 const srv=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/fixture'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><body><header class="mb-top"></header><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script></body></html>');}
  if(path.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(path==='/api/court-kings/slate'?slate:{ok:true,players:[],items:[],entries:[],bets:[]}));}
  const file=resolve(ROOT+'/site','.'+path);
  if(!file.startsWith(ROOT+'/site/')||!existsSync(file)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'})[extname(file)]||'application/octet-stream');
  res.end(readFileSync(file));
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{
  for(const width of [320,390,1440]){
   delete prop.queenAltMedium;
   prop.logs=logs;prop.queenAltLine.line=17.5;
   const page=await browser.newPage({viewport:{width,height:900}});
   await page.addInitScript(()=>{localStorage.setItem('ck.experience.mode.v1','pro');localStorage.setItem('ck.experience.onboarding.v1','1');localStorage.setItem('ck.welcome.popup.v1','1');});
   await page.goto('http://127.0.0.1:'+srv.address().port+'/fixture');
   const trigger=page.locator('[data-act="view-details"][data-id="'+id+'"]:visible').first();
   await trigger.waitFor();await trigger.click();
   const drawer=page.locator('.cks-drawer.is-mobile-open');
   await drawer.waitFor();
   const rate=drawer.getByTestId('ck-l10-active-hitrate');
   assert.equal(await drawer.locator('.cks-l10-line').count(),2);
   assert.equal(await drawer.locator('.cks-l10-line.is-main[aria-pressed="true"]').count(),1);
   assert.equal(await drawer.getByTestId('ck-line-tiers').count(),0);
   const altLabel=mode=>drawer.locator('.cks-breakdown-slip-row [data-line-mode="'+mode+'"] .cks-gfx-word');
   assert.equal(await altLabel('alt').textContent(),'+ Add Alt');
   assert.equal(await rate.innerText(),'1/4 hit (25%)');
   await drawer.locator('.cks-l10-line.is-alt').click();
   assert.equal(await rate.innerText(),'3/4 hit (75%)');
   assert.equal(await drawer.locator('.cks-l10-bar.is-hit').count(),3);
   await drawer.locator('.cks-l10-line.is-main').click();
   assert.equal(await rate.innerText(),'1/4 hit (25%)');
   await drawer.locator('.cks-l10-line.is-alt').click();
   // Close while keeping the explicit selection and selected alt mode. Live refresh
   // replaces the current row; no state reset or fabricated stats.
   await drawer.locator('[data-act="close-drawer"]').first().click();
   await drawer.waitFor({state:'hidden'});
   prop.queenAltLine.line=18;
   await page.evaluate(()=>window.dispatchEvent(new Event('ck:live-refresh')));
   await page.waitForFunction(()=>document.querySelector('.cks-grid > .cks-drawer .cks-l10-line.is-alt')?.textContent.includes('18'));
   await trigger.click();await drawer.waitFor();
   assert.equal(await rate.innerText(),'2/3 hit (67%)');
   assert.equal(await drawer.locator('.cks-l10-bar.is-push').count(),1);
   await drawer.locator('[data-act="close-drawer"]').first().click();
   await drawer.waitFor({state:'hidden'});
   prop.logs=[];
   await page.evaluate(()=>window.dispatchEvent(new Event('ck:live-refresh')));
   await page.waitForFunction(()=>document.querySelector('.cks-grid > .cks-drawer [data-testid="ck-l10-active-hitrate"]')?.textContent.includes('Awaiting game logs'));
   await trigger.click();await drawer.waitFor();
   assert.equal(await rate.innerText(),'Awaiting game logs');
   // Independent Medium quote. A later withdrawal must require an explicit fresh choice.
   await drawer.locator('[data-act="close-drawer"]').first().click();
   await drawer.waitFor({state:'hidden'});
   prop.logs=logs;
   prop.queenAltLine.line=17.5;
   prop.queenAltMedium={line:21.5,side:'over',market:'pts',lowLine:17.5,regularLine:25.5,decimalOdds:1.45,
     americanOdds:'-222',bookmaker:'Second sportsbook',quoteId:'medium-35',source:'Fixture'};
   await page.evaluate(()=>window.dispatchEvent(new Event('ck:live-refresh')));
   await page.waitForFunction(()=>document.querySelector('.cks-grid > .cks-drawer [data-mode="medium"]'));
   await trigger.click();await drawer.waitFor();
   const tiers=drawer.getByTestId('ck-line-tiers');
   const medium=tiers.locator('[data-mode="medium"]');
   assert.deepEqual(await tiers.locator('button small').allTextContents(),['Low','Medium','Regular']);
   assert.deepEqual(await tiers.locator('button strong').allTextContents(),['17.5','21.5','25.5']);
   assert.match(await medium.getAttribute('aria-label'),/21\.5.*1\.45.*Second sportsbook/);
   assert.equal(await altLabel('alt').textContent(),'+ Add Low');
   await medium.click();
   assert.equal(await altLabel('medium').textContent(),'+ Add Medium');
   assert.equal(await medium.getAttribute('aria-pressed'),'true');
   assert.equal(await rate.innerText(),'2/4 hit (50%)');
   assert.equal(await drawer.locator('.cks-l10-line').count(),3);
   assert.equal(await drawer.locator('.cks-l10-line[aria-pressed="true"]').count(),1);
   assert.equal(await drawer.locator('.cks-l10-line.is-medium[aria-pressed="true"]').count(),1);
   assert.ok(await tiers.evaluate(e=>e.scrollWidth<=e.clientWidth+1 && [...e.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1)));
   const add=drawer.locator('.cks-breakdown-chart-slip-row [data-act="toggle-list"]');
   assert.equal(await add.getAttribute('data-line-mode'),'medium');
   if (process.env.CK_CARD_SCREENSHOTS) await tiers.screenshot({path:resolve(process.env.CK_CARD_SCREENSHOTS,'tiers-'+width+'.png')});
   for(const repriced of [true,false]){
     await drawer.locator('[data-act="close-drawer"]').first().click();
     await drawer.waitFor({state:'hidden'});
     if (repriced) prop.queenAltMedium.decimalOdds=1.53;
     else delete prop.queenAltMedium;
     await page.evaluate(()=>window.dispatchEvent(new Event('ck:live-refresh')));
     await page.waitForFunction(()=>document.querySelector('.cks-grid > .cks-drawer')?.textContent.includes('Medium changed'));
     await trigger.click();await drawer.waitFor();
     assert.equal(await add.isDisabled(),true);
     if(repriced){
       await medium.click();
       assert.equal(await add.isEnabled(),true);
     }else{
       assert.equal(await tiers.count(),0);
       await drawer.locator('.cks-l10-line.is-main').click();
       assert.equal(await add.isEnabled(),true);
     }
   }
   await page.close();
  }
 }finally{await browser.close();srv.close();}
});
