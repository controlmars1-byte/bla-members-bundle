// Headless browser verification against the actual server and static foundation.
// EXAMPLE fixtures exist only in this test and intercept only the local NBA proxy.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { chromium } from 'playwright';
import { PROVIDER_PROMPT } from '../site/court-kings/provider-prompts.mjs';

const TESTER='foundation-tester@example.com';
const PASSWORD='foundation-browser-smoke-only';
const salt=randomBytes(16).toString('base64url');
const passwordHash='pbkdf2-sha256$100000$'+salt+'$'+pbkdf2Sync(PASSWORD,Buffer.from(salt,'base64url'),100000,32,'sha256').toString('base64url');
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const scratch=mkdtempSync(join(tmpdir(),'court-kingz-foundations-smoke-'));
const port=await new Promise((resolvePort,reject)=>{
  const socket=createServer();socket.once('error',reject);
  socket.listen(0,'127.0.0.1',()=>{const selected=socket.address().port;socket.close(error=>error ? reject(error) : resolvePort(selected));});
});
const origin=`http://127.0.0.1:${port}`;
const artifactDir=process.env.ARTIFACT_DIR ? resolve(process.env.ARTIFACT_DIR) : null;
if(artifactDir) mkdirSync(artifactDir,{recursive:true});
// Do not inherit production database URLs, sessions, account credentials or tokens.
const server=spawn(process.execPath,['server.mjs'],{cwd:ROOT,env:{
  PATH:process.env.PATH || '', NODE_ENV:'test', PORT:String(port), SITE_ORIGIN:origin,
  SESSION_SECRET:randomBytes(48).toString('base64url'),
  TEST_MEMBER_USER:TESTER, TEST_MEMBER_PASSWORD_HASH:passwordHash,
  DATA_SEED:gzipSync(Buffer.from(JSON.stringify({career:{startDate:'2026-01-01',startBankroll:0,bets:[]},kv:{}}))).toString('base64'),
  BLA_DATA_DIR:scratch,BLA_BLT_NO_TIMER:'1'
},stdio:['ignore','pipe','pipe']});
let log='';
const ready=new Promise((resolveReady,reject)=>{
  const timer=setTimeout(()=>reject(new Error(`Server startup timed out. ${log}`)),15000);
  const record=data=>{log=(log+String(data)).slice(-6000);if(log.includes('members server up')){clearTimeout(timer);resolveReady();}};
  server.stdout.on('data',record);server.stderr.on('data',record);
  server.once('error',error=>{clearTimeout(timer);reject(error);});
  server.once('exit',code=>{clearTimeout(timer);reject(new Error(`Server exited (${code}). ${log}`));});
});

const GAME='0022600101', PLAYER='123456';
const scoreboard={scoreboard:{gameDate:'2026-12-10',games:[{gameId:GAME,gameStatus:2,gameStatusText:'EXAMPLE live game',gameTimeUTC:'2026-12-10T00:00:00Z',homeTeam:{teamTricode:'EXH',teamName:'EXAMPLE Home',teamCity:'EXAMPLE',score:20},awayTeam:{teamTricode:'EXA',teamName:'EXAMPLE Away',teamCity:'EXAMPLE',score:19}}]}};
const box=count=>({game:{gameId:GAME,gameStatus:2,gameStatusText:'EXAMPLE live game',homeTeam:{teamTricode:'EXH',score:20,players:[{personId:Number(PLAYER),name:'EXAMPLE Test Player',firstName:'EXAMPLE',familyName:'Test Player',played:'1',statistics:{threePointersMade:count}}]},awayTeam:{teamTricode:'EXA',score:19,players:[]}}});

const assertNoOverflow=async(page,label)=>{
  const widths=await page.evaluate(()=>({body:document.body.scrollWidth,root:document.documentElement.scrollWidth,viewport:window.innerWidth}));
  assert.ok(widths.body<=widths.viewport+1 && widths.root<=widths.viewport+1,`${label} horizontal overflow: ${JSON.stringify(widths)}`);
};
const capture=async(page,name)=>{
  if(!artifactDir) return;
  // Keep the current controls and keyboard focus intact; reset only the scroll
  // position so sticky headers appear at the top of a full-page screenshot.
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForFunction(()=>window.scrollY===0);
  await page.screenshot({path:join(artifactDir,`${name}.png`),fullPage:true});
};
// Test-only observability: preserve the actual input event, not a synthetic click.
const installDockObserver=()=> {
  const recent=[];
  const label=el=>{
    const button=el?.closest?.('[data-main-nav]');
    if(button)return 'button:'+button.dataset.mainNav;
    if(el?.closest?.('[data-testid="ck-slip-fab"]'))return 'floating-review';
    if(el?.closest?.('.mb-tabbar'))return 'dock';
    return el?.tagName??null;
  };
  window.ckDockDiagnosticEvents=recent;
  for(const type of ['pointermove','pointerdown','pointerup','mousedown','mouseup','touchstart','touchend','click']){
    window.addEventListener(type,event=>{
      const p=event.changedTouches?.[0]||event;
      // Do not read layout/style in the event handler. In particular, do not
      // flush layout, cancel input, move elements, or change the test click.
      if(Number.isFinite(p.clientX)&&Number.isFinite(p.clientY)){
        recent.push({type,x:p.clientX,y:p.clientY,at:event.timeStamp,ptype:event.pointerType??null,target:label(event.target),trusted:event.isTrusted});
        if(recent.length>24)recent.shift();
      }
    },{capture:true,passive:true});
  }
};
const dockFailureSnapshot=()=> {
  const dock=document.querySelector('.mb-tabbar');
  const settings=dock?.querySelector('button[data-main-nav="settings"]');
  const floating=document.querySelector('[data-testid="ck-slip-fab"]');
  const rect=e=>{
    const r=e?.getBoundingClientRect();
    return r?{x:r.x,y:r.y,w:r.width,h:r.height}:null;
  };
  const styles=e=>{
    if(!e)return null;
    const c=getComputedStyle(e);
    return {position:c.position,overflowX:c.overflowX,overflowY:c.overflowY,pointerEvents:c.pointerEvents,transform:c.transform,backdropFilter:c.backdropFilter,zoom:c.zoom};
  };
  const label=el=>el?.closest?.('[data-main-nav]')?.dataset.mainNav
    ||(el?.closest?.('[data-testid="ck-slip-fab"]')?'floating-review':null)
    ||(el?.closest?.('.mb-tabbar')?'dock':el?.tagName??null);
  const hit=(x,y)=>document.elementsFromPoint(x,y).slice(0,6).map(label);
  const r=rect(settings), v=window.visualViewport;
  return {
    inner:[innerWidth,innerHeight],rootClient:[document.documentElement.clientWidth,document.documentElement.clientHeight],
    rootScroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],scroll:[scrollX,scrollY],dpr:devicePixelRatio,
    visual:v?{w:v.width,h:v.height,x:v.offsetLeft,y:v.offsetTop,scale:v.scale}:null,
    dock:{box:rect(dock),sizes:dock?[dock.clientWidth,dock.clientHeight,dock.scrollWidth,dock.scrollHeight,dock.scrollLeft,dock.scrollTop]:null,styles:styles(dock)},
    settings:{box:r,styles:styles(settings),centerHits:r?hit(r.x+r.w/2,r.y+r.h/2):null},
    floating:rect(floating),activeNav:document.querySelector('.mb-tabbar [aria-current="true"]')?.dataset.mainNav??null,
    events:(window.ckDockDiagnosticEvents||[]).map(e=>({...e,currentHits:hit(e.x,e.y)})),
  };
};
const openRoute=async(page,hash,readySelector,entry='/dashboard')=>{
  await page.goto(`${origin}${entry}#/?member=${hash || 'challenges'}`,{waitUntil:'domcontentloaded'});
  try {
    await page.locator(readySelector).waitFor();
  } catch (error) {
    const headings=await page.getByRole('heading').allTextContents();
    throw new Error(`Missing ${readySelector} at ${page.url()}. Headings: ${headings.join(' | ')}`,{cause:error});
  }
};

let browser;
try {
  await ready;
  browser=await chromium.launch({headless:true,executablePath:process.env.PILOT_CHROMIUM_PATH || undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  // The current login and Challenge Center shells request presentation assets.
  // Keep the run offline: real pinned Three for their code, no CDN typography/styling.
  const threeSource=readFileSync(process.env.PILOT_THREE_MODULE || join(ROOT,'node_modules/three/build/three.module.js'),'utf8');
  const scheduledTip=new Date(Date.now()+3600000).toISOString();
  const esportsStatus={period:0,displayClock:'0:00',type:{name:'STATUS_SCHEDULED',state:'pre',completed:false,shortDetail:'Scheduled'}};
  const watchEvent={id:'900700001',date:scheduledTip,status:esportsStatus,competitions:[{
    competitors:[{homeAway:'away',team:{id:'991',abbreviation:'EXA'}},{homeAway:'home',team:{id:'992',abbreviation:'EXH'}}]
  }]};
  for(const profile of [{name:'desktop',viewport:{width:1440,height:1000},isMobile:false,hasTouch:false},{name:'mobile',viewport:{width:390,height:844},isMobile:true,hasTouch:true}]){
    const context=await browser.newContext({viewport:profile.viewport,isMobile:profile.isMobile,hasTouch:profile.hasTouch,reducedMotion:'reduce'});
    let watchLive=false;
    const errors=[],unexpectedRequests=[],unexpectedConsole=[];
    const page=await context.newPage();
    if(profile.isMobile)await page.addInitScript(installDockObserver);
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{
      if(message.type()!=='error') return;
      const expectedNbaFailure=message.location().url.startsWith(`${origin}/api/nba`) && /(?:401|403|502)/.test(message.text());
      const expectedSignedOut=message.location().url===`${origin}/api/session` && /401/.test(message.text());
      const optionalFavicon=message.location().url===`${origin}/favicon.ico` && /404/.test(message.text());
      if(!expectedNbaFailure && !expectedSignedOut && !optionalFavicon) unexpectedConsole.push(message.text());
    });
    await context.route(url=>url.origin!==origin,async route=>{
      const url=new URL(route.request().url());
      const headers={'access-control-allow-origin':'*'};
      if(route.request().method()==='GET'){
        if(url.origin==='https://www.googletagmanager.com' && route.request().resourceType()==='script') return route.fulfill({contentType:'text/javascript',body:'',headers});
        if(url.href==='https://cdn.tailwindcss.com/' && route.request().resourceType()==='script') return route.fulfill({contentType:'text/javascript',body:'',headers});
        // The site font, and the street sign-in page's font (Inter plus Montserrat headings).
        if(['https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap','https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Montserrat:wght@800;900&display=swap'].includes(url.href) && route.request().resourceType()==='stylesheet') return route.fulfill({contentType:'text/css',body:'',headers});
        if(/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\/build\/three\.module(?:\.min)?\.js$/.test(url.href) && route.request().resourceType()==='script') return route.fulfill({contentType:'text/javascript',body:threeSource,headers});
      }
      if(url.origin==='https://site.api.espn.com' && url.pathname==='/apis/site/v2/sports/basketball/nba/scoreboard'){
        return route.fulfill({json:{events:[watchLive ? {...watchEvent,status:{...esportsStatus,period:1,type:{name:'STATUS_IN_PROGRESS',state:'in',completed:false,shortDetail:'In progress'}}} : watchEvent]},headers});
      }
      if(url.origin==='https://site.api.espn.com' && url.pathname==='/apis/site/v2/sports/basketball/nba/summary' && url.searchParams.get('event')===watchEvent.id){
        return route.fulfill({json:{plays:[],boxscore:{players:[],teams:[]}},headers});
      }
      if(url.href==='https://open.er-api.com/v6/latest/USD'){
        return route.fulfill({json:{result:'success',base_code:'USD',time_last_update_utc:new Date().toUTCString(),rates:{USD:1,AUD:1.5}},headers});
      }
      unexpectedRequests.push(url.href);
      await route.abort();
    });
    await context.addInitScript(()=>{
      window.__foundationSpeechCalls=0;
      window.__foundationAudioContexts=0;
      if('speechSynthesis' in window){
        const original=window.speechSynthesis.speak.bind(window.speechSynthesis);
        window.speechSynthesis.speak=(...args)=>{window.__foundationSpeechCalls++;return original(...args);};
      }
      for(const key of ['AudioContext','webkitAudioContext']){
        if(typeof window[key]==='function') window[key]=new Proxy(window[key],{construct(target,args,newTarget){window.__foundationAudioContexts++;return Reflect.construct(target,args,newTarget);}});
      }
    });
    try {
      await page.goto(origin+'/foundations/index.html#challenges',{waitUntil:'domcontentloaded'});
      const signIn=page.locator('a[href="/auth/whop"]').first();
      await signIn.waitFor();
      assert.equal(new URL(page.url()).pathname,'/sign-in','legacy entry reached the real signed-out gate');
      assert.equal(await signIn.getAttribute('href'),'/auth/whop','gate offers the current Whop login');
      assert.match(page.url(), /#\/\?member=challenges$/);
      assert.equal(await page.locator('.ckch').count(),0,'legacy URL uses the member sign-in gate');
      const login=await context.request.post(origin+'/api/auth/test-login',{headers:{origin},data:{username:TESTER,password:PASSWORD}});
      assert.equal(login.status(),200);
      await page.goto(origin+'/dashboard#/?member=challenges',{waitUntil:'domcontentloaded'});
      await page.waitForURL(url=>url.pathname==='/challenge-center');
      await page.locator('[data-rocket-ladder-board]').waitFor();
      await page.locator('#ladder-canvas').waitFor();
      await page.goto(origin+'/dashboard#/?member=court-kings',{waitUntil:'domcontentloaded'});
      const navigation=page.locator(profile.isMobile ? '.mb-tabbar' : '#ck-public-nav nav:not(.ck-nav-drawer)');
      const settingsNav=profile.isMobile ? navigation.getByRole('button',{name:'Settings',exact:true}) : navigation.getByRole('link',{name:/^Settings$/i});
      await settingsNav.waitFor();
      if(profile.isMobile){
        const mainTabTexts=(await navigation.getByRole('button').allInnerTexts()).map(t=>t.replace(/\s+/g,' ').trim());
        assert.deepEqual(mainTabTexts,['Court Kings','Challenge Center','Leaders','Settings'],'exact 4-tab main navigation order with Hub hidden');
      } else {
        const mainTabTexts=(await navigation.locator('a:visible').allInnerTexts()).map(t=>t.replace(/\s+/g,' ').trim().toUpperCase());
        assert.deepEqual(mainTabTexts,['PROPS','ALL RESULTS','CHALLENGE CENTER','LEADERBOARD','BOT','SETTINGS'],'exact unified desktop top bar order with Hub hidden');
      }
      assert.equal(await page.locator('.mb-top .mb-email').count(),0,'username removed from global header only');
      assert.equal(await page.getByTestId('top-tv-mode').count(),0,'TV mode moved out of global header into Settings');
      await context.route(origin+'/api/watchlist',route=>route.fulfill({json:{rows:[{
        id:'example-watch-list-row',player:'EXAMPLE Test Player',team:'EXH',game:'EXA at EXH',
        tip:'Upcoming',tipAEDT:scheduledTip,market:'Points',line:'Over 20.5'
      }]}}));
      await settingsNav.click();
      await page.getByTestId('settings-bot-ai-tabs').getByRole('tab',{name:'AI Watching',exact:true}).click();
      await page.getByTestId('watch-list-row').filter({hasText:'EXAMPLE Test Player'}).waitFor();
      const activeWatch=page.locator('[data-box="live-alerts"]');
      assert.equal(await activeWatch.getByTestId('live-alerts-empty').count(),0,'visible watch-list content has no contradictory empty-alert notice');
      assert.equal(await activeWatch.getByTestId('live-alert').count(),0,'archived/unverified alert rows cannot appear active');
      await activeWatch.getByTestId('daily-props').waitFor();
      const propsBefore=await activeWatch.getByTestId('daily-props').innerText();
      const watched=activeWatch.getByTestId('watch-list-row').filter({hasText:'EXAMPLE Test Player'});
      const liveFeed=page.waitForResponse(r=>r.url().includes('/nba/scoreboard')&&r.request().method()==='GET');
      watchLive=true;
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await liveFeed;
      await watched.waitFor({state:'detached'});
      // Coming back to the page hides all of it until the server has said whose page it is (foundations/accounts.js). Hidden text reads as empty.
      let propsAfter='';
      for(let i=0;i<60&&propsAfter!==propsBefore;i++){if(i)await page.waitForTimeout(100);propsAfter=await activeWatch.getByTestId('daily-props').innerText();}
      assert.equal(propsAfter,propsBefore,'start only removes the active research card');
      assert.ok(await page.evaluate(()=>fetch('/api/watchlist').then(r=>r.json()).then(j=>j.rows.some(row=>row.id==='example-watch-list-row'))),'the research record remains in its read-only source');
      assert.equal(await page.locator('.ck-shell,.ck-new-nav').count(),0);
      await settingsNav.click();
      await page.getByTestId('settings-tab-tools').click();
      await page.getByTestId('currency-select').waitFor();
      assert.equal(await page.getByTestId('lolnba-nav').count(),0,'3D Game tile is hidden from members until it is finished');
      assert.equal(await page.getByTestId('currency-select').count(),1);
      assert.equal(await page.getByRole('tab',{name:'Display & Viewing'}).count(),0);
      assert.equal(await page.locator('[data-testid="settings-hub"] :is([data-testid="settings-tv-mode"],[data-testid="settings-my-tracker"])').count(),0);
      await page.getByTestId('settings-bot-ai-tabs').getByRole('tab',{name:'Bot Setup',exact:true}).click();
      assert.equal(await page.getByTestId('settings-tv-mode').getAttribute('href'),'/live?tv=1&layout=5&style=f#/live?tv=1');
      assert.equal(await page.getByTestId('settings-my-tracker').count(),1);
      await page.getByRole('heading',{name:'Six-Step Bot Setup',exact:true}).waitFor();
      assert.equal(await page.locator('.ckai-hero,[data-ckai-input="sportsbookId"],[data-testid="ckai-track-step"]').count(),0,'removed marketing hero, sportsbook picker and Step 7 stay absent');
      assert.equal(await page.locator('[data-ckai-check="supportsAltLines"]').count(),1,'existing format eligibility stays available');
      assert.equal(await page.locator('[data-testid="bot-headline"],[data-testid="bot-chart"],[data-testid="bot-alltime"]').count(),0,'headline performance presentation is hidden');
      await page.getByTestId('ckai-tab-alerts').click();
      await page.getByTestId('ckai-notifications-panel').waitFor();
      // An old saved style, or one in the address, no longer changes the member site and is not erased.
      await page.evaluate(()=>{localStorage.setItem('npb.mb.style','n');localStorage.setItem('npb.ck.theme','legacy');localStorage.setItem('npb.mb.palette','blue');localStorage.setItem('npb.tv.style','c')});
      await page.goto(origin+'/dashboard?style=c&palette=blue#/?member=court-kings',{waitUntil:'domcontentloaded'});
      await settingsNav.waitFor();
      assert.deepEqual(await page.evaluate(()=>{const d=document.documentElement;return [d.dataset.mbStyle,d.dataset.mbPalette,d.dataset.ckTheme??null,localStorage.getItem('npb.mb.style'),localStorage.getItem('npb.tv.style')]}),['g','gold',null,'n','c']);
      if(profile.isMobile){
        await page.goto(origin+'/live?tv=1&layout=5&style=f#/live?tv=1',{waitUntil:'domcontentloaded'});
        await navigation.getByRole('button',{name:'Settings',exact:true}).waitFor();
        assert.equal(await page.locator('.tv-shell').count(),0,'direct TV link keeps the phone in the member app');
      }
      // Keep the historical catalogue/hoop regression on the guarded member shell,
      // distinct from the current /dashboard -> /challenge-center navigation checked above.
      await openRoute(page,'challenges','.ckch','/index.html');
      await page.goto(`${origin}/index.html#/?member=three-pm`,{waitUntil:'domcontentloaded'});
      await page.locator('.ckch').waitFor();
      assert.match(page.url(), /[?&]member=challenges(?:&|$)/, 'retired 3PM Challenge link opens the Challenge Centre');
      assert.equal(await page.locator('[data-mode="three-pm"]').count(),0,'removed 3PM Challenge card is not in the catalogue');
      const catalogTitles=await page.locator('.ckch-mode-title').allTextContents();
      assert.deepEqual(catalogTitles,['Ladder Challenge','One-Way Middling','3PM Milestones','Clutch Mode','Special Challenges','Member Competitions','Season Champions']);
      assert.equal(await page.locator('#ckch-detail-title').textContent(),'Ladder Challenge','Challenge Centre opens a remaining mode');
      await page.locator('[data-mode="three-pm-ladder"]').click();
      assert.equal(await page.locator('#ckch-detail-title').textContent(),'3PM Milestones');
      assert.equal(await page.locator('a.ckch-open-experience').getAttribute('href'),'#three-point-made','3PM Milestones still opens the shared hoop');
      await page.locator('[data-mode="ladder"]').click();
      assert.equal(await page.locator('[data-mode]').count(),7,'seven catalog modes remain');
      await page.locator('[data-category="community"]').click();
      assert.equal(await page.locator('[data-mode]').count(),1,'community filter isolates its mode');
      await page.locator('[data-category="all"]').click();
      await page.getByRole('searchbox',{name:'Search challenges'}).fill('One-Way');
      assert.equal(await page.locator('[data-mode]').count(),1,'search narrows catalog');
      await page.getByRole('searchbox',{name:'Search challenges'}).fill('');
      assert.equal(await page.locator('[data-mode]').count(),7);
      await assertNoOverflow(page,`${profile.name} catalog`);await capture(page,`${profile.name}-challenges`);
      await page.locator('[data-mode="one-way"]').click();
      await page.locator('a[href="#one-way-middling"]').click();
      await page.locator('.ml-ladder').waitFor();
      assert.equal(await page.locator('.ml-details dd').first().textContent(),'—','no invented completed legs');
      assert.equal(await page.getByRole('button',{name:'Join round when available'}).isDisabled(),true);
      await assertNoOverflow(page,`${profile.name} One-Way`);await capture(page,`${profile.name}-one-way`);

      await openRoute(page,'trophy-room','.ck-dash-lb');
      await page.locator('.ck-dash-lb').getByRole('tab',{name:'Professional Bettors'}).waitFor();
      assert.match(page.url(),/member=leaderboard$/,'old Trophy Room links open the Leaderboard');
      assert.equal(await page.locator('.tr-museum,[data-tr-slot]').count(),0,'trophy museum is not mounted');
      assert.equal(await page.getByTestId('trophy-nested-tabs').count(),0,'Trophies and Leaderboard nested tabs are gone');
      assert.equal(await page.getByRole('tab',{name:'Trophies',exact:true}).count(),0);
      assert.equal(await page.getByRole('button',{name:'Trophy Room',exact:true}).count(),0);
      if(profile.isMobile){
        assert.equal(await navigation.getByRole('button',{name:'Leaders',exact:true}).getAttribute('aria-current'),'true');
        assert.equal(await navigation.getByRole('button',{name:'Hub',exact:true}).count(),0,'Hub tab stays hidden');
      } else {
        assert.equal(await navigation.getByRole('link',{name:/^Leaderboard$/i}).getAttribute('aria-current'),'page');
        assert.equal(await navigation.locator('a[href="/hub"]:visible').count(),0,'Hub tab stays hidden');
      }
      await assertNoOverflow(page,`${profile.name} Leaders`);await capture(page,`${profile.name}-leaders`);

      await openRoute(page,'creator-studio','.ck-creator-form');
      await page.locator('#art-title').fill('EXAMPLE Original Hoop');
      await page.locator('#artist-name').fill('EXAMPLE Artist');
      await page.locator('#art-category').selectOption('card');
      await page.locator('#art-description').fill('EXAMPLE local draft used only by automated browser verification.');
      await page.locator('input[name="rights"]').check();
      await page.getByRole('button',{name:'Save draft on this device'}).click();
      await page.locator('[data-draft-status]').filter({hasText:'Saved on this device'}).waitFor();
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('[data-draft-status]').filter({hasText:'Draft restored'}).waitFor();
      assert.equal(await page.locator('#art-title').inputValue(),'EXAMPLE Original Hoop');
      assert.equal(await page.locator('#artist-name').inputValue(),'EXAMPLE Artist');
      assert.equal(await page.locator('input[name="rights"]').isChecked(),true);
      await assertNoOverflow(page,`${profile.name} Creator Studio`);await capture(page,`${profile.name}-creator-studio`);

      await openRoute(page,'challenge-guide','[data-unit-form]');
      assert.equal(await page.locator('[aria-label="Three-step challenge guide"] article').count(),3,'three-step in-app guide is present');
      const guideGeometry=await page.locator('.ck-howto-guide article').evaluateAll(cards=>cards.map(card=>{
        const heading=card.querySelector('h2').getBoundingClientRect();
        const paragraph=card.querySelector('p').getBoundingClientRect();
        return {headingBottom:heading.bottom,paragraphTop:paragraph.top};
      }));
      assert.equal(guideGeometry.length,3);
      for(const [index,geometry] of guideGeometry.entries()){
        assert.ok(geometry.paragraphTop>=geometry.headingBottom-1,`${profile.name} Settings guide ${index+1} paragraph overlaps its heading: ${JSON.stringify(geometry)}`);
      }
      await page.locator('#virtual-unit-size').fill('10');
      await page.locator('#virtual-unit-count').fill('2');
      assert.equal(await page.locator('[data-unit-result]').textContent(),'20 virtual Coins planned','virtual-unit planning calculation');
      assert.equal(await page.locator('#challenge-guide-prompt').inputValue(),PROVIDER_PROMPT,'Settings displays the complete shared NBA setup prompt');
      assert.equal(await page.getByRole('button',{name:'Copy setup prompt',exact:true}).isVisible(),true);
      await assertNoOverflow(page,`${profile.name} Settings`);await capture(page,`${profile.name}-settings`);

      // Exercise the feed's unavailable-session state from inside the member shell.
      const unauthorisedFeed=route=>route.fulfill({status:401,contentType:'application/json',body:'{"error":"Sign in required"}'});
      await context.route(origin+'/api/nba?**',unauthorisedFeed);
      await openRoute(page,'three-point-made','[data-hoop-game]','/index.html');
      await page.waitForFunction(()=>/sign in|unavailable/i.test(document.querySelector('[data-hoop-feed-status]')?.textContent || ''));
      assert.equal(await page.locator('[data-hoop-count]').textContent(),'—','unauthorised feed cannot manufacture a count');
      assert.equal(await page.locator('[data-hoop-counter]').count(),1,'one large made-three counter');
      assert.equal(await page.locator('[data-round-status]').textContent(),'Pending');
      assert.equal(await page.locator('[data-round-goal-tile] [data-hoop-goal]').textContent(),'—');
      assert.equal(await page.locator('[data-personal-state]').getAttribute('data-personal-state'),'signed-out');
      const ordered=await page.evaluate(()=>{
        const first=document.querySelector('.ck3pm-disclosure');
        const goal=document.querySelector('[data-round-goal-tile]');
        const state=document.querySelector('[data-personal-state]');
        const counter=document.querySelector('[data-hoop-counter]');
        const heading=document.querySelector('[data-round-status]');
        return (heading.compareDocumentPosition(counter)&Node.DOCUMENT_POSITION_FOLLOWING) &&
          (counter.compareDocumentPosition(goal)&Node.DOCUMENT_POSITION_FOLLOWING) &&
          (goal.compareDocumentPosition(state)&Node.DOCUMENT_POSITION_FOLLOWING) &&
          (state.compareDocumentPosition(first)&Node.DOCUMENT_POSITION_FOLLOWING);
      });
      assert.ok(ordered,'status, one counter and both tiles precede 3PM rules');
      if (profile.isMobile) {
        const [goalBox, personalBox, rulesBox]=await Promise.all([
          page.locator('[data-round-goal-tile]').boundingBox(),page.locator('[data-personal-state]').boundingBox(),
          page.locator('[data-3pm-rules] summary').first().boundingBox(),
        ]);
        const usable=await page.locator('.ck3pm-tile').evaluateAll(tiles=>tiles.map(tile=>{
          const css=getComputedStyle(tile);
          return tile.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
        }));
        try {
          assert.ok(usable.every(width=>width>=144),`each tile has usable mobile width: ${usable}`);
          assert.ok(goalBox.y+goalBox.height<profile.viewport.height+96,`progress tiles appear before scrolling: ${JSON.stringify({goalBox,personalBox})}`);
          assert.ok(rulesBox.y<profile.viewport.height+122,`first disclosure follows directly after the status block: ${JSON.stringify({goalBox,personalBox,rulesBox})}`);
        } catch (error) {
          const info=await page.evaluate(()=>{
            const selectors=['#ck-public-nav','.mb-top','.mb-main','.mb-box','.mb-box-h','.mb-box-b','.ckai-challenge-strip','.ckai-challenge-strip > div','.ckai-challenge-strip > button',
              '.ck-foundation-content','.ckhoop-heading','.ckhoop-heading h1','.ck3pm-stage','.ck3pm-status-title','.ck3pm-stage h2','.ck3pm-data','.ckhoop-court','.ckhoop-court-top','.ckhoop-hoop-scene',
              '.ckhoop-counter','.ckhoop-count-circle','.ckhoop-count-circle > span','[data-hoop-count-label]','.ck3pm-tiles','[data-round-goal-tile]','[data-personal-state]',
              '[data-personal-state] h2','[data-personal-state] strong','[data-personal-label]','[data-hoop-refresh]','[data-3pm-rules] summary','.mb-tabbar'];
            const v=visualViewport;
            return {viewport:[innerWidth,innerHeight],document:[document.documentElement.clientWidth,document.documentElement.clientHeight],
              scroll:[scrollX,scrollY],visual:v?[v.width,v.height,v.offsetLeft,v.offsetTop,v.scale]:null,
              style:document.documentElement.dataset.mbStyle,fontStatus:document.fonts?.status,
              nodes:selectors.map(s=>{
                const e=document.querySelector(s);
                if(!e)return [s,null];
                const r=e.getBoundingClientRect(),c=getComputedStyle(e);
                return [s,{y:r.y,w:r.width,h:r.height,b:r.bottom,display:c.display,columns:c.gridTemplateColumns,
                  font:c.fontFamily,size:c.fontSize,line:c.lineHeight,zoom:c.zoom,borderBox:c.boxSizing,padding:c.padding,margin:c.margin,textAdjust:c.webkitTextSizeAdjust}];
              })};
          }).catch(()=>null);
          console.error('Live Hoop fold failure',JSON.stringify({browser:browser.version(),goalBox,personalBox,rulesBox,info}));
          // Keep both original assertions and their viewport intact. A
          // failure screenshot must not scroll, resize, or change focus.
          if(artifactDir)await page.screenshot({path:join(artifactDir,`${profile.name}-3pm-pending-fold-failure.png`),timeout:6500}).catch(()=>{});
          throw error;
        }
      }
      await capture(page,`${profile.name}-3pm-pending`);
      const rules=page.locator('[data-3pm-rules] details');
      assert.equal(await rules.count(),8);
      assert.equal(await page.locator('[data-3pm-rules] details[open]').count(),0);
      const summary=rules.first().locator('summary');
      const bounds=await summary.boundingBox();
      assert.ok(bounds.height>=44,'rules remain easy to tap');
      await summary.press('Enter');
      assert.equal(await page.locator('[data-3pm-rules] details[open]').count(),1);
      await summary.press('Space');
      assert.equal(await page.locator('[data-3pm-rules] details[open]').count(),0);
      assert.equal(await page.locator('[data-hoop-sound]').getAttribute('aria-pressed'),'false','sound is opt-in');
      assert.equal(await page.evaluate(()=>window.__foundationAudioContexts),0,'no audio starts without explicit consent');
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'0');
      assert.equal(await page.locator('.is-threshold-reached,.is-entry-success').count(),0,'no entry success without an accepted record');

      // The EXAMPLE data below never leaves this test route or becomes app data.
      await context.unroute(origin+'/api/nba?**',unauthorisedFeed);
      let fixtureCount=2;
      let fixtureOffline=false;
      let boxRequests=0;
      await context.route(url=>url.origin===origin && url.pathname==='/api/nba',async route=>{
        const url=new URL(route.request().url());
        if(url.searchParams.get('feed')==='scoreboard') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(scoreboard)});
        if(url.searchParams.get('feed')==='boxscore' && url.searchParams.get('gameId')===GAME){
          boxRequests++;
          return route.fulfill({status:fixtureOffline ? 502 : 200,contentType:'application/json',body:JSON.stringify(fixtureOffline ? {error:'EXAMPLE simulated outage'} : box(fixtureCount))});
        }
        unexpectedRequests.push(route.request().url());
        return route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({error:'Unexpected EXAMPLE test request'})});
      });
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator(`select[data-hoop-player] option[value="${PLAYER}"]`).waitFor({state:'attached'});
      assert.equal(await page.locator('[data-hoop-game]').inputValue(),GAME,'live game selected from actual scoreboard shape');
      assert.equal(await page.locator('[data-hoop-player]').inputValue(),'','player is not chosen arbitrarily');
      await page.locator('[data-hoop-player]').selectOption(PLAYER);
      await page.waitForFunction(()=>document.querySelector('[data-hoop-count]')?.textContent==='2');
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'0','baseline does not replay older makes');
      assert.equal(await page.locator('.is-threshold-reached,.is-entry-success').count(),0,'view selection creates no accepted entry');

      const refreshBox=async()=>{
        const response=page.waitForResponse(r=>{const url=new URL(r.url());return url.origin===origin && url.pathname==='/api/nba' && url.searchParams.get('feed')==='boxscore' && url.searchParams.get('gameId')===GAME;});
        await page.locator('[data-hoop-refresh]').click();
        await response;
        await page.waitForFunction(()=>document.querySelector('[data-hoop-refresh]')?.disabled===false);
      };
      fixtureCount=3;
      await refreshBox();
      await page.waitForFunction(()=>document.querySelector('[data-hoop-count]')?.textContent==='3');
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'0','read-only count increases cannot celebrate without an accepted entry');
      assert.equal(await page.locator('[data-hoop-counter].is-entry-success').count(),0,'unaccepted counter stays neutral');
      await refreshBox();
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'0','same read-only count does not produce a swish');
      fixtureCount=1;
      await refreshBox();
      assert.equal(await page.locator('[data-hoop-count]').textContent(),'1','provider correction changes the shown count');
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'0','correction does not replay a swish');
      assert.equal(await page.locator('.is-threshold-reached,.is-entry-success').count(),0);
      fixtureOffline=true;
      await refreshBox();
      await page.waitForFunction(()=>/unavailable/i.test(document.querySelector('[data-hoop-feed-status]')?.textContent || ''));
      assert.equal(await page.locator('[data-hoop-count]').textContent(),'1','outage retains last known total');
      fixtureOffline=false;fixtureCount=4;
      await refreshBox();
      assert.equal(await page.locator('[data-hoop-count]').textContent(),'4');
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'0','reconnect syncs without historical celebration flood');
      assert.ok(boxRequests>=5,'real renderer requested the box-score proxy repeatedly');
      await assertNoOverflow(page,`${profile.name} hoop`);await capture(page,`${profile.name}-three-point-made`);
      await page.locator('a.ckhoop-back').click();
      await page.locator('.ckch').waitFor();
      assert.equal(await page.locator('[data-mode]').count(),7,'return navigation restores the remaining challenge modes');
      assert.equal(await page.locator('.ckch-mode-title',{hasText:'3PM Challenge'}).count(),0);
      assert.equal(await page.locator('.ckch-mode-title',{hasText:'3PM Milestones'}).count(),1);

      // Test the existing module's future entry-adapter contract directly. No entry
      // endpoint is invented, and no acceptance data is added to the served app.
      await openRoute(page,'creator-studio','.ck-foundation-content');
      const mountAccepted=async line=>{
        await page.evaluate(async config=>{
          window.__foundationTestCleanup?.();
          const {mountLiveHoop}=await import('/foundations/live-hoop.js');
          window.__foundationTestCleanup=mountLiveHoop(document.querySelector('.ck-foundation-content > div'),config);
        },{memberId:'EXAMPLE-member',verifiedEntry:{entryId:'EXAMPLE-accepted-entry',memberId:'EXAMPLE-member',gameId:GAME,playerId:PLAYER,source:'server',verified:true,accepted:true,status:'accepted',line,operator:'over',goal:7}});
      };
      fixtureCount=4;
      await mountAccepted(4.5);
      await page.waitForFunction(()=>document.querySelector('[data-hoop-count]')?.textContent==='4' && /5 made threes/.test(document.querySelector('[data-hoop-threshold]')?.textContent || ''));
      assert.equal(await page.locator('.is-threshold-reached,.is-entry-success').count(),0,'Over4.5 has not succeeded at four');
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'0','accepted-entry baseline does not replay earlier makes');
      assert.equal(await page.locator('[data-hoop-counter]').count(),1,'accepted view retains one large counter');
      assert.equal(await page.locator('[data-hoop-counter].is-entry-success').count(),0,'counter remains neutral below accepted line');
      assert.equal(await page.locator('.ckhoop-marker').count(),0,'no row of little per-make circles');
      assert.equal(await page.locator('[data-hoop-goal]').textContent(),'7');
      fixtureCount=5;await refreshBox();
      assert.equal(await page.locator('[data-hoop-entry-state].is-threshold-reached').count(),1,'Over4.5 succeeds at five');
      assert.equal(await page.locator('[data-personal-state]').getAttribute('data-personal-state'),'success');
      assert.equal(await page.locator('[data-personal-icon]').textContent(),'✓');
      assert.equal(await page.locator('[data-hoop-counter].is-entry-success').count(),1,'large counter turns green at this member’s accepted threshold');
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'1','fresh qualifying count produces one swish');
      await refreshBox();
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'1','duplicate qualifying count does not repeat its swish');
      assert.equal(await page.locator('[data-hoop-goal]').textContent(),'7','personal hit does not change the overall goal');
      assert.equal(await page.locator('[data-hoop-goal-note]').textContent(),'Made threes toward the round goal');
      fixtureCount=4;await refreshBox();
      assert.equal(await page.locator('.is-threshold-reached,.is-entry-success').count(),0,'provider correction retracts green target state');
      fixtureCount=3;
      await mountAccepted(3.5);
      await page.waitForFunction(()=>document.querySelector('[data-hoop-count]')?.textContent==='3' && /4 made threes/.test(document.querySelector('[data-hoop-threshold]')?.textContent || ''));
      assert.equal(await page.locator('.is-threshold-reached,.is-entry-success').count(),0,'Over3.5 has not succeeded at three');
      fixtureCount=4;await refreshBox();
      assert.equal(await page.locator('[data-hoop-entry-state].is-threshold-reached').count(),1,'Over3.5 succeeds at four');
      assert.equal(await page.locator('[data-hoop-counter].is-entry-success').count(),1);
      assert.equal(await page.locator('[data-hoop-swish-total]').getAttribute('data-hoop-swish-total'),'1','different accepted line celebrates its own first qualifying count');
      assert.equal(await page.locator('[data-hoop-goal]').textContent(),'7');
      await assertNoOverflow(page,`${profile.name} personal-entry hoop`);
      await capture(page,`${profile.name}-entry-threshold`);
      assert.equal(await page.locator('[data-hoop-sound]').getAttribute('aria-pressed'),'false');
      assert.equal(await page.evaluate(()=>window.__foundationAudioContexts),0,'qualifying makes remain silent without opt-in');
      await page.evaluate(()=>{window.__foundationTestCleanup?.();window.__foundationTestCleanup=null;});
      assert.deepEqual(errors,[],`${profile.name} uncaught page errors`);
      assert.deepEqual(unexpectedConsole,[],`${profile.name} unexpected browser console errors`);
      assert.deepEqual(unexpectedRequests,[],`${profile.name} unexpected network requests`);
    } catch (error) {
      console.error(`${profile.name} browser diagnostics`,{errors,unexpectedConsole,unexpectedRequests});
      if(profile.isMobile&&String(error?.message).includes('.mb-tabbar')){
        try{
          const snapshot=await page.evaluate(dockFailureSnapshot);
          const cdp=await context.newCDPSession(page);
          try{
            const layout=await cdp.send('Page.getLayoutMetrics');
            const documentNode=await cdp.send('DOM.getDocument',{depth:0});
            const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:documentNode.root.nodeId,selector:'.mb-tabbar button[data-main-nav="settings"]'});
            const quad=nodeId?await cdp.send('DOM.getContentQuads',{nodeId}).catch(()=>null):null;
            console.error('Mobile dock pointer failure',JSON.stringify({
              browser:browser.version(),profile:profile.viewport,snapshot,quad,
              metrics:{layout:layout.cssLayoutViewport,visual:layout.cssVisualViewport},
            }));
          }finally{await cdp.detach();}
        }catch(diagError){console.error('Mobile dock diagnostics unavailable:',diagError.message);}
        if(artifactDir)await page.screenshot({path:join(artifactDir,'mobile-dock-click-failure.png'),timeout:6000}).catch(()=>{});
        // Try the native touchscreen path for diagnosis only. Regardless of
        // what this observes, the first required pointer failure remains red.
        const touchProbe={passed:false};
        try {
          await page.locator('.mb-tabbar').getByRole('button',{name:'Settings',exact:true}).tap({timeout:4000});
          await page.getByTestId('settings-bot-ai-tabs').waitFor({timeout:4000});
          touchProbe.passed=true;
        }catch(touchError){touchProbe.message=String(touchError.message).split('\n')[0];}
        touchProbe.events=await page.evaluate(()=>window.ckDockDiagnosticEvents?.slice(-8)||[]).catch(()=>[]);
        console.error('Mobile dock native touch comparison (not a release pass)',JSON.stringify(touchProbe));
      }
      throw error;
    } finally {
      await context.close();
    }
  }
  console.log('Foundations browser smoke PASS: desktop/mobile navigation, catalog, One-Way pending ladder, Leaders, local Creator draft, and verified-count hoop.');
} finally {
  if(browser) await browser.close().catch(()=>{});
  server.kill('SIGTERM');
  await new Promise(resolveExit=>{if(server.exitCode!==null)return resolveExit();const timeout=setTimeout(()=>{server.kill('SIGKILL');resolveExit();},3000);server.once('exit',()=>{clearTimeout(timeout);resolveExit();});});
  rmSync(scratch,{recursive:true,force:true});
}
