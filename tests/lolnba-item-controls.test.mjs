// Exercise the actual lobby and Input modules without accounts or a live connection.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const root = resolve('site');
const types = {'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json'};
const origin = 'https://fixture.invalid';
const html = readFileSync(resolve(root,'game/index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
function reply(r) {
  const u = new URL(r.request().url());
  if (u.origin !== origin) return r.abort();
  if (u.pathname==='/game/index.html') return r.fulfill({contentType:'text/html',body:html});
  const f=resolve(root,'.'+u.pathname);
  if (!f.startsWith(root+'/') || !types[extname(f)] || !existsSync(f) || !statSync(f).isFile()) return r.fulfill({status:404,body:'No fixture'});
  return r.fulfill({contentType:types[extname(f)],body:readFileSync(f)});
}
async function start(page) {
  await page.goto(origin+'/game/index.html');
  await page.evaluate(async()=>{
    const { Input }=await import('/game/input.js?v=2');
    const { connectLobby }=await import('/game/lobby.js');
    const get=id=>document.getElementById(id);
    window.sent=[];
    window.WebSocket=class {
      readyState=1; bufferedAmount=0;
      constructor(){window.receive=m=>this.onmessage({data:JSON.stringify(m)});}
      send(data){const m=JSON.parse(data); if(m.t==='fire') sent.push(m);}
    };
    new Input({joystick:get('joystick'),stick:get('stick'),jump:get('btn-jump'),dive:get('btn-dive'),canvas:get('gl')});
    connectLobby({ready(){},start(){},self(){},end(){}});
    window.pick=(held,rocketSeconds=0,aim=true)=>{
      receive({t:'self',raceId:42,seq:0,sim:{finished:false},held,rocketSeconds,aim});
    };
    window.racing=()=>{
      get('overlay').classList.add('hidden');
      get('hud-full').hidden=false;
      receive({t:'start',raceId:42});
      pick('turtle');
    };
  });
}
test('race controls on either side respond to the second thumb and keyboard only once', {timeout:100000},async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--disable-background-networking','--disable-sync','--disable-extensions','--disable-dev-shm-usage']});
  t.after(()=>browser.close());
  for (const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1440,900]]) await t.test(width+'x'+height,async()=>{
    const ctx = await browser.newContext({viewport:{width,height},isMobile:width<1000,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
    try {
      const page=await ctx.newPage(), errors=[];
      page.on('pageerror', e=>errors.push(e.message));
      page.setDefaultTimeout(5000);
      await ctx.route('**/*',reply);
      const cd=await ctx.newCDPSession(page);
      const touch=(type,...touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
      const plusShots=async (n,fn)=>{
        const count=await page.evaluate(()=>sent.length);
        await fn();
        const shots=await page.evaluate(()=>sent);
        assert.equal(shots.length-count,n,JSON.stringify(shots));
        assert.ok(shots.every((s,i)=>s.raceId===42 && s.seq>(shots[i-1]?.seq??0)));
      };
      for(const side of ['right','left']){
        await start(page);
        const hand=page.locator('#item-hand');
        assert.equal(await hand.inputValue(),'right');
        if(side==='left'){
          await hand.selectOption('left');
          await start(page);
          assert.equal(await hand.inputValue(),'left');
        }
        await page.evaluate(()=>racing());
        const fire=page.locator('#fire');
        await fire.waitFor({state:'visible'});
        const button=async()=>fire.evaluate(el=>{
          const r=el.getBoundingClientRect(),s=getComputedStyle(el);
          const x=r.left+r.width/2,y=r.top+r.height/2;
          return {x,y,w:r.width,h:r.height,text:el.textContent,bg:s.backgroundColor,art:s.backgroundImage,hit:document.elementFromPoint(x,y)?.id};
        });
        const b=await button();
        assert.equal(b.hit,'fire');assert.equal(b.bg,'rgba(0, 0, 0, 0)');assert.equal(b.text,'');assert.match(b.art,/turtle\.webp/);
        assert.equal(b.w,60);assert.equal(b.h,60);assert.ok(Math.abs(b.y-height*.54)<1,JSON.stringify(b));
        assert.ok(Math.abs(b.x-(side==='left'?42:width-42))<1,JSON.stringify(b));
        const first={id:1,x:Math.round(width*.5),y:Math.round(height*.55)};
        assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y).id,first),'gl');
        const moved={...first,x:first.x+35},second={id:2,x:b.x,y:b.y};
        await plusShots(1,async()=>{
          await touch('touchStart',first);
          await touch('touchMove',moved);
          await touch('touchStart',moved,second);
          await touch('touchEnd');
        });
        await plusShots(1,()=>page.touchscreen.tap(b.x,b.y));
        await plusShots(1,()=>fire.click());
        await plusShots(1,()=>fire.press('Enter'));
        await plusShots(1,()=>page.keyboard.press('f'));
        for(const secs of [3,2,1]){
          await page.evaluate(n=>pick('rocket',n),secs);
          const a=await button();
          assert.equal(a.text,String(secs));assert.match(a.art,/rocket\.webp/);assert.equal(a.bg,b.bg);
          assert.equal(a.x,b.x);assert.equal(a.y,b.y);
        }
        await plusShots(1,()=>page.touchscreen.tap(b.x,b.y));
        // No rival to lock on to: still pressable by touch and mouse; the server launches it into the air.
        await page.evaluate(()=>pick('rocket',2,false));
        assert.equal(await fire.isDisabled(),false);
        assert.match(await fire.getAttribute('aria-label'),/^Launch rocket into the air/);
        await plusShots(1,()=>page.touchscreen.tap(b.x,b.y));
        await plusShots(1,()=>page.mouse.click(b.x,b.y));
        await page.evaluate(()=>pick(null));
        assert.ok(await fire.isHidden());
        await plusShots(0,()=>page.keyboard.press('f'));
        assert.deepEqual(errors,[]);
      }
    } finally {await ctx.close()}
  });
});
