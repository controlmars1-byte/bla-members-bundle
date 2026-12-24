import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const { chromium } = await import('playwright').catch(() => ({}));

function makeFixtureSlate() {
  const futureTip = new Date(Date.now() + 86400000).toISOString();
  const makeLogs = stats =>
    stats.map((stat, idx) => ({
      date: new Date(Date.now() - (idx + 1) * 86400000).toISOString().slice(0, 10),
      opp: 'DEN',
      minutes: 34,
      stat,
    }));

  const zones = { rim: { fga: 12, fgm: 8, oppFgPct: 66, oppRank: 28 } };
  return {
    games: [{ gameKey: 'DEN-LAL', away: 'DEN', home: 'LAL', tipISO: futureTip, propCount: 2 }],
    counts: {},
    rosterPositions: {},
    espnPlayerIds: {},
    props: [
      {
        id: 'reg-luka-pts-30.5',
        player: 'Luka Doncic',
        playerKey: 'lukadoncic',
        team: 'LAL',
        opp: 'DEN',
        game: 'DEN @ LAL',
        gameKey: 'DEN-LAL',
        market: 'pts',
        marketLabel: 'Points',
        side: 'over',
        line: 30.5,
        decimalOdds: 1.91,
        americanOdds: '-109',
        bookmaker: 'DraftKings',
        source: 'BALLDONTLIE',
        tipISO: futureTip,
        dvpRank: 26,
        avgMinutes: 35.1,
        zones,
        logs: makeLogs([34, 33, 32, 31, 36, 22, 31, 29, 19, 33]),
        queenAltLine: {
          line: 21.5,
          targetLine: 21.35,
          reductionPct: 29.5,
          decimalOdds: 1.18,
          americanOdds: '-550',
          bookmaker: 'DraftKings',
          vendor: 'DraftKings',
          source: 'BALLDONTLIE',
          quoteId: 'bdl-q-215',
          quotedAt: new Date().toISOString(),
        },
      },
      {
        id: 'reg-noalt-pts-20.5', player: 'No Alt', playerKey: 'noalt', team: 'LAL', opp: 'DEN', game: 'DEN @ LAL', gameKey: 'DEN-LAL',
        market: 'pts', marketLabel: 'Points', side: 'over', line: 20.5, decimalOdds: 1.91, americanOdds: '-109', bookmaker: 'DraftKings',
        source: 'BALLDONTLIE', tipISO: futureTip, dvpRank: 26, avgMinutes: 33, zones, logs: makeLogs([34, 24, 32, 28, 36, 22, 31, 29, 19, 33]),
      },
      {
        id: 'reg-lowrank-pts-20.5', player: 'Low Rank', playerKey: 'lowrank', team: 'LAL', opp: 'DEN', game: 'DEN @ LAL', gameKey: 'DEN-LAL',
        market: 'pts', marketLabel: 'Points', side: 'over', line: 20.5, decimalOdds: 1.91, americanOdds: '-109', bookmaker: 'DraftKings',
        source: 'BALLDONTLIE', tipISO: futureTip, dvpRank: 26, avgMinutes: 33, zones, logs: makeLogs([34, 24, 32, 28, 36, 22, 31, 29, 19, 33]),
        queenAltLine: { line: 14.5, targetLine: 14.35, reductionPct: 29.3, decimalOdds: 1.2, americanOdds: '-500', bookmaker: 'DraftKings', source: 'BALLDONTLIE' },
      },
      {
        id: 'alt-luka-pts-21.5',
        player: 'Luka Doncic',
        playerKey: 'lukadoncic',
        team: 'LAL',
        opp: 'DEN',
        game: 'DEN @ LAL',
        gameKey: 'DEN-LAL',
        market: 'pts',
        marketLabel: 'Points',
        side: 'over',
        line: 21.5,
        decimalOdds: 1.18,
        americanOdds: '-550',
        bookmaker: 'DraftKings',
        source: 'BALLDONTLIE',
        isAltLine: true,
        selectionKind: 'alt',
        tipISO: futureTip,
        dvpRank: 26,
        avgMinutes: 35.1,
        logs: makeLogs([34, 24, 32, 28, 36, 22, 31, 29, 19, 33]),
      },
    ],
    updated: new Date().toISOString(),
  };
}

test(
  'Alt lines: Beginner regular-only until Queen is on; Pro switch defaults ON, is remembered and never reaches Beginner; guest unchanged at 320, 390 and 1440px',
  { skip: !chromium },
  async () => {
    const slate = makeFixtureSlate();
    const server = createServer((req, res) => {
      const path = new URL(req.url, 'http://x').pathname;
      if (path === '/member' || path === '/guest') {
        const isGuest = path === '/guest';
        res.setHeader('Content-Type', 'text/html');
        return res.end(
          `<!doctype html><html class="${isGuest ? 'ck-guest-on' : 'ck-auth-on'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"></head><body style="margin:0;background:#06100c"><header class="mb-top"></header><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script></body></html>`
        );
      }
      if (path === '/api/court-kings/slate') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(slate));
      }
      if (path === '/api/court-kings/player-stats') {
        // Luka leads scoring; the second player with a real alt quote is only 51st, which Queen does not check.
        const p = (id, name, PTS) => ({ id, name, team: 'LAL', GP: 5, MIN: 60, PTS, REB: 10, AST: 10, STL: 2, BLK: 2, FG3M: 5, FG3A: 12 });
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ status: 'fresh', season: '2026-27', updated: new Date().toISOString(), players: [
          p(1629029, 'Luka Doncic', 170), p(9001, 'Low Rank', 20), ...Array.from({ length: 49 }, (_, i) => p(8000 + i, `Scorer ${i}`, 100)),
        ] }));
      }
      if (path.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ ok: true, following: false, props: [], items: [], players: [], entries: [], bets: [] }));
      }
      const p = resolve(ROOT + '/site', '.' + path);
      if (!p.startsWith(ROOT + '/site/') || !existsSync(p)) {
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader(
        'Content-Type',
        ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml' })[extname(p)] ||
          'application/octet-stream'
      );
      res.end(readFileSync(p));
    });

    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });

    const REG = '[data-id="reg-luka-pts-30.5"]:visible';
    const NOALT = '[data-id="reg-noalt-pts-20.5"]:visible';
    const label = page => page.evaluate(() => [...document.querySelectorAll('.cks-queen-research')].filter(e => e.offsetParent).map(e => e.textContent));
    const toggle = page => page.locator('[data-testid="ck-remove-alt-lines-toggle"]');
    const press = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
    const setMode = (page, m) => page.evaluate(async mode => (await import('/foundations/experience-mode.js')).setExperienceMode(mode), m);
    const open = async (width, path, mode) => {
      const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
      await page.addInitScript(m => {
        if (!localStorage.getItem('ck.experience.mode.v1')) localStorage.setItem('ck.experience.mode.v1', m);
        localStorage.setItem('ck.experience.onboarding.v1', '1');
        localStorage.setItem('ck.welcome.popup.v1', '1');
      }, mode);
      await page.goto(`http://127.0.0.1:${port}${path}`, { waitUntil: 'domcontentloaded' });
      await page.locator(REG).first().waitFor({ timeout: 10000 });
      return page;
    };
    const LOW = '[data-id="reg-lowrank-pts-20.5"]:visible';
    const real = /Over 21\.5 · -550 \(1\.18\) · DraftKings/;

    try {
      for (const width of [320, 390, 1440]) {
        // Beginner: regular lines only, no switch.
        const page = await open(width, '/member', 'beginner');
        assert.deepEqual(await label(page), [], `Beginner ${width}: no alt text`);
        assert.equal(await toggle(page).count(), 0, `Beginner ${width}: no switch`);
        assert.ok(await page.locator(NOALT).count(), 'player without an alt quote is on the normal list');

        // Queen on: only the Elite Over with a real quote, no season stats needed, still no switch.
        await press(page, '[data-filter="queenSignal"]');
        await page.waitForFunction(() => [...document.querySelectorAll('.cks-queen-research')].some(e => e.offsetParent));
        assert.ok((await label(page)).some(l => real.test(l)));
        assert.equal(await page.locator(NOALT).count(), 0, `Queen ${width}: no quote, not listed`);
        assert.ok(await page.locator(LOW).count(), `Queen ${width}: a lower-ranked Elite player with a real quote is listed too`);
        assert.ok(await page.locator(REG).count());
        assert.equal(await toggle(page).count(), 0, `Queen ${width}: no switch`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Queen ${width}: no sideways scroll`);
        if (process.env.QUEEN_SHOTS) await page.screenshot({ path: `${process.env.QUEEN_SHOTS}/queen-${width}.png` });
        await press(page, '[data-filter="queenSignal"]');
        await page.waitForFunction(() => !document.querySelector('.cks-queen-research'));

        // The details panel keeps its clickable alternate line.
        await press(page, '[data-act="view-details"][data-id="reg-luka-pts-30.5"]');
        await page.waitForSelector('.cks-drawer.is-mobile-open .cks-l10-line.is-alt', { timeout: 5000 });
        await page.keyboard.press('Escape');

        // Pro: on by default, off on request, remembered after a reload, hidden while Queen is on.
        await setMode(page, 'pro');
        await page.waitForFunction(() => document.querySelector('[data-testid="ck-remove-alt-lines-toggle"]')?.getAttribute('aria-pressed') === 'false');
        assert.ok((await label(page)).length, `Pro ${width}: alt lines on by default`);
        if (width < 1000) await press(page, '[data-act="open-filters"]');
        await toggle(page).locator('visible=true').first().waitFor();
        assert.equal(await toggle(page).locator('visible=true').count(), 1, `Pro ${width}: exactly one switch on screen`);
        assert.equal(await toggle(page).locator('visible=true').innerText(), 'Remove Alt Lines: OFF');
        assert.equal(await page.getByText(/matching props/).locator('visible=true').count(), 0, `Pro ${width}: the switch replaces the count`);
        if (process.env.QUEEN_SHOTS) await page.screenshot({ path: `${process.env.QUEEN_SHOTS}/pro-${width}.png` });
        if (width < 1000) await page.keyboard.press('Escape');
        assert.ok((await label(page)).some(l => /Alt Line \(~29\.5% less\): Over 21\.5 · .*L5 – \d+%.*L10 – \d+%/.test(l)), JSON.stringify(await label(page)));
        for (const l of await label(page)) assert.doesNotMatch(l, /DraftKings|1\.18/);
        assert.ok(await page.evaluate(() => [...document.querySelectorAll('.cks-prop-line b')].some(b => b.offsetParent && /\$1\.91 – .*\$1\.18/.test(b.textContent))), `Pro ${width}: regular price, dash, alternate price`);
        await press(page, '[data-testid="ck-remove-alt-lines-toggle"]');
        assert.deepEqual(await label(page), []);
        await page.reload();
        await page.locator(REG).first().waitFor();
        assert.equal(await toggle(page).first().getAttribute('aria-pressed'), 'true', `Pro ${width}: choice remembered`);
        assert.deepEqual(await label(page), []);
        await press(page, '[data-filter="queenSignal"]');
        await page.waitForFunction(() => document.querySelector('.cks-queen-research'));
        assert.equal(await toggle(page).count(), 0);
        await press(page, '[data-filter="queenSignal"]');

        // Pro ON never leaks into Beginner.
        await press(page, '[data-testid="ck-remove-alt-lines-toggle"]');
        assert.ok((await label(page)).length);
        await setMode(page, 'beginner');
        await page.waitForFunction(() => !document.querySelector('[data-testid="ck-remove-alt-lines-toggle"]'));
        assert.deepEqual(await label(page), [], `Beginner ${width}: nothing left over from Pro`);
        await page.close();

        const guest = await open(width, '/guest', 'pro');
        assert.equal(await toggle(guest).count(), 0);
        assert.deepEqual(await label(guest), []);
        await guest.close();
      }
    } finally {
      await browser.close();
      await new Promise(r => server.close(r));
    }
  }
);
