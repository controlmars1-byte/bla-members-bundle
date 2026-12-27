import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import {
  LADDER_HARD_RULE,
  normalizeSlipItem,
  pairHardRuleNotice,
  pairPrice,
} from '../site/court-kings/slip-drawer.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const HARD_RULE =
  'Hard rule: a single needs the regular line at minimum odds of $1.35, and a 2-leg parlay needs minimum combined odds of $1.27.';
const alt = (player, odds, o = {}) =>
  normalizeSlipItem({
    id: 'alt-' + player,
    player,
    game: 'DEN @ LAL',
    market: 'pts',
    marketLabel: 'Points',
    side: 'over',
    line: 14.5,
    decimalOdds: odds,
    isQueenAltLine: true,
    ...o,
  });
const regular = (odds = 1.8) =>
  normalizeSlipItem({
    id: 'reg-a',
    player: 'A Player',
    game: 'DEN @ LAL',
    market: 'pts',
    marketLabel: 'Points',
    side: 'over',
    line: 20.5,
    decimalOdds: odds,
  });

test('the hard-rule line moved off Challenge Center and lives on the Bet Slip helper', () => {
  const center = readFileSync(resolve(ROOT, 'site/challenge-center.html'), 'utf8');
  const slip = readFileSync(resolve(ROOT, 'site/court-kings/slip-drawer.js'), 'utf8');
  const css = readFileSync(resolve(ROOT, 'site/court-kings/board.css'), 'utf8');
  assert.equal(LADDER_HARD_RULE, HARD_RULE);
  assert.doesNotMatch(center, /Hard rule: a single needs the regular line|data-min-odds-rule/);
  assert.match(slip, /data-testid="ck-slip-hard-rule"/);
  assert.match(slip, /pairHardRuleNotice\(items\)/);
  assert.match(css, /\.cks-slip-hard-rule \{[^}]*#f5c451[^}]*#fde68a/);
});

test('the Bet Slip hard-rule notice shows only for two ALT legs combined under 1.27', () => {
  const under = [alt('A', 1.1), alt('B', 1.12)];
  const atFloor = [alt('A', 1.12), alt('B', 1.13)];
  const over = [alt('A', 1.1), alt('B', 1.16)];
  assert.equal(pairPrice(under), 1.23);
  assert.equal(pairHardRuleNotice(under), HARD_RULE);
  assert.equal(pairPrice(atFloor), 1.27);
  assert.equal(pairHardRuleNotice(atFloor), null);
  assert.equal(pairPrice(over), 1.28);
  assert.equal(pairHardRuleNotice(over), null);
  for (const items of [[], [regular(1.2)], [alt('A', 1.1)], [regular(), alt('B', 1.1)], [alt('A', 1.1, { oddsStale: true }), alt('B', 1.12)]]) {
    assert.equal(pairHardRuleNotice(items), null, JSON.stringify(items.map((i) => i.id)));
  }
});

const { chromium } = await import('playwright').catch(() => ({}));
test('Bet Slip pop-out shows the gold hard-rule notice under 1.27 and hides it at or above 1.27', { skip: !chromium, timeout: 60000 }, async () => {
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/fixture') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<!doctype html><html class="ck-auth-on"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><style>body{margin:0;background:#06100c}</style></head><body><header class="mb-top"></header><script type="module">import {mountGlobalCourtKingsSlip,getCourtKingsSlipController} from "/court-kings/slip-drawer.js";mountGlobalCourtKingsSlip();window.ckSlip=getCourtKingsSlipController();</script></body></html>`);
    }
    if (path.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ run: null, balance: 100, props: [] }));
    }
    const file = resolve(ROOT + '/site', '.' + path);
    if (!file.startsWith(ROOT + '/site/') || !existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream');
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const addAlt = (page, player, odds) =>
    page.evaluate(
      ({ player, odds }) => {
        window.ckSlip.add({
          id: 'alt-' + player,
          player,
          game: 'DEN @ LAL',
          market: 'pts',
          marketLabel: 'Points',
          side: 'over',
          line: 14.5,
          decimalOdds: odds,
          isQueenAltLine: true,
        });
      },
      { player, odds },
    );
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(10000);
      await page.goto(origin + '/fixture');
      await page.waitForFunction(() => window.ckSlip);
      await addAlt(page, 'Luka', 1.1);
      await addAlt(page, 'Reaves', 1.12);
      const notice = page.getByTestId('ck-slip-hard-rule');
      await notice.waitFor();
      assert.equal(await notice.innerText(), HARD_RULE);
      assert.equal(await page.getByTestId('ck-slip-combined-odds').innerText(), '1.23x');
      const style = await notice.evaluate((el) => {
        const s = getComputedStyle(el);
        return { color: s.color, border: s.borderTopColor, display: s.display };
      });
      assert.equal(style.display !== 'none', true);
      assert.match(style.color, /253,\s*230,\s*138/);
      assert.match(style.border, /245,\s*196,\s*81/);

      await page.evaluate(() => window.ckSlip.clear());
      await addAlt(page, 'Luka', 1.1);
      await addAlt(page, 'Reaves', 1.16);
      await page.getByTestId('ck-slip-combined-odds').waitFor();
      assert.equal(await page.getByTestId('ck-slip-combined-odds').innerText(), '1.28x');
      assert.equal(await page.getByTestId('ck-slip-hard-rule').count(), 0);

      await page.evaluate(() => window.ckSlip.clear());
      await addAlt(page, 'Luka', 1.12);
      await addAlt(page, 'Reaves', 1.13);
      assert.equal(await page.getByTestId('ck-slip-combined-odds').innerText(), '1.27x');
      assert.equal(await page.getByTestId('ck-slip-hard-rule').count(), 0);

      await page.evaluate(() => window.ckSlip.clear());
      await page.evaluate(() => {
        window.ckSlip.add({
          id: 'reg-a',
          player: 'A Player',
          game: 'DEN @ LAL',
          market: 'pts',
          marketLabel: 'Points',
          side: 'over',
          line: 20.5,
          decimalOdds: 1.2,
        });
      });
      assert.equal(await page.getByTestId('ck-slip-hard-rule').count(), 0);
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
});
