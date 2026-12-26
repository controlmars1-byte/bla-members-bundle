import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { APPROVED_NATIVE_PORTRAITS as NATIVE, nativePortraitFor } from '../site/court-kings/approved-native-portraits.mjs';
import { MESHY_HEADS } from '../site/court-kings/meshy-heads.mjs';
import { renderStarCrown } from '../site/court-kings/star-crown.mjs';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
let chromium, devices;
try { ({ chromium, devices } = require('playwright')); }
catch (error) { if (process.env.CI || error.code !== 'MODULE_NOT_FOUND') throw error; }
const sha = b => createHash('sha256').update(b).digest('hex');
const art = p => readFile(new URL('../site/court-kings/heads/' + p.nba + '.' + p.sha256.slice(0, 16) + '.png', import.meta.url));
const served = p => readFile(new URL('../site' + p.path, import.meta.url));
const pngPixel = (im, x, y) => [...im.data.subarray((Math.floor(y) * im.width + Math.floor(x)) * 4, (Math.floor(y) * im.width + Math.floor(x)) * 4 + 4)];

test('58 audited portrait pairs only; none replace or collide with the existing legacy inventory', () => {
  assert.equal(NATIVE.length, 58);
  for (const column of ['nba','espn','sha256','path']) assert.equal(new Set(NATIVE.map(r=>r[column])).size,58);
  assert.equal(Object.keys(MESHY_HEADS).length,136);
  const legacy = new Set(Object.values(MESHY_HEADS));
  const [a,b] = NATIVE;
  for (const entry of NATIVE) {
    assert.equal(legacy.has(entry.nba), false);
    assert.match(entry.path, /^\/court-kings\/heads\/[1-9]\d{5,6}\.[a-f0-9]{16}\.webp$/);
    assert.equal(nativePortraitFor({ nbaPlayerId: +entry.nba }), entry);
    assert.equal(nativePortraitFor({ nbaStats: { nbaPlayerId: entry.nba } }), entry);
    assert.equal(nativePortraitFor({ espnPlayerId: +entry.espn }), entry);
    assert.equal(nativePortraitFor({ nbaPlayerId: entry.nba, espnPlayerId: entry.espn }), entry);
  }
  for (const row of [
    {player:'Victor Wembanyama',team:'SAS'},
    {nbaPlayerId:a.nba,espnPlayerId:b.espn},
    {nbaPlayerId:b.nba,espnPlayerId:a.espn},
    {nbaStats:{nbaPlayerId:b.nba},nbaPlayerId:a.nba},
    {nbaPlayerId:'0'+a.nba,espnPlayerId:a.espn},
    {nbaPlayerId:[a.nba],espnPlayerId:a.espn},
    {espnPlayerId:0,nbaPlayerId:a.nba},
    {espnPlayerId:'999999999999'},
  ]) assert.equal(nativePortraitFor(row),null);
});

test('all 58 files match their native PNG bytes and retain original content credentials', async () => {
  for (const row of NATIVE) {
    const bytes=await art(row);
    assert.equal(sha(bytes),row.sha256,row.nba);
    const png=PNG.sync.read(bytes,{checkCRC:true});
    assert.equal(png.width,png.height);
    assert.ok(png.width>=256&&bytes[25]===6,'native RGBA: '+row.nba);
    let off=8, caBX=false;
    while(off<bytes.length){
      const n=bytes.readUInt32BE(off),k=bytes.toString('ascii',off+4,off+8);
      if(k==='caBX'){const chunk=bytes.subarray(off+8,off+8+n);caBX=chunk.includes(Buffer.from('c2pa'))&&chunk.includes(Buffer.from('jumb'));}
      off+=n+12;
    }
    assert.equal(off,bytes.length);
    assert.ok(caBX,'native provenance: '+row.nba);
  }
});

test('actual board avatar and production static serving: 58 exact-green frames on phone and desktop', {
  skip: !chromium && 'Install Playwright for local browser assertions (mandatory in CI)', timeout: 120000
}, async t => {
  const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');
  const port=probe.address().port, origin='http://127.0.0.1:'+port;
  await new Promise(done=>probe.close(done));
  const disk=await mkdtemp(join(tmpdir(),'ck-native-avatar-'));
  t.after(()=>rm(disk,{recursive:true,force:true}));
  const server=spawn(process.execPath,['server.mjs'],{env:{
    PATH:process.env.PATH,NODE_ENV:'test',PORT:String(port),SITE_ORIGIN:origin,
    SESSION_SECRET:randomBytes(36).toString('base64url'),BLA_DATA_DIR:disk,
    BLA_LADDER_NO_TIMER:'1',BLA_BLT_NO_TIMER:'1',WHOP_TEST_PAID_EMAILS:'*@example.com',
    DATA_SEED:gzipSync(JSON.stringify({kv:{},career:{startDate:'2026-12-01',startBankroll:100,bets:[]}})).toString('base64'),
  },stdio:'ignore'});
  t.after(async()=>{if(server.exitCode===null&&server.signalCode===null){const done=once(server,'exit');server.kill();await done;}});
  let up=false;
  for(let i=0;i<120;i++){
    if(server.exitCode!==null)throw Error('local site closed during startup');
    if(await fetch(origin+NATIVE[0].path).then(r=>r.ok,()=>false)){up=true;break;}
    await new Promise(r=>setTimeout(r,80));
  }
  assert.ok(up,'local site startup');
  assert.equal((await fetch(origin+'/court-kings/board.js')).status,404,'member board is private to signed-in members');
  for(const p of NATIVE){
    const res=await fetch(origin+p.path);
    assert.equal(res.status,200,p.nba);
    assert.equal(res.headers.get('content-type'),'image/webp');
    const body=Buffer.from(await res.arrayBuffer());
    assert.equal(sha(body),p.webp,p.nba);
    assert.ok(body.length<200000,'optimized size '+p.nba);
    assert.equal(sha(await served(p)),p.webp,p.nba);
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  t.after(()=>browser.close());
  const oldFixtures=[
    {x:'legacy-tatum',player:'Jayson Tatum',espnPlayerId:'4065648'},
    {x:'legacy-bassey',player:'Charles Bassey'},
    {x:'unknown',player:'Not staged',espnPlayerId:'123'},
  ];
  const rows=NATIVE.map((r,i)=>({
    x:'native-'+r.nba,player:'Player '+r.nba,
    ...(i%3===0||renderStarCrown({espnPlayerId:r.espn})?{nbaPlayerId:r.nba,espnPlayerId:r.espn}:i%3===1?{espnPlayerId:r.espn}:{nbaStats:{nbaPlayerId:r.nba}}),
  })).concat(oldFixtures);
  const html=`<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><style>body{margin:15px;background:#142623;color:white}.fixture{display:inline-grid!important;position:relative!important;justify-items:center;min-width:88px;min-height:0!important;width:auto!important;height:auto!important;margin:6px;padding:0!important;vertical-align:top;gap:5px}.fixture b{font:10px system-ui}</style><main id="fixture" class="cks-root"></main><script type="module">
import {renderPlayerAvatar} from '/court-kings/board.js';
const rows=${JSON.stringify(rows)};
fixture.innerHTML=rows.map((r,i)=>'<div class="fixture '+(r.x.startsWith('native-')?(i%2?'cks-mcard':'cks-bcard'):'')+'" id="'+r.x+'"><b>'+r.x+'</b>'+renderPlayerAvatar(r,i%2?'cks-avatar-sm':'cks-avatar-lg')+'</div>').join('');
for(const i of document.images)i.loading='eager';
</script></html>`;
  for(const [kind,setup] of [
    ['phone',{...devices['Pixel 7'],viewport:{width:393,height:780},deviceScaleFactor:1}],
    ['desktop',{viewport:{width:1280,height:900},deviceScaleFactor:1}],
  ]){
    const context=await browser.newContext({...setup,reducedMotion:'reduce'});
    const signup=await context.request.post(origin+'/api/auth/signup',{headers:{origin},data:{email:`portrait-${kind}@example.com`,displayName:`Portrait ${kind}`,password:'fixture-only-portrait-pass'}});
    assert.equal(signup.status(),201,'synthetic signed-in member');
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==origin||u.pathname==='/api/court-kings/headshot')return route.abort();
      if(u.pathname==='/__avatar_fixture')return route.fulfill({contentType:'text/html',body:html});
      if(u.pathname==='/court-kings/board.js'){
        const response=await route.fetch();
        return route.fulfill({contentType:'text/javascript',body:await response.text()+'\nexport {renderPlayerAvatar};\n'});
      }
      return route.continue();
    });
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/__avatar_fixture');
    await page.waitForFunction(count=>document.querySelectorAll('.cks-avatar-native-img').length===count,NATIVE.length);
    await page.evaluate(async()=>{
      await Promise.all([...document.querySelectorAll('.cks-avatar-native-img,.cks-avatar-meshy-img')].map(img=>img.decode()));
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
    const observed=await page.evaluate(rows=>{
      return rows.map(row=>{
        const el=document.getElementById(row.x).querySelector('.cks-avatar');
        const img=el.querySelector('img'), cs=getComputedStyle(el), ic=img&&getComputedStyle(img);
        return {
          id:row.x,rect:el.getBoundingClientRect().toJSON(),imageRect:img?.getBoundingClientRect().toJSON(),
          native:el.classList.contains('cks-avatar-native'),src:img?.getAttribute('src'),
          bg:cs.backgroundColor,border:cs.borderTopWidth,borderColor:cs.borderTopColor,borderStyle:cs.borderTopStyle,
          radius:cs.borderTopLeftRadius,clip:ic?.clipPath,filter:ic?.filter,
          crown:el.querySelectorAll('.cks-avatar-star-crown').length,
          crownRect:el.querySelector('.cks-avatar-star-crown')?.getBoundingClientRect().toJSON(),
          imgWidth:img?.naturalWidth,
        };
      });
    },rows);
    assert.deepEqual(errors,[]);
    const green=[28,81,63,255];
    for(const [i,p] of NATIVE.entries()){
      const v=observed[i],box=v.rect,img=v.imageRect;
      assert.equal(v.native,true,p.nba);
      assert.equal(v.src,p.path);
      assert.equal(box.width,box.height,p.nba);
      assert.deepEqual([v.bg,v.border,v.borderColor,v.borderStyle,v.radius,v.clip,v.filter],
        ['rgb(28, 81, 63)','2px','rgb(11, 13, 18)','solid','22%',`inset(${p.clip}%)`,'none'],p.nba);
      assert.ok(v.imgWidth>=256);
      assert.equal(v.crown,renderStarCrown(rows[i])?1:0,'preserves existing crown '+p.nba);
      const asset=PNG.sync.read(await art(p));
      // Full-page captures can leave eagerly-decoded offscreen images unpainted in Chromium.
      // Scroll each card into view and sample its individual rendered element instead.
      const card=page.locator('#'+v.id+' .cks-avatar');
      await card.evaluate(async el=>{
        el.scrollIntoView({block:'center',behavior:'instant'});
        await el.querySelector('img').decode();
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      });
      const screen=PNG.sync.read(await card.screenshot({animations:'disabled'}));
      const sample=(x,y)=>pngPixel(screen,screen.width*x,screen.height*y);
      const outer=[[.3,.12],[.4,.12],[.5,.12],[.6,.12],[.7,.12],[.12,.23],[.12,.33],[.12,.43],[.88,.23],[.88,.33],[.88,.43]];
      const greens=outer.filter(([x,y])=>{
        const px=box.x+box.width*x, py=box.y+box.height*y;
        const c=v.crownRect;
        if(c&&px>=c.left-1&&px<=c.right+1&&py>=c.top-1&&py<=c.bottom+1)return false;
        const ax=(px-img.x)/img.width,ay=(py-img.y)/img.height;
        if(ax>=0&&ax<1&&ay>=0&&ay<1){
          const xs=Math.floor(ax*asset.width),ys=Math.floor(ay*asset.height);
          // Only assert background samples away from antialiased subject edges.
          const spread=Math.ceil(2.5*asset.width/img.width);
          const offsets=[-spread,0,spread];
          if(offsets.some(dx=>offsets.some(dy=>xs+dx>=0&&xs+dx<asset.width&&ys+dy>=0&&ys+dy<asset.height&&pngPixel(asset,xs+dx,ys+dy)[3]!==0)))return false;
        }
        assert.deepEqual(sample(x,y),green,kind+' '+p.nba+' backing '+x+','+y);
        return true;
      });
      assert.ok(greens.length>=3,kind+' '+p.nba+' sampled clear green positions '+greens.length);
      const fs=[.36,.42,.48,.54,.60,.66];
      const bands=[.25,.32,.39,.46,.53,.60];
      const visible=fs.flatMap(x=>bands.map(y=>sample(x,y)))
        .filter(rgb=>rgb[0]>rgb[1]+8&&rgb[0]>rgb[2]+12);
      assert.ok(visible.length>=3,'painted face pixels '+kind+' '+p.nba);
    }
    const [tatum,bassey,unknown]=observed.slice(NATIVE.length);
    assert.deepEqual([tatum.src,tatum.native,tatum.crown,tatum.bg],['/court-kings/heads/1628369.webp',false,1,'rgb(47, 107, 79)']);
    assert.deepEqual([bassey.src,bassey.native,bassey.crown,bassey.bg],['/court-kings/heads/1629646.webp',false,0,'rgb(47, 107, 79)']);
    assert.deepEqual([unknown.src,unknown.native,unknown.crown],['/api/court-kings/headshot?id=123',false,0]);
    if(process.env.CK_NATIVE_PROOF_DIR){
      const height=await page.evaluate(()=>document.documentElement.scrollHeight);
      await page.setViewportSize({width:setup.viewport.width,height:height+20});
      await page.evaluate(async()=>{
        window.scrollTo(0,0);
        await Promise.all([...document.querySelectorAll('.cks-avatar-native-img')].map(img=>img.decode()));
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      });
      await page.screenshot({path:join(process.env.CK_NATIVE_PROOF_DIR,'boards-'+kind+'.png'),animations:'disabled'});
    }
    await context.close();
  }
});
