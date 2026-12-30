const { chromium } = await import('playwright').catch(() => ({}));
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWeekBoxes } from '../site/court-kings/scorecard.js';
import { site } from './helpers-lolnba-site.mjs';

function extractBox(html, id) {
  const m = html.match(new RegExp(`<div class="cks-week-box" data-week="${id}">([\\s\\S]*?)</div>`));
  assert.ok(m, `missing box ${id}`);
  return m[1];
}

test('CK779 renderWeekBoxes shows only name, rate, hits and misses for King and Queen summaries', () => {
  const baselineHtml = renderWeekBoxes({
    signals: { King: { hits: 10, misses: 2 }, Queen: { hits: 13, misses: 0 } },
    kingReplay: true,
    from: '2026-12-20',
  });
  const kingBox = extractBox(baselineHtml, 'signal-king');
  const queenBox = extractBox(baselineHtml, 'signal-queen');
  assert.match(kingBox, /83\.3%/);
  assert.match(kingBox, /10 hits · 2 misses/);
  assert.doesNotMatch(kingBox, /replay|2026-12|\bET\b|decided|void/i);
  assert.match(queenBox, /100%/);
  assert.match(queenBox, /13 hits · 0 misses/);
  assert.doesNotMatch(queenBox, /replay|2026-12|\bET\b|decided|void|of 13 hit/i);

  const dynamicHtml = renderWeekBoxes({
    signals: { King: { hits: 7, misses: 3 }, Queen: { hits: 4, misses: 1 } },
    kingReplay: true,
    from: '2026-12-21',
  });
  const dynKing = extractBox(dynamicHtml, 'signal-king');
  const dynQueen = extractBox(dynamicHtml, 'signal-queen');
  assert.match(dynKing, /70%/);
  assert.match(dynKing, /7 hits · 3 misses/);
  assert.doesNotMatch(dynKing, /replay|2026-12|\bET\b/i);
  assert.match(dynQueen, /80%/);
  assert.match(dynQueen, /4 hits · 1 miss/);
  assert.doesNotMatch(dynQueen, /replay|2026-12|\bET\b/i);
});

test('CK779 /signup strip and record card show only name, dynamic %, hits and misses', { skip: !chromium, timeout: 60000 }, async (t) => {
  const { origin } = await site(t, [], { CK_WEEKLY_DRAFT: '1', CK_WEEKLY_PLAN_ID: 'plan_weekly_example' });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  t.after(() => browser.close());

  const cases = [
    {
      payload: {
        guest: true, ok: true, kingIncludesReplay: true,
        from: '2026-12-20', to: '2026-12-28',
        king: { hits: 10, misses: 2, decided: 12, hitRatePct: 83.3, voids: 1 },
        queen: { hits: 13, misses: 0, decided: 13, hitRatePct: 100, voids: 0 },
      },
      kingHead: 'King Props: 83.3%',
      kingDetail: '10 hits · 2 misses',
      queenHead: 'Queen Alt Lines: 100%',
      queenDetail: '13 hits · 0 misses',
      termsPrefix: 'King Props: 83.3% (10 hits · 2 misses). Queen Alt Lines: 100% (13 hits · 0 misses). ',
    },
    {
      payload: {
        guest: true, ok: true, kingIncludesReplay: true,
        from: '2026-12-21', to: '2026-12-27',
        king: { hits: 7, misses: 3, decided: 10, voids: 2 },
        queen: { hits: 4, misses: 1, decided: 5, voids: 0 },
      },
      kingHead: 'King Props: 70%',
      kingDetail: '7 hits · 3 misses',
      queenHead: 'Queen Alt Lines: 80%',
      queenDetail: '4 hits · 1 miss',
      termsPrefix: 'King Props: 70% (7 hits · 3 misses). Queen Alt Lines: 80% (4 hits · 1 miss). ',
    },
  ];

  for (const fx of cases) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 940 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) return r.abort();
      if (u.pathname === '/api/public/signal-records') return r.fulfill({ json: fx.payload });
      return r.continue();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(origin + '/signup', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      (expected) => document.querySelector('[data-live-record="king"]')?.textContent === expected,
      fx.kingHead,
    );

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 940 });
      await page.waitForTimeout(150);
      const snap = await page.evaluate(() => ({
        kingHead: document.querySelector('[data-live-record="king"]')?.textContent || '',
        kingDetail: document.querySelector('[data-live-record-detail="king"]')?.textContent || '',
        queenHead: document.querySelector('[data-live-record="queen"]')?.textContent || '',
        queenDetail: document.querySelector('[data-live-record-detail="queen"]')?.textContent || '',
        meta: document.querySelector('[data-live-record-meta]')?.textContent || '',
        cardMeta: document.querySelector('[data-live-record-card-meta]')?.textContent || '',
        terms: document.querySelector('[data-live-record-terms]')?.textContent || '',
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      }));
      assert.equal(snap.kingHead, fx.kingHead);
      assert.equal(snap.kingDetail, fx.kingDetail);
      assert.equal(snap.queenHead, fx.queenHead);
      assert.equal(snap.queenDetail, fx.queenDetail);
      assert.equal(snap.meta, 'Settled Results · Past results do not promise future results.');
      assert.equal(snap.cardMeta, 'Settled Results');
      assert.ok(snap.terms.startsWith(fx.termsPrefix), snap.terms);
      assert.ok(snap.terms.includes('Billed in USD'));
      assert.ok(snap.terms.includes('18+'));
      for (const v of [snap.kingHead, snap.kingDetail, snap.queenHead, snap.queenDetail, snap.meta, snap.cardMeta, snap.terms]) {
        assert.doesNotMatch(v, /2026-12|\bET\b|replay|decided|void/i, v);
      }
      assert.ok(snap.overflow <= 0, `overflow ${snap.overflow}px at width ${width}`);
    }
    await ctx.close();
  }
});
