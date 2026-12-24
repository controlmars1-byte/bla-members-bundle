import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {ckOfficialLadderView} from '../site/ladder-official.mjs';
const ROOT=resolve(new URL('..',import.meta.url).pathname);
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright').catch(()=>({}));
const js=readFileSync(resolve(ROOT,'site/gemini/challenge-ladder.js'),'utf8');
const html=readFileSync(resolve(ROOT,'site/challenge-center.html'),'utf8');
test('only Tiffany list uses compact disclosure; original full card and member history are retained',()=>{
 assert.match(js,/renderCards\(lastThreeEl, tiffanyPropsCards\(off, verified\),[^;]+, true\)/);
 assert.match(js,/function renderCards\(el, cards, empty, compactTiffany = false\)/);
 assert.match(js,/\$\{cardHtml\(card\)\}/);
 assert.match(html,/#tiffany-last-three \.tiffany-compact-summary\s*\{[^}]*height: 68px/);
});
test('actual Challenge Center shows identical compact cards and native tap details, no API writes', {skip:!chromium}, async()=>{
 const live=ckOfficialLadderView();
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try {
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:900}});
    const origin='http://tiffany-compact.test',writes=[];
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin){
       if(u.hostname==='cdn.tailwindcss.com'&&process.env.CK_QA_TAILWIND_JS)return route.fulfill({path:process.env.CK_QA_TAILWIND_JS,contentType:'text/javascript'});
       return route.abort();
      }
      if(req.method()!=='GET'){writes.push(req.method());return route.fulfill({status:405,body:''});}
      if(u.pathname.startsWith('/api/')){
       if(u.pathname==='/api/live-events')return route.fulfill({status:204,body:''});
       const body=u.pathname==='/api/ladder/official'?live:u.pathname==='/api/public/leaderboards'?{ladderLeaders:[],progress:[],activeClimbers:[],allTimeFinishers:[]}:u.pathname==='/api/ladder/personal'?{bankroll:500}:{};
       return route.fulfill({json:body});
      }
      const p=resolve(ROOT+'/site','.'+(u.pathname==='/challenge-center'?'/challenge-center.html':u.pathname));
      if(!p.startsWith(ROOT+'/site/'))return route.abort();
      try{return route.fulfill({body:readFileSync(p),contentType:({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp','.png':'image/png'})[extname(p)]||'application/octet-stream'});}
      catch{return route.fulfill({status:404,body:''});}
    });
    await page.goto(origin+'/challenge-center');
    await page.locator('#tiffany-last-three .tiffany-compact-card').first().waitFor();
    const cards=page.locator('#tiffany-last-three .tiffany-compact-card');
    assert.equal(await cards.count(),10);
    const sizes=await cards.locator('summary').evaluateAll(els=>els.map(el=>{const b=el.getBoundingClientRect();return [b.width,b.height]}));
    assert.ok(sizes.every(([w,h])=>Math.abs(w-sizes[0][0])<1&&h===68));
    assert.ok(sizes[0][0]>100&&sizes[0][0]<=width);
    const day7=page.locator('[data-compact-day="7"]');
    assert.match(await day7.locator('summary').innerText(),/PENDING/);
    assert.match(await day7.locator('summary').innerText(),/L\. Dončić/);
    assert.match(await day7.locator('summary').innerText(),/A\. Reaves/);
    const full=day7.locator('[data-ladder-day="7"]');
    assert.equal(await full.isVisible(),false);
    await day7.locator('summary').click();
    assert.equal(await full.isVisible(),true);
    assert.match(await full.innerText(),/Luka Dončić/);assert.match(await full.innerText(),/Austin Reaves/);
    assert.match(await full.innerText(),/1\.15/);assert.match(await full.innerText(),/1\.24/);
    assert.match(await full.innerText(),/Combined SGM quote unavailable/);
    await day7.locator('summary').click();
    assert.equal(await full.isVisible(),false);
    const originalHeights=await cards.evaluateAll(els=>els.map(el=>{el.open=true;const card=el.querySelector('[data-ladder-day]');const height=card.getBoundingClientRect().height;el.open=false;return height;}));
    console.log('compact fixture',width,JSON.stringify({width:sizes[0][0],height:68,originalHeights}));
    assert.deepEqual(writes,[]);
    await page.close();
  }
 }finally{await browser.close();}
});
