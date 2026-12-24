import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
const root=resolve(new URL('..',import.meta.url).pathname);
const files=['challenge-center','leaderboard','bot','profile','settings','landing'];
const read=name=>readFileSync(resolve(root,'site',name),'utf8');
const styles=read('gemini/ck-emerald.css');
const {chromium}=await import('playwright').catch(()=>({}));
test('mobile-only shared header rule does not alter member dashboard or unrelated nav actions',()=>{
 const patch=styles.slice(styles.indexOf('/* Mobile shared page/public/landing headers:'));
 assert.match(patch,/@media \(max-width: 700px\)/);
 assert.match(patch,/\.ck-page-nav \.ck-page-brand/);
 assert.match(patch,/#ck-public-nav :is\(\.ck-public-brand, \.ck-site-brand\)/);
 assert.match(patch,/\.ck-main-nav \.ck-brand-word > div/);
 assert.match(patch,/font-size: 0 !important/);
 assert.doesNotMatch(patch.replace(/\/\*[\s\S]*?\*\//g,''),/\.mb-top|ck-nav-toggle|data-sign-out|\.ck-profile/);
});
test('actual shared route header markup at phone widths hides only duplicate lettering; nav accessibility and original image remain',{skip:!chromium},async()=>{
 const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/api/session'){res.statusCode=401;return res.end('{}');}
  const route=pathname.slice(1);
  if(files.includes(route)||route==='sign-in'){
   const html=route==='sign-in'?'':read(route+'.html');
   // Use the real first complete route header, source styles and navigation script; isolate from auth and analytics side effects.
   const header=html.match(/<header\b[^>]*class="ck-(?:page|main)-nav[^>]*>[\s\S]*?<\/header>/)?.[0]||'';
   const inlineStyles=(html.match(/<style\b[^>]*>[\s\S]*?<\/style>/g)||[]).join('');
   res.setHeader('Content-Type','text/html');return res.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/public-shell.css"><link rel="stylesheet" href="/gemini/ck-emerald.css">${inlineStyles}<style>/* Fixture equivalents of the existing landing Tailwind header utilities; no production override. */ .ck-main-nav .ck-nav-bar.px-4{padding-inline:16px;width:100%;min-height:64px;box-sizing:border-box}.ck-main-nav .ck-brand-word img.rounded-xl{border-radius:12px}.ck-main-nav .ck-brand-word img.border{border:1px solid rgba(52,211,153,.4);box-shadow:0 0 18px rgba(52,211,153,.28)}</style></head><body>${header}${route==='sign-in'?'<script src="/public-shell.js" defer></script>':''}<script src="/gemini/ck-nav.js" defer></script></body></html>`);
  }
  const p=resolve(root,'site','.'+pathname);if(!p.startsWith(resolve(root,'site')+'/')||!existsSync(p)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.png':'image/png','.webp':'image/webp'})[extname(p)]||'application/octet-stream');res.end(readFileSync(p));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 const origin=`http://127.0.0.1:${server.address().port}`;
 try{for(const width of [320,375,460,700,1280])for(const signedIn of ([320,375].includes(width)?[false,true]:[false]))for(const route of [...files,'sign-in']){
   const page=await browser.newPage({viewport:{width,height:800}});page.setDefaultTimeout(8000);
   await page.route('https://**/*',r=>r.abort());
   await page.route('**/api/session',r=>r.fulfill({status:signedIn?200:401,json:signedIn?{ok:true,user:{name:'Fixture member'}}:{}}));
   await page.goto(`${origin}/${route}`);
   if(signedIn&&route!=='sign-in')await page.evaluate(()=>{document.querySelectorAll('[data-signed-out]').forEach(el=>el.hidden=true);document.querySelectorAll('[data-signed-in]').forEach(el=>el.hidden=false);document.querySelectorAll('[data-profile-name]').forEach(el=>el.textContent='COURT-K...');});
   const brand=page.locator('.ck-page-brand,.ck-main-nav .ck-brand-word,#ck-public-nav .ck-public-brand').first();await brand.waitFor();
   const actual=await brand.evaluate(el=>{const img=el.querySelector('img'),div=el.querySelector(':scope > div');return {text:el.textContent.replace(/\s+/g,' ').trim(),font:parseFloat(getComputedStyle(el).fontSize),clip:div&&getComputedStyle(div).clipPath,image:img.getBoundingClientRect().height,loaded:img.naturalWidth>0,logoWidth:img.getBoundingClientRect().width,border:getComputedStyle(img).borderTopWidth,radius:getComputedStyle(img).borderTopLeftRadius,shadow:getComputedStyle(img).boxShadow,bg:getComputedStyle(img).backgroundColor,src:img.getAttribute('src'),width:el.getBoundingClientRect().width};});
   assert.match(actual.text,/COURT KINGZ/i,`${route} has accessible brand text`);
   assert.equal(actual.src,'/brand/ck-logo.png');assert.equal(actual.loaded,true);if(route==='landing'){const target=Math.max(46,Math.min(55,width*.164-6.5));assert.ok(Math.abs(actual.image-target)<.15);assert.ok(Math.abs(actual.logoWidth/actual.image-309/227)<.02);assert.equal(actual.border,'0px');assert.equal(actual.radius,'0px');assert.equal(actual.shadow,'none');assert.equal(actual.bg,'rgba(0, 0, 0, 0)');}
   else if(route==='leaderboard'){const target=width>900?94:width>700?70.5:Math.max(69,Math.min(71.25,width*.168));assert.ok(Math.abs(actual.image-target)<.15, `leaderboard width ${width}: logo ${actual.image}`);assert.ok(Math.abs(actual.logoWidth/actual.image-309/227)<.02);}
   // Challenge Center draws the same-size logo larger with a transform (owner request, 24 Dec 2026): layout size must not change.
   else if(route==='challenge-center'){const scale=width<=380?1.2:1.3;assert.ok(Math.abs(actual.image/scale-await brand.locator('img').evaluate(i=>parseFloat(getComputedStyle(i).height)))<.15,`challenge-center width ${width}: drawn ${actual.image}`);assert.ok(actual.image/scale>=45.9&&actual.image/scale<=47.6);}
   else assert.ok(actual.image>=45.9&&actual.image<=47.6,`${route} width ${width}: logo ${actual.image}`);
   if(route==='landing')assert.equal(actual.clip,'inset(50%)');else assert.equal(actual.font,0,`${route} duplicate direct text width ${width}`);
   if(width<=700)assert.ok(actual.width<=(route==='leaderboard'?104:80),`${route} brand width ${actual.width}`);
   assert.match(await brand.ariaSnapshot(),/Court Kingz/i);
   if(width<=700){if(route==='landing'||route==='leaderboard'){const geometry=await brand.evaluate(el=>{const box=el.getBoundingClientRect(),controls=[...document.querySelectorAll('.ck-main-nav .ck-profile-chip,.ck-main-nav .ck-nav-toggle,.ck-main-nav .ck-tiffany-alert-bell,.ck-main-nav [data-signed-out]')].filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').map(x=>x.getBoundingClientRect());return {right:box.right,end:Math.max(...controls.map(x=>x.right)),first:Math.min(...controls.map(x=>x.left))};});assert.ok(geometry.right<=geometry.first+1,`logo overlaps controls at ${width}`);assert.ok(geometry.end<=width+1,`controls overflow at ${width} signedIn=${signedIn} geometry=${JSON.stringify(geometry)}`);}
   const toggle=page.locator('.ck-nav-toggle:visible');await toggle.waitFor();await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');await page.keyboard.press('Escape');assert.equal(await toggle.getAttribute('aria-expanded'),'false');}
   if(process.env.ARTIFACT_DIR&&width===375)await page.screenshot({path:`${process.env.ARTIFACT_DIR}/shared-header-${route}-375-${signedIn?'member':'guest'}.png`});
   await page.close();
 }}finally{await browser.close();await new Promise(r=>server.close(r));}
});
