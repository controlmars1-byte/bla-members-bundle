import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
import { computeExactLineLastTen, findClosestQueenAltLine } from '../site/court-kings/queen-signal.mjs';
import { createCourtKingsSlateService } from '../site/court-kings/pipeline.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const { chromium } = await import('playwright').catch(() => ({}));

test('computeExactLineLastTen & findClosestQueenAltLine preserve quote provenance, exclude pushes/voids, and fail closed on stale/mismatched offers', () => {
  const logs = [
    { date: '2026-12-22', stat: 31 },
    { date: '2026-12-20', stat: 25 },
    { date: '2026-12-18', stat: 24.5 }, // push on alt 24.5
    { date: '2026-12-16', stat: 20 },
    { date: '2026-12-14', stat: null, didNotPlay: true }, // void
    { date: '2026-12-12', stat: 36 },
    { date: '2026-12-10', stat: 34.5 }, // push on main 34.5
    { date: '2026-12-08', stat: 28 },
    { date: '2026-12-06', stat: null }, // missing
    { date: '2026-12-04', stat: 26 },
  ];

  const regL10 = computeExactLineLastTen(logs, 34.5, 'over');
  assert.equal(regL10.hits, 1);
  assert.equal(regL10.misses, 6);
  assert.equal(regL10.pushes, 1);
  assert.equal(regL10.voids, 1);
  assert.equal(regL10.missing, 1);
  assert.equal(regL10.decided, 7);

  const altL10 = computeExactLineLastTen(logs, 24.5, 'over');
  assert.equal(altL10.hits, 6);
  assert.equal(altL10.misses, 1);
  assert.equal(altL10.pushes, 1);
  assert.equal(altL10.voids, 1);
  assert.equal(altL10.missing, 1);
  assert.equal(altL10.decided, 7);

  const selected = findClosestQueenAltLine(
    34.5,
    [
      { line: 24.5, side: 'over', decimalOdds: 1.18, americanOdds: '-550', vendor: 'FanDuel', quoteId: 'wrong-evt', eventId: '999', playerId: '132', market: 'pts', quotedAt: '2026-12-23T20:00:00Z' },
      { line: 24.5, side: 'under', decimalOdds: 4.5, americanOdds: '+350', vendor: 'DraftKings', quoteId: 'under-q', eventId: '888', playerId: '132', market: 'pts', quotedAt: '2026-12-23T20:00:00Z' },
      { line: 24.5, side: 'over', decimalOdds: 1.15, americanOdds: '-660', vendor: 'DraftKings', quoteId: 'bdl-dk-245', eventId: '888', playerId: '132', market: 'pts', marketType: 'milestone', quotedAt: '2026-12-23T20:02:00Z' },
      { line: 28.5, side: 'over', decimalOdds: 1.42, americanOdds: '-240', vendor: 'DraftKings', quoteId: 'bdl-dk-285', eventId: '888', playerId: '132', market: 'pts', quotedAt: '2026-12-23T20:02:00Z' },
    ],
    {
      eventId: '888',
      playerId: '132',
      market: 'pts',
      preferredVendor: 'DraftKings',
      logs,
      nowMs: Date.parse('2026-12-23T20:05:00Z'),
    }
  );
  assert.ok(selected);
  assert.equal(selected.line, 24.5);
  assert.equal(selected.reductionPct, 29.0);
  assert.equal(selected.quoteId, 'bdl-dk-245');
  assert.equal(selected.vendor, 'DraftKings');
  assert.equal(selected.l10.hits, 6);
  assert.equal(selected.l10.decided, 7);

  assert.equal(
    findClosestQueenAltLine(34.5, [{ line: 24.5, side: 'over', decimalOdds: 1.15 }], { unauthorized: true }),
    null
  );
  assert.equal(
    findClosestQueenAltLine(
      34.5,
      [{ line: 24.5, side: 'over', decimalOdds: 1.15, quotedAt: '2026-12-23T10:00:00Z' }],
      { nowMs: Date.parse('2026-12-23T20:00:00Z'), maxQuoteAgeMs: 30 * 60 * 1000 }
    ),
    null
  );
});

test('pipeline records BALLDONTLIE quoteId/vendor/time provenance, rejects wrong game_id, and purges cache on 401', async () => {
  let bdlUnauthorized = false, withdraw = false;
  const mockFetch = async url => {
    const u = String(url);
    if (u.includes('espn.com') && u.includes('/scoreboard')) {
      return {
        ok: true,
        json: async () => ({
          events: [{
            id: '401910184',
            date: '2026-12-24T03:00:00Z',
            status: { type: { state: 'pre' } },
            competitions: [{
              competitors: [
                { homeAway: 'away', team: { id: '7', abbreviation: 'DEN' } },
                { homeAway: 'home', team: { id: '13', abbreviation: 'LAL' } },
              ],
            }],
          }],
        }),
      };
    }
    if (u.includes('espn.com') && u.includes('/roster')) {
      const isLal = u.includes('/teams/13/');
      return {
        ok: true,
        json: async () => ({
          team: { abbreviation: isLal ? 'LAL' : 'DEN' },
          athletes: isLal ? [{ id: '3945274', fullName: 'Luka Doncic', position: { abbreviation: 'PG' }, injuries: [] }] : [],
        }),
      };
    }
    if (u.includes('sports.core.api.espn.com') && u.includes('/propBets')) {
      return {
        ok: true,
        json: async () => ({
          items: [
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Total Points' }, current: { target: { value: 30.5 } }, odds: { american: { value: '-110' }, decimal: { value: 1.91 } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Total Points' }, current: { target: { value: 30.5 } }, odds: { american: { value: '-110' }, decimal: { value: 1.91 } } },
          ],
        }),
      };
    }
    if (u.includes('balldontlie.io')) {
      if (bdlUnauthorized) return { ok: false, status: 401, json: async () => ({}) };
      if (u.includes('/v1/games')) {
        return {
          ok: true,
          json: async () => ({
            data: [{ id: 888, datetime: '2026-12-24T03:00:00Z', status_state: 'scheduled', postponed: false, visitor_team: { id: 8, abbreviation: 'DEN' }, home_team: { id: 14, abbreviation: 'LAL' } }],
          }),
        };
      }
      if (u.includes('/v1/players/active')) {
        return {
          ok: true,
          json: async () => ({
            data: [{ id: 132, first_name: 'Luka', last_name: 'Doncic', position: 'G', team: { abbreviation: 'LAL' } }],
            meta: { next_cursor: null },
          }),
        };
      }
      if (u.includes('/v2/odds/player_props')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              ...withdraw ? [] : [
                { id: 5003, game_id: 888, player_id: 132, prop_type: 'points', line_value: '26.5', vendor: 'BetMGM', market: { type:'over_under', over_odds:-150 } },
                { id: 5004, game_id: 888, player_id: 132, prop_type: 'points', line_value: '25.5', vendor: 'Other book', suspended: true, market: { type:'over_under', over_odds:-125 } },
                { id: 5005, game_id: 999, player_id: 132, prop_type: 'points', line_value: '26', vendor: 'Wrong game', market: { type:'over_under', over_odds:-180 } },
              ],
              { id: 5001, game_id: 999, player_id: 132, prop_type: 'points', line_value: '21.5', vendor: 'DraftKings', updated_at: '2026-12-23T20:00:00Z', market: { type: 'over_under', over_odds: -280, under_odds: 210 } },
              { id: 5002, game_id: 888, player_id: 132, prop_type: 'points', line_value: '22', vendor: 'FanDuel', updated_at: '2026-12-23T20:05:00Z', market: { type: 'milestone', odds: -390 } },
            ],
          }),
        };
      }
      return { ok: true, json: async () => ({ data: [], meta: { next_cursor: null } }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  let curNow = new Date('2026-12-23T20:10:00Z');
  const svc = createCourtKingsSlateService({
    getBdlKey: () => 'live-bdl-key',
    fetchImpl: mockFetch,
    now: () => curNow,
    ttlMs: 1000,
  });
  const slate1 = await svc.buildSlate({ kv: { get: async () => null }, forceRefresh: true });
  const over1 = slate1.props.find(p => p.side === 'over');
  assert.ok(over1?.queenAltLine);
  assert.equal(over1.queenAltLine.quoteId, '5002');
  assert.equal(over1.queenAltLine.vendor, 'FanDuel');
  assert.equal(over1.queenAltLine.quotedAt, '2026-12-23T20:05:00Z');
  assert.equal(over1.queenAltLine.line, 21.5);

  assert.equal(over1.queenAltMedium.line,26.5);
  assert.equal(over1.queenAltMedium.quoteId,'5003');
  assert.equal(over1.queenAltMedium.bookmaker,'BetMGM');
  assert.equal(over1.queenAltMedium.decimalOdds.toFixed(2),'1.67');
  assert.equal(slate1.props.some(p => p.side==='under' && p.queenAltMedium),false);
  withdraw=true;
  curNow = new Date('2026-12-23T20:12:00Z');
  const refreshed = (await svc.buildSlate({kv:{get:async()=>null},forceRefresh:true})).props.find(p=>p.side==='over');
  assert.equal(refreshed.queenAltLine.quoteId,'5002');
  assert.equal(refreshed.queenAltMedium,undefined, 'official withdrawal is effective on refresh');
  bdlUnauthorized = true;
  curNow = new Date('2026-12-23T20:15:00Z');
  const slate2 = await svc.buildSlate({ kv: { get: async () => null }, forceRefresh: true });
  const over2 = slate2.props.find(p => p.side === 'over');
  assert.equal(over2.queenAltLine, null, '401 purges cached BDL alt lines and fails closed');
});

test(
  'Prop Breakdown thicker green alt line, keyboard toggle, one Add button for the picked line, and no Tiffany follow controls beside Props search',
  { skip: !chromium },
  async () => {
    const nowPlusDay = new Date(Date.now() + 86400000).toISOString();
    const makeLogs = stats =>
      stats.map((stat, idx) => ({
        date: new Date(Date.now() - (idx + 1) * 86400000).toISOString().slice(0, 10),
        opp: 'DEN',
        minutes: 35,
        stat,
      }));

    let followState = { following: false };
    let mutatingRequests = 0;

    const slate = {
      games: [{ gameKey: 'DEN-LAL', away: 'DEN', home: 'LAL', tipISO: nowPlusDay, propCount: 2 }],
      counts: {},
      rosterPositions: {},
      espnPlayerIds: {},
      props: [
        {
          id: 'bdl-888-132-pts-over-34.5',
          player: 'Luka Doncic',
          playerKey: 'lukadoncic',
          team: 'LAL',
          opp: 'DEN',
          game: 'DEN @ LAL',
          gameKey: 'DEN-LAL',
          market: 'pts',
          marketLabel: 'Points',
          side: 'over',
          line: 34.5,
          decimalOdds: 1.91,
          americanOdds: '-109',
          bookmaker: 'DraftKings',
          source: 'BALLDONTLIE',
          tipISO: nowPlusDay,
          dvpRank: 26,
          logs: [...makeLogs([38, 28, 36, 31, 41, 27, 35, 30, 20]), { date: '2026-12-01', opp: 'UTA', minutes: 0, stat: null, didNotPlay: true }],
          queenAltLine: {
            line: 24.5,
            targetLine: 24.15,
            reductionPct: 29.0,
            decimalOdds: 1.15,
            americanOdds: '-660',
            bookmaker: 'DraftKings',
            vendor: 'DraftKings',
            source: 'BALLDONTLIE',
            quoteId: 'bdl-q-9001',
            quotedAt: '2026-12-23T20:00:00Z',
            l10: { hits: 8, misses: 1, pushes: 0, voids: 1, decided: 9, hitRatePct: 88.9 },
          },
        },
        {
          id: 'bdl-888-333-stl-over-1.5',
          player: 'No Alt Defender',
          playerKey: 'noaltdefender',
          team: 'DEN',
          opp: 'LAL',
          game: 'DEN @ LAL',
          gameKey: 'DEN-LAL',
          market: 'stl',
          marketLabel: 'Steals',
          side: 'over',
          line: 1.5,
          decimalOdds: 2.05,
          americanOdds: '+105',
          bookmaker: 'DraftKings',
          source: 'BALLDONTLIE',
          tipISO: nowPlusDay,
          dvpRank: 24,
          logs: makeLogs([2, 1, 2, 0, 3, 1, 2, 1, 2, 2]),
          queenAltLine: null,
        },
      ],
      updated: new Date().toISOString(),
    };

    const server = createServer((req, res) => {
      if (req.method !== 'GET') mutatingRequests += 1;
      const path = new URL(req.url, 'http://x').pathname;
      if (path === '/fixture') {
        res.setHeader('Content-Type', 'text/html');
        return res.end(`<!doctype html><html class="ck-auth-on"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><style>body{margin:0;padding-top:56px}</style></head><body style="margin:0;background:#06100c"><header class="mb-top"></header><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";import {mountGlobalCourtKingsSlip} from "/court-kings/slip-drawer.js";mountGlobalCourtKingsSlip();mountCourtKings(document.querySelector("#app"));</script></body></html>`);
      }
      if (path === '/api/court-kings/slate') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(slate));
      }
      if (path === '/api/ladder/follow') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(followState));
      }
      if (path.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ ok: true, props: [], items: [], players: [], entries: [], bets: [] }));
      }
      const p = resolve(ROOT + '/site', '.' + path);
      if (!p.startsWith(ROOT + '/site/') || !existsSync(p)) {
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml' })[extname(p)] || 'application/octet-stream');
      res.end(readFileSync(p));
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });

    try {
      const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
      await page.addInitScript(() => {
        localStorage.setItem('ck.experience.mode.v1', 'pro');
        localStorage.setItem('ck.experience.onboarding.v1', '1');
        localStorage.setItem('ck.welcome.popup.v1', '1');
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/fixture`, { waitUntil: 'domcontentloaded' });
      // Tiffany controls are absent from Props in both states, with other member management intact.
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const nextState of [{ following: false }, { following: true, target: 'tiffany_ai' }]) {
          followState = nextState;
          await page.reload({ waitUntil: 'domcontentloaded' });
          await page.waitForSelector('[data-testid="ck-props-follow-tiffany-host"]', { state: 'attached' });
          assert.equal(await page.getByTestId('ck-props-follow-tiffany').count(), 0);
          assert.equal(await page.getByTestId('ck-props-follow-tiffany-host').isVisible(), false);
        }
        followState = { following: true, target: 'example-member' };
        await page.reload({ waitUntil: 'domcontentloaded' });
        // Search must sit above the three buttons, never over them, and Filters must be tappable.
        const [search, tools] = await page.evaluate(() => ['.cks-search-filter-row', '.cks-top-right-tools'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, right: r.right }; }));
        if (width === 390) {
          assert.ok(tools.top >= search.bottom - 1, `search covers the buttons: ${search.bottom} > ${tools.top}`);
          assert.ok(tools.right <= 390);
        }
        assert.deepEqual(await page.locator('.cks-top-right-tools > button').allInnerTexts(), ['Top Prop Results', 'Top 50 Scorers', 'Filters']);
        assert.equal(await page.getByTestId('ck-board-slip-btn').count(), 0);
        if (width <= 1160) await page.getByTestId('ck-top-filters-btn').click({ trial: true });
        const manage = page.getByTestId('ck-props-follow-tiffany');
        await manage.waitFor();
        assert.equal(await manage.innerText(), 'Following Member · Manage');
        assert.equal(await manage.getAttribute('href'), '/challenge-center');
      }
      await page.setViewportSize({ width: 1366, height: 900 });
      followState = { following: true, target: 'tiffany_ai' };
      await page.reload({ waitUntil: 'domcontentloaded' });
      const leaderboard = readFileSync(resolve(ROOT, 'site/leaderboard.html'), 'utf8');
      assert.doesNotMatch(leaderboard, /data-follow-panel/); // box removed (owner, 25 Dec 2026); the Copying button on the board stops a copy
      const challenge = readFileSync(resolve(ROOT, 'site/challenge-center.html'), 'utf8');
      assert.doesNotMatch(challenge, /data-ladder-preferences/); // box removed (owner, 25 Dec 2026); leaving a ladder is the Copying button on the Leaderboard

      // Open Luka Prop Breakdown -> thicker green alt line, keyboard toggle, and one Add button for the picked line
      await page.locator('[data-act="view-details"][data-id="bdl-888-132-pts-over-34.5"]').first().click();
      await page.waitForSelector('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-add-slip"]', { timeout: 5000 });

      const metrics = await page.evaluate(() => {
        const scope = document.querySelector('.cks-filters-portal .cks-drawer.is-mobile-open');
        const mainL = scope.querySelector('.cks-l10-line.is-main');
        const altL = scope.querySelector('.cks-l10-line.is-alt');
        return {
          mainWidth: parseFloat(getComputedStyle(mainL, '::before').borderTopWidth),
          altWidth: parseFloat(getComputedStyle(altL, '::before').borderTopWidth),
          hitrate: scope.querySelector('[data-testid="ck-l10-active-hitrate"]').textContent.trim(),
          picked: scope.querySelector('[data-testid="ck-chart-picked-line"]').textContent.trim(),
          buttons: [...scope.querySelectorAll('.cks-breakdown-chart-slip-row button')].map(b => [b.textContent.trim(), b.dataset.lineMode, b.getAttribute('aria-label')]),
        };
      });
      assert.ok(metrics.altWidth > metrics.mainWidth);
      assert.equal(metrics.hitrate, '4/9 hit (44%)');
      // One Add button; the line picked on the chart shows above it
      assert.equal(metrics.picked, 'Over 34.5 Points');
      assert.equal(metrics.buttons.length, 1);
      assert.deepEqual(metrics.buttons[0].slice(0, 2), ['Add', 'main']);
      assert.match(metrics.buttons[0][2], /^Add to slip: Over 34\.5 Points, .* at /);

      const mainChartBtn = page.locator('.cks-filters-portal .cks-drawer.is-mobile-open .cks-l10-line.is-main').first();
      await mainChartBtn.focus();
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(() => document.querySelector('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-l10-active-hitrate"]')?.textContent?.includes('8/9 hit (89%)'));
      const add = page.locator('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-add-slip"]');
      assert.equal(await page.locator('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-picked-line"]').textContent(), 'Alt 24.5 Points');
      assert.equal(await add.getAttribute('data-line-mode'), 'alt');
      assert.match(await add.getAttribute('aria-label'), /^Add to slip: alternate Over 24\.5 Points, -660 \(1\.15\) at DraftKings$/);

      // The line's own label is tappable too, not just the thin line
      await page.locator('.cks-filters-portal .cks-drawer.is-mobile-open .cks-l10-line.is-main .cks-l10-line-tag').click();
      await page.waitForFunction(() => document.querySelector('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-picked-line"]')?.textContent === 'Over 34.5 Points');
      // Missing alt line disables only Alt button with explanation
      await page.keyboard.press('Escape');
      await page.locator('[data-act="view-details"][data-id="bdl-888-333-stl-over-1.5"]').first().click();
      await page.waitForFunction(() => /No alternate line/.test(document.querySelector('.cks-filters-portal .cks-drawer.is-mobile-open .cks-breakdown-alt-note')?.textContent || ''));
      assert.equal(await add.isDisabled(), false);
      assert.equal(await page.locator('.cks-filters-portal .cks-drawer.is-mobile-open .cks-l10-line.is-alt').count(), 0);
      assert.equal(mutatingRequests, 0, 'zero POST/mutating requests emitted by chart/provenance/Follow UI');

      await page.close();
    } finally {
      await browser.close();
      await new Promise(r => server.close(r));
    }
  }
);
