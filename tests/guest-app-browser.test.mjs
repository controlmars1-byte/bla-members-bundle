// The real pages in a real browser, as a guest and as a member, on small phone, phone and desktop.
// Guests: /props, /leaderboard and /challenge-center, read-only. Nothing is stubbed except the prop list itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';

const { chromium } = await import('playwright').catch(() => ({ chromium: null }));
const ROOT = fileURLToPath(new URL('../', import.meta.url)), read = f => readFileSync(join(ROOT, f), 'utf8');
const DATE = '2026-12-25';
const INCOMPLETE = '2026-12-26';
const NAV = { 'court-kings': 'rgb(245, 196, 81)', challenges: 'rgb(39, 218, 142)', leaderboard: 'rgb(34, 211, 238)', settings: 'rgb(255, 92, 200)' };

function fixtures() {
  const settled = (id, player, grade, finalStat) => ({ publicSettledEligible: true, player, grade, finalStat, line: 15.5, side: 'over', game: 'DEN @ LAL', gameKey: 'DEN-LAL', market: 'pts', marketLabel: 'Points', originalScore: 70, espnGameId: '401000001', espnPlayerId: String(id),
    signals: ['King'], passedChecks: ['Green Matchup'], verifiedScore: { source: 'espn_scoreboard_and_boxscore', eventId: '401000001', gameKey: 'DEN-LAL', awayScore: 85, homeScore: 131, finalMargin: 46 } });
  const allResults = [settled(1, 'Sample Hit', 'hit', 20), { ...settled(2, 'Sample Miss', 'miss', 9), signals: ['Queen'], isQueenAltLine: true, openingLine: 21.5 }];
  const projection = guestSettledScorecard({ slateDate: DATE, allResults, signalsBreakdown: { King: { available: true, allResults: [allResults[0]] }, Queen: { available: true, allResults: [allResults[1]] } } });
  const tipISO = new Date(Date.now() + 6 * 3600e3).toISOString();
  const zones = Object.fromEntries(['rim', 'paint', 'mid', 'leftCorner', 'rightCorner', 'atb3'].map(z => [z, { fga: 20, fgm: 10, oppFgPct: 50, oppRank: 25 }]));
  const prop = { id: 'a', player: 'Sample Player', playerKey: 'sample player', team: 'DEN', opp: 'LAL', position: 'PG', verifiedPosition: 'PG', game: 'DEN @ LAL', gameKey: 'DEN-LAL', away: 'DEN', home: 'LAL', tipISO, market: 'pts', side: 'over', line: 15.5, decimalOdds: 1.9, americanOdds: '-111', bookmaker: 'Sample',
    source: 'DraftKings Live Slate', score: 72, rawScore: 72, zones, dvpRank: 25, hits: 7, misses: 3, sampleSize: 10, l10Pct: 70, logs: Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${20 - i}`, opp: 'LAL', stat: 12 + i, min: 34 })) };
  return { kv: { 'members/index': [], 'court-kings/scorecard/v1/index': { dates: [DATE, INCOMPLETE] }, ['court-kings/public-settled-v1:' + DATE]: { schema: 3, completion: { complete:true, slateDate:DATE, source:'espn_scoreboard_and_boxscore', scheduledGames:2, terminalGames:2, checkedAt:'2026-12-26T06:00:00Z' }, projection }, ['court-kings/public-settled-v1:' + INCOMPLETE]: { schema:1, projection:{...projection,slateDate:INCOMPLETE} } },
    slate: { props: [prop], games: [{ gameKey: 'DEN-LAL', label: 'DEN @ LAL', away: 'DEN', home: 'LAL', tipISO, state: 'pre' }], counts: { totalProps: 1 }, public: true } };
}

test('guest pages show stats and finished results only; the member app keeps everything', { skip: !chromium && 'Playwright required', timeout: 240000 }, async t => {
  const { kv, slate } = fixtures();
  const probe = createServer(); await new Promise(r => probe.listen(0, r)); const port = probe.address().port; await new Promise(r => probe.close(r));
  const origin = `http://localhost:${port}`; let out = '';
  const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'test', BLA_DATA_DIR: mkdtempSync(join(tmpdir(), 'ck-guest-app-')), PORT: String(port), SITE_ORIGIN: origin, SESSION_SECRET: randomBytes(36).toString('base64url'),
    WHOP_TEST_PAID_EMAILS: '*@example.com', BLA_LADDER_NO_TIMER: '1', BLA_NBA_SCOREBOARD_URL: 'http://127.0.0.1:9/none.json', DATA_SEED: gzipSync(JSON.stringify({ career: { startDate: '2026-12-01', startBankroll: 100, bets: [] }, kv })).toString('base64') } });
  t.after(() => server.kill('SIGKILL'));
  server.stdout.on('data', d => out += d); server.stderr.on('data', d => out += d);
  for (let i = 0; i < 300 && !out.includes('members server up'); i++) await new Promise(r => setTimeout(r, 50));
  assert.match(out, /members server up/);
  const signup = await fetch(origin + '/api/auth/signup', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'm@example.com', displayName: 'Member', password: 'correct-horse' }) });
  assert.equal(signup.status, 201);
  const cookies = signup.headers.getSetCookie().map(c => { const [name, ...v] = c.split(';')[0].split('='); return { name, value: v.join('='), url: origin }; });
  // Complete the ordinary one-time setup for this disposable test identity before
  // checking the signed-in board. Never hide or bypass the real welcome overlay.
  const cookieHeader=signup.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
  const setup=await fetch(origin+'/api/account/welcome-setup',{method:'POST',headers:{origin,cookie:cookieHeader,'content-type':'application/json'},body:JSON.stringify({username:'GuestQA',coins:500,pct:2,aiPrompt:'Synthetic guest access regression test prompt only.'})});
  assert.equal(setup.status,200,await setup.clone().text());
  const setupStatus=await fetch(origin+'/api/account/welcome-setup',{headers:{cookie:cookieHeader}});
  assert.equal((await setupStatus.json()).done,true);
  const browser = await chromium.launch(); t.after(() => browser.close().catch(() => {}));

  // The member app itself still needs sign-in, and Bot stays members-only.
  { const c = await browser.newContext({ serviceWorkers: 'block' }), p = await c.newPage(); await p.goto(origin + '/dashboard#/?member=court-kings'); await p.waitForURL(/\/sign-in/);
    await p.goto(origin + '/bot'); assert.equal(await p.locator('[data-testid="members-only"]').count(), 1);
    await p.goto(origin + '/props#/?member=progress'); await p.waitForFunction(() => /member=court-kings/.test(location.hash)); await c.close(); }

  const seen = p => p.evaluate(() => {
    const n = sel => [...document.querySelectorAll(sel)].filter(x => x.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && x.getBoundingClientRect().width > 1).length;
    return { overflow: document.documentElement.scrollWidth - innerWidth, bell: n('[data-ck-tiffany-alert-bell]'), profile: n('a[href^="/profile"]'), copy: n('[data-ck-copy], [data-ck-watch]'),
      slip: n('.cks-dock, .cks-slip-fab, [data-act="toggle-slip"], [data-act="toggle-list"], [data-act="stake-coins-single"], [data-testid="ck-board-slip-btn"]'),
      progress: n('[data-testid="ck-compact-progress"], [data-box="progress"], [data-box="mybets"], [data-box="slip"], [data-box="bankroll"], .ck-prog3d'), money: n('.sa-card.sa-settled'), week: n('.cks-week') };
  });
  const none = { bell: 0, profile: 0, copy: 0, slip: 0, progress: 0, money: 0, week: 0 };

  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 900 } }), p = await context.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('request', r => { if (r.url().includes('/week-results')) errors.push('a guest asked for the member week boxes'); });
    const guestRequests=[];
    p.on('request',r=>{const u=new URL(r.url());if(u.origin===origin)guestRequests.push(u.pathname);});
    await p.route('**/api/court-kings/slate*', r => r.fulfill({ json: slate }));
    const guest = async label => { const { overflow, ...rest } = await seen(p); assert.deepEqual(rest, none, `${label} at ${width}`); assert.ok(overflow <= 0, `${label} fits ${width}`); };

    await p.goto(origin + '/props#/?member=court-kings'); await p.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' });
    await p.waitForTimeout(800); await guest('props');
    assert.match((await p.locator('body').innerText()).toUpperCase(), /SAMPLE PLAYER/);
    // Same cards and breakdown as a member; no filters, no signal coins.
    const filters = () => p.evaluate(() => [...document.querySelectorAll('.cks-rail, .cks-rail-filters, .cks-filters-dialog, [data-act="open-filters"], [data-act="toggle-filter"], [data-act="ps-leaderboard"], [data-act="pick-market"], .cks-coin-tag, [data-role="top-leaders-btn"]')].filter(x => x.checkVisibility()).length);
    assert.equal(await filters(), 0, 'no filters for visitors');
    assert.equal(await p.locator('[data-role="top-shortcuts"] [data-act="quick-start"]').count(),0,'guest never mounts moved shortcuts');
    assert.equal(await p.locator('[data-act="toggle-filter"]').count(), 0, 'filter choices are not in the page');
    const card = p.locator('.cks-bcard[data-act="view-details"], .cks-mcard [data-act="view-details"], .cks-mcard[data-act="view-details"], [data-act="open-mobile-breakdown"], [data-act="view-details"]').filter({ visible: true }).first();
    await card.click(); const sheet = p.locator('.cks-breakdown-royal.is-mobile-open'); await sheet.waitFor();
    assert.match((await sheet.innerText()).toUpperCase(), /SAMPLE PLAYER/, 'the breakdown pop-up opens');
    assert.equal(await sheet.locator('[data-act="toggle-list"], [data-act="stake-coins-single"], [data-act="star"]').filter({ visible: true }).count(), 0, 'no slip or coins in the breakdown');
    assert.equal(await filters(), 0);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/sheet-${width}.png` });
    await p.locator('.cks-breakdown-royal button[data-act="close-drawer"]').filter({ visible: true }).first().click(); await sheet.waitFor({ state: 'detached' });
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/props-${width}.png` });
    if (width < 1000) assert.deepEqual(await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.mb-tabbar .mb-tab')].map(x => [x.dataset.mainNav, getComputedStyle(x).color]))), NAV, 'guest nav');

    await p.getByTestId('ck-open-scorecard-btn').click();
    assert.match(await p.evaluate(()=>location.hash),/view=scorecard/);
    await p.locator('[data-testid="ck-scorecard-row"]').first().waitFor({ state: 'attached' });
    await p.locator('.cks-sc-market').evaluateAll(all => all.forEach(d => { d.open = true; }));
    assert.deepEqual(await p.locator('[data-testid="ck-scorecard-row"]').evaluateAll(all => all.map(x => [x.dataset.grade, [...x.querySelectorAll('[data-stamp]')].map(i => i.dataset.stamp).join()])), [['hit', 'hit'], ['miss', 'blowout']]);
    await guest('results');
    assert.equal(await p.locator('[data-testid="ck-scorecard-row"]').count(),2);
    assert.equal(await p.locator('[data-testid="ck-scorecard-signal-king"], [data-testid="ck-scorecard-signal-queen"]').filter({ visible: true }).count(), 2, 'guests see King Signal and Queen Alt cards only');
    assert.equal(await p.locator('[data-testid="ck-scorecard-signal-rebound"], [data-testid="ck-scorecard-signal-steal"], [data-testid="ck-scorecard-signal-block"], [data-grade="pending"], [data-testid="ck-week-results"]').filter({ visible: true }).count(), 0);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/results-${width}.png` });

    const navToggle=p.locator('[data-ck-nav-toggle]').first();
    if (await navToggle.isVisible()) { await navToggle.click(); await p.locator('[data-ck-nav-drawer].is-open a', { hasText: /^Leaderboard$/i }).click(); }
    else await p.locator('header nav a[href="/leaderboard"]').first().click();
    await p.waitForURL('**/leaderboard');
    await p.waitForTimeout(1500); await guest('leaderboard');
    assert.deepEqual(await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href*="member=court-kings"]')].map(a => a.getAttribute('href').split('#')[0]))]), ['/props'], 'guest menus lead to the guest Props page');
    await p.goto(origin + '/challenge-center'); await p.waitForTimeout(2000); await guest('ladder');
    const ladder = await p.locator('body').innerText();
    assert.match(ladder, /DAY [67]/i); assert.doesNotMatch(ladder, /No members are on Levels|No completed Level 10/i);
    assert.equal(await p.locator('.sa-ball:not([hidden])').count(), 1, 'guest can play Straight Shot on Challenge Center');
    assert.equal(await p.locator('.sa-card.sa-pending').filter({ visible: true }).count(), 1, 'guest can see orange pending AI card');
    await p.locator('[data-ladder-start]').click(); await p.waitForURL(/\/sign-in/);
    assert.deepEqual(errors, []); await context.close();

    const mine = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 900 } }); await mine.addCookies(cookies);
    const m = await mine.newPage(); await m.route('**/api/court-kings/slate*', r => r.fulfill({ json: slate }));
    await m.goto(origin + '/dashboard#/?member=court-kings'); await m.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' }); await m.waitForTimeout(1500);
    const shortcuts = m.locator('[data-role="top-shortcuts"] .cks-qs-chip');
    assert.deepEqual(await shortcuts.evaluateAll(all=>all.map(x=>x.dataset.qs)),['today','minutes_up','threes','form','defense','saved']);
    assert.equal(await m.locator('.cks-rail [data-act="quick-start"]:not([data-qs="cushion"])').count(),0);
    assert.equal(await m.locator('[data-act="set-view"][data-view="movers"]').count(),0);
    const order=await m.evaluate(()=>{const g=document.querySelector('[data-role="top-games-list"]').getBoundingClientRect(),s=document.querySelector('[data-role="top-shortcuts"]').getBoundingClientRect(),b=document.querySelector('.cks-board-body').getBoundingClientRect();return {g:g.bottom,s:s.top,z:s.bottom,b:b.top,overflow:document.documentElement.scrollWidth-innerWidth}});
    assert.ok(order.s>=order.g-1&&order.z<=order.b+1&&order.overflow<=0,JSON.stringify(order));
    for(const id of ['minutes_up','threes','form','defense','saved','today']){const chip=m.locator('[data-role="top-shortcuts"] [data-qs="'+id+'"]');await chip.click();await chip.waitFor();assert.equal(await chip.getAttribute('aria-pressed'),'true',id+' active');}
    if(process.env.SHOTS)await m.screenshot({path:`${process.env.SHOTS}/member-shortcuts-${width}.png`});
    const app = await seen(m); for (const k of ['bell', 'profile', 'slip', 'progress']) assert.ok(app[k] > 0, `member keeps ${k} at ${width}`);
    // Paid member filters remain the original responsive layout: modal on phone,
    // the actual inline Filters & sorting rail on desktop (top button intentionally hidden).
    // Phones intentionally hide the Beginner/Pro switch and render the compact Pro filters.
    // Exercise both selectable modes at desktop, and the actual phone filter UI at 320/390.
    for(const mode of (width<=760?['pro']:['beginner','pro'])){
      if(width>760)await m.locator('[data-act="set-mode"][data-mode="'+mode+'"]').click();
      if(width<=1160){await m.getByTestId('ck-top-filters-btn').click();await m.locator('.cks-filters-dialog').waitFor();}
      else await m.locator('.cks-rail-filters').waitFor();
      const pace=m.locator('[data-act="toggle-pace"]').filter({visible:true});
      await pace.waitFor(); assert.equal(await pace.count(),1,'one Pace toggle in '+mode);
      await pace.click();assert.equal(await pace.getAttribute('aria-pressed'),'false');assert.match(await pace.innerText(),/Pace off/i);
      await pace.click();assert.equal(await pace.getAttribute('aria-pressed'),'true');assert.match(await pace.innerText(),/Pace on/i);
      if(mode==='pro')assert.equal(await m.locator('[data-act="pace-window"]').filter({visible:true}).count(),1,'Pro keeps pace window');
      if(width<=1160)await m.keyboard.press('Escape');
    }
    if(width>1160){const rail=m.locator('.cks-rail-filters');assert.ok(await rail.locator('[data-act="reset-filters"]').last().isEnabled());await rail.locator('[data-act="reset-filters"]').last().click();assert.equal(await m.getByTestId('ck-top-filters-btn').isVisible(),false);}
    console.log('Guest and member privacy/filter browser verified at width',width);
    if (width < 1000) assert.deepEqual(await m.evaluate(() => Object.fromEntries([...document.querySelectorAll('.mb-tabbar .mb-tab')].map(x => [x.dataset.mainNav, getComputedStyle(x).color]))), NAV, 'member nav');
    else assert.ok(await m.locator('.mb-side .mb-side-i').count() >= 4, 'member sidebar');
    await m.goto(origin + '/challenge-center'); await m.waitForTimeout(2000);
    const page = await seen(m); assert.ok(page.money === 1 && (await m.locator('.sa-card').filter({ visible: true }).count()) === 2 && page.copy > 0 && page.bell > 0, 'member ladder page keeps its panels, actions and bell');
    await mine.close();
  }
});
