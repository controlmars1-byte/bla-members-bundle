import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { ckOfficialLadderView } from '../site/ladder-official.mjs';
const { chromium } = await import('playwright').catch(() => ({}));

// TEST DATA ONLY: made-up runs. No real record is created or changed.
const day = (n, result = 'WON') => ({ day: n, date: `2026-11-${String(n).padStart(2, '0')}`, result, game: 'AAA @ BBB', odds: 1.5, legs: [{ player: `Test Player ${n}`, market: 'Points', line: 'Over 1.5' }] });
const run = (length, last) => Array.from({ length }, (_, i) => day(i + 1, i === length - 1 ? last : 'WON'));
const payload = (days, completedRuns) => ({ source: 'Ai_Tiffany', level: 1, done: 0, days, completedRuns });
const types = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', html: 'text/html', webp: 'image/webp', png: 'image/png' };

async function withPage(width, run_) {
  let official = ckOfficialLadderView();
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(path === '/api/ladder/official' ? official : path === '/api/session' ? { id: 't', name: 'Test' } : path === '/api/props/picks' ? { picks: [] } : {}));
    }
    const file = new URL(`../site${/\.\w+$/.test(path) ? path : `${path}.html`}`, import.meta.url);
    if (!existsSync(file)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', types[path.split('.').pop()] || 'text/html'); res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const touch = width < 800;
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch });
    const page = await context.newPage(), writes = [], errors = [];
    page.on('request', (r) => { if (r.method() !== 'GET') writes.push(r.url()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('https://**/*', (r) => r.abort());
    const show = async (value) => {
      if (value) official = value;
      await page.goto(`http://127.0.0.1:${server.address().port}/challenge-center`);
      await page.waitForSelector('#tiffany-last-three > *');
    };
    await run_(page, show, context);
    assert.deepEqual(writes, []); assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise((r) => server.close(r)); }
}

for (const width of [390, 1440]) test(`one stack per run at ${width}px: swipe, buttons, keys and one tap`, { skip: !chromium }, async () => {
  await withPage(width, async (page, show, context) => {
    await show();
    const box = page.locator('#tiffany-last-three'), stack = box.locator('.lp-stack'), top = stack.locator('.lp-deck > .lp-card:not([hidden])');
    assert.equal(await stack.count(), 1, 'only the one real run, nothing invented');
    assert.equal(await stack.getAttribute('data-state'), 'miss');
    assert.equal(await box.locator('.lp-archive').count(), 0);
    const label = () => stack.locator('.lp-nav span').innerText();
    assert.equal(await label(), 'Day 7 · 1 of 7');
    assert.match(await top.innerText(), /Target missed/i);
    assert.equal(Math.round((await top.locator('summary.lp-face').boundingBox()).height), 194, 'same card size');
    if (process.env.ARTIFACT_DIR) await box.screenshot({ path: `${process.env.ARTIFACT_DIR}/stack-${width}.png` });

    // Phones hide the Back / Next row from view; it stays there for screen readers.
    const step = (name) => { const b = stack.getByRole('button', { name }); return width < 800 ? b.evaluate((e) => e.click()) : b.click(); };
    assert.equal((await stack.locator('.lp-nav').boundingBox()).height <= 1, width < 800, 'row hidden on phones only');
    const tilt = await stack.locator('.lp-under').first().evaluate((e) => getComputedStyle(e).transform);
    assert.equal(tilt !== 'none', width < 800, 'the card behind tips out on phones');
    const swipe = async (dx) => {
      const face = top.locator('summary.lp-face'); await face.scrollIntoViewIfNeeded();
      const b = await face.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      if (width < 800) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (const k of [0.3, 0.6, 1]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * k, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 5 }); await page.mouse.up(); }
      await page.waitForTimeout(80);
    };
    const opened = () => box.locator('details[open]').count();
    await swipe(120); assert.equal(await label(), 'Day 6 · 2 of 7'); assert.equal(await opened(), 0, 'a swipe never opens');
    await swipe(120); assert.equal(await label(), 'Day 5 · 3 of 7');
    await swipe(-120); assert.equal(await label(), 'Day 6 · 2 of 7');
    const tap = async () => { await (width < 800 ? top.locator('summary.lp-face').tap() : top.locator('summary.lp-face').click()); await page.waitForTimeout(600); };
    await page.waitForTimeout(700); // a browser swallows a tap made in the same instant as a swipe
    await tap(); assert.equal(await opened(), 1, 'one tap opens');
    assert.match(await top.innerText(), /Shai Gilgeous-Alexander · Over 29\.5 · Points/);
    await tap(); assert.equal(await opened(), 0, 'tap again closes');
    await tap(); await step(/Back/);
    assert.equal(await label(), 'Day 5 · 3 of 7'); assert.equal(await opened(), 0, 'changing day closes details');
    await step(/Next/); assert.equal(await label(), 'Day 6 · 2 of 7');
    await top.locator('summary.lp-face').focus(); await page.keyboard.press('ArrowRight'); assert.equal(await label(), 'Day 7 · 1 of 7');
    assert.ok(await stack.getByRole('button', { name: /Next/ }).isDisabled());
    await page.keyboard.press('ArrowLeft'); assert.equal(await label(), 'Day 6 · 2 of 7');
    await page.keyboard.press('Enter'); assert.equal(await opened(), 1, 'keyboard opens');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  });
});

for (const width of [390, 1440]) test(`1 to 10 days, miss, slam dunk, void, empty and ten finished runs at ${width}px`, { skip: !chromium }, async () => {
  await withPage(width, async (page, show) => {
    const box = page.locator('#tiffany-last-three'), current = box.locator('[data-run="current"]');
    for (let n = 1; n <= 10; n++) {
      await show({ ...payload(run(n, 'WON')), level: n });
      assert.equal(await current.locator('.lp-deck > .lp-card').count(), n);
      assert.equal(await current.locator('.lp-under').count(), n - 1);
      assert.equal(await current.getAttribute('data-state'), n === 10 ? 'slam' : 'active');
      assert.equal(await current.locator('.lp-slam').count(), n === 10 ? 1 : 0);
    }
    await show({ ...payload(run(4, 'LOST')), level: 4 });
    assert.equal(await current.getAttribute('data-state'), 'miss');
    await show({ ...payload(run(4, 'VOID')), level: 4 });
    assert.equal(await current.getAttribute('data-state'), 'active', 'a void is not a miss');
    await show(payload([]));
    assert.match(await box.innerText(), /No published Ladder picks yet/);
    const past = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, days: run(i % 2 ? 10 : 3, i % 2 ? 'WON' : 'LOST').map((d) => ({ ...d, date: `2026-${String(i + 1).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` })) }));
    past.push({ id: 'unfinished', days: run(2, 'WON') });
    await show({ ...payload(run(2, 'WON'), past), level: 2 });
    const archive = box.locator('.lp-archive');
    assert.equal(await archive.locator('.lp-stack').count(), 10, 'ten newest finished runs');
    assert.equal(await archive.locator('.lp-stack').first().getAttribute('data-run'), 'past:r11');
    assert.equal(await archive.locator('.lp-stack[data-state="active"]').count(), 0);
    assert.ok(await archive.evaluate((e) => e.scrollHeight > e.clientHeight && getComputedStyle(e).overflowY === 'auto'), 'scrolls down');
    if (process.env.ARTIFACT_DIR) await box.screenshot({ path: `${process.env.ARTIFACT_DIR}/archive-${width}.png` });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  });
});
