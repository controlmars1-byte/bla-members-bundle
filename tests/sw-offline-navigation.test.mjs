import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../site/sw.js",import.meta.url),"utf8");
const site="https://courtkingz-fixture.invalid";

function fixture() {
  const handlers={}, slots=new Map([["bla-app-shell-v3",new Map([["/index.html",new Response("legacy private HTML fixture")]])],["other-app",new Map()]]);
  const fetches=[];
  let network=async ()=>new Response("member HTML");
  const context={
    URL,Response,
    self:{location:{origin:site},addEventListener:(k,f)=>handlers[k]=f,skipWaiting:async()=>{},clients:{claim:async()=>{context.claimed=true;}}},
    caches:{
      keys:async()=>[...slots.keys()],delete:async k=>slots.delete(k),
      open:async name=>{
        if(!slots.has(name))slots.set(name,new Map());
        const cache=slots.get(name);
        const key=r=>typeof r==="string"?r:r.url;
        return {put:async(r,v)=>cache.set(key(r),v),match:async r=>cache.get(key(r))?.clone()};
      }
    },
    fetch:async(r,opts)=>{fetches.push({r,opts});return network(r);}
  };
  vm.runInNewContext(source,context,{filename:"site/sw.js"});
  return {
    slots,fetches,setNetwork(fn){network=fn;},
    async lifecycle(event){let p;handlers[event]({waitUntil:x=>{p=x;}});await p;},
    request(path,{mode="navigate",method="GET"}={}){let p;handlers.fetch({request:{url:new URL(path,site).href,mode,method},respondWith:x=>{p=x;}});return p;},
    get claimed(){return context.claimed;}
  };
}
test("activation purges legacy shell cache without touching other apps or precaching private HTML",async()=>{
  const f=fixture();
  await f.lifecycle("install"); await f.lifecycle("activate");
  assert.equal(f.claimed,true);
  assert.equal(f.slots.has("bla-app-shell-v3"),false);
  assert.equal(f.slots.has("other-app"),true);
  assert.equal(f.fetches.length,0);
});
test("member, game, and signed-out navigations stay distinct, with no HTML cached",async()=>{
  const f=fixture(); await f.lifecycle("activate");
  f.setNetwork(async r=>new Response(r.url.includes("/game/")?"fixture game":"fixture member A"));
  assert.equal(await (await f.request("/m")).text(),"fixture member A");
  assert.equal(await (await f.request("/game/index.html")).text(),"fixture game");
  f.setNetwork(async()=>new Response("sign in",{status:401}));
  const signedOut=await f.request("/m");
  assert.equal(signedOut.status,401); assert.equal(await signedOut.text(),"sign in");
  f.setNetwork(async()=>{throw Error("offline fixture");});
  const member=await f.request("/m"); const game=await f.request("/game/index.html");
  assert.equal(member.status,503); assert.equal(game.status,503);
  assert.match(await member.text(),/load the member site/);
  const gameHtml=await game.text(); assert.match(gameHtml,/load this game/); assert.doesNotMatch(gameHtml,/fixture|legacy private/);
  assert.equal(member.headers.get("Cache-Control"),"no-store");
  assert.equal([...f.slots.values()].flatMap(x=>[...x.keys()]).length,0);
  assert.ok(f.fetches.every(x=>x.opts?.cache==="no-store"));
});
test("only public static assets are cached; API, writes, and cross-origin requests bypass",async()=>{
  const f=fixture(); await f.lifecycle("activate");
  assert.equal(f.request("/api/profile",{mode:"cors"}),undefined);
  assert.equal(f.request("/m",{method:"POST"}),undefined);
  assert.equal(f.request("https://another-fixture.invalid/m"),undefined);
  const asset="/assets/index-preview123.js";
  const load=(body,type,policy)=>f.setNetwork(async()=>new Response(body,{headers:{"Content-Type":type,"Cache-Control":policy}}));
  load("fixture HTML","text/html","public");
  await (await f.request(asset,{mode:"cors"})).text();
  load("fixture private JavaScript","text/javascript","private, no-store");
  await (await f.request(asset,{mode:"cors"})).text();
  assert.equal(f.slots.get("bla-app-shell-v4").size,0);
  load("fixture public JavaScript","text/javascript; charset=utf-8","public, immutable");
  assert.equal(await (await f.request(asset,{mode:"cors"})).text(),"fixture public JavaScript");
  f.setNetwork(async()=>{throw Error("offline fixture");});
  assert.equal(await (await f.request(asset,{mode:"cors"})).text(),"fixture public JavaScript");
});
