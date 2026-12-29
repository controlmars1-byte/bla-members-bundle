import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const { chromium } = await import('playwright').catch(() => ({}));
const boardJs = readFileSync(resolve(ROOT, 'site/court-kings/board.js'), 'utf8');
const boardCss = readFileSync(resolve(ROOT, 'site/court-kings/board.css'), 'utf8');
const indexHtml = readFileSync(resolve(ROOT, 'site/index.html'), 'utf8');
const appJs = readFileSync(resolve(ROOT, 'site/foundations/app.js'), 'utf8');

test('player-card odds use uppercase green ALT LINE kept with the alt price', () => {
  assert.match(boardJs, /<span class="cks-alt-odds-label">ALT LINE<\/span>/);
  assert.doesNotMatch(boardJs, /\/ Alt /);
  assert.match(boardJs, /class="cks-alt-odds"/);
  assert.match(boardCss, /\.cks-prop-line \.cks-alt-odds \{[\s\S]*?white-space:\s*nowrap\s*!important;[\s\S]*?color:\s*#4dff9d\s*!important;/);
  assert.match(boardCss, /\.cks-prop-line \.cks-alt-odds-label,[\s\S]*?color:\s*#4dff9d\s*!important;/);
  assert.match(boardCss, /@media \(max-width: 760px\) \{[\s\S]*?article\.cks-mcard \.cks-prop-line \.cks-alt-odds \{[\s\S]*?display:\s*flex;[\s\S]*?justify-content:\s*center;/);
  assert.match(indexHtml, /board\.css\?v=[^"]*alt-line-1/);
  assert.match(appJs, /board\.js\?v=[^']*alt-line-1/);
});

function makeFixtureSlate() {
  const futureTip = new Date(Date.now() + 86400000).toISOString();
  const logs = [34, 33, 32, 31, 36, 22, 31, 29, 19, 33].map((stat, idx) => ({
    date: new Date(Date.now() - (idx + 1) * 86400000).toISOString().slice(0, 10),
    opp: 'DEN',
    minutes: 34,
    stat,
  }));
  return {
    games: [{ gameKey: 'DEN-PHX', away: 'DEN', home: 'PHX', tipISO: futureTip, propCount: 1 }],
    counts: {},
    rosterPositions: {},
    espnPlayerIds: {},
    props: [
      {
        id: 'reg-booker-pts-29.5',
        player: 'Devin Booker',
        playerKey: 'devinbooker',
        team: 'PHX',
        opp: 'DEN',
        game: 'DEN @ PHX',
        gameKey: 'DEN-PHX',
        market: 'pts',
        marketLabel: 'Points',
        side: 'over',
        line: 29.5,
        decimalOdds: 1.94,
        americanOdds: '-106',
        bookmaker: 'DraftKings',
        source: 'BALLDONTLIE',
        tipISO: futureTip,
        dvpRank: 26,
        avgMinutes: 35.1,
        zones: { rim: { fga: 12, fgm: 8, oppFgPct: 66, oppRank: 28 } },
        logs,
        queenAltLine: {
          line: 20.5,
          targetLine: 20.35,
          reductionPct: 30.5,
          decimalOdds: 1.11,
          americanOdds: '-900',
          bookmaker: 'DraftKings',
          vendor: 'DraftKings',
          source: 'BALLDONTLIE',
          quoteId: 'bdl-q-205',
          quotedAt: new Date().toISOString(),
        },
      },
    ],
    updated: new Date().toISOString(),
  };
}

test(
  '390px Pro card keeps ALT LINE and the alt odds on one green line under the regular price',
  { skip: !chromium },
  async () => {
    const slate = makeFixtureSlate();
    const server = createServer((req, res) => {
      const path = new URL(req.url, 'http://x').pathname;
      if (path === '/member') {
        res.setHeader('Content-Type', 'text/html');
        return res.end(
          `<!doctype html><html class="ck-auth-on" data-mb-style="g"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><link rel="stylesheet" href="/gemini/matchup-font.css"></head><body style="margin:0;background:#06100c"><header class="mb-top"></header><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script></body></html>`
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
        ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' })[extname(p)] ||
          'application/octet-stream'
      );
      res.end(readFileSync(p));
    });

    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
    try {
      const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
      await page.addInitScript(() => {
        localStorage.setItem('ck.experience.mode.v1', 'pro');
        localStorage.setItem('ck.experience.onboarding.v1', '1');
        localStorage.setItem('ck.welcome.popup.v1', '1');
      });
      await page.goto(`http://127.0.0.1:${port}/member`, { waitUntil: 'domcontentloaded' });
      const card = page.locator('[data-id="reg-booker-pts-29.5"]:visible').first();
      await card.waitFor({ timeout: 10000 });
      const measured = await page.evaluate(() => {
        const cardEl = [...document.querySelectorAll('[data-id="reg-booker-pts-29.5"]')].find(el => el.offsetParent);
        const line = cardEl.querySelector('.cks-prop-line');
        const regular = line.querySelector('.cks-regular-odds');
        const alt = line.querySelector('.cks-alt-odds');
        const label = alt.querySelector('.cks-alt-odds-label');
        const price = alt.querySelector('.cks-alt-odds-price, .cks-alt-hot');
        const box = el => {
          const r = el.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
        };
        const rgb = el => getComputedStyle(el).color;
        return {
          lineText: line.innerText.replace(/\s+/g, ' ').trim(),
          altText: [...alt.childNodes].filter(n => !(n.nodeType === 1 && n.classList.contains('cks-sr-only'))).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim(),
          labelText: label.textContent,
          priceText: price.textContent,
          labelBox: box(label),
          priceBox: box(price),
          altBox: box(alt),
          regularBox: box(regular),
          lineBox: box(line),
          labelColor: rgb(label),
          priceColor: rgb(price),
          altWhiteSpace: getComputedStyle(alt).whiteSpace,
          danglingSlash: /\/\s*$/.test((regular.parentElement?.childNodes[0] && line.innerText.split('\n')[0]) || '') || /\/\s*$/.test(line.innerText.split('\n')[0] || ''),
          firstLine: (line.innerText.split('\n')[0] || '').trim(),
        };
      });

      assert.equal(measured.labelText, 'ALT LINE');
      assert.equal(measured.priceText, '$1.11');
      assert.match(measured.altText, /^ALT LINE\s*\$1\.11$/);
      assert.doesNotMatch(measured.lineText, /\/ Alt/);
      assert.doesNotMatch(measured.firstLine, /\/\s*$/);
      assert.equal(measured.altWhiteSpace, 'nowrap');
      assert.equal(measured.labelColor, measured.priceColor, 'ALT LINE uses the same green as the alt odds');
      assert.match(measured.labelColor, /^rgb\(\s*77,\s*255,\s*157\s*\)$/);
      const sameLineOverlap = Math.min(measured.labelBox.bottom, measured.priceBox.bottom) - Math.max(measured.labelBox.top, measured.priceBox.top);
      assert.ok(sameLineOverlap > Math.min(measured.labelBox.height, measured.priceBox.height) * 0.5, `ALT LINE and $1.11 share a line, overlap ${sameLineOverlap}`);
      assert.ok(measured.altBox.top >= measured.regularBox.bottom - 1, 'ALT LINE sits on its own line under the regular price on 390px');
      const lineMid = (measured.lineBox.left + measured.lineBox.right) / 2;
      const altMid = (measured.altBox.left + measured.altBox.right) / 2;
      assert.ok(Math.abs(lineMid - altMid) < 8, `ALT LINE row is centered, line mid ${lineMid} alt mid ${altMid}`);

      if (process.env.ALT_LINE_SHOT) {
        await card.screenshot({ path: process.env.ALT_LINE_SHOT });
      }
      await page.close();
    } finally {
      await browser.close().catch(() => {});
      await new Promise(r => server.close(r));
    }
  }
);
