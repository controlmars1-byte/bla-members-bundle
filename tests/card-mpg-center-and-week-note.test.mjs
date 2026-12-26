import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
import { renderWeekBoxes } from '../site/court-kings/scorecard.js';

const root = resolve(new URL('..', import.meta.url).pathname);
const read = p => readFileSync(resolve(root, p), 'utf8');
const { chromium } = await import('playwright').catch(() => ({}));

test('Court Kings player cards center LAST 5 MPG and role-trend pills', () => {
  const css = read('site/court-kings/board.css');
  assert.match(css, /html body \.cks-root article\.cks-mcard \.cks-nba-subline \{[^}]*justify-content: center !important;[^}]*text-align: center !important;/s);
  assert.match(css, /\.cks-root article\.cks-mcard \.cks-nba-subline \{text-align:center;justify-content:center;gap:4px;\}/);
  assert.doesNotMatch(css, /\.cks-root article\.cks-mcard \.cks-nba-subline \{text-align:start;justify-content:flex-start/);
});

test('RESULTS · LAST 7 DAYS no longer renders the 27+ minutes footnote', () => {
  const html = renderWeekBoxes({
    all: { hits: 14, misses: 21 },
    over70: { hits: 8, misses: 4 },
    under70: { hits: 6, misses: 17 },
    alt: { hits: 5, misses: 3 },
    regular: { hits: 4, misses: 6 },
    signals: { Queen: { hits: 5, misses: 3 } },
    pendingToday: 2,
    leftOut: { hits: 14, misses: 21 },
  });
  assert.match(html, /RESULTS · LAST 7 DAYS/);
  assert.equal(html.split('data-week=').length - 1, 6);
  assert.doesNotMatch(html, /Players averaging 27\+ minutes only/);
  assert.doesNotMatch(html, /35 earlier results \(14 hits, 21 misses\) were taken out after the games/);
  assert.doesNotMatch(read('site/court-kings/scorecard.js'), /Players averaging 27\+ minutes only/);
});

const soon = new Date(Date.now() + 86400000).toISOString();
const people = [
  ['RISER Example', 25, 29.4],
  ['CLIMBER Example', 30.6, 33.5],
  ['FALLER Example', 30, 25.6],
  ['STEADY Example', 30, 29.2],
];
const slate = {
  games: [{ gameKey: 'MIA-MEM', away: 'MIA', home: 'MEM', tipISO: soon, propCount: 4 }],
  counts: {}, rosterPositions: {}, espnPlayerIds: {}, updated: new Date().toISOString(),
  props: people.map(([player], i) => ({
    id: `p${i}`, player, team: 'MEM', opp: 'MIA', game: 'MIA @ MEM', gameKey: 'MIA-MEM',
    market: 'Assists', side: 'over', line: 2.5, decimalOdds: 1.58, americanOdds: '-172',
    tipUTC: soon, tipISO: soon, dvpRank: 29, hits: 7, misses: 3, sampleSize: 10, avgMinutes: 32, logs: [], zones: {},
  })),
};
const stats = {
  season: '2026-27', seasonType: 'Regular Season', source: 'TEST', status: 'fresh', updated: new Date().toISOString(),
  players: people.map(([name, mpg, last5Mpg], i) => ({
    id: 900 + i, name, player: name, team: 'MEM', GP: 20, MIN: mpg * 20, last5Mpg, last5Games: 5, PTS: 400, REB: 100, AST: 80,
  })),
};

function serveFixture() {
  return createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/fixture') {
      res.setHeader('Content-Type', 'text/html');
      return res.end('<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><link rel="stylesheet" href="/gemini/graffiti-art.css"><link rel="stylesheet" href="/gemini/matchup-font.css"><link rel="stylesheet" href="/court-kings/scorecard-stamps.css"><body style="margin:0;background:#06100c"><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script><script src="/gemini/graffiti-art.js"></script>');
    }
    if (path.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(path.endsWith('/slate') ? slate : path.endsWith('/player-stats') ? stats : { props: [], items: [], players: [], entries: [], bets: [] }));
    }
    const p = resolve(root + '/site', '.' + path);
    if (!p.startsWith(root + '/site/') || !existsSync(p)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' })[extname(p)] || 'application/octet-stream');
    res.end(readFileSync(p));
  });
}

test('LAST 5 MPG and role pills are centered on Court Kings player cards at 390px and 760px', { skip: !chromium }, async () => {
  const server = serveFixture();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    for (const width of [390, 760]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(10000);
      await page.addInitScript(() => {
        localStorage.setItem('ck.experience.mode.v1', 'pro');
        localStorage.setItem('ck.experience.onboarding.v1', '1');
        localStorage.setItem('ck.welcome.popup.v1', '1');
      });
      await page.route('https://**/*', r => r.fulfill({ json: {} }));
      await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
      const card = name => page.locator('.cks-mcard').filter({ hasText: name }).first();
      await card('RISER').locator('.cks-nba-subline').waitFor();
      for (const [name, pill] of [['RISER', 'ROLE RISING'], ['CLIMBER', 'Minutes increasing'], ['FALLER', 'Role Falling'], ['STEADY', null]]) {
        const measured = await card(name).evaluate((article, expectedPill) => {
          const sub = article.querySelector('.cks-nba-subline');
          const mpg = [...sub.querySelectorAll('span')].find(n => /LAST 5/.test(n.textContent));
          const tag = sub.querySelector('.cks-warn-tag');
          const cardBox = article.getBoundingClientRect();
          const mpgBox = mpg.getBoundingClientRect();
          const tagBox = tag?.getBoundingClientRect();
          const unionLeft = Math.min(mpgBox.left, tagBox?.left ?? mpgBox.left);
          const unionRight = Math.max(mpgBox.right, tagBox?.right ?? mpgBox.right);
          const style = getComputedStyle(sub);
          return {
            justify: style.justifyContent,
            align: style.textAlign,
            mpgText: mpg.textContent.replace(/\s+/g, ' ').trim(),
            pillText: tag?.textContent.trim() || null,
            expectedPill,
            cardMid: (cardBox.left + cardBox.right) / 2,
            mpgMid: (mpgBox.left + mpgBox.right) / 2,
            tagMid: tagBox ? (tagBox.left + tagBox.right) / 2 : null,
            unionMid: (unionLeft + unionRight) / 2,
            metricsJustify: getComputedStyle(article.querySelector('.cks-mcard-metrics')).justifyContent,
          };
        }, pill);
        assert.equal(measured.justify, 'center', `${name} subline justify at ${width}`);
        assert.match(measured.align, /center/);
        assert.match(measured.mpgText, /LAST 5 /);
        assert.equal(measured.pillText, pill);
        assert.ok(Math.abs(measured.unionMid - measured.cardMid) <= 8, `${name} LAST 5${pill ? ' + ' + pill : ''} should sit on the card centre at ${width}: ${measured.unionMid} vs ${measured.cardMid}`);
        if (!pill) assert.ok(Math.abs(measured.mpgMid - measured.cardMid) <= 8, `${name} LAST 5 should sit on the card centre at ${width}`);
        assert.notEqual(measured.metricsJustify, undefined);
      }
      if (process.env.ARTIFACT_DIR && width === 390) {
        await card('RISER').screenshot({ path: `${process.env.ARTIFACT_DIR}/court_kings_last5_role_rising_centered_390.png` });
      }
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
  }
});

test('HIT stamps sit in front of player name and team text, and taps still pass through', { skip: !chromium }, async () => {
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/hit-stamp') {
      res.setHeader('Content-Type', 'text/html');
      return res.end(`<!doctype html><html class="ck-auth-on" data-mb-style="g"><meta name="viewport" content="width=device-width,initial-scale=1">
        <link rel="stylesheet" href="/court-kings/board.css"><link rel="stylesheet" href="/court-kings/scorecard-stamps.css"><link rel="stylesheet" href="/theme/ck-emerald-glass.css">
        <body style="margin:0;background:#06100c;padding:28px 12px">
        <section class="cks-scorecard cks-neon-scorecard">
          <article class="cks-sc-card is-grade-hit" data-testid="ck-scorecard-row">
            <div class="cks-stamps is-hit" aria-hidden="true"><img class="cks-neon-hit" src="/court-kings/scorecard-art/stamp-hit.webp" alt="" width="480" height="377" data-stamp="hit"></div>
            <div class="cks-sc-card-main"><div class="cks-sc-rank">#1</div>
              <div class="cks-sc-info"><div class="cks-sc-player"><strong>Brandin Podziemski</strong> <small class="cks-neu">GSW</small> <span class="cks-neu">· GSW @ PHI</span></div>
              <div class="cks-sc-line-compare"><span class="cks-sc-saved-line">Saved Line: <b>Over 2.5</b> Assists</span></div></div>
            </div>
          </article>
        </section></body></html>`);
    }
    const p = resolve(root + '/site', '.' + path);
    if (!p.startsWith(root + '/site/') || !existsSync(p)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' })[extname(p)] || 'application/octet-stream');
    res.end(readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/hit-stamp`);
    await page.locator('.cks-neon-hit').waitFor();
    const look = await page.evaluate(() => {
      const stamp = document.querySelector('.cks-stamps.is-hit');
      const img = document.querySelector('.cks-neon-hit');
      const name = document.querySelector('.cks-sc-player strong');
      const team = document.querySelector('.cks-sc-player small');
      const stampStyle = getComputedStyle(stamp), imgStyle = getComputedStyle(img);
      return {
        stampZ: stampStyle.zIndex, imgZ: imgStyle.zIndex,
        stampPointer: stampStyle.pointerEvents, imgPointer: imgStyle.pointerEvents,
        nameZ: getComputedStyle(name).zIndex, teamZ: getComputedStyle(team).zIndex,
        stampWidth: imgStyle.width,
        name: name.textContent, team: team.textContent,
      };
    });
    assert.equal(look.stampZ, '2');
    assert.equal(look.imgZ, '2');
    assert.equal(look.stampPointer, 'none');
    assert.equal(look.imgPointer, 'none');
    assert.ok(look.nameZ === 'auto' || Number(look.nameZ) < 2);
    assert.ok(look.teamZ === 'auto' || Number(look.teamZ) < 2);
    assert.equal(look.stampWidth, '108px', 'HIT stamp stays the #643 108px size');
    assert.equal(look.name, 'Brandin Podziemski');
    assert.equal(look.team, 'GSW');
    if (process.env.ARTIFACT_DIR) await page.locator('.cks-sc-card').screenshot({ path: `${process.env.ARTIFACT_DIR}/hit_stamp_in_front_390.png` });
    await page.close();
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
  }
});
