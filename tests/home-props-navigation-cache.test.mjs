import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../site/sw.js', import.meta.url), 'utf8');
function fixture({ offline=false }={}) {
  const handlers=new Map(), operations=[];
  const promo=new Response('promotional shell');
  const cache={
    addAll: async paths => {operations.push(['install',Array.from(paths)]);},
    put: async key => {operations.push(['put',key]);}
  };
  const cached=async key=>{operations.push(['match',key]);return key==='/redblack-landing.html'?promo.clone():undefined;};
  vm.runInNewContext(source,{
    URL, Response,
    self:{location:{origin:'https://court-kingz.test'}, addEventListener:(event,fn)=>handlers.set(event,fn),
      skipWaiting:()=>{}, clients:{claim:()=>{}}},
    caches:{open:async name=>{operations.push(['open',name]);return cache;},keys:async()=>['bla-app-shell-v7','unrelated'],delete:async key=>{operations.push(['delete',key]);},match:cached},
    fetch:async ()=>{if(offline)throw new Error('offline');return new Response('dashboard result');}
  });
  async function navigate(path) {
    let result; handlers.get('fetch')({request:{method:'GET',mode:'navigate',url:'https://court-kingz.test'+path},respondWith:p=>{result=p;}});
    return result;
  }
  async function lifecycle(name) {
    let pending;handlers.get(name)({waitUntil:p=>{pending=p;}});return pending;
  }
  return {navigate,lifecycle,operations};
}

test('the new shell cache installs public promo assets and evicts only previous owned versions',async()=>{
  const x=fixture();
  await x.lifecycle('install');await x.lifecycle('activate');
  assert.deepEqual(x.operations,[['open','bla-app-shell-v8'],['install',['/redblack-landing.html','/redblack-landing.css','/redblack-landing.js']],['delete','bla-app-shell-v7']]);
});

test('following redirects to a signed-in dashboard or read-only props never stores navigation HTML',async()=>{
  const x=fixture();
  for(const path of ['/','/props','/landing-page','/home','/landing','/login','/sign-in','/signup','/dashboard']) {
    assert.equal(await (await x.navigate(path)).text(),'dashboard result');
  }
  assert.deepEqual(x.operations,[]);
});

test('offline promo fallback is limited to marketing paths, never root Stats or account routes',async()=>{
  const x=fixture({offline:true});
  for(const path of ['/landing-page','/home','/landing','/landing.html']) {
    assert.equal(await (await x.navigate(path)).text(),'promotional shell');
  }
  for(const path of ['/','/props','/login','/sign-in','/signup','/dashboard']) {
    const response=await x.navigate(path);assert.equal(response.type,'error',path);
  }
  assert.deepEqual(x.operations,Array.from({length:4},()=>['match','/redblack-landing.html']));
});
