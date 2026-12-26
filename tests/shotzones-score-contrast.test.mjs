import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
let chromium;try{({chromium}=require('playwright'));}catch{}
const boardCss=readFileSync(new URL('../site/court-kings/board.css',import.meta.url),'utf8');
const theme=readFileSync(new URL('../site/theme/ck-prism.css',import.meta.url),'utf8');
const rgba=s=>s.match(/\d+(?:\.\d+)?/g).map(Number);
const luminance=([r,g,b])=>[r,g,b].map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
test('rendered score pill stays solid and readable, all three semantic colors on real CSS desktop and mobile', {skip:!chromium}, async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 try {
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:850}});
  for(const style of ['g','d','c']){
   await page.setContent(`<html data-mb-style="${style}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${boardCss}</style><style>${theme}</style></head><body><section class="${width<761?'cks-filters-portal':'cks-root'}"><div class="${width<761?'cks-drawer is-mobile-open':''}"><div class="cks-card-box cks-graffiti-shotzones"><div class="cks-graffiti-sz-head"><span class="cks-graffiti-sz-pts cks-pos">+2.4 pts</span></div></div></div></section></body></html>`);
   const badge=page.locator('.cks-graffiti-sz-pts');
   for(const [cls,expected] of [['cks-pos','rgb(168, 255, 210)'],['cks-neg','rgb(255, 170, 160)'],['cks-neu','rgb(255, 227, 160)']]){
    const info=await badge.evaluate((el,cls)=>{el.className='cks-graffiti-sz-pts '+cls;const s=getComputedStyle(el);return {color:s.color,fill:s.webkitTextFillColor,background:s.backgroundColor,opacity:s.opacity,stroke:parseFloat(s.webkitTextStrokeWidth),text:el.textContent,font:parseFloat(s.fontSize)}},cls);
    assert.equal(info.color,expected,`${width}px/${style}/${cls}`);
    assert.equal(info.fill,expected);
    assert.equal(info.opacity,'1');
    assert.ok(info.stroke<=.5);
    assert.equal(info.text,'+2.4 pts');
    assert.ok(info.font>=22);
    assert.ok((luminance(rgba(info.color))+.05)/(luminance(rgba(info.background))+.05)>=7);
   }
  }
  await page.close();
 }
 }finally{await browser.close();}
});
