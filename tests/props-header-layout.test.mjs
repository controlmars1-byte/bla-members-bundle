import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const read = p => readFileSync(join(ROOT, p), 'utf8');
const { chromium } = await import('playwright').catch(() => ({}));

test('the header reuses the one real mode switch and board.js still ships a single switch and Filters button', () => {
  const js = read('site/gemini/header-mode.js');
  assert.doesNotMatch(js, /cloneNode|innerHTML|createElement|fetch\(/);
  assert.match(js, /setExperienceMode\(btn\.dataset\.mode\)/);
  const board = read('site/court-kings/board.js');
  assert.equal(board.split('data-testid="ck-board-mode-switch"').length, 2);
  assert.equal(board.split('data-testid="ck-top-filters-btn"').length, 2);
  assert.equal(read('site/index.html').split('/gemini/header-mode.js').length, 2);
});

const executable = process.env.CHROME_BIN || undefined;
test('props toolbar, header switch, logo and filter sidebar layout', { skip: chromium && (process.env.CI || executable) ? false : 'browser not available' }, async () => {
  const board = read('site/court-kings/board.js');
  const head = board.slice(board.indexOf('<div class="cks-topbar-head">'), board.indexOf('<div class="cks-top-games"'));
  const filters = Array.from({ length: 60 }, (_, i) => `<button type="button" class="cks-nav-btn">Filter ${i}</button>`).join('');
  const page0 = cls => `<!doctype html><html class="${cls}" data-mb-style="g" data-ck-mode="beginner"><head><meta name="viewport" content="width=device-width,initial-scale=1">
    ${['/gemini/ck-emerald.css', '/foundations/experience.css', '/court-kings/board.css', '/gemini/graffiti-art.css', '/foundations/header-fit.css', '/theme/ck-prism.css'].map(h => `<link rel="stylesheet" href="${h}">`).join('')}</head><body>
    <header id="ck-public-nav" class="ck-public-nav ck-site-nav ck-main-nav" style="display:flex;align-items:center;justify-content:space-between"><a class="ck-public-brand ck-site-brand" href="/"><img src="/brand/ck-logo.png" alt="Court Kingz"></a>
    <div class="ck-public-actions ck-site-actions" style="display:flex"><button type="button" id="bell">Bell</button></div></header>
    <div class="cks-root"><header class="cks-topbar">${head}</header><div class="cks-grid"><aside class="cks-rail"><div class="cks-rail-head"><span>Filters &amp; sorting</span></div>${filters}</aside><main class="cks-main"><div style="height:4000px">cards</div></main></div></div>
    <script src="/gemini/graffiti-art.js"></script><script type="module" src="/gemini/header-mode.js"></script></body></html>`;
  const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/member' || path === '/guest') { res.setHeader('Content-Type', 'text/html'); return res.end(page0(path === '/member' ? 'ck-auth-on ck-member-signed-in' : 'ck-guest')); }
    try { const body = readFileSync(join(ROOT, 'site', path)); res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream'); res.end(body); } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: executable, args: ['--no-sandbox'] });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const width of [320, 390, 768, 1024, 1200, 1440, 1920]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      await page.goto(`${base}/member`);
      await page.waitForSelector('.ck-public-actions [data-testid="ck-board-mode-switch"]', { state: 'attached' });
      const box = s => page.locator(s).first().boundingBox();
      assert.equal(await page.locator('[data-testid="ck-board-mode-switch"]').count(), 1, `${width}: one switch`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: no sideways overflow`);
      const [search, results, scorers, filter, logo] = await Promise.all(['.cks-search-wrap', '.cks-top-prop-results-btn', '[data-testid="ck-top-leaders-btn"]', '.cks-top-filters-btn', '.ck-public-brand img'].map(box));
      // Owner, 25 Dec: the left panel holds the filters on wide screens, so the badge shows only where that panel is hidden.
      assert.equal(filter === null, width > 1160, `${width}: Filters badge only without the left panel`);
      assert.ok((!filter || filter.x > scorers.x + scorers.width - 1) && scorers.x > results.x, `${width}: order kept`);
      assert.ok(Math.abs(logo.width / logo.height - 309 / 227) < 0.02, `${width}: logo not distorted`);
      if (width > 900) assert.ok(Math.abs(logo.height - 61.1) < 0.6, `${width}: logo ${logo.height}`); else assert.ok(logo.height < 56, `${width}: small-screen logo unchanged`);
      const sw = page.locator('.ck-public-actions [data-testid="ck-board-mode-switch"]');
      assert.equal(await sw.isVisible(), width > 760, `${width}: phones keep the switch hidden`);
      if (width > 760) {
        assert.ok(search.width > 260);
        await sw.getByText('Pro', { exact: true }).click();
        assert.equal(await page.evaluate(() => document.documentElement.dataset.ckMode), 'pro');
        assert.equal(await sw.getByText('Pro', { exact: true }).getAttribute('aria-pressed'), 'true');
        assert.equal(await sw.getByText('Beginner', { exact: true }).getAttribute('aria-pressed'), 'false');
      }
      if (width > 1160) {
        const rail = await page.evaluate(() => { const r = document.querySelector('.cks-rail'), c = getComputedStyle(r); return { pos: c.position, y: c.overflowY, max: c.maxHeight, inner: r.scrollHeight - r.clientHeight }; });
        assert.deepEqual(rail, { pos: 'static', y: 'visible', max: 'none', inner: 0 });
        await page.locator('.cks-rail button').last().focus();
        assert.ok(await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && scrollY > 0; }), `${width}: keyboard focus scrolls the page to the last filter`);
      }
      await page.close();
    }
    const guest = await browser.newPage({ viewport: { width: 1440, height: 800 } });
    await guest.goto(`${base}/guest`); await guest.waitForTimeout(300);
    assert.equal(await guest.locator('.ck-public-actions [data-testid="ck-board-mode-switch"]').count(), 0);
    assert.equal(await guest.locator('[data-testid="ck-board-mode-switch"]').isVisible(), false);
  } finally { await browser.close(); server.close(); }
});
