import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
import { analyzeStamps } from '../site/court-kings/scorecard-stamps.mjs';
import { gradeScorecardSnapshot, summarizeScorecard } from '../site/court-kings/top-group.mjs';
import { attachScorecardContext } from '../site/court-kings/scorecard-server.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));
const read = p => readFileSync(join(ROOT, p), 'utf8');

const blowoutScore = { eventId: '401000001', gameKey: 'PHI-LAL', homeScore: 104, awayScore: 126, finalMargin: 22 };
const queenHit = {
  snapshotKey: 'lebron-pra',
  player: 'LeBron James',
  team: 'LAL',
  game: 'PHI @ LAL',
  gameKey: 'PHI-LAL',
  espnGameId: '401000001',
  market: 'pra',
  marketLabel: 'Pts + Reb + Ast',
  side: 'over',
  line: 28.5,
  openingLine: 42.5,
  isQueenAltLine: true,
  originalScore: 71.2,
  grade: 'hit',
  finalStat: 42,
  signals: ['Queen'],
  verifiedScore: blowoutScore,
};
const queenMiss = {
  ...queenHit,
  snapshotKey: 'queen-miss',
  player: 'Miss Guard',
  line: 18.5,
  openingLine: 26.5,
  grade: 'miss',
  finalStat: 12,
  originalScore: 64.1,
};

test('Queen HIT in a blowout stays a HIT in the tally; blowout never regrades or recounts it as a miss', () => {
  const queenRows = [
    queenHit,
    { ...queenHit, snapshotKey: 'lebron-pts', market: 'pts', marketLabel: 'Points', line: 18.5, openingLine: 27.5, finalStat: 36 },
    queenMiss,
    { ...queenMiss, snapshotKey: 'm2', player: 'Miss Two' },
    { ...queenMiss, snapshotKey: 'm3', player: 'Miss Three' },
    { ...queenMiss, snapshotKey: 'm4', player: 'Miss Four' },
  ];
  const summary = summarizeScorecard(queenRows);
  assert.deepEqual([summary.hits, summary.misses, summary.decided], [2, 4, 6]);
  assert.equal(queenRows.filter(r => r.grade === 'hit').length, 2);

  const stamps = analyzeStamps(queenRows);
  assert.equal(stamps.flags(queenRows[0]).blowout, null, 'LeBron HIT is not stamped Blowout');
  assert.equal(stamps.flags(queenRows[1]).blowout, null, 'second LeBron HIT is not stamped Blowout');
  assert.equal(stamps.flags(queenMiss).blowout, 22, 'a missed Queen prop in the same blowout is stamped');
  assert.deepEqual([stamps.raw.hits, stamps.raw.misses, stamps.raw.decided], [2, 4, 6], 'blowout analytics keep the raw HIT count');

  const data = {
    slateDate: '2026-12-25',
    availableDates: ['2026-12-25'],
    signalsAvailable: true,
    signalsBreakdown: {
      Queen: { available: true, summary, hits: queenRows.filter(r => r.grade === 'hit'), allResults: queenRows, regularSummary: summary },
    },
    hits: queenRows.filter(r => r.grade === 'hit'),
    allResults: queenRows,
    summary,
  };
  const queenAll = renderPropScorecardHtml({ scorecardData: data, tab: 'all', selectedSignal: 'Queen' });
  assert.match(queenAll, /ck-sc-count-hits">2</);
  assert.match(queenAll, /ck-sc-count-misses">4</);
  assert.match(queenAll, /LeBron James[\s\S]*Final: 42[\s\S]*cks-neon-hit/);
  const lebronCard = queenAll.split('<article').find(x => x.includes('Final: 42'));
  assert.doesNotMatch(lebronCard, /stamp-blowout|ck-stamp-blowout/);
  const missCard = queenAll.split('<article').find(x => x.includes('Miss Guard'));
  assert.match(missCard, /stamp-blowout\.webp/);
  assert.match(missCard, /ck-stamp-blowout/);

  const queenHitsTab = renderPropScorecardHtml({ scorecardData: data, tab: 'hits', selectedSignal: 'Queen' });
  assert.match(queenHitsTab, /ck-sc-count-hits">2</, 'Results box still reports the full Queen record');
  assert.match(queenHitsTab, /1 \/ 1 decided · 100\.0%/);
  assert.match(queenHitsTab, /0 missed · 0 pending/);
  assert.doesNotMatch(queenHitsTab, /4 missed/);
  assert.doesNotMatch(queenHitsTab, /1 \/ 6 decided/);
  assert.equal((queenHitsTab.match(/data-testid="ck-scorecard-row"/g) || []).length, 2);
});

test('grading a Queen alt HIT in a blowout game still stores grade hit and counts it as a hit', () => {
  const store = {
    slateDate: '2026-12-25',
    entries: [{
      snapshotKey: 'q1', player: 'LeBron James', playerKey: 'lebron james', espnPlayerId: '1', espnGameId: '401000001',
      gameKey: 'PHI-LAL', game: 'PHI @ LAL', market: 'pts', marketLabel: 'Points', side: 'over', line: 27.5,
      originalScore: 70, signals: ['Queen'], signalsEvaluated: true,
      queenAltLine: { line: 18.5, reductionPct: 32.7, decimalOdds: 1.3, americanOdds: '-330', bookmaker: 'FanDuel' },
      queenRule: 'queen',
    }],
  };
  const finals = new Map([['PHI-LAL', {
    officialFinal: true, voidedGame: false, finalScoreLabel: 'PHI 126 · LAL 104 (Final)',
    verifiedScore: blowoutScore,
    playersByKey: new Map([['lebron james', { played: true, didNotPlay: false, minutes: 34, pts: 36, reb: 8, ast: 7 }]]),
    playersById: new Map([['1', { played: true, didNotPlay: false, minutes: 34, pts: 36, reb: 8, ast: 7 }]]),
  }], ['401000001', {
    officialFinal: true, voidedGame: false, finalScoreLabel: 'PHI 126 · LAL 104 (Final)',
    verifiedScore: blowoutScore,
    playersByKey: new Map([['lebron james', { played: true, didNotPlay: false, minutes: 34, pts: 36, reb: 8, ast: 7 }]]),
    playersById: new Map([['1', { played: true, didNotPlay: false, minutes: 34, pts: 36, reb: 8, ast: 7 }]]),
  }]]);
  const graded = attachScorecardContext(gradeScorecardSnapshot(store, finals), finals);
  const row = graded.signalsBreakdown.Queen.allResults[0];
  assert.equal(row.grade, 'hit');
  assert.equal(row.finalStat, 36);
  assert.equal(graded.signalsBreakdown.Queen.summary.hits, 1);
  assert.equal(graded.signalsBreakdown.Queen.summary.misses, 0);
  assert.equal(analyzeStamps(graded.signalsBreakdown.Queen.allResults).flags(row).blowout, null);
});

test('HIT stamp CSS is a transparent 2.5x graffiti stamp with no duplicate visible HIT word', () => {
  const css = read('site/court-kings/board.css');
  const stampsCss = read('site/court-kings/scorecard-stamps.css');
  assert.match(css, /width: 208px; \/\* 2\.5 × the previous 83px HIT badge \*\//);
  assert.match(css, /\.cks-sc-grade\.is-hit:has\(> \.cks-neon-hit\)[\s\S]*background: transparent/);
  assert.match(css, /transform: rotate\(-8deg\)/);
  assert.match(stampsCss, /\.cks-sc-grade\.is-hit:has\(\.cks-neon-hit\) \{ background-color: transparent; \}/);
  const src = read('site/court-kings/scorecard.js');
  assert.match(src, /cks-neon-hit[\s\S]*cks-sr-only">HIT/);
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
      await page.locator('.cks-sc-card').screenshot({ path: '/tmp/hit-stamp-after-390.png' });
    } finally {
      await browser.close().catch(() => {});
      await new Promise(r => server.close(r));
      rmSync(fixturePath, { force: true });
    }
  }
);
