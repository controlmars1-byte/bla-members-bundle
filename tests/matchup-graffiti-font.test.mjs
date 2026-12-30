import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
import { ckOfficialLadderView } from '../site/ladder-official.mjs';
const root = resolve(new URL('..', import.meta.url).pathname);
const read = p => readFileSync(resolve(root, p), 'utf8');
const { chromium } = await import('playwright').catch(() => ({}));
const box = { module: { exports: {} } }; vm.runInNewContext(read('site/gemini/street-arena.js'), box);
const arena = box.module.exports, plain = v => JSON.parse(JSON.stringify(v));
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+.-/#%$\u2019';

test('both font files are real WOFF2 and only the approved places use them', () => {
  for (const [file, max] of [['CKMatchup', 90000], ['CKMatchupPlain', 20000]]) {
    const b = readFileSync(resolve(root, `site/fonts/${file}.woff2`));
    assert.equal(b.subarray(0, 4).toString(), 'wOF2'); assert.ok(b.length < max);
  }
  const css = read('site/gemini/matchup-font.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /(^|[},])\s*(html|body|\*)\s*[,{]/, 'no global font change');
  for (const page of ['index', 'challenge-center', 'leaderboard']) assert.equal(read(`site/${page}.html`).split('/gemini/matchup-font.css').length, 2);
});

test('court labels keep the published thresholds, leave unknown levels empty and stay off the ball and badge', () => {
  const props = arena.courtProps(ckOfficialLadderView());
  assert.deepEqual(plain(Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.lines]))), {
    1: ['Queta 3+ 2PM', 'Tatum 4+ 2PM'], 2: ['Jokić 18+ PTS', 'Sabonis 16+ AR'], 3: ['Wembanyama 40+ PRA', 'Castle 4+ ASS'],
    4: ['Kessler DBL-DBL', 'Wembanyama 8+ 2PM'], 5: ['Daniels 8+ REB'], 6: ['Gilgeous-Alexander Over 29.5 PTS'] });
  assert.equal(props[6].full, 'Shai Gilgeous-Alexander Over 29.5 Points');
  for (const bad of [null, { locked: true, days: [{ day: 1, legs: [{ player: 'x', market: 'Points' }] }] }, { days: [{ day: 7, legs: [] }] }]) assert.deepEqual(plain(arena.courtProps(bad)), {});
  assert.deepEqual(plain(arena.wordLayout(6, 6, props[6]).lines), ['Gilgeous-Alexander', 'Over 29.5 PTS']);
  for (let level = 1; level <= 10; level++) {
    const [, b, c] = arena.COURTS[level - 1], { slope } = arena.wordLayout(level, 0, props[5]);
    assert.ok(Math.abs(slope[1] / slope[0] - (c[1] - b[1]) / (c[0] - b[0])) < 1e-9, 'same slope as its own court');
  }
});

// TEST DATA ONLY: made-up players for rising, increasing, falling, steady and exactly level minutes.
const soon = new Date(Date.now() + 86400000).toISOString();
const people = [['RISER Example', 25, 29.4], ['CLIMBER Example', 30.6, 33.5], ['FALLER Example', 30, 25.6], ['STEADY Example', 30, 29.2], ['LEVEL Example', 30, 30]];
const slate = { games: [{ gameKey: 'MIA-MEM', away: 'MIA', home: 'MEM', tipISO: soon, propCount: 5 }], counts: {}, rosterPositions: {}, espnPlayerIds: {}, updated: new Date().toISOString(),
  props: people.map(([player], i) => ({ id: `p${i}`, player, team: 'MEM', opp: 'MIA', game: 'MIA @ MEM', gameKey: 'MIA-MEM', market: 'Points', side: 'over', line: 20.5, decimalOdds: 1.87, americanOdds: '-115', tipUTC: soon, tipISO: soon, dvpRank: 29, hits: 7, misses: 3, sampleSize: 10, avgMinutes: 32, logs: [], zones: {} })) };
const stats = { season: '2026-27', seasonType: 'Regular Season', source: 'TEST', status: 'fresh', updated: new Date().toISOString(), players: people.map(([name, mpg, last5Mpg], i) => ({ id: 900 + i, name, player: name, team: 'MEM', GP: 20, MIN: mpg * 20, last5Mpg, last5Games: 5, PTS: 400, REB: 100, AST: 80 })) };
const style = n => { const s = getComputedStyle(n); return { font: s.fontFamily.split(',')[0].replace(/"/g, ''), color: s.color, glow: s.textShadow, text: n.textContent.trim() }; };

test('live text at phone and desktop size: names, prop labels and minutes change use the font; prices and averages do not', { skip: !chromium }, async () => {
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/fixture') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><link rel="stylesheet" href="/gemini/graffiti-art.css"><link rel="stylesheet" href="/gemini/matchup-font.css"><body style="margin:0;background:#06100c"><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script>' + (req.url.includes('art') ? '<script src="/gemini/graffiti-art.js"></script>' : '')); }
    if (path === '/letters') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><link rel="stylesheet" href="/gemini/matchup-font.css"><body>'); }
    if (path.startsWith('/api/')) { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(path.endsWith('/slate') ? slate : path.endsWith('/player-stats') ? stats : { props: [], items: [], players: [], entries: [], bets: [] })); }
    const p = resolve(root + '/site', '.' + path); if (!p.startsWith(root + '/site/') || !existsSync(p)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' })[extname(p)] || 'application/octet-stream'); res.end(readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] }), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const letters = await browser.newPage(); await letters.goto(`${base}/letters`);
    const missing = await letters.evaluate(async chars => {
      const bad = [], g = document.createElement('canvas').getContext('2d');
      for (const family of ['CK Matchup', 'CK Matchup Plain']) {
        await document.fonts.load(`40px "${family}"`, chars);
        // A character the font lacks would take the fallback's width instead of its own.
        for (const ch of [...chars, 'a', 'ć', 'č', 'Š', 'ö', ' ', "'"]) { g.font = `40px "${family}", monospace`; const one = g.measureText(ch).width; g.font = `40px "${family}", serif`; const two = g.measureText(ch).width; g.font = '40px monospace'; if (one !== two || one <= 0) bad.push(family + ch); }
        g.font = `40px "${family}"`; if (g.measureText('Dončić').width !== g.measureText('DONCIC').width) bad.push('accents');
      }
      return bad;
    }, CHARS);
    assert.deepEqual(missing, []);
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } }), errors = []; page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => { localStorage.setItem('ck.experience.mode.v1', 'pro'); localStorage.setItem('ck.experience.onboarding.v1', '1'); localStorage.setItem('ck.welcome.popup.v1', '1'); });
      await page.route('https://**/*', r => r.fulfill({ json: {} })); await page.goto(`${base}/fixture`);
      const row = name => page.locator(width === 390 ? '.cks-mcard' : '.cks-table tbody tr').filter({ hasText: name }).first();
      await row('RISER').locator('.cks-warn-tag').waitFor(); await page.evaluate(() => document.fonts.ready);
      for (const [name, delta, tone, label] of [['RISER', '+4.4', 'up', 'ROLE RISING'], ['CLIMBER', '+2.9', 'up', 'Minutes increasing'], ['FALLER', '\u22124.4', 'down', 'Role Falling']]) {
        const r = row(name), d = await r.locator('.cks-min-delta').evaluate(style), t = await r.locator('.cks-warn-tag').evaluate(style);
        assert.equal(d.text, delta); assert.equal(d.font, 'CK Matchup Plain'); assert.match(d.glow, tone === 'up' ? /rgba\(0, 255, 136/ : /rgb\(255, 50, 60/);
        assert.equal(t.text, label, 'existing wording is untouched'); assert.equal(t.font, 'CK Matchup Plain');
        assert.doesNotMatch(await r.locator('.cks-nba-subline').innerText(), /\([+\u2212-]/, 'no brackets around the change');
      }
      for (const name of ['STEADY', 'LEVEL']) assert.equal(await row(name).locator('.cks-warn-tag').count(), 0);
      const level = row('LEVEL').locator('.cks-min-delta'); if (await level.count()) assert.equal(await level.getAttribute('class'), 'cks-min-delta', 'no change is neither good nor bad');
      // v01: player names use the approved Inter green lettering
      assert.equal((await row('CLIMBER').locator(width === 390 ? '.cks-player-name > span' : '.cks-pro-name-link').first().evaluate(style)).font, 'Inter');
      const line = row('CLIMBER').locator('.cks-prop-line'); assert.equal((await line.evaluate(style)).font, 'CK Matchup Plain');
      const price = await line.locator('b').evaluate(style); assert.equal(price.font, 'Inter'); assert.match(price.text, /1\.87|-115/);
      const strip = await row('CLIMBER').locator('.cks-nba-subline').innerText();
      assert.match(strip, /LAST 5 33\.5 MPG/); assert.doesNotMatch(strip, /30\.6/, 'the season average is not repeated here');
      assert.doesNotMatch((await row('CLIMBER').locator('.cks-nba-subline').evaluate(style)).font, /Matchup/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
      if (process.env.ARTIFACT_DIR) for (const n of ['CLIMBER', 'FALLER']) await row(n).screenshot({ path: `${process.env.ARTIFACT_DIR}/font-${n}-${width}.png` });
      assert.deepEqual(errors, []); await page.close();
    }
  } finally { await browser.close(); await new Promise(r => server.close(r)); }
});

test('approved badge art replaces only its own two labels, keeps the words, and falls back to text', { skip: !chromium }, async () => {
  let blockArt = false;
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/fixture') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><link rel="stylesheet" href="/gemini/graffiti-art.css"><link rel="stylesheet" href="/gemini/matchup-font.css"><body style="margin:0;background:#06100c"><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script><script src="/gemini/graffiti-art.js"></script>'); }
    if (path.startsWith('/api/')) { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(path.endsWith('/slate') ? slate : path.endsWith('/player-stats') ? stats : { props: [], items: [], players: [], entries: [], bets: [] })); }
    const p = resolve(root + '/site', '.' + path); if (!p.startsWith(root + '/site/') || !existsSync(p) || (blockArt && /role-falling|minutes-increasing/.test(path))) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' })[extname(p)] || 'application/octet-stream'); res.end(readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    for (const [width, blocked] of [[320, false], [390, false], [1440, false], [390, true]]) {
      blockArt = blocked;
      const page = await browser.newPage({ viewport: { width, height: 900 } }); page.setDefaultTimeout(10000);
      await page.addInitScript(() => { localStorage.setItem('ck.experience.mode.v1', 'pro'); localStorage.setItem('ck.experience.onboarding.v1', '1'); localStorage.setItem('ck.welcome.popup.v1', '1'); });
      await page.route('https://**/*', r => r.fulfill({ json: {} })); await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
      const row = name => page.locator(width < 761 ? '.cks-mcard' : '.cks-table tbody tr').filter({ hasText: name }).first();
      await row('FALLER').locator('.cks-warn-tag').waitFor(); await page.waitForLoadState('networkidle');
      const look = n => row(n).locator('.cks-warn-tag').evaluate(e => { const s = getComputedStyle(e), b = e.getBoundingClientRect(), c = e.closest('.cks-mcard,tr').getBoundingClientRect(); return { text: e.textContent, art: (s.backgroundImage.match(/graffiti\/([\w-]+)\.webp/) || [])[1] || null, size: parseFloat(s.fontSize) > 9 ? 'text' : parseFloat(s.fontSize), inside: b.left >= c.left && b.right <= c.right && b.height >= 18 }; });
      assert.deepEqual(await look('FALLER'), { text: 'Role Falling', art: blocked ? null : 'role-falling', size: blocked ? 'text' : 0, inside: true });
      assert.deepEqual(await look('CLIMBER'), { text: 'Minutes increasing', art: blocked ? null : 'minutes-increasing', size: blocked ? 'text' : 0, inside: true });
      assert.deepEqual(await look('RISER'), { text: 'ROLE RISING', art: null, size: 'text', inside: true }, 'no art was supplied for this one, so it stays text');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`);
      if (width < 761 && !blocked) { // every card control still answers with the badge art on
        const card = row('FALLER'); await card.locator('[data-act="toggle-list"]').click(); assert.match(await card.locator('[data-act="toggle-list"]').innerText(), /In Slip/);
        await card.click(); await page.locator('.cks-drawer.is-mobile-open').waitFor(); await page.locator('.cks-drawer.is-mobile-open [data-act="close-drawer"]').first().click(); await page.waitForTimeout(250); assert.equal(await page.locator('.cks-drawer.is-mobile-open').count(), 0);
      }
      if (process.env.ARTIFACT_DIR && !blocked) for (const n of ['CLIMBER', 'FALLER']) await row(n).screenshot({ path: `${process.env.ARTIFACT_DIR}/badge-${n}-${width}.png` });
      await page.close();
    }
  } finally { await browser.close(); await new Promise(r => server.close(r)); }
});

test('Prop Breakdown: SCORE heading and slip words use the approved font; numbers, odds and accessible text do not change', () => {
  const read = p => readFileSync(new URL('../site/' + p, import.meta.url), 'utf8');
  const css = read('gemini/matchup-font.css'), board = read('court-kings/board.js');
  assert.match(css, /\.cks-breakdown-score-tile > span \{[^}]*var\(--ck-mu\)/);
  assert.match(css, /\.cks-gfx-word \{[^}]*var\(--ck-mu-plain\)/);
  const words = [...board.matchAll(/<span class="cks-gfx-word">([^<]*)<\/span>/g)].map(m => m[1]);
  assert.ok(words.includes('+ Add to Slip'));
  // The alternate keeps its original name on two-line cards. On three-line cards
  // the same word-only span displays the specific tier, without its odds.
  assert.ok(board.includes("const tierName = tier === 'medium' ? 'Medium' : medium ? 'Low' : 'Alt';"));
  const dynamicLabel = "${altInList ? '✓ ' + tierName + ' in Slip' : '+ Add ' + tierName}";
  assert.ok(words.includes(dynamicLabel));
  // Check the rendered words, not the dollar sign that opens a template expression.
  const tierLabels = ['Alt', 'Low', 'Medium'].flatMap(name => ['+ Add ' + name, '✓ ' + name + ' in Slip']);
  for (const w of words.flatMap(w => w === dynamicLabel ? tierLabels : [w])) {
    assert.doesNotMatch(w, /[0-9$]/, 'no number is ever in the graffiti span');
  }
});
