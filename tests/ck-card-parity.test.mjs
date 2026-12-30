import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

const { chromium } = await import('playwright').catch(() => ({}));
const site = resolve(new URL('../site', import.meta.url).pathname);

test('CK-CARD-v01 player-card parity across Beginner/Pro, guest/member and 390/1440', { skip: !chromium }, async () => {
  const now = Date.now();
  const tipISO = new Date(now + 86400000).toISOString();
  const rows = [true, true, false].map((hasZones, i) => ({
    id: 'fixture-' + i,
    player: ['Fixture Player One', 'Fixture Player Two', 'Fixture Player Three'][i],
    playerKey: 'fixture ' + i,
    team: 'LAL',
    opp: 'DEN',
    game: 'LAL @ DEN',
    gameKey: 'LAL-DEN',
    market: i === 0 ? 'pts' : 'ast',
    marketLabel: i === 0 ? 'Points' : 'Assists',
    side: 'over',
    line: 4.5,
    decimalOdds: 1.8,
    dvpRank: 24,
    paceL10: { team: 99, opp: 104 },
    tipISO,
    zones: hasZones ? { rim: { fga: 57, fgm: 41, oppRank: 21 }, aboveArc: { fga: 55, fgm: 30, oppRank: 26 } } : {},
    questionable: i === 1,
    logs: Array.from({ length: 10 }, (_, j) => ({
      date: '2026-12-' + String(j + 1).padStart(2, '0'),
      stat: 7,
      minutes: 32,
    })),
  }));
  const slate = { props: rows, games: [], fetchedAt: new Date().toISOString() };
  const server = createServer(async (req, res) => {
    const { pathname: path, searchParams } = new URL(req.url, 'http://x');
    if (path === '/fixture') {
      res.setHeader('Content-Type', 'text/html');
      const cls = searchParams.has('guest')
        ? 'class="ck-guest" data-ck-owner="guest"'
        : 'class="ck-auth-on" data-ck-owner="fixture"';
      return res.end(
        `<!doctype html><html ${cls}><meta name="viewport" content="width=device-width,initial-scale=1">` +
          `<link rel="stylesheet" href="/court-kings/board.css"><header class="mb-top"></header>` +
          `<div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";` +
          `mountCourtKings(document.querySelector("#app"));</script></html>`
      );
    }
    if (path.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(path === '/api/court-kings/slate' ? slate : { ok: true, props: [], items: [], players: [], entries: [] }));
    }
    const file = resolve(site, '.' + path);
    if (!file.startsWith(site + '/')) { res.statusCode = 404; return res.end(); }
    try {
      const bytes = await readFile(file);
      res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream');
      res.end(bytes);
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise((done, fail) => server.on('error', fail).listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    for (const [mode, guest] of [['beginner', false], ['pro', false], ['beginner', true]]) {
      for (const width of [390, 1440]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        page.setDefaultTimeout(10000);
        await page.addInitScript(m => {
          localStorage.setItem('ck.experience.mode.v1', m);
          localStorage.setItem('ck.experience.onboarding.v1', '1');
          localStorage.setItem('ck.welcome.popup.v1', '1');
        }, mode);
        await page.route('https://**/*', r => r.fulfill({ json: {} }));
        await page.goto(`http://127.0.0.1:${server.address().port}/fixture?mode=${mode}&size=${width}${guest ? '&guest=1' : ''}`);
        const selector = mode === 'beginner' ? '.cks-b3' : width === 390 ? '.cks-mcard' : 'tr.cks-row';
        await page.waitForFunction(sel => Array.from(document.querySelectorAll(sel)).filter(e => e.getClientRects().length).length === 3, selector);
        const cards = await page.evaluate(sel => Array.from(document.querySelectorAll(sel)).filter(e => e.getClientRects().length).map(e => {
          const score = e.querySelector('[role=meter]');
          const box = e.querySelector('.cks-card-know');
          const name = e.querySelector('.cks-prop-player-label');
          return {
            id: e.dataset.id,
            zone: !!e.querySelector('.cks-zones-action'),
            score: Number(score?.getAttribute('aria-valuenow')),
            scoreText: score?.nextElementSibling?.textContent,
            color: getComputedStyle(name).color,
            height: box?.getBoundingClientRect().height,
            items: box?.querySelectorAll('li').length,
            overflows: document.documentElement.scrollWidth > innerWidth,
            add: !!e.querySelector('.cks-card-actions [data-act=toggle-list]'),
          };
        }), selector);
        assert.ok(cards.every(c => c.add === !guest && c.score.toFixed(1) === c.scoreText && c.color === 'rgb(116, 247, 174)' && !c.overflows), `${mode} ${width} ${guest ? 'guest' : 'member'}: ${JSON.stringify(cards)}`);
        assert.deepEqual(cards.map(c => c.zone), cards.map(c => c.id !== 'fixture-2'));
        const cardBoxes = cards.filter(c => c.height);
        if (cardBoxes.length) {
          assert.ok(cardBoxes.every(c => c.height === cardBoxes[0].height && c.items <= 3), `uniform know boxes: ${JSON.stringify(cardBoxes)}`);
        }
        // fixture-0 (scoring market with zones): badge shows pts
        await page.locator(`${selector}[data-id="fixture-0"] .cks-zones-action`).click();
        const badge0 = page.locator('.cks-drawer.is-mobile-open [data-testid=ck-breakdown-shotzones-under-last10] .cks-graffiti-sz-pts');
        await badge0.waitFor();
        assert.match(await badge0.innerText(), /pts/i);
        await page.keyboard.press('Escape');
        await page.locator('.cks-drawer.is-mobile-open').waitFor({ state: 'detached' });

        // fixture-1 (non-scoring market with zones): badge shows Context only
        await page.locator(`${selector}[data-id="fixture-1"] .cks-zones-action`).click();
        const badge1 = page.locator('.cks-drawer.is-mobile-open [data-testid=ck-breakdown-shotzones-under-last10]');
        await badge1.waitFor();
        assert.match(await badge1.innerText(), /Context only/);
        await page.keyboard.press('Escape');
        await page.locator('.cks-drawer.is-mobile-open').waitFor({ state: 'detached' });
        await page.close();
      }
    }
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
  }
});
