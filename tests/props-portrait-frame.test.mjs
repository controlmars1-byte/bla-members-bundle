import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const css=readFileSync(new URL('../site/court-kings/board.css',import.meta.url),'utf8');
const marker='/* Props player photos: owner-approved 1.3× frames';
const start=css.indexOf(marker);
assert.ok(start>0);
const endMarker='/* End Props player photos 1.3× */';
const end=css.indexOf(endMarker,start)+endMarker.length;
assert.ok(end>start);
const before=css.slice(0,start)+css.slice(end);
const scoped=css.slice(start,end);
const require=createRequire(import.meta.url);
let chromium;
try {({chromium}=require('playwright'))} catch(e) {if(process.env.CI||e.code!=='MODULE_NOT_FOUND')throw e}

test('portrait expansion is scoped to actual Props/stat avatars; only decorative star crown is hidden',()=>{
  assert.equal(scoped.match(/display: none !important;/g)?.length,1);
  assert.match(scoped,/\.cks-avatar-star-crown[\s\S]*display: none !important/);
  assert.match(scoped,/\.cks-inline-top50/);
  assert.match(scoped,/article\.cks-bcard, article\.cks-mcard, tr\.cks-row/);
  assert.match(scoped,/\.cks-drawer\.cks-breakdown-royal \.cks-drawer-hero/);
  assert.doesNotMatch(scoped,/\.cks-king-badge|\.cks-card-crown|\.cks-qualified-king-mural|\.cks-crown-ico|\.mb-/);
  assert.match(scoped,/object-fit: contain;\s*object-position: center;/);
  assert.match(scoped,/width: 98\.8px; height: 98\.8px/);
  assert.match(scoped,/width: 171\.6px; height: 202\.8px/);
  assert.match(scoped,/width: 153\.4px; height: 184\.6px/);
  assert.match(scoped,/width: 135\.2px !important; height: 135\.2px !important/);
  assert.match(scoped,/clamp\(91px,24\.7vw,126\.1px\)/);
});

const img='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 160"><rect width="100" height="160" fill="#2f6b4f"/><rect x="38" y="1" width="24" height="8" fill="#f8a02c"/><rect x="38" y="151" width="24" height="8" fill="#14b6ed"/><ellipse cx="50" cy="65" rx="30" ry="41" fill="#f4c19a"/></svg>');
const square='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><ellipse cx="60" cy="54" rx="31" ry="39" fill="#f4c19a"/></svg>');
const crown='<svg class="cks-avatar-star-crown" aria-hidden="true" viewBox="0 0 10 8"><path d="M0 0L5 4L10 0V8H0Z" fill="#f5cb54"/></svg>';
const badge='<span class="cks-king-badge"><svg class="cks-king-crown" viewBox="0 0 10 10"><path d="M1 1H9V9H1Z"/></svg>King Signal</span>';
function avatar(size='',native=false,crowned=true){
  return '<span class="cks-avatar '+size+(native?' cks-avatar-native':' cks-avatar-meshy')+'" aria-hidden="true"'+(native?' style="--cks-native-pad:3%;--cks-native-clip:1%;--cks-native-y:0%"':'')+'><span class="cks-avatar-fallback">JT</span><img class="cks-avatar-img '+(native?'cks-avatar-native-img':'cks-avatar-meshy-img')+'" src="'+(native?square:img)+'" alt="">'+(crowned?crown:'')+'</span>';
}
function identity(size='',native=false,kind='plain'){
 const a=avatar(size,native,kind!=='normal');
 return '<div class="cks-player-cell">'+(kind==='king'?'<span class="cks-avatar-with-king">'+a+'<img class="cks-qualified-king-mural" alt="King Signal" src="'+square+'"></span>':a)+'<div class="identity"><div class="cks-player-name"><span>Shai Gilgeous-Alexander</span>'+badge+'</div><div class="cks-prop-line">Over 24.5 Points</div></div></div>';
}
function content(surface,native,kind){
  let root;
  if(surface==='beginner'||surface==='mobile')root='<main class="cks-root"><article class="'+(surface==='beginner'?'cks-bcard':'cks-mcard')+(kind==='king'?' is-king-signal':'')+'"><div class="'+(surface==='beginner'?'cks-bcard-head':'cks-mcard-top')+'">'+identity(surface==='beginner'?'cks-avatar-lg':'',native,kind)+'</div><div class="cks-score-val">65</div><button class="cks-btn">Add</button></article></main>';
  else if(surface==='table')root='<main class="cks-root"><div class="cks-table-wrap"><table class="cks-table"><thead><tr><th>#</th><th>Player</th><th>DvP</th><th>Zone</th><th>Pace</th><th>Form</th><th>Score</th><th>Add</th></tr></thead><tbody><tr class="cks-row"><td>1</td><td>'+identity('',native,kind)+'</td><td>4</td><td>N/A</td><td>+2</td><td>7</td><td>65</td><td><button class="cks-btn">Add</button></td></tr></tbody></table></div></main>';
  else if(surface==='top50')root='<main class="cks-root"><section class="cks-inline-top50"><div class="cks-inline-top50-scroll"><table class="cks-table"><tbody><tr><td>1</td><td>'+identity('cks-avatar-sm',native,kind)+'</td><td>LAL</td><td>30</td></tr></tbody></table></div></section></main>';
  else if(surface==='drawer')root='<main class="cks-filters-portal"><aside class="cks-drawer cks-breakdown-royal is-mobile-open" aria-label="Prop breakdown"><div class="cks-drawer-hero"><div class="cks-drawer-hero-top">'+badge+'</div><div class="cks-drawer-hero-main">'+identity('cks-avatar-lg',native,kind)+'</div><div class="cks-breakdown-heat" aria-label="Score 65"></div><button class="cks-btn">Add</button></div></aside></main>';
  else if(surface==='outside')root='<main class="cks-root"><section id="non-props-slip">'+identity('cks-avatar-sm',native,kind)+'</section></main>';
  return '<!doctype html><html class="ck-auth-on" data-ck-mode="pro"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>*,*::before,*::after{box-sizing:border-box}body{margin:8px}.cks-root{width:100%;max-width:100%}</style><style id="board-css"></style></head><body>'+root+'</body></html>';
}
async function measure(page){
  return page.evaluate(()=>{
    const a=document.querySelector('.cks-avatar'),i=a.querySelector('img'),c=a.querySelector('.cks-avatar-star-crown'),name=document.querySelector('.identity'),b=document.querySelector('.cks-king-badge'),m=document.querySelector('.cks-qualified-king-mural');
    const box=e=>e?.getBoundingClientRect().toJSON();
    const ac=getComputedStyle(a),ic=getComputedStyle(i);
    return {layoutWidth:parseFloat(ac.width),layoutHeight:parseFloat(ac.height),avatar:box(a),image:box(i),name:box(name),badge:box(b),mural:box(m),fit:ic.objectFit,position:ic.objectPosition,bg:ac.backgroundColor,radius:ac.borderTopLeftRadius,clip:ic.clipPath,filter:ic.filter,src:i.getAttribute('src'),crown:c?getComputedStyle(c).display:null,body:document.documentElement.scrollWidth, viewport:innerWidth};
  });
}
const approx=(n,w,msg)=>assert.ok(Math.abs(n-w)<=0.6,msg+' got '+n+' want '+w);
test('real board.css cascade: 30% full-frame growth all relevant phone/desktop cases, star overlay off, status/art/sources unchanged', {skip:!chromium&&'Playwright unavailable locally; required in CI',timeout:120000},async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  await page.route('**/*',r=>r.request().url().startsWith('data:')?r.continue():r.abort());
  const cases=[];
  for(const width of [320,360,390,1440]){
    cases.push([width,'beginner',false,'king'],[width,'beginner',true,'plain'],[width,'drawer',false,'plain'],[width,'top50',false,'plain'],[width,'outside',false,'plain']);
    if(width<=760)cases.push([width,'mobile',false,'normal'],[width,'mobile',true,'plain']);
    else cases.push([width,'table',false,'king'],[width,'table',true,'normal']);
  }
  for(const [width,surface,native,kind] of cases){
    const tag=[width,surface,native?'native':'meshy',kind].join('/');
    await page.setViewportSize({width,height:940});
    await page.setContent(content(surface,native,kind));
    const set=async style=>page.evaluate(async s=>{
      document.getElementById('board-css').textContent=s;
      // The existing 0.2s mobile drawer entrance scales the entire sheet from .98 to 1.
      // Wait for finite animations to settle before testing painted client bounds.
      document.body.getBoundingClientRect();
      await Promise.all(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished.catch(()=>{})));
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    },style);
    await set(before);await page.locator('.cks-avatar .cks-avatar-img').evaluate(img=>img.decode());const old=await measure(page);
    assert.ok(old.avatar.width>0&&old.avatar.height>0,'visible fixture '+tag);
    await set(css);const v=await measure(page);
    if(surface==='outside'){
      approx(v.avatar.width,old.avatar.width,tag+' outside scope width');approx(v.avatar.height,old.avatar.height,tag+' outside scope height');
      assert.equal(v.fit,old.fit);assert.equal(v.crown,old.crown);continue;
    }
    approx(v.layoutWidth,old.layoutWidth*1.3,tag+' computed width');
    approx(v.layoutHeight,old.layoutHeight*1.3,tag+' computed height');
    approx(v.avatar.width,old.avatar.width*1.3,tag+' stable painted width');
    approx(v.avatar.height,old.avatar.height*1.3,tag+' stable painted height');
    assert.equal(v.fit,'contain',tag);assert.match(v.position,/50% 50%|center/,tag);
    assert.equal(v.src,old.src,tag);assert.equal(v.bg,old.bg,tag);assert.equal(v.radius,old.radius,tag);assert.equal(v.clip,old.clip,tag);assert.equal(v.filter,old.filter,tag);
    if(kind!=='normal')assert.equal(v.crown,'none',tag);
    assert.ok(v.badge?.width>0&&v.badge.height>0,tag+' unrelated King badge visible');
    if(kind==='king')assert.ok(v.mural?.width>0&&v.mural.height>0,tag+' qualified King graphic preserved');
    const within=v.image.left>=v.avatar.left-1&&v.image.right<=v.avatar.right+1&&v.image.top>=v.avatar.top-1&&v.image.bottom<=v.avatar.bottom+1;
    assert.ok(within,tag+' portrait content stays within box');
    if(surface==='beginner'||surface==='mobile'||surface==='drawer'){
      assert.ok(v.name.top>=v.avatar.bottom-2,tag+' player name does not overlap portrait');
      assert.ok(v.body<=Math.max(old.body,v.viewport)+1,tag+' no additional horizontal page spill');
    }else assert.ok(v.name.left>=v.avatar.right-1,tag+' player name remains beside portrait');
  }
});

