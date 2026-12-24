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
        logs: makeLogs([34, 24, 32, 28, 36, 22, 31, 29, 19, 33]),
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
  'Remove Alt Lines visibility toggle: Beginner regular-only + modal alt intact, Pro default ON / OFF shows alt / ON hides / leaving Pro clears / guest unchanged at 390px and 1440px',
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

    const openFiltersIfMobile = async page => {
      const toggle = page.getByTestId('ck-remove-alt-lines-toggle');
      if (!(await toggle.isVisible().catch(() => false))) {
        await page.evaluate(() => document.querySelector('[data-act="open-filters"]')?.click());
      }
    };

    try {
      for (const width of [390, 1440]) {
        // 1. Beginner MEMBER: main list regular-only (even on 390px mobile!), modal Alt Line clickable & #517 chart intact
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.addInitScript(() => {
          localStorage.setItem('ck.experience.mode.v1', 'beginner');
          localStorage.setItem('ck.experience.onboarding.v1', '1');
          localStorage.setItem('ck.welcome.popup.v1', '1');
        });
        await page.goto(`http://127.0.0.1:${port}/member`, { waitUntil: 'domcontentloaded' });
        await page.locator('[data-id="reg-luka-pts-30.5"]:visible').first().waitFor({ timeout: 10000 });

        assert.equal(await page.locator('[data-id="alt-luka-pts-21.5"]').count(), 0, `Beginner ${width}px: alt row hidden from main list`);
        assert.equal(await page.getByTestId('ck-remove-alt-lines-toggle').count(), 0, `Beginner ${width}px: Remove Alt toggle not shown`);

        // Open modal -> clickable Alt Line + truthful hit summary retained in Beginner mode
        await page.locator('[data-act="view-details"][data-id="reg-luka-pts-30.5"]:visible').first().click();
        await page.waitForSelector('.cks-filters-portal .cks-drawer.is-mobile-open .cks-l10-line.is-alt', { timeout: 5000 });
        await page.locator('.cks-filters-portal .cks-drawer.is-mobile-open .cks-l10-line.is-alt').click();
        await page.waitForFunction(() =>
          document.querySelector('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-l10-active-hitrate"]')?.textContent?.includes('9/10 hit (90%)')
        );
        await page.keyboard.press('Escape');

        // 2. Switch to Pro MEMBER -> default Remove Alt Lines ON => regular-only
        await page.evaluate(async () => {
          const { setExperienceMode } = await import('/foundations/experience-mode.js');
          setExperienceMode('pro');
        });
        await page.locator('[data-id="reg-luka-pts-30.5"]:visible').first().waitFor({ timeout: 5000 });
        assert.equal(await page.locator('[data-id="alt-luka-pts-21.5"]').count(), 0, `Pro default ${width}px: Remove Alt Lines ON keeps main list regular-only`);

        // 3. Switch Remove Alt Lines OFF -> verified alt + regular rows appear
        await openFiltersIfMobile(page);
        await page.getByTestId('ck-remove-alt-lines-toggle').waitFor({ state: 'visible', timeout: 8000 });
        assert.equal(await page.getByTestId('ck-remove-alt-lines-toggle').getAttribute('aria-pressed'), 'true');
        await page.getByTestId('ck-remove-alt-lines-toggle').click();
        await page.waitForFunction(() => document.querySelectorAll('[data-id="alt-luka-pts-21.5"]').length > 0, { timeout: 5000 });
        assert.equal(await page.getByTestId('ck-remove-alt-lines-toggle').getAttribute('aria-pressed'), 'false');

        // 4. Switch Remove Alt Lines ON -> hides alt rows immediately
        await page.getByTestId('ck-remove-alt-lines-toggle').click();
        await page.waitForFunction(() => document.querySelectorAll('[data-id="alt-luka-pts-21.5"]').length === 0);

        // 5. Turn OFF again, then leave Pro -> back to Beginner => ZERO leakage & modal Alt still accessible
        await page.getByTestId('ck-remove-alt-lines-toggle').click();
        await page.waitForFunction(() => document.querySelectorAll('[data-id="alt-luka-pts-21.5"]').length > 0, { timeout: 5000 });
        if (width === 390) await page.keyboard.press('Escape');

        await page.evaluate(async () => {
          const { setExperienceMode } = await import('/foundations/experience-mode.js');
          setExperienceMode('beginner');
        });
        await page.waitForFunction(() => document.querySelectorAll('[data-id="alt-luka-pts-21.5"]').length === 0);
        assert.equal(await page.getByTestId('ck-remove-alt-lines-toggle').count(), 0);

        await page.locator('[data-act="view-details"][data-id="reg-luka-pts-30.5"]:visible').first().click();
        await page.waitForSelector('.cks-filters-portal .cks-drawer.is-mobile-open .cks-l10-line.is-alt', { timeout: 5000 });
        await page.close();

        // 6. Guest visitor unchanged (no toggle, regular-only main list)
        const gPage = await browser.newPage({ viewport: { width, height: 900 } });
        await gPage.addInitScript(() => {
          localStorage.setItem('ck.experience.mode.v1', 'pro');
          localStorage.setItem('ck.experience.onboarding.v1', '1');
          localStorage.setItem('ck.welcome.popup.v1', '1');
        });
        await gPage.goto(`http://127.0.0.1:${port}/guest`, { waitUntil: 'domcontentloaded' });
        await gPage.locator('[data-id="reg-luka-pts-30.5"]:visible').first().waitFor({ timeout: 10000 });
        assert.equal(await gPage.getByTestId('ck-remove-alt-lines-toggle').count(), 0, `Guest ${width}px: no Pro Remove Alt toggle`);
        assert.equal(await gPage.locator('[data-id="alt-luka-pts-21.5"]').count(), 0, `Guest ${width}px: regular-only main list`);
        await gPage.close();
      }
    } finally {
      await browser.close();
      await new Promise(r => server.close(r));
    }
  }
);
