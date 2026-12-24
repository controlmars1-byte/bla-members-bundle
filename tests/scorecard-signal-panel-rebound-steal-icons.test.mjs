import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp' };

// Serves the real site/ tree as-is (real board.css, real scorecard.js, real webp art) plus one
// transient fixture file written just for this test run. A page created via page.setContent()
// has no real origin, so Chromium refuses file:// resource loads from it ("Not allowed to load
// local resource") — reproduced locally and confirmed to be the CI failure's exact cause. Serving
// over real http:// from the real site/ root is the faithful fix: same files, a real origin.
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

const css = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');
const scorecardSrc = readFileSync(join(ROOT, 'site/court-kings/scorecard.js'), 'utf8');

test('member dashboard Signal Results panel: CSS-only, scoped strictly to five named Signal Results tiles', () => {
  // The outer tile (available button OR unavailable row-wrapper) carries data-signal on
  // .cks-neon-signal itself — the inner .cks-neon-signal-row div does not have its own
  // data-signal attribute, so the "unavailable" variant must be scoped as a descendant.
  assert.match(
    scorecardSrc,
    /class="cks-neon-signal is-unavailable" data-signal="\$\{esc\(signal\)\}"/,
    'expected data-signal to live on the outer .cks-neon-signal element, not .cks-neon-signal-row'
  );
  assert.match(
    scorecardSrc,
    /class="cks-neon-signal cks-neon-signal-btn[^"]*"\s+data-act="scorecard-signal"\s+data-signal="\$\{esc\(signal\)\}"/,
    'expected data-signal on the clickable button variant too'
  );

  // Enlargement rules present, scoped to Rebound/Steal only, for BOTH markup variants.
  assert.match(
    css,
    /\.cks-neon-signal-btn\[data-signal="Rebound"\],\s*\.cks-neon-scorecard \.cks-neon-signal-btn\[data-signal="Steal"\]\s*\{\s*grid-template-columns:\s*minmax\(114px, 40\.8%\) minmax\(0, 1fr\);/,
    'expected the button-variant column enlargement scoped to Rebound/Steal'
  );
  assert.match(
    css,
    /\.cks-neon-signal\[data-signal="Rebound"\] \.cks-neon-signal-row,\s*\.cks-neon-scorecard \.cks-neon-signal\[data-signal="Steal"\] \.cks-neon-signal-row\s*\{\s*grid-template-columns:\s*minmax\(102px, 42%\) minmax\(0, 1fr\);/,
    'expected the row-variant (unavailable) column enlargement scoped to Rebound/Steal, as a descendant of the outer tile'
  );
  assert.match(
    css,
    /\.cks-neon-signal\[data-signal="Rebound"\] img,\s*\.cks-neon-scorecard \.cks-neon-signal\[data-signal="Steal"\] img\s*\{\s*max-height:\s*134\.4px;/,
    'expected the img max-height enlargement scoped to Rebound/Steal'
  );

  // Exactly 20% over the original 95px/34%, 85px/35%, and 112px baselines (both variants).
  assert.equal(Math.round((114 / 95) * 1000) / 1000, 1.2);
  assert.equal(Math.round((40.8 / 34) * 1000) / 1000, 1.2);
  assert.equal(Math.round((102 / 85) * 1000) / 1000, 1.2);
  assert.equal(Math.round((42 / 35) * 1000) / 1000, 1.2);
  assert.equal(Math.round((134.4 / 112) * 1000) / 1000, 1.2);

  // sr-only heading rule, scoped to Rebound/Steal, and NOT display:none / aria-hidden (keeps the
  // accessible name computation unchanged, same technique already used in #450).
  const srOnlyMatch = css.match(
    /\.cks-neon-signal\[data-signal="Rebound"\] strong,\s*\.cks-neon-scorecard \.cks-neon-signal\[data-signal="Steal"\] strong\s*\{([^}]*)\}/
  );
  assert.ok(srOnlyMatch, 'expected a strong-hiding rule scoped to Rebound/Steal');
  assert.match(srOnlyMatch[1], /position:\s*absolute/);
  assert.match(srOnlyMatch[1], /clip-path:\s*inset\(50%\)/);
  assert.doesNotMatch(srOnlyMatch[1], /display:\s*none/);

  // The later Admin request extends the same scoped treatment to King, Queen, and Block.
  for (const signal of ['King', 'Queen', 'Block']) {
    assert.match(css, new RegExp(`data-signal="${signal}"`));
  }

  // Never touch the landing page, and never touch any formula/qualification source file.
  assert.doesNotMatch(css, /ck-signal-legend/);
  for (const formulaFile of [
    'site/court-kings/top-group.mjs',
    'site/court-kings/queen-signal.mjs',
    'site/court-kings/scoring.mjs',
    'site/court-kings/player-stats.mjs',
  ]) {
    assert.doesNotMatch(readFileSync(join(ROOT, formulaFile), 'utf8'), /data-signal="Rebound"|data-signal="Steal"|cks-neon-signal/);
  }

  // data-act, aria-pressed, data-testid and the count/hit-rate markup are all unmodified by this
  // patch (this is a pure .css file change — scorecard.js itself is untouched).
  assert.match(scorecardSrc, /data-act="scorecard-signal"/);
  assert.match(scorecardSrc, /aria-pressed="\$\{isOn\}"/);
  assert.match(scorecardSrc, /data-testid="ck-scorecard-signal-\$\{esc\(signal\.toLowerCase\(\)\)\}"/);
});

test(
  'Signal Results panel renders via the real renderPropScorecardHtml + real board.css + real webp art: all five logos measure exactly ~20% larger with no duplicate heading or overlap; selection and accessible name survive a click, on phone and desktop widths',
  { skip: !chromium && 'Playwright required for browser geometry checks' },
  async () => {
    const fixturePath = join(ROOT, 'site', '__ci_test_signal_panel_fixture.html');
    writeFileSync(
      fixturePath,
      `<!DOCTYPE html><html><head>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/court-kings/board.css">
        </head><body><div class="cks-neon-scorecard"><div id="wrap"></div></div>
        <script type="module">
          import { renderPropScorecardHtml } from '/court-kings/scorecard.js';
          const bucket = (n, available) => ({ available, summary: { total: n, hits: n, misses: 0, pending: 0, decided: n, hitRatePct: 100 } });
          const baseData = {
            slateDate: '2026-12-22', availableDates: [], hits: [], allResults: [], missingSnapshotGames: [],
            signalsAvailable: true,
            signalsBreakdown: { King: bucket(1, true), Queen: bucket(1, true), Rebound: bucket(1, true), Steal: bucket(0, false), Block: bucket(1, true) },
            summary: { total: 4, hits: 4, misses: 0, pushes: 0, voids: 0, pending: 0, decided: 4, hitRatePct: 100 },
          };
          const wrap = document.getElementById('wrap');
          let selectedSignal = '';
          function paint() {
            const html = renderPropScorecardHtml({ scorecardData: baseData, loading: false, error: '', selectedSignal });
            wrap.innerHTML = html.match(/<section class="cks-neon-signals"[\\s\\S]*?<\\/section>/)[0];
          }
          wrap.addEventListener('click', e => {
            const btn = e.target.closest('.cks-neon-signal-btn[data-act="scorecard-signal"]');
            if (btn) { selectedSignal = btn.getAttribute('data-signal'); paint(); }
          });
          paint();
          window.__ready = true;
        </script>
        </body></html>`,
      'utf8'
    );
    const server = await serveSiteRoot();
    const { port } = server.address();
    const browser = await chromium.launch();
    try {
      for (const vp of [
        { width: 375, height: 812 }, // phone
        { width: 1440, height: 900 }, // desktop
      ]) {
        const page = await browser.newPage({ viewport: vp });
        await page.goto(`http://127.0.0.1:${port}/__ci_test_signal_panel_fixture.html`);
        await page.waitForFunction(() => window.__ready === true);
        await page.locator('.cks-neon-signal').first().locator('img').waitFor();

        const measureAll = () =>
          page.evaluate(() => {
            const measure = tile => {
              const img = tile.querySelector('img');
              const strong = tile.querySelector('strong');
              const r = strong.getBoundingClientRect();
              const ir = img.getBoundingClientRect();
              const tr = tile.getBoundingClientRect();
              return {
                imgW: ir.width,
                aspect: ir.width / ir.height,
                strongVisible: r.width > 2 && r.height > 2,
                overlapsTile: ir.right > tr.right + 0.5 || ir.left < tr.left - 0.5,
                naturalW: img.naturalWidth,
                naturalH: img.naturalHeight,
              };
            };
            const tiles = [...document.querySelectorAll('.cks-neon-signal')];
            return {
              byLabel: Object.fromEntries(tiles.map(t => [t.getAttribute('data-signal'), measure(t)])),
              docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
            };
          });

        const { byLabel, docOverflowX } = await measureAll();

        assert.equal(docOverflowX, false, `page should not overflow horizontally at ${vp.width}px`);
        for (const signal of ['King', 'Queen', 'Rebound', 'Steal', 'Block']) {
          assert.ok(byLabel[signal], `expected a measured tile for ${signal} at ${vp.width}px`);
          assert.ok(byLabel[signal].naturalW > 0 && byLabel[signal].naturalH > 0, `${signal} artwork must actually load (real webp, not a broken placeholder) at ${vp.width}px`);
          assert.equal(byLabel[signal].overlapsTile, false, `${signal} artwork must not overlap/overflow its own tile at ${vp.width}px`);
        }
        for (const signal of ['Rebound', 'Steal']) {
          assert.equal(byLabel[signal].strongVisible, false, `${signal} heading should be sr-only (no duplicate visible text) at ${vp.width}px`);
        }
        for (const signal of ['King', 'Queen', 'Block']) {
          assert.equal(byLabel[signal].strongVisible, false, `${signal} heading must be screen-reader only at ${vp.width}px`);
        }
        for (const signal of ['King', 'Queen', 'Block']) {
          const dimensions = await page.locator(`.cks-neon-signal[data-signal="${signal}"]`).evaluate(tile => {
            const row = tile.querySelector('.cks-neon-signal-row') || tile;
            const img = tile.querySelector('img');
            const after = img.getBoundingClientRect();
            row.style.gridTemplateColumns = 'minmax(95px, 34%) minmax(0, 1fr)';
            img.style.maxHeight = '112px';
            const before = img.getBoundingClientRect();
            row.style.gridTemplateColumns = '';
            img.style.maxHeight = '';
            return {ratio:after.width/before.width, aspectDrift:Math.abs(after.width/after.height-before.width/before.height)};
          });
          assert.ok(Math.abs(dimensions.ratio-1.2)<0.01, signal+' image 20% larger');
          assert.ok(dimensions.aspectDrift<0.01, signal+' image aspect preserved');
        }
        // Exact ~20% enlargement AND unchanged aspect ratio, both proven on the SAME element
        // (toggle its own pre-patch grid track inline, re-measure, then restore). This is the
        // correct comparison: the button and row markup variants already have slightly different
        // gap/padding in the pre-existing, unmodified code, so comparing Rebound/Steal's box
        // aspect ratio against King's (a different markup variant) is not a valid same-for-same
        // check and was dropped in favor of this before/after-on-itself comparison.
        const ratios = await page.evaluate(() => {
          const measure = tile => {
            const r = tile.querySelector('img').getBoundingClientRect();
            return { w: r.width, aspect: r.width / r.height };
          };
          const reboundBtn = document.querySelector('.cks-neon-signal-btn[data-signal="Rebound"]');
          const stealRow = document.querySelector('.cks-neon-signal[data-signal="Steal"] .cks-neon-signal-row');
          const reboundImg = reboundBtn.querySelector('img');
          const stealImg = stealRow.querySelector('img');
          const reboundAfter = measure(reboundBtn);
          const stealAfter = measure(stealRow);
          // Revert BOTH patched rules together (grid track + the image's own max-height) so the
          // "before" state is the true pre-patch original, not a mix of old column / new height.
          reboundBtn.style.gridTemplateColumns = 'minmax(95px, 34%) minmax(0, 1fr)';
          stealRow.style.gridTemplateColumns = 'minmax(85px, 35%) minmax(0, 1fr)';
          reboundImg.style.maxHeight = '112px';
          stealImg.style.maxHeight = '112px';
          const reboundBefore = measure(reboundBtn);
          const stealBefore = measure(stealRow);
          reboundBtn.style.gridTemplateColumns = '';
          stealRow.style.gridTemplateColumns = '';
          reboundImg.style.maxHeight = '';
          stealImg.style.maxHeight = '';
          return {
            reboundRatio: reboundAfter.w / reboundBefore.w,
            stealRatio: stealAfter.w / stealBefore.w,
            reboundAspectDrift: Math.abs(reboundAfter.aspect - reboundBefore.aspect),
            stealAspectDrift: Math.abs(stealAfter.aspect - stealBefore.aspect),
          };
        });
        assert.ok(Math.abs(ratios.reboundRatio - 1.2) < 0.01, `Rebound image should be ~1.20x its own pre-patch size at ${vp.width}px, got ${ratios.reboundRatio}`);
        assert.ok(Math.abs(ratios.stealRatio - 1.2) < 0.01, `Steal image should be ~1.20x its own pre-patch size at ${vp.width}px, got ${ratios.stealRatio}`);
        assert.ok(ratios.reboundAspectDrift < 0.01, `Rebound aspect ratio must be unchanged by the patch at ${vp.width}px, drifted by ${ratios.reboundAspectDrift}`);
        assert.ok(ratios.stealAspectDrift < 0.01, `Steal aspect ratio must be unchanged by the patch at ${vp.width}px, drifted by ${ratios.stealAspectDrift}`);

        // Selection still works and the accessible name (computed from all text content, sr-only
        // included) still carries "Rebound Signal" after clicking the tile.
        await page.locator('.cks-neon-signal-btn[data-signal="Rebound"]').click();
        const afterClick = await page.evaluate(() => {
          const btn = document.querySelector('.cks-neon-signal-btn[data-signal="Rebound"]');
          return {
            pressed: btn.getAttribute('aria-pressed'),
            active: btn.classList.contains('is-active'),
            accessibleText: btn.textContent.replace(/\s+/g, ' ').trim(),
          };
        });
        assert.equal(afterClick.pressed, 'true', `clicking Rebound should set aria-pressed=true at ${vp.width}px`);
        assert.equal(afterClick.active, true, `clicking Rebound should mark it is-active at ${vp.width}px`);
        assert.match(afterClick.accessibleText, /^Rebound Signal/, `accessible name must still start with "Rebound Signal" after click at ${vp.width}px`);

        await page.close();
      }
    } finally {
      await browser.close().catch(() => {});
      await new Promise(r => server.close(r));
      rmSync(fixturePath, { force: true });
    }
  }
);
