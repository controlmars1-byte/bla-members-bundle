import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { jokicPropsPortraitFor } from '../site/court-kings/jokic-props-portrait.mjs';
import { meshyHeadFor } from '../site/court-kings/meshy-heads.mjs';

const target='/court-kings/heads/203999-jokic-hoodie.bc3ab7464debaecb.webp';
const old='/court-kings/heads/203999.webp';
const surfaces=['beginner-card','pro-mobile-card','pro-desktop-row','props-top50','props-drawer'];
const jokic={player:'Nikola Jokić',team:'DEN',nbaPlayerId:203999,nbaStats:{nbaPlayerId:'203999'},espnPlayerId:'3112335'};
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=path=>readFile(new URL('../site'+path,import.meta.url));
test('only five explicitly scoped Props surfaces choose the approved Jokić portrait from exact nonconflicting IDs',()=>{
  for(const surface of surfaces){
    for(const ids of [{nbaPlayerId:203999},{nbaStats:{nbaPlayerId:'203999'}},{espnPlayerId:3112335},{nbaPlayerId:'203999',nbaStats:{nbaPlayerId:203999},espnPlayerId:'3112335'}])
      assert.deepEqual(jokicPropsPortraitFor({team:'DEN',...ids},surface),{path:target,pad:0,shift:0,clip:0});
    for(const row of [{team:'DEN',player:'Nikola Jokić'},{...jokic,team:'LAL'},{...jokic,team:undefined},{...jokic,nbaPlayerId:'0203999'},{...jokic,nbaPlayerId:['203999']},{...jokic,nbaStats:{nbaPlayerId:201939}},{...jokic,espnPlayerId:'3975'},{team:'DEN',nbaPlayerId:201939},{team:'DEN',espnPlayerId:'3112335',nbaPlayerId:0}])
      assert.equal(jokicPropsPortraitFor(row,surface),null);
  }
  for(const surface of ['',undefined,'slip','leaderboard','profile','global','mylist','watchlist','expanded']) assert.equal(jokicPropsPortraitFor(jokic,surface),null);
  assert.equal(meshyHeadFor('Nikola Jokić'),'203999');
});
test('exact authorized full-resolution WebP bytes; prior 203999 art remains separately intact',async()=>{
  const a=await bytes(target),b=await bytes(old);
  assert.equal(a.length,34704);
  assert.equal(sha(a),'bc3ab7464debaecbaebf54c3c3f842aeb179960ef9e785aef881a3a810a46def');
  assert.equal(a.toString('ascii',0,4),'RIFF');assert.equal(a.toString('ascii',8,16),'WEBPVP8 ');
  assert.equal(a.readUInt16LE(26)&0x3fff,1024);assert.equal(a.readUInt16LE(28)&0x3fff,1024);
  assert.equal(sha(b),'f26679a57ca7c4fa65e57f54f11868edd8b404a3b01da2305cdc39e6a639a859');
});
test('production board opts into exact resolver and only approved extra stat/drawer surfaces; old fallback unchanged',()=>{
  const board=readFileSync(new URL('../site/court-kings/board.js',import.meta.url),'utf8');
  assert.match(board,/austinPropsPortraitFor\(row, propsSurface\) \?\? curryPropsPortraitFor\(row, propsSurface\) \?\? jokicPropsPortraitFor\(row, propsSurface\)/);
  assert.match(board,/renderPlayerAvatar\(selected, 'cks-avatar-lg', 'props-drawer'\)/);
  assert.match(board,/renderPlayerAvatar\(\{ player: p.name, team: p.team, espnPlayerId: espnId, nbaStats: \{ nbaPlayerId: p.id \} \}, 'cks-avatar-sm', 'props-top50'\)/);
  assert.match(board,/renderPlayerAvatar\(item, 'cks-avatar-sm', 'props-drawer'\)/);
  assert.match(board,/const head = scoped \? null : meshyHeadFor\(row\?\.player \|\| row\?\.name\);/);
});

const require=createRequire(import.meta.url);
let chromium;
try {({chromium}=require('playwright'))} catch(e) {if(process.env.CI||e.code!=='MODULE_NOT_FOUND')throw e}
test('real renderer on phone/desktop serves the full Jokić export, hides only the photograph crown, preserves fallback on wrong ID', {skip:!chromium&&'Playwright required in CI',timeout:120000}, async t=>{
  const site=fileURLToPath(new URL('../site/',import.meta.url));
  const fixture=`<!doctype html><html class="ck-auth-on"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><main class="cks-root" id="root"></main><script type="module">
import {renderPlayerAvatar} from '/court-kings/board.js';
const row=${JSON.stringify(jokic)};
const choices=${JSON.stringify(surfaces)};
const wrap=(i,a)=>i===0?'<article class="cks-bcard" id="s0"><div class="cks-player-cell">'+a+'</div></article>':i===1?'<article class="cks-mcard" id="s1"><div class="cks-player-cell">'+a+'</div></article>':i===2?'<table class="cks-table"><tbody><tr class="cks-row" id="s2"><td>1</td><td><div class="cks-player-cell">'+a+'</div></td></tr></tbody></table>':i===3?'<section class="cks-inline-top50" id="s3"><div class="cks-player-cell">'+a+'</div></section>':'<aside class="cks-drawer cks-breakdown-royal is-mobile-open" id="s4"><div class="cks-drawer-hero"><div class="cks-player-cell">'+a+'</div></div></aside>';
root.innerHTML=choices.map((surface,i)=>wrap(i,renderPlayerAvatar(row,i===3?'cks-avatar-sm':i===0||i===4?'cks-avatar-lg':'',surface))).join('')+
'<div id="wrong">'+renderPlayerAvatar({...row,espnPlayerId:'3975'},'','beginner-card')+'</div>'+
'<div id="unscoped">'+renderPlayerAvatar(row,'cks-avatar-sm')+'</div>'+
'<div id="other">'+renderPlayerAvatar({player:'Jayson Tatum',team:'BOS',nbaPlayerId:1628369,espnPlayerId:4065648},'','beginner-card')+'</div>';
for(const i of document.images)i.loading='eager';
</script></html>`;
  const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
  const server=createServer(async(req,res)=>{
    try{
      const path=new URL(req.url,'http://127.0.0.1').pathname;
      if(path==='/fixture'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fixture)}
      const file=resolve(site,'.'+path);
      if(!file.startsWith(site.endsWith(sep)?site:site+sep))throw Error('outside site');
      let data=await readFile(file);
      if(path==='/court-kings/board.js')data=Buffer.concat([data,Buffer.from('\nexport {renderPlayerAvatar};\n')]);
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data);
    }catch{res.writeHead(404);res.end()}
  }).listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>new Promise(done=>server.close(done)));
  const origin='http://127.0.0.1:'+server.address().port;
  for(const path of [target,old,'/court-kings/heads/1628369.webp']){
    const res=await fetch(origin+path);
    assert.equal(res.status,200,'fixture serves '+path);
    assert.equal(res.headers.get('content-type'),'image/webp','fixture image MIME '+path);
    assert.equal(sha(Buffer.from(await res.arrayBuffer())),sha(await bytes(path)),'fixture exact bytes '+path);
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});t.after(()=>browser.close());
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const errors=[],imageRequests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.request().resourceType()==='image')imageRequests.push({url:r.url(),status:r.status(),type:r.headers()['content-type']})});
    page.on('requestfailed',r=>{if(r.resourceType()==='image')imageRequests.push({url:r.url(),failure:r.failure()?.errorText})});
    await page.goto(origin+'/fixture');
    assert.equal(await page.evaluate(()=>document.characterSet),'UTF-8','fixture matches production charset');
    await page.waitForFunction(()=>document.querySelectorAll('#root img.cks-avatar-img').length===8);
    await page.evaluate(()=>{for(const img of document.querySelectorAll('#root img.cks-avatar-img'))img.loading='eager'});
    await page.waitForFunction(()=>[...document.querySelectorAll('#root img.cks-avatar-img')].every(img=>img.complete));
    const decoded=await page.evaluate(()=>Promise.all([...document.querySelectorAll('#root img.cks-avatar-img')].map(async img=>{
      try{await img.decode();return {src:img.getAttribute('src'),width:img.naturalWidth,height:img.naturalHeight,ok:true}}
      catch(e){return {src:img.getAttribute('src'),currentSrc:img.currentSrc,width:img.naturalWidth,height:img.naturalHeight,error:e.message}}
    })));
    assert.ok(decoded.every(x=>x.ok&&x.width>0&&x.height>0),'each actual rendered image decodes at '+width+': '+JSON.stringify({decoded,imageRequests}));
    const observed=await page.evaluate(()=>{
      const read=id=>{const el=document.getElementById(id),img=el.querySelector('img.cks-avatar-img'),c=el.querySelector('.cks-avatar-star-crown');return {src:img.getAttribute('src'),width:img.naturalWidth,height:img.naturalHeight,fit:getComputedStyle(img).objectFit,crown:c?getComputedStyle(c).display:null}};
      return {selected:[0,1,2,3,4].map(i=>read('s'+i)),wrong:read('wrong'),unscoped:read('unscoped'),other:read('other')};
    });
    assert.deepEqual(errors,[]);
    for(const x of observed.selected)assert.deepEqual(x,{src:target,width:1024,height:1024,fit:'contain',crown:'none'});
    assert.equal(observed.wrong.src,old);assert.equal(observed.unscoped.src,old);assert.match(observed.other.src,/^\/court-kings\/heads\/1628369-hoodie\.[0-9a-f]{16}\.webp$/);
    await page.close();
  }
});
