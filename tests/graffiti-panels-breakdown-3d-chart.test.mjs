import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));
const css = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');
const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');

test('remaining graffiti CSS covers Overs by Market 3D panels, My Progress compact/expanded, Queen/King freestanding badges, and Prop Breakdown 3D chart', () => {
  assert.match(css, /\.cks-neon-scorecard > details\.cks-card-box\s*\{/);
  assert.match(css, /\.cks-neon-scorecard > details\.cks-card-box \.cks-sc-kpis > div\s*\{/);
  assert.match(css, /html:not\(\[data-mb-style="d"\]\) \.ck-prog3d\s*\{/);
  assert.match(css, /html:not\(\[data-mb-style="d"\]\) \.ck-prog3d-drawer\s*\{/);
  assert.match(css, /\.cks-drawer\.cks-breakdown-royal \.cks-breakdown-queen\s*\{[\s\S]*?background:\s*transparent !important/);
  assert.match(css, /\.cks-drawer\.cks-breakdown-royal \.cks-king-badge\s*\{[\s\S]*?background:\s*transparent !important/);
  assert.match(css, /\.cks-drawer\.cks-breakdown-royal \.cks-breakdown-last10 \.cks-card-head > span:first-child\s*\{/);
  assert.match(css, /\.cks-drawer\.cks-breakdown-royal \.cks-breakdown-last10 \[data-testid="ck-l10-active-hitrate"\]\s*\{/);
  assert.match(css, /\.cks-drawer\.cks-breakdown-royal \.cks-l10-chart\s*\{[\s\S]*?height:\s*118px/);
  assert.match(css, /\.cks-drawer\.cks-breakdown-royal \.cks-l10-bar\.is-hit > span\s*\{/);
  assert.match(css, /\.cks-drawer\.cks-breakdown-royal \.cks-l10-bar\.is-miss > span\s*\{/);

  // Last Ten heading has no "Appearances" word while interactive chart controls stay intact.
  assert.match(boardJs, /<span>Last Ten<\/span>/);
  assert.match(boardJs, /data-act="pick-chart-line"/);
  assert.match(boardJs, /data-act="pick-log"/);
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
  'Overs by Market 3D panels, My Progress, and Prop Breakdown 3D graffiti chart render cleanly without overflow on phone and desktop',
  { skip: !chromium && 'Playwright required for browser geometry checks' },
  async () => {
    const fixturePath = join(ROOT, 'site', '__ci_test_graffiti_panels_fixture.html');
    writeFileSync(
      fixturePath,
      `<!DOCTYPE html><html><head>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/court-kings/board.css">
      </head><body>
        <div class="cks-root">
          <section class="ck-prog3d" aria-label="My Progress">
            <div class="ck-prog3d-head">
              <div class="ck-prog3d-title"><strong>MY PROGRESS</strong></div>
              <button type="button" class="ck-prog3d-toggle">Expand</button>
            </div>
            <div class="ck-prog3d-grid">
              <div class="ck-prog3d-tile"><span>Win Rate</span><b class="is-pos">64%</b></div>
              <div class="ck-prog3d-tile"><span>Record</span><b>16-9</b></div>
            </div>
            <div class="ck-prog3d-drawer"><div class="mb-kpi"><span>Bankroll</span><b>$250.00</b></div></div>
          </section>
          <section class="cks-neon-scorecard">
            <details class="cks-card-box" open>
              <summary><strong>Overs by market · full slate</strong></summary>
              <p>Sorted by hits.</p>
              <div class="cks-sc-kpis">
                <div><small>Points</small><strong>8 / 10 decided · 80.0%</strong><small>2 missed · 0 pending</small></div>
                <div><small>Rebounds</small><strong>4 / 5 decided · 80.0%</strong><small>1 missed · 0 pending</small></div>
              </div>
            </details>
          </section>
          <aside class="cks-drawer cks-breakdown-royal is-mobile-open">
            <div class="cks-drawer-topbar"><strong>Prop breakdown</strong></div>
            <div class="cks-drawer-hero">
              <div class="cks-drawer-hero-top">
                <span class="cks-king-badge">King Signal</span>
                <span class="cks-breakdown-queen">Queen Alt Lines</span>
              </div>
              <div class="cks-player-name"><span>Luka Doncic</span></div>
              <div class="cks-drawer-hero-pills">
                <div class="cks-hero-pill cks-breakdown-score-tile"><strong>78.4</strong><span>Score</span></div>
                <div class="cks-hero-pill is-green"><strong>A</strong><span>Matchup</span></div>
                <div class="cks-hero-pill is-green"><strong>+4.2</strong><span>Shot Zones</span></div>
              </div>
            </div>
            <div class="cks-card-box cks-breakdown-last10">
              <div class="cks-card-head">
                <span>Last Ten</span>
                <span data-testid="ck-l10-active-hitrate">8/10 hit (80%)</span>
              </div>
              <div class="cks-l10-chart" style="--ck-log-count:4" data-active-line-mode="main">
                <button type="button" class="cks-l10-line is-main is-selected" style="bottom:60%" data-act="pick-chart-line" aria-pressed="true"><span class="cks-l10-line-tag">Reg 28.5 · -110</span></button>
                <button type="button" class="cks-l10-line is-alt" style="bottom:40%" data-act="pick-chart-line" aria-pressed="false"><span class="cks-l10-line-tag">Alt 19.5 · -320</span></button>
                <button type="button" class="cks-l10-bar is-hit" data-act="pick-log"><span style="height:80%"></span></button>
                <button type="button" class="cks-l10-bar is-miss" data-act="pick-log"><span style="height:45%"></span></button>
                <button type="button" class="cks-l10-bar is-hit is-picked" data-act="pick-log"><span style="height:90%"></span></button>
                <button type="button" class="cks-l10-bar is-push" data-act="pick-log"><span style="height:60%"></span></button>
              </div>
            </div>
          </aside>
        </div>
      </body></html>`,
      'utf8'
    );
    const server = await serveSiteRoot();
    const { port } = server.address();
    const browser = await chromium.launch();
    try {
      for (const vp of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
        const page = await browser.newPage({ viewport: vp });
        await page.goto(`http://127.0.0.1:${port}/__ci_test_graffiti_panels_fixture.html`);
        const info = await page.evaluate(() => {
          const queen = getComputedStyle(document.querySelector('.cks-breakdown-queen'));
          const chart = document.querySelector('.cks-l10-chart').getBoundingClientRect();
          const bar = document.querySelector('.cks-l10-bar.is-hit > span').getBoundingClientRect();
          return {
            overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
            queenBg: queen.backgroundColor,
            chartH: chart.height,
            barH: bar.height,
          };
        });
        assert.equal(info.overflowX, false, `no horizontal overflow at ${vp.width}px`);
        assert.equal(info.queenBg, 'rgba(0, 0, 0, 0)', 'Queen badge must be freestanding (transparent background)');
        assert.ok(info.chartH >= 110, `3D chart should render at full height (${info.chartH})`);
        assert.ok(info.barH > 40, `3D hit bar should render visibly (${info.barH})`);
        await page.close();
      }
    } finally {
      await browser.close();
      server.close();
      rmSync(fixturePath, { force: true });
    }
  }
);
