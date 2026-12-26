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
  const allResults = [settled(1, 'Sample Hit', 'hit', 20), settled(2, 'Sample Miss', 'miss', 9)];
  const projection = guestSettledScorecard({ slateDate: DATE, allResults, signalsBreakdown: {} });
  const tipISO = new Date(Date.now() + 6 * 3600e3).toISOString();
  const zones = Object.fromEntries(['rim', 'paint', 'mid', 'leftCorner', 'rightCorner', 'atb3'].map(z => [z, { fga: 20, fgm: 10, oppFgPct: 50, oppRank: 25 }]));
  const prop = { id: 'a', player: 'Sample Player', playerKey: 'sample player', team: 'DEN', opp: 'LAL', position: 'PG', verifiedPosition: 'PG', game: 'DEN @ LAL', gameKey: 'DEN-LAL', away: 'DEN', home: 'LAL', tipISO, market: 'pts', side: 'over', line: 15.5, decimalOdds: 1.9, americanOdds: '-111', bookmaker: 'Sample',
    source: 'DraftKings Live Slate', score: 72, rawScore: 72, zones, dvpRank: 25, hits: 7, misses: 3, sampleSize: 10, l10Pct: 70, logs: Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${20 - i}`, opp: 'LAL', stat: 12 + i, min: 34 })) };
  return { kv: { 'members/index': [], 'court-kings/scorecard/v1/index': { dates: [DATE, INCOMPLETE] }, ['court-kings/public-settled-v1:' + DATE]: { schema: 2, completion: { complete:true, slateDate:DATE, source:'espn_scoreboard_and_boxscore', scheduledGames:2, terminalGames:2, checkedAt:'2026-12-26T06:00:00Z' }, projection }, ['court-kings/public-settled-v1:' + INCOMPLETE]: { schema:1, projection:{...projection,slateDate:INCOMPLETE} } },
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
      progress: n('[data-testid="ck-compact-progress"], [data-box="progress"], [data-box="mybets"], [data-box="slip"], [data-box="bankroll"], .ck-prog3d'), zones: n('.cks-zones-action, [data-act="pick-court-zone"]'), money: n('.sa-card'), week: n('.cks-week') };
  });
  const none = { bell: 0, profile: 0, copy: 0, slip: 0, progress: 0, zones: 0, money: 0, week: 0 };

  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 900 } }), p = await context.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('request', r => { if (r.url().includes('/week-results')) errors.push('a guest asked for the member week boxes'); });
    const guestRequests=[];
    p.on('request',r=>{const u=new URL(r.url());if(u.origin===origin)guestRequests.push(u.pathname);});
    await p.route('**/api/court-kings/player-stats*',r=>r.fulfill({json:{guest:true,season:'2026-27',status:'fresh',players:Array.from({length:50},(_,i)=>({id:i+1,name:'Public Scorer '+(i+1),team:'DEN',GP:25,PTS:1000-i*10}))}}));
    const guest = async label => { const { overflow, ...rest } = await seen(p); assert.deepEqual(rest, none, `${label} at ${width}`); assert.ok(overflow <= 0, `${label} fits ${width}`); };

    await p.goto(origin + '/props#/?member=court-kings'); await p.locator('[data-testid="ck-guest-scorer-row"]').first().waitFor().catch(async e=>{console.error('Guest Top50 boot diagnostic',JSON.stringify({url:p.url(),errors,requests:guestRequests,headings:await p.locator('h1,h2,[role=alert],[role=status]').allTextContents()}));throw e;});
    await p.waitForTimeout(800); await guest('props');
    assert.equal(await p.locator('[data-testid="ck-guest-scorer-row"]').count(),50);
    assert.match(await p.locator('[data-testid="ck-guest-scorer-row"]').first().innerText(),/Public Scorer 1/);
    assert.equal(await p.locator('[data-testid="ck-guest-scorer-row"]').nth(49).locator('th').innerText(),'Public Scorer 50');
    const forbidden='.cks-rail, .cks-filters-dialog, .cks-filters-portal, [data-act="toggle-filter"], [data-act="ps-leaderboard"], [data-act="pick-market"], [data-act="view-details"], [data-testid="ck-board-mode-switch"], [data-role="top-games-list"]';
    assert.equal(await p.locator(forbidden).count(),0,'no member filter/prop controls mounted');
    const locked=p.getByTestId('ck-top-filters-btn'), prompt=p.getByRole('dialog',{name:'Members only'});
    await locked.click();await prompt.waitFor();assert.equal(await prompt.getByRole('link',{name:'Sign in'}).getAttribute('href'),'/sign-in');
    assert.equal(await p.locator(forbidden).count(),0);
    await p.keyboard.press('Escape');assert.equal(await prompt.isVisible(),false);await locked.focus();
    await p.keyboard.press('Enter');await prompt.waitFor();await prompt.getByRole('button',{name:'Close'}).click();
    assert.equal(await locked.evaluate(el=>document.activeElement===el),true);
    assert.equal(guestRequests.includes('/api/court-kings/slate'),false,'public props never requests the pregame slate');
    assert.equal(guestRequests.some(path=>/\/(?:board\.js|slip-drawer\.js|fable-alt-ui\.mjs|scoring\.mjs|top-group\.mjs)$/.test(path)),false,'public module graph never requests member formula or slip code');
    await guest('props after a tap');
    if (width < 1000) assert.deepEqual(await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.mb-tabbar .mb-tab')].map(x => [x.dataset.mainNav, getComputedStyle(x).color]))), NAV, 'guest nav');

    await p.getByTestId('ck-open-scorecard-btn').click();
    assert.match(await p.evaluate(()=>location.hash),/view=scorecard/);
    const date = p.locator('[data-act="scorecard-date"]'); await date.waitFor(); assert.equal(await date.inputValue(), DATE); assert.deepEqual(await date.locator('option').evaluateAll(options=>options.map(o=>o.value)), [DATE]);
    await p.locator('[data-testid="ck-scorecard-row"]').first().waitFor({ state: 'attached' });
    await p.locator('.cks-sc-market').evaluateAll(all => all.forEach(d => { d.open = true; }));
    assert.deepEqual(await p.locator('[data-testid="ck-scorecard-row"]').evaluateAll(all => all.map(x => [x.dataset.grade, [...x.querySelectorAll('[data-stamp]')].map(i => i.dataset.stamp).join()])), [['hit', 'hit'], ['miss', 'blowout']]);
    await guest('results');
    assert.equal(await p.locator('[data-testid="ck-scorecard-row"]').count(),2);
    assert.equal(await p.locator('.cks-neon-signal-btn, [data-act="toggle-filter"], [data-testid="ck-week-results"]').count(),0);
    await p.getByTestId('ck-top-leaders-btn').click(); await p.getByTestId('ck-guest-top50').waitFor(); assert.equal(await p.locator('[data-testid="ck-guest-scorer-row"]').count(),50); assert.match(await p.locator('[data-testid="ck-guest-scorer-row"]').first().innerText(),/Public Scorer 1/);
    // Back to settled results via the direct route as well.
    await p.goto(origin + '/props#/?member=court-kings&view=scorecard');await p.getByTestId('prop-scorecard-page').waitFor();

    const navToggle=p.locator('[data-ck-nav-toggle]').first();
    if (await navToggle.isVisible()) { await navToggle.click(); await p.locator('[data-ck-nav-drawer].is-open a', { hasText: /^Leaderboard$/i }).click(); }
    else await p.locator('header nav a[href="/leaderboard"]').first().click();
    await p.waitForURL('**/leaderboard');
    await p.waitForTimeout(1500); await guest('leaderboard');
    assert.deepEqual(await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href*="member=court-kings"]')].map(a => a.getAttribute('href').split('#')[0]))]), ['/props'], 'guest menus lead to the guest Props page');
    await p.goto(origin + '/challenge-center'); await p.waitForTimeout(2000); await guest('ladder');
    const ladder = await p.locator('body').innerText();
    assert.match(ladder, /DAY 6/i); assert.doesNotMatch(ladder, /DAY 7|AWAITING PUBLICATION|No members are on Levels|No completed Level 10/i);
    await p.locator('[data-ladder-start]').click(); await p.waitForURL(/\/sign-in/);
    assert.deepEqual(errors, []); await context.close();

    const mine = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 900 } }); await mine.addCookies(cookies);
    const m = await mine.newPage(); await m.route('**/api/court-kings/slate*', r => r.fulfill({ json: slate }));
    await m.goto(origin + '/dashboard#/?member=court-kings'); await m.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' }); await m.waitForTimeout(1500);
    const app = await seen(m); for (const k of ['bell', 'profile', 'slip', 'progress']) assert.ok(app[k] > 0, `member keeps ${k} at ${width}`);
    assert.equal(await m.locator('[data-testid="ck-guest-top50"], [data-testid="ck-guest-filter-lock"]').count(),0);
    // Paid member filters remain the original responsive layout: modal on phone,
    // the actual inline Filters & sorting rail on desktop (top button intentionally hidden).
    if(width<=1160){await m.getByTestId('ck-top-filters-btn').click();await m.locator('.cks-filters-dialog').waitFor();await m.keyboard.press('Escape');}
    else{const rail=m.locator('.cks-rail-filters');await rail.waitFor();assert.ok(await rail.locator('[data-act="reset-filters"]').last().isEnabled());await rail.locator('[data-act="reset-filters"]').last().click();assert.equal(await m.getByTestId('ck-top-filters-btn').isVisible(),false);}
    console.log('Guest and member privacy/filter browser verified at width',width);
    if (width < 1000) assert.deepEqual(await m.evaluate(() => Object.fromEntries([...document.querySelectorAll('.mb-tabbar .mb-tab')].map(x => [x.dataset.mainNav, getComputedStyle(x).color]))), NAV, 'member nav');
    else assert.ok(await m.locator('.mb-side .mb-side-i').count() >= 4, 'member sidebar');
    await m.goto(origin + '/challenge-center'); await m.waitForTimeout(2000);
    const page = await seen(m); assert.ok(page.money === 2 && page.copy > 0 && page.bell > 0, 'member ladder page keeps its panels, actions and bell');
    await mine.close();
  }
});
