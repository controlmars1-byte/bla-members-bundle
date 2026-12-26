import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));
const read = p => readFileSync(join(ROOT, p), 'utf8');

test('HIT cards keep the graffiti stamp and hide the duplicate plain HIT word', () => {
  const html = renderPropScorecardHtml({
    scorecardData: {
      slateDate: '2026-12-25',
      availableDates: ['2026-12-25'],
      allResults: [
        { snapshotKey: 'hit', player: 'Jared McCain', side: 'over', market: 'pts', marketLabel: 'Points', line: 11.5, originalScore: 76.9, grade: 'hit', finalStat: 32 },
        { snapshotKey: 'miss', player: 'Miss Man', side: 'over', market: 'pts', marketLabel: 'Points', line: 11.5, originalScore: 61.2, grade: 'miss', finalStat: 7 },
      ],
    },
    tab: 'all',
  });
  assert.equal((html.match(/class="cks-neon-hit"/g) || []).length, 1);
  assert.match(html, /class="cks-neon-hit"[^>]*><span class="cks-sr-only">HIT<\/span>/);
  assert.doesNotMatch(html, /cks-neon-hit[\s\S]{0,180}<span>HIT<\/span>/);
  assert.match(html, /ck-scorecard-grade"><span>MISS<\/span>/);
  assert.match(html, /Pregame Score/);
  assert.match(html, /76\.9/);
});

test('HIT stamp CSS is a transparent 2.5x graffiti stamp', () => {
  const css = read('site/court-kings/board.css');
  const stampsCss = read('site/court-kings/scorecard-stamps.css');
  assert.match(css, /width: 208px; \/\* 2\.5 × the previous 83px HIT badge \*\//);
  assert.match(css, /\.cks-sc-grade\.is-hit:has\(> \.cks-neon-hit\)[\s\S]*background: transparent/);
  assert.match(css, /transform: rotate\(-8deg\)/);
  assert.match(stampsCss, /\.cks-sc-grade\.is-hit:has\(\.cks-neon-hit\) \{ background-color: transparent; \}/);
});

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp' };
function serveSiteRoot() {
  return new Promise(resolvePromise => {
    const server = createServer((req, res) => {
      const reqPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const filePath = join(ROOT, 'site', reqPath);
      if (!filePath.startsWith(join(ROOT, 'site'))) { res.writeHead(403); return res.end(); }
      if (!existsSync(filePath)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolvePromise(server));
  });
}

test(
  '390px Top Prop Results card shows a transparent 2.5x HIT stamp that does not cover Pregame Score',
  { skip: !chromium && 'Playwright required for the mobile HIT stamp check' },
  async () => {
    const html = renderPropScorecardHtml({
      scorecardData: {
        slateDate: '2026-12-25',
        availableDates: ['2026-12-25'],
        allResults: [{
          snapshotKey: 'one', player: 'Jared McCain', team: 'OKC', game: 'OKC @ MIN',
          side: 'over', market: 'pra', marketLabel: 'Pts + Ast', line: 11.5, originalScore: 76.9,
          grade: 'hit', finalStat: 32, isQueenAltLine: true, openingLine: 16.5, americanOdds: '-580',
          finalScoreLabel: 'OKC 114 · MIN 107 (Final)', signals: ['Queen'],
          passedChecks: ['Green Matchup', 'Green Pace', 'Score over 60'],
        }],
        hits: [], missingSnapshotGames: [], signalsAvailable: false, signalsBreakdown: {},
        summary: { total: 1, hits: 1, misses: 0, pushes: 0, voids: 0, pending: 0, decided: 1, hitRatePct: 100 },
      },
      tab: 'all',
    }).replace('<details class="cks-sc-market"', '<details open class="cks-sc-market"');
    const fixturePath = join(ROOT, 'site', '__ci_test_hit_stamp_fixture.html');
    writeFileSync(fixturePath, `<!doctype html><html><head>
      <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="/court-kings/board.css">
      <link rel="stylesheet" href="/court-kings/scorecard-stamps.css">
      <style>body{margin:0;background:#06100c}</style>
      </head><body><div class="cks-root">${html}</div></body></html>`);
    const server = await serveSiteRoot();
    const { port } = server.address();
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto(`http://127.0.0.1:${port}/__ci_test_hit_stamp_fixture.html`);
      await page.locator('.cks-neon-hit').waitFor({ state: 'visible' });
      const measured = await page.evaluate(() => {
        const grade = document.querySelector('.cks-sc-grade.is-hit');
        const img = document.querySelector('.cks-neon-hit');
        const score = document.querySelector('.cks-sc-orig-score');
        const label = grade.querySelector('.cks-sr-only');
        const g = grade.getBoundingClientRect();
        const s = score.getBoundingClientRect();
        const cs = getComputedStyle(grade);
        const labelBox = label.getBoundingClientRect();
        return {
          imgW: parseFloat(getComputedStyle(img).width),
          imgBoxW: img.getBoundingClientRect().width,
          bg: cs.backgroundColor,
          border: cs.borderTopWidth,
          overlap: g.right > s.left + 0.5,
          overflowX: document.documentElement.scrollWidth > innerWidth + 1,
          visibleHitWord: labelBox.width > 2 && labelBox.height > 2,
          scoreText: score.textContent.replace(/\s+/g, ' ').trim(),
        };
      });
      assert.ok(Math.abs(measured.imgW - 208) < 1, `HIT stamp CSS width should be 208px (2.5× 83px), got ${measured.imgW}`);
      assert.ok(measured.imgBoxW > 83 * 2.4, `rotated stamp should still read about 2.5× the old badge, got ${measured.imgBoxW}`);
      assert.equal(measured.bg, 'rgba(0, 0, 0, 0)');
      assert.equal(measured.border, '0px');
      assert.equal(measured.overlap, false, 'HIT stamp must not overlap Pregame Score');
      assert.equal(measured.overflowX, false, '390px layout must not scroll sideways');
      assert.equal(measured.visibleHitWord, false, 'plain HIT text stays screen-reader only');
      assert.match(measured.scoreText, /Pregame Score 76\.9/);
    } finally {
      await browser.close().catch(() => {});
      await new Promise(r => server.close(r));
      rmSync(fixturePath, { force: true });
    }
  }
);
