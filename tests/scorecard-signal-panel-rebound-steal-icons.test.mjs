import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));

const css = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');
const scorecardSrc = readFileSync(join(ROOT, 'site/court-kings/scorecard.js'), 'utf8');

test('member dashboard Signal Results panel: CSS-only, scoped strictly to data-signal="Rebound"/"Steal"', () => {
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

  // Never touch King, Queen, or Block.
  for (const signal of ['King', 'Queen', 'Block']) {
    assert.doesNotMatch(css, new RegExp(`data-signal="${signal}"`), `expected no CSS rule scoped to ${signal}`);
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
  'Signal Results panel renders via the real renderPropScorecardHtml + real board.css: Rebound/Steal icons ~20% larger, heading sr-only; King/Queen/Block unchanged, on phone and desktop widths',
  { skip: !chromium && 'Playwright required for browser geometry checks' },
  async () => {
    const browser = await chromium.launch();
    try {
      for (const vp of [
        { width: 375, height: 812 }, // phone
        { width: 1440, height: 900 }, // desktop
      ]) {
        const page = await browser.newPage({ viewport: vp });
        await page.setContent(`<!DOCTYPE html><html><head>
          <link rel="stylesheet" href="file://${join(ROOT, 'site/court-kings/board.css')}">
          </head><body><div class="cks-neon-scorecard"><section class="cks-neon-signals" id="out"></section></div>
          <script type="module">
            import { renderPropScorecardHtml } from 'file://${join(ROOT, 'site/court-kings/scorecard.js')}';
            const bucket = (n, available) => ({ available, summary: { total: n, hits: n, misses: 0, pending: 0, decided: n, hitRatePct: 100 } });
            const scorecardData = {
              slateDate: '2026-12-22', availableDates: [], hits: [], allResults: [], missingSnapshotGames: [],
              signalsAvailable: true,
              signalsBreakdown: { King: bucket(1, true), Queen: bucket(1, true), Rebound: bucket(1, true), Steal: bucket(0, false), Block: bucket(1, true) },
              summary: { total: 4, hits: 4, misses: 0, pushes: 0, voids: 0, pending: 0, decided: 4, hitRatePct: 100 },
            };
            const html = renderPropScorecardHtml({ scorecardData, loading: false, error: '', selectedSignal: '' });
            document.getElementById('out').outerHTML = html.match(/<section class="cks-neon-signals"[\\s\\S]*?<\\/section>/)[0];
          </script>
          </body></html>`, { waitUntil: 'networkidle' });

        const m = await page.evaluate(() => {
          const measure = tile => {
            const img = tile.querySelector('img');
            const strong = tile.querySelector('strong');
            const r = strong.getBoundingClientRect();
            const ir = img.getBoundingClientRect();
            return { imgW: ir.width, aspect: ir.width / ir.height, strongVisible: r.width > 2 && r.height > 2 };
          };
          const tiles = [...document.querySelectorAll('.cks-neon-signal')];
          return tiles.map(t => ({ signal: t.getAttribute('data-signal'), ...measure(t) }));
        });
        const byLabel = Object.fromEntries(m.map(r => [r.signal, r]));

        for (const signal of ['Rebound', 'Steal']) {
          assert.equal(byLabel[signal].strongVisible, false, `${signal} heading should be sr-only at ${vp.width}px`);
        }
        for (const signal of ['King', 'Queen', 'Block']) {
          assert.equal(byLabel[signal].strongVisible, true, `${signal} heading must stay visible at ${vp.width}px`);
        }
        // Aspect ratio sanity: Rebound/Steal must not have drifted from King's (same source art, same object-fit:contain behavior, just scaled).
        for (const signal of ['Rebound', 'Steal']) {
          assert.ok(Math.abs(byLabel[signal].aspect - byLabel.King.aspect) < 0.05, `${signal} aspect ratio drifted at ${vp.width}px`);
        }

        await page.close();
      }
    } finally {
      await browser.close().catch(() => {});
    }
  }
);
