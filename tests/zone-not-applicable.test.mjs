import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scorePropRow} from '../site/court-kings/scoring.mjs';

const src=readFileSync(new URL('../site/court-kings/board.js',import.meta.url),'utf8');
const pattern=/\$\{b\.zonesSkipped \? '<span aria-hidden="true">N\/A<\/span><span class="cks-sr-only">Shot zones not applicable to this market<\/span>' : !b\.zonesAvailable \? 'Unavailable' : fmtSigned\(b\.zonePts\)\}/g;
test('both desktop and mobile Pro surfaces distinguish unavailable from not applicable',()=>{
 assert.equal([...src.matchAll(pattern)].length,2);
});
test('the same scoring inputs retain supported numbers and unsupported markets are skipped',()=>{
 const zones={rim:{fga:57,oppRank:21},paint:{fga:55,oppRank:26},midRange:{fga:10,oppRank:7},leftCorner:{fga:5,oppRank:3},rightCorner:{fga:5,oppRank:21},aboveArc:{fga:83,oppRank:19}};
 for(const side of ['over','under']){
  for(const market of ['reb','ast','ra']){
   const b=scorePropRow({market,side,line:5.5,zones}).breakdown;
   assert.equal(b.zonesSkipped,true);
   assert.equal(b.zoneDisplay,null);
  }
  for(const market of ['pts','fg3m','pr','pa','pra']){
   const b=scorePropRow({market,side,line:23.5,zones}).breakdown;
   assert.equal(b.zonesAvailable,true);
   assert.equal(typeof b.zoneDisplay,'number');
   const missing=scorePropRow({market,side,line:23.5,zones:{}}).breakdown;
   assert.equal(missing.zonesSkipped,false);
   assert.equal(missing.zonesAvailable,false);
   assert.equal(missing.zoneDisplay,null);
  }
 }
});

import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require('playwright'));}catch(err){if(process.env.CI)throw err;}

test('desktop Pro table and phone Pro card show accurate Zones labels in a local fixture',{skip:!chromium},async()=>{
 const zones={rim:{fga:57,oppRank:21},paint:{fga:55,oppRank:26},aboveArc:{fga:83,oppRank:19}};
 const rows=[['ast',zones],['pts',zones],['fg3m',{}]].map(([market,zones],i)=>({
  id:'fixture-'+i,player:'Fixture Austin',playerKey:'fixtureaustin',team:'LAL',opp:'DEN',game:'LAL @ DEN',gameKey:'LAL-DEN',market,zoneMode:market==='ast'?'none':'all',side:'over',line:5.5+i,decimalOdds:1.8,dvpRank:20,hits:8,misses:2,sampleSize:10,avgMinutes:32,zones,tipISO:new Date(Date.now()+86400000).toISOString(),logs:Array.from({length:10},(_,j)=>({date:'2026-12-'+String(j+1).padStart(2,'0'),stat:7,minutes:32}))
 }));
 const site=resolve(new URL('../site',import.meta.url).pathname);
 const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://x').pathname;
  if(path==='/fixture'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><header class="mb-top"></header><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script></html>');}
  if(path.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(path==='/api/court-kings/slate'?{props:rows,games:[],fetchedAt:new Date().toISOString()}:{ok:true,props:[],items:[],players:[],entries:[]}));}
  const file=resolve(site,'.'+path);if(!file.startsWith(site+'/')||!existsSync(file)){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'})[extname(file)]||'application/octet-stream');return res.end(readFileSync(file));
 });
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  for(const width of [390,1366]){
   const page=await browser.newPage({viewport:{width,height:900}});
   await page.addInitScript(()=>{localStorage.setItem('ck.experience.mode.v1','pro');localStorage.setItem('ck.experience.onboarding.v1','1');localStorage.setItem('ck.welcome.popup.v1','1');});
   await page.goto('http://127.0.0.1:'+server.address().port+'/fixture');
   const selector=width<761?'.cks-mcard[data-id="fixture-0"]':'tr[data-id="fixture-0"]';
   const target=page.locator(selector);
   await target.waitFor({timeout:10000});
   assert.equal(await target.locator('[aria-hidden=true]').filter({hasText:/^N\/A$/}).count(),1);
   assert.equal(await target.locator('.cks-sr-only').filter({hasText:'Shot zones not applicable to this market'}).count(),1);
   await page.close();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
