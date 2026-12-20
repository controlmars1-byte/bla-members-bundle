import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const js=readFileSync(new URL('../tournament/pilot-client.js',import.meta.url),'utf8');
const start=js.indexOf('function raceHudText'),end=js.indexOf('function changedList',start);
const write=runInNewContext(js.slice(start,end)+'\nraceHudText');
test('identical snapshots do not rewrite multiplayer HUD labels',()=>{
 let writes=0;
 const node={s:'',get textContent(){return this.s},set textContent(v){this.s=v;writes++}};
 for(let i=0;i<119;i++)write(node,'Round 1');
 assert.equal(writes,1);
 write(node,'Round 2');assert.equal(writes,2);
 write(node,'');assert.equal(writes,3);
});
test('every authoritative render still emits its movement snapshot',()=>{
 const body=js.slice(js.indexOf('function render(view)'),js.indexOf('async function poll()'));
 assert.match(body,/document\.dispatchEvent\(new CustomEvent\("lolnba-pilot-state",\{detail:view\}\)\)/);
 assert.match(body,/if \(state && view.serverNow < state.serverNow\) return/);
});
