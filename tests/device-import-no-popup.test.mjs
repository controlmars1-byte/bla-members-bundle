import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const { chromium } = await import('playwright').catch(() => ({}));
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the automatic "unsaved bets or settings" pop-up is gone', () => {
  for (const f of ['accounts.js', 'accounts.css']) assert.doesNotMatch(read(`site/foundations/${f}`), /ck-accounts-sync|ck-acc-sync|data-sync-(yes|no)/);
});

// TEST DATA ONLY. A stand-in account that merges missing items only, with the real server's size limit.
for (const width of [390, 1440]) test(`device items wait quietly until the member adds them, at ${width}px`, { skip: !chromium }, async () => {
  let signedIn = true, broken = false; const writes = [], account = { 'npb.mb.palette': 'violet' };
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname, json = (s, b) => { res.statusCode = s; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); };
    if (path.startsWith('/api/')) {
      let body = ''; for await (const c of req) body += c;
      if (req.method !== 'GET') writes.push([req.method, path, JSON.parse(body || '{}')]);
      if (path === '/api/session') return signedIn ? json(200, { id: 't', name: 'Test' }) : json(401, {});
      if (path === '/api/account/state' && req.method === 'GET') return broken ? json(500, {}) : json(200, { state: account });
      if (path === '/api/account/state') { Object.assign(account, JSON.parse(body).state); return json(200, { state: account }); }
      if (path === '/api/account/sync') { for (const [k, v] of Object.entries(JSON.parse(body).local)) if (!(k in account) && v.length <= 65536) account[k] = v; return json(200, { state: account }); }
      return json(404, {});
    }
    if (path === '/hub' || path === '/hub2') { res.setHeader('Content-Type', 'text/html'); return res.end(`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/foundations/styles.css"><link rel="stylesheet" href="/foundations/accounts.css"><body><main id="s"></main><script src="/foundations/accounts.js"></script>${path === '/hub2' ? '<div class="mb-box-b"><div data-testid="settings-combined-tabs">Settings tabs</div></div>' : ''}</body></html>`); }
    const file = new URL(`../site${path}`, import.meta.url);
    if (!existsSync(file)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', path.endsWith('.css') ? 'text/css' : 'text/javascript'); res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage(); page.setDefaultTimeout(8000);
    const settle = async path => { await page.goto(base + path); await page.waitForTimeout(700); };
    const device = () => page.evaluate(() => Object.fromEntries(['bla.bets.v1', 'bla.odds', 'npb.mb.palette', 'ck.big'].map(k => [k, (localStorage.getItem(k) || '').slice(0, 20)])));
    await page.goto(`${base}/foundations/accounts.css`);
    await page.evaluate(() => { localStorage.setItem('bla.bets.v1', '[{"id":"EXAMPLE"}]'); localStorage.setItem('bla.odds', 'us'); localStorage.setItem('npb.mb.palette', 'gold'); localStorage.setItem('ck.big', 'x'.repeat(70000)); });
    const before = { 'bla.bets.v1': '[{"id":"EXAMPLE"}]', 'bla.odds': 'us', 'npb.mb.palette': 'gold', 'ck.big': 'x'.repeat(20) };

    signedIn = false; await settle('/hub'); assert.doesNotMatch(await page.locator('body').innerText(), /unsaved bets/); assert.deepEqual(writes, [], 'guest: nothing sent');
    signedIn = true;
    for (const path of ['/hub', '/hub', '/hub2', '/hub']) { // reloads and moving between pages
      await settle(path);
      assert.doesNotMatch(await page.locator('body').innerText(), /This device has unsaved/);
      assert.equal(await page.locator('[data-device-import]').count(), path === '/hub2' ? 1 : 0, 'offered in Settings only');
      assert.deepEqual(writes, [], 'nothing is sent just by opening a page');
      assert.deepEqual(await device(), before, 'nothing on the device is changed or cleared');
    }
    assert.ok(await page.evaluate(() => 'bla.bets.v1' in JSON.parse(sessionStorage.getItem('ck.accounts.local-snap.v1'))), 'the device copy is kept');

    // An ordinary change saves as before, without taking the waiting items along.
    await page.evaluate(() => localStorage.setItem('ck.new.setting', '1')); await page.waitForTimeout(700);
    assert.equal(writes.length, 1); assert.deepEqual([writes[0][1], writes[0][2].state['ck.new.setting'], 'bla.bets.v1' in writes[0][2].state, 'ck.big' in writes[0][2].state], ['/api/account/state', '1', false, false]);

    // Changed, then left the page before the half-second save: the next page finishes that one change and nothing else.
    await page.evaluate(() => { localStorage.setItem('ck.left.early', 'yes'); location.href = '/hub'; }); await page.waitForTimeout(1500);
    assert.equal(account['ck.left.early'], 'yes'); assert.ok(!('bla.bets.v1' in account) && !('ck.big' in account)); assert.deepEqual(await device(), before);
    writes.length = 1; await settle('/hub'); assert.equal(writes.length, 1, 'finished once, then quiet');

    broken = true; await settle('/hub2'); assert.equal(await page.locator('[data-device-import]').count(), 0, 'account unreadable: no offer'); assert.equal(writes.length, 1); assert.deepEqual(await device(), before);
    await page.evaluate(() => localStorage.setItem('ck.while.down', '1')); await page.waitForTimeout(700); assert.equal(writes.length, 1); broken = false;
    await settle('/hub'); assert.equal(account['ck.while.down'], '1', 'saved once the account can be read again'); assert.ok(!('bla.bets.v1' in account)); writes.length = 1;

    // The member's own choice, in Settings.
    await settle('/hub2'); const box = page.locator('[data-device-import]'); await box.waitFor();
    assert.match(await box.innerText(), /2 saved items on this device are not in your account[\s\S]*Nothing already in your account is replaced[\s\S]*1 saved item is too large/);
    if (process.env.ARTIFACT_DIR) await box.screenshot({ path: `${process.env.ARTIFACT_DIR}/device-${width}.png` });
    await page.getByRole('button', { name: 'Add to my account' }).click(); await page.getByText('2 saved items added to your account.').waitFor();
    assert.equal(writes.length, 2); assert.equal(writes[1][1], '/api/account/sync'); assert.deepEqual(Object.keys(writes[1][2].local).sort(), ['bla.bets.v1', 'bla.odds']);
    assert.equal(account['npb.mb.palette'], 'violet', 'what the account had is untouched'); assert.equal(account['bla.odds'], 'us');
    assert.deepEqual(await device(), before);
    await settle('/hub2'); assert.equal(await page.getByRole('button', { name: 'Add to my account' }).isVisible(), false, 'nothing left to add'); assert.equal(writes.length, 2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally { await browser.close(); await new Promise(r => server.close(r)); }
});
