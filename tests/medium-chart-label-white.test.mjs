import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const { chromium } = await import('playwright').catch(() => ({}));
const css = readFileSync(resolve(ROOT, 'site/court-kings/board.css'), 'utf8');
const html = readFileSync(resolve(ROOT, 'site/index.html'), 'utf8');

test('Last Ten Medium chart label uses white text and keeps the rest of the tag styling', () => {
  assert.match(
    css,
    /\.cks-l10-line\.is-medium \.cks-l10-line-tag \{background:#ffcf71;color:#fff;box-shadow:0 1px 4px #0009\}/
  );
  assert.doesNotMatch(css, /\.cks-l10-line\.is-medium \.cks-l10-line-tag \{[^}]*color:#211705/);
  assert.match(css, /\.cks-l10-line\.is-medium::before \{border-top:2px dashed #ffcf71\}/);
  assert.match(css, /\.cks-l10-line\.is-main \.cks-l10-line-tag \{ color: #6fbcff !important;/);
  assert.match(css, /\.cks-l10-line\.is-alt \.cks-l10-line-tag \{ color: #4dffa0 !important;/);
  assert.match(css, /\.cks-tier-choice\[data-mode="medium"\] \{--line-accent:#ffcf71\}/);
  assert.match(html, /board\.css\?v=[^"]*med-chart-white-1/);
});

test('Medium chart label stays white whether or not Medium is selected', { skip: !chromium, timeout: 120000 }, async () => {
  const now = Date.now();
  const tip = new Date(now + 86400000).toISOString();
  const logs = [17, 18, 25, 26, 30, 16, 22, 19, 28, 21].map((stat, i) => ({
    date: new Date(now - (i + 1) * 86400000).toISOString().slice(0, 10),
    minutes: 32,
    opp: 'DEN',
    stat,
  }));
  const id = 'fixture-medium-chart-label-white';
  const prop = {
    id,
    player: 'Chart Test Player',
    playerKey: 'charttestplayer',
    team: 'LAL',
    opp: 'DEN',
    game: 'DEN @ LAL',
    gameKey: 'DEN-LAL',
    market: 'pts',
    marketLabel: 'Points',
    side: 'over',
    line: 25.5,
    decimalOdds: 1.91,
    americanOdds: '-110',
    bookmaker: 'Fixture',
    source: 'Fixture',
    tipISO: tip,
    dvpRank: 25,
    hitPct: 70,
    l10Pct: 70,
    logs,
    queenAltLine: {
      line: 17.5,
      targetLine: 17.85,
      reductionPct: 31.4,
      decimalOdds: 1.25,
      americanOdds: '-400',
      bookmaker: 'Fixture',
    },
    queenAltMedium: {
      line: 21.5,
      side: 'over',
      market: 'pts',
      lowLine: 17.5,
      regularLine: 25.5,
      decimalOdds: 1.45,
      americanOdds: '-222',
      bookmaker: 'Second sportsbook',
      quoteId: 'medium-white-1',
      source: 'Fixture',
    },
  };
  const slate = {
    games: [{ gameKey: 'DEN-LAL', away: 'DEN', home: 'LAL', tipISO: tip, propCount: 1 }],
    counts: {},
    rosterPositions: {},
    espnPlayerIds: {},
    props: [prop],
    updated: new Date(now).toISOString(),
    premiumSignals: true,
  };
  const srv = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/fixture') {
      res.setHeader('Content-Type', 'text/html');
      return res.end('<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><link rel="stylesheet" href="/gemini/graffiti-art.css"><link rel="stylesheet" href="/gemini/matchup-font.css"><body style="margin:0;background:#06100c"><header class="mb-top"></header><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script></body></html>');
    }
    if (path.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(path === '/api/court-kings/slate' ? slate : { ok: true, players: [], items: [], entries: [], bets: [] }));
    }
    const file = resolve(ROOT + '/site', '.' + path);
    if (!file.startsWith(ROOT + '/site/') || !existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' })[extname(file)] || 'application/octet-stream');
    res.end(readFileSync(file));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.addInitScript(() => {
      localStorage.setItem('ck.experience.mode.v1', 'pro');
      localStorage.setItem('ck.experience.onboarding.v1', '1');
      localStorage.setItem('ck.welcome.popup.v1', '1');
    });
    await page.goto('http://127.0.0.1:' + srv.address().port + '/fixture');
    const trigger = page.locator('[data-act="view-details"][data-id="' + id + '"]:visible').first();
    await trigger.waitFor();
    await trigger.click();
    const drawer = page.locator('.cks-drawer.is-mobile-open');
    await drawer.waitFor();
    const mediumTag = drawer.locator('.cks-l10-line.is-medium .cks-l10-line-tag');
    await mediumTag.waitFor();
    const readColors = () => drawer.evaluate(() => {
      const pick = sel => {
        const el = document.querySelector(sel);
        const style = getComputedStyle(el);
        return { color: style.color, background: style.backgroundColor, text: el.textContent.trim() };
      };
      return {
        medium: pick('.cks-drawer.is-mobile-open .cks-l10-line.is-medium .cks-l10-line-tag'),
        regular: pick('.cks-drawer.is-mobile-open .cks-l10-line.is-main .cks-l10-line-tag'),
        low: pick('.cks-drawer.is-mobile-open .cks-l10-line.is-alt .cks-l10-line-tag'),
        mediumCard: pick('.cks-drawer.is-mobile-open .cks-tier-choice[data-mode="medium"] strong'),
      };
    });
    const unselected = await readColors();
    assert.match(unselected.medium.text, /^Med 21\.5$/);
    assert.equal(unselected.medium.color, 'rgb(255, 255, 255)');
    assert.equal(unselected.regular.color, 'rgb(111, 188, 255)');
    assert.equal(unselected.low.color, 'rgb(77, 255, 160)');
    await drawer.locator('.cks-tier-choice[data-mode="medium"]').click();
    assert.equal(await drawer.locator('.cks-l10-line.is-medium[aria-pressed="true"]').count(), 1);
    const selected = await readColors();
    assert.equal(selected.medium.color, 'rgb(255, 255, 255)');
    assert.equal(selected.regular.color, 'rgb(111, 188, 255)');
    assert.equal(selected.low.color, 'rgb(77, 255, 160)');
    assert.equal(selected.mediumCard.color, unselected.mediumCard.color);
    if (process.env.CK_CARD_SCREENSHOTS) {
      await drawer.locator('.cks-l10-chart').screenshot({ path: resolve(process.env.CK_CARD_SCREENSHOTS, 'medium-chart-label-white-390.png') });
    }
    await page.close();
  } finally {
    await browser.close();
    srv.close();
  }
});
