import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname);
const { chromium } = await import('playwright').catch(() => ({}));

// TEST DATA ONLY: made-up players.
const soon = new Date(Date.now() + 86400000).toISOString();
const prop = (id, player, line) => ({ id, player, team: 'MEM', opp: 'MIA', game: 'MIA @ MEM', gameKey: 'MIA-MEM', market: 'Points', side: 'over', line, decimalOdds: 2, americanOdds: '+100', bookmaker: 'Example Book', tipUTC: soon, tipISO: soon, dvpRank: 29, hits: 7, misses: 3, sampleSize: 10, avgMinutes: 32,
  queenAltLine: { line: line - 6, decimalOdds: 1.3, americanOdds: '-333', bookmaker: 'Example Book' },
  logs: Array.from({ length: 10 }, (_, i) => ({ date: new Date(Date.now() - (i + 1) * 86400000).toISOString().slice(0, 10), opp: 'EXA', minutes: 32, stat: i < 7 ? 23 : 12 })),
  zones: { rim: { fga: 37, oppRank: 26 }, paint: { fga: 60, oppRank: 28 }, midRange: { fga: 40, oppRank: 29 }, aboveArc: { fga: 104, oppRank: 28 } } });
const slate = { games: [{ gameKey: 'MIA-MEM', away: 'MIA', home: 'MEM', tipISO: soon, propCount: 2 }], counts: {}, rosterPositions: {}, espnPlayerIds: {}, props: [prop('one', 'EXAMPLE Player', 20.5), prop('two', 'SAMPLE Person', 18.5)], updated: new Date().toISOString() };
const page0 = '<!doctype html><html class="ck-auth-on"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"><body style="margin:0;background:#06100c"><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";mountCourtKings(document.querySelector("#app"));</script>';

test('every Prop Breakdown control keeps the same open panel: no rebuild, no replayed animation', { skip: !chromium }, async () => {
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path === '/fixture') { res.setHeader('Content-Type', 'text/html'); return res.end(page0); }
    if (path.startsWith('/api/')) { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(path.endsWith('/slate') ? slate : { props: [], items: [], players: [], entries: [], bets: [] })); }
    const p = resolve(root + '/site', '.' + path); if (!p.startsWith(root + '/site/') || !existsSync(p)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' })[extname(p)] || 'application/octet-stream'); res.end(readFileSync(p));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width === 390 });
      const page = await context.newPage(), errors = [], tapped = new Set(); page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => { localStorage.setItem('ck.experience.mode.v1', 'pro'); localStorage.setItem('ck.experience.onboarding.v1', '1'); localStorage.setItem('ck.welcome.popup.v1', '1'); });
      await page.route('https://**/*', r => r.fulfill({ json: {} }));
      await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
      const phone = width === 390, sel = phone ? '.cks-drawer.is-mobile-open' : '.cks-grid > .cks-drawer';
      const open = i => page.evaluate(n => document.querySelectorAll('.cks-mcard')[n].querySelector('[data-act="open-mobile-breakdown"],[data-act="view-details"]').click(), i);
      if (phone) { await page.locator('.cks-mcard').first().waitFor(); await open(0); }
      await page.locator(sel).waitFor(); await page.waitForTimeout(500);
      await page.evaluate(() => { window.seen = { rise: 0, img: 0 }; document.addEventListener('animationstart', e => { if (e.animationName === 'cksMobileSheetRise') seen.rise++; }, true); new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) seen.img += Number(n.localName === 'img') + n.querySelectorAll('img').length; }).observe(document.body, { childList: true, subtree: true }); });
      const controls = await page.evaluate(s => [...document.querySelectorAll(`${s} [data-act]`)].filter(e => e.localName === 'button' && !e.disabled && e.offsetWidth).map(e => JSON.stringify({ ...e.dataset })), sel);
      const quote = () => page.evaluate(s => document.querySelector(s).dataset.prop, sel);
      const prop0 = await quote();
      for (const control of controls) {
        const act = JSON.parse(control).act; if (['close-drawer', 'close-modals'].includes(act)) continue;
        const r = await page.evaluate(async ([s, c]) => {
          const panel = document.querySelector(s), back = document.querySelector('.cks-breakdown-backdrop'), el = [...panel.querySelectorAll('[data-act]')].find(e => JSON.stringify({ ...e.dataset }) === c);
          if (!el) return null; // an earlier tap changed or hid it
          panel.scrollTop = 120; const top = panel.scrollTop; Object.assign(seen, { rise: 0, img: 0 });
          el.focus({ preventScroll: true }); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await new Promise(f => setTimeout(f, 200));
          const now = document.querySelector(s);
          return { same: now === panel, back: document.querySelector('.cks-breakdown-backdrop') === back, scroll: Math.abs(now.scrollTop - top) < 2, focus: now.contains(document.activeElement), opacity: getComputedStyle(now).opacity, ...seen };
        }, [sel, control]);
        if (!r) continue; tapped.add(act);
        assert.deepEqual(r, { same: true, back: true, scroll: true, focus: true, opacity: '1', rise: 0, img: 0 }, `${width}px ${control}`);
      }
      for (const act of ['pick-log', 'pick-court-zone', 'star', 'toggle-list', 'toggle-zones-table']) assert.ok(tapped.has(act), `${width}px tapped ${act}: ${[...tapped]}`);
      assert.equal(await quote(), prop0, 'still the same prop');
      if (phone) {
        const count = () => page.locator(sel).count();
        await page.locator(`${sel} [data-act="close-drawer"]`).first().click(); await page.waitForTimeout(300); assert.equal(await count(), 0, 'close');
        await open(1); await page.waitForTimeout(400); assert.notEqual(await quote(), prop0, 'new prop'); assert.equal(await page.locator(sel).evaluate(e => e.scrollTop), 0);
        await page.goBack(); await page.waitForTimeout(400); assert.equal(await count(), 0, 'back');
        await open(0); await page.waitForTimeout(400);
        await page.evaluate(s => { const d = document.querySelector(s), fire = (n, x) => { const t = new Touch({ identifier: 1, target: d, clientX: x, clientY: 300 }); d.dispatchEvent(new TouchEvent(n, { bubbles: true, touches: n === 'touchend' ? [] : [t], changedTouches: [t] })); }; fire('touchstart', 60); fire('touchmove', 90); fire('touchmove', 220); fire('touchend', 220); }, sel);
        await page.waitForTimeout(500); assert.equal(await count(), 0, 'swipe');
        await open(0); await page.waitForTimeout(400); assert.equal(await page.locator(sel).evaluate(e => getComputedStyle(e).opacity), '1', 'opens cleanly after a swipe');
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser.close(); await new Promise(r => server.close(r)); }
});

test('the stable renderer always ends on exactly the HTML it was given', { skip: !chromium }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(async code => {
      const { createStableRenderer } = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      let seed = 7; const r = n => (seed = (seed * 16807) % 2147483647) % n;
      const gen = d => Array.from({ length: r(4) + (d ? 0 : 1) }, () => { const k = r(6); if (k === 0) return `text${r(9)}`; if (k === 1) return `<input type="${['text', 'checkbox'][r(2)]}" value="${r(4)}"${r(2) ? ' checked' : ''}>`; if (k === 2) { const on = r(3); return `<select>${[0, 1, 2].map(i => `<option${i === on ? ' selected' : ''}>${i}</option>`).join('')}</select>`; } return `<div class="c${r(3)}${r(2) ? ' on' : ''}"${r(2) ? ` data-id="${r(3)}"` : ''}${r(3) ? '' : ' hidden'}>${d < 4 ? gen(d + 1) : ''}</div>`; }).join('');
      const fields = e => JSON.stringify([...e.querySelectorAll('input,select')].map(i => [i.value, i.type === 'checkbox' && i.checked]));
      let wrong = 0;
      for (let t = 0; t < 300; t++) {
        const host = document.createElement('div'), view = createStableRenderer(host);
        for (let step = 0; step < 6; step++) {
          const html = gen(0), want = document.createElement('div'); want.innerHTML = html; view.render(html);
          if (!host.isEqualNode(want) || fields(host) !== fields(want)) wrong++;
          for (const i of host.querySelectorAll('input')) { if (i.type === 'checkbox') i.checked = !i.checked; else i.value = 'typed'; }
        }
      }
      const host = document.createElement('div'), view = createStableRenderer(host);
      view.render('<p class="a">one</p><b>x</b>'); host.querySelector('p').textContent = 'painted by another script'; view.render('<p class="a">two</p><b>x</b>');
      return { wrong, repaint: host.innerHTML };
    }, readFileSync(root + '/site/court-kings/stable-render.mjs', 'utf8'));
    assert.deepEqual(result, { wrong: 0, repaint: '<p class="a">two</p><b>x</b>' });
  } finally { await browser.close(); }
});
