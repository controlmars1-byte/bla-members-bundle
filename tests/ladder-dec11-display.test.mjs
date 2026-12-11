import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const bundle=readFileSync(new URL('../site/assets/index-e710ec1d32.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
test('removes the standalone two-day block and keeps Rocket Ladder and prior history',()=>{
 const start=bundle.indexOf('case"ladder":return blaComm.v?'), end=bundle.indexOf('case"bankroll":',start);
 assert.ok(start>=0&&end>start);
 const route=bundle.slice(start,end);
 assert.doesNotMatch(bundle,/ckLadderDec11|ck-ladder-dec11-12/);
 assert.match(route,/a\.jsx\(blaRocket,\{\}\)/);
 assert.match(route,/a\.jsx\(blaLaunchPad,\{\}\)/);
 assert.match(route,/a\.jsx\(px,/);
 assert.match(bundle,/function CkPersonalTvPage\(\)/);
 assert.match(html,/index-e710ec1d32\.js\?v=aw-green-zone-plus-6-tv-tracker-3-ladder-clean-1/);
});
