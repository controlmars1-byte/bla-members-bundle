import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
const root=resolve(new URL('..',import.meta.url).pathname);
const js=readFileSync(root+'/site/court-kings/board.js','utf8');
test('compact card actions preserve targets and do not change chart controls',()=>{
 assert.match(js,/cks-zones-action[^\n]+data-act="open-mobile-breakdown"[^\n]+>Zones<\/button>/);
 assert.equal((js.match(/cks-compact-slip/g)||[]).length,3);
 assert.doesNotMatch(js,/Math &amp; Zones/);
 assert.match(js,/data-testid="ck-chart-add-slip"/);
});
const {chromium}=await import('playwright').catch(()=>({}));
test('real Props board actions at phone and desktop sizes',{skip:!chromium},async()=>{
 const slate={games:[{gameKey:'MIA-MEM',away:'MIA',home:'MEM',tipISO:new Date(Date.now()+86400000).toISOString(),propCount:1}],counts:{},rosterPositions:{},espnPlayerIds:{},props:[{id:'fixture-points',player:'EXAMPLE Player',team:'MEM',opp:'MIA',game:'MIA @ MEM',gameKey:'MIA-MEM',market:'Points',side:'over',line:20.5,decimalOdds:2,tipUTC:new Date(Date.now()+86400000).toISOString(),tipISO:new Date(Date.now()+86400000).toISOString(),dvpRank:29,hits:7,misses:3,sampleSize:10,avgMinutes:32,logs:Array.from({length:5},(_,i)=>({date:new Date(Date.now()-(i+1)*86400000).toISOString().slice(0,10),opp:'EXA',minutes:32,stat:i<4?23:18})),zones:{rim:{fga:37,oppRank:26},paint:{fga:60,oppRank:28},midRange:{fga:40,oppRank:29},aboveArc:{fga:104,oppRank:28}}}],updated:new Date().toISOString()};
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://x').pathname;
  if(path==='/fixture'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><body style="margin:0;background:#06100c"><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script>');}
  if(path.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(path.endsWith('/slate')?slate:{props:[],items:[],players:[],entries:[],bets:[]}));}
  const p=resolve(root+'/site','.'+path);if(!p.startsWith(root+'/site/')||!existsSync(p)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp'})[extname(p)]||'application/octet-stream');res.end(readFileSync(p));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try{for(const [width,mode] of [[320,'pro'],[375,'pro'],[1440,'pro'],[1440,'beginner']]){
  const page=await browser.newPage({viewport:{width,height:900}});page.setDefaultTimeout(10000);page.on('pageerror',e=>console.error(e.message));
  await page.addInitScript(mode=>{localStorage.setItem('ck.experience.mode.v1',mode);localStorage.setItem('ck.experience.onboarding.v1','1');localStorage.setItem('ck.welcome.popup.v1','1');},mode);
  await page.route('https://**/*',r=>r.fulfill({json:{}}));
  await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
  const add=page.locator('.cks-compact-slip:visible').first();await add.waitFor().catch(async e=>{console.error((await page.locator('body').innerText()).slice(-5000));throw e});
  const matchup=page.getByTestId('ck-3d-game-card');
  assert.match(await matchup.innerText(),/MIA[\s\S]*MEM/);
  assert.match(await matchup.evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/);
  if(width>760&&mode==='beginner'){const card=page.locator('.cks-b3:visible').first();const text=await card.innerText();assert.match(text,/Matchup[\s\S]*Shot zones[\s\S]*80%\s*Last 5/i);assert.equal(await card.locator('.cks-pinned-checks').count(),0);assert.equal(await page.locator('.cks-grid > .cks-drawer').count(),0,'no side panel');}
  if(width<761){const reasons=page.locator('.cks-pinned-checks:visible').first();await reasons.waitFor();assert.equal(await reasons.getByText('Matchup',{exact:true}).count(),1);assert.equal(await reasons.getByText('Zones',{exact:true}).count(),1);assert.equal(await reasons.getByText('L5 80%',{exact:true}).getAttribute('title'),'L5 80% (4/5)');const threshold=reasons.locator('[data-check-kind=threshold]');assert.equal(await threshold.innerText(),'Score over 60');assert.equal(await threshold.evaluate(el=>getComputedStyle(el).clipPath),'inset(50%)');}
  if(width<761){const label=page.locator('.cks-mcard:visible .cks-mobile-heat-row > span');assert.equal(await label.innerText(),'Score Heat');assert.notEqual(await label.evaluate(el=>getComputedStyle(el).textShadow),'none');assert.doesNotMatch(await page.locator('.cks-mcard:visible .cks-mobile-heat-row b').innerText(),/\/100/);}
  const size=await add.boundingBox();assert.ok(size.height>=44&&size.width>=44);
  await add.focus();assert.equal(await add.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
  if(width<761){const zones=page.getByRole('button',{name:'Zones',exact:true});assert.equal(await zones.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');await zones.click();await page.locator('.cks-drawer.is-mobile-open').waitFor();await verifyShotZones(page);await page.keyboard.press('Escape');}
  if(width===1440&&mode==='pro')await verifyShotZones(page);
  await page.locator('body').click({position:{x:2,y:2}});
  if(process.env.ARTIFACT_DIR)await page.screenshot({path:`${process.env.ARTIFACT_DIR}/actions-${width}-${mode}.png`,fullPage:false});
  await add.click();
  assert.equal(await page.evaluate(async()=>{const {getCourtKingsSlipController}=await import('/court-kings/slip-drawer.js');return getCourtKingsSlipController().getState().items.length;}),1);
  await page.close();
 }}finally{await browser.close();await new Promise(r=>server.close(r));}
});

async function verifyShotZones(page){
 const badge=page.locator('.cks-graffiti-sz-pts:visible').first();await badge.waitFor();
 assert.ok(parseFloat(await badge.evaluate(el=>getComputedStyle(el).fontSize))>=22);
 assert.match(await badge.innerText(),/pts/);
 const zone=page.locator('.cks-zone-pill:not(:disabled):visible').first();await zone.click();
 assert.equal(await zone.getAttribute('aria-pressed'),'true');
 if(process.env.ARTIFACT_DIR)await badge.screenshot({path:`${process.env.ARTIFACT_DIR}/shot-zones-${page.viewportSize().width}.png`});
}
