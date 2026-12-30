import test from 'node:test';
import assert from 'node:assert/strict';
import { site } from './helpers-lolnba-site.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';
const { chromium } = await import('playwright').catch(()=>({}));
const date='2026-12-28';
function feed(stage) {
  const row={publicSettledEligible:true,player:'Example Forward',team:'DEN',market:'pts',marketLabel:'Points',gameKey:'DEN-LAL',
    game:'DEN @ LAL',espnGameId:'123',grade:'hit',side:'over',line:20.5,finalStat:22,finalScoreLabel:'PRIVATE',
    verifiedScore:{eventId:'123',gameKey:'DEN-LAL',source:'espn_scoreboard_and_boxscore',awayScore:stage===1?100:101,homeScore:99,finalMargin:stage===1?1:2}};
  const list=[{...row,player:'PRIVATE',publicSettledEligible:false},
    {...row,player:'PRIVATE',grade:'pending',pending:true},...(stage?[row]:[]),
    ...(stage===2?[{...row,player:'Example Guard',grade:'miss',finalStat:13}]:[])];
  const card=guestSettledScorecard({slateDate:date,signalsBreakdown:{King:{available:true,allResults:list}}});
  card.settledHistory={kingHistory:card.allResults.map(r=>({...r,date})),queenHistory:[],liveOnly:true};
  return card;
}
test('public scores come only from verified settled rows, including misses',()=>{
  assert.equal(feed(0).allResults.length,0);
  assert.deepEqual(feed(2).allResults.map(r=>r.grade),['hit','miss']);
  assert.doesNotMatch(JSON.stringify(feed(2)),/PRIVATE/);
  assert.equal(guestSettledScorecard(feed(2),true).allResults[0].finalScoreLabel,'DEN 101 · LAL 99 (Final)');
});
test('guest Results refresh while open, keep the last good result on error, omit switched credentials',{skip:!chromium,timeout:100000},async t=>{
  const {origin}=await site(t,[],{CK_WEEKLY_DRAFT:'1',BLA_LADDER_NO_TIMER:'1'});
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  t.after(()=>browser.close());
  for(const width of [390,1440]){
    const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
    p.setDefaultTimeout(12000);
    let stage=0,reads=0,leak=false;
    await p.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/api/court-kings/scorecard'){
        reads++;
        if((await req.allHeaders()).cookie?.includes('synthetic_switch'))leak=true;
        return route.fulfill(stage===3?{status:503,json:{}}:{json:stage===4?{guest:false,allResults:[{player:'PRIVATE'}]}:feed(stage)});
      }
      return route.continue();
    });
    await p.addInitScript(()=>{
      const original=window.setInterval;
      window.setInterval=(fn,ms,...args)=>{
        if(fn.name==='refreshPublicResults'&&ms===60000)window.tickResults=fn;
        return original(fn,ms,...args);
      };
    });
    await p.goto(origin+'/#/?member=court-kings&view=scorecard',{waitUntil:'domcontentloaded'});
    await p.getByTestId('ck-scorecard-signal-king').first().waitFor({state:'attached'});
    const rows=p.getByTestId('ck-scorecard-row');
    assert.equal(await rows.count(),0);
    await p.context().addCookies([{name:'synthetic_switch',value:'1',url:origin}]);
    for(stage=1;stage<=4;stage++){
      const count=reads;
      const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/court-kings/scorecard');
      await p.evaluate(returning=>{const now=Date.now();Date.now=()=>now+61000;
        if(returning) document.dispatchEvent(new Event('visibilitychange'));
        else window.tickResults();
      },stage===2);
      await (await response).finished();
      await p.waitForTimeout(250);
      assert.ok(reads>count);
      assert.equal(await rows.count(),stage===1?1:2);
      assert.match(await rows.first().textContent(),stage===1?/DEN 100 · LAL 99/:/DEN 101 · LAL 99/);
      assert.doesNotMatch(await p.locator('body').innerText(),/PRIVATE/);
      assert.equal(leak,false);
    }
    await p.close();
  }
});
