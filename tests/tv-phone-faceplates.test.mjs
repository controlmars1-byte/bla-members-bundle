import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import WebSocket from 'ws';

test('the independent skin sheet is loaded only by the phone entry, after shared styles', async () => {
  const file = p => readFile(new URL('../site/' + p, import.meta.url), 'utf8');
  const phone = await file('tv-pairing/connect.html');
  assert.match(phone, /href="\/tv-pairing\/pair\.css"[\s\S]*href="\/tv-pairing\/phone-skins-v2\.css"/);
  assert.doesNotMatch(await file('index.html'), /phone-skins-v2/);
  assert.doesNotMatch(await file('tv-pairing/phone-skins-v2.css'), /url\(|@import/i);
});

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (error) { if (process.env.CI || error.code !== 'MODULE_NOT_FOUND') throw error; }

test('paired phone switches all three working faceplates and restores TV-selected style', {
  skip: !chromium && 'Install Playwright for browser coverage (mandatory in CI)', timeout: 90000,
}, async t => {
  const host = createServer().listen(0, '127.0.0.1');
  await once(host, 'listening');
  const port = host.address().port, origin = 'http://127.0.0.1:' + port;
  await new Promise(resolve => host.close(resolve));
  const disk = await mkdtemp(join(tmpdir(), 'ck-phone-faceplates-'));
  t.after(() => rm(disk, { recursive: true, force: true }));
  const username = 'remote-skins@example.test', password = 'local-fixture-only', salt = randomBytes(16);
  const hash = ['pbkdf2-sha256', 100000, salt.toString('base64url'), pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('base64url')].join('$');
  const child = spawn(process.execPath, ['server.mjs'], { env: {
    PATH: process.env.PATH, NODE_ENV: 'test', PORT: String(port), SITE_ORIGIN: origin,
    SESSION_SECRET: randomBytes(36).toString('base64url'), BLA_DATA_DIR: disk,
    TEST_MEMBER_USER: username, TEST_MEMBER_PASSWORD_HASH: hash, CK_TV_PAIRING: '1',
    BLA_LADDER_NO_TIMER: '1', BLA_BLT_NO_TIMER: '1',
    DATA_SEED: gzipSync(JSON.stringify({ kv: {}, career: { startDate: '2026-12-01', startBankroll: 100, bets: [] } })).toString('base64'),
  }, stdio: 'ignore' });
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) { const done = once(child, 'exit'); child.kill(); await done; } });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw Error('test server exited before startup');
    if (await fetch(origin + '/tv-connect').then(r => r.ok, () => false)) break;
    await new Promise(r => setTimeout(r, 80));
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  t.after(() => browser.close());
  const tv = await browser.newContext(), phone = await browser.newContext({
    viewport: { width: 393, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
  });
  const post = (context, path, data = {}) => context.request.post(origin + path, { data, headers: { origin } });
  for (const ctx of [tv, phone]) assert.equal((await post(ctx, '/api/auth/test-login', { username, password })).status(), 200);
  const api = '/api/tv-pairing/';
  const start = await post(tv, api + 'start');
  assert.equal(start.status(), 201);
  const { code } = await start.json();
  const ws = new WebSocket(origin.replace('http:', 'ws:') + api + 'socket', {
    origin, headers: { cookie: (await tv.cookies(origin + api + 'socket')).map(c => c.name + '=' + c.value).join('; ') },
  });
  t.after(() => ws.close());
  await once(ws, 'message');
  const page = await phone.newPage();
  const faults = [];
  page.on('pageerror', e => faults.push(e.message));
  await page.goto(origin + '/tv-connect#' + code);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  const pick = name => page.getByRole('button', { name, exact: true });
  await pick('Glass').waitFor();
  const styleMatches = style => page.waitForFunction(s => document.body.dataset.remoteStyle === s &&
    document.querySelector('[data-style="' + s + '"]').getAttribute('aria-pressed') === 'true', style);
  for (const [name, id] of [['Glass','d'], ['Pro','c'], ['Arena','f']]) {
    await pick(name).tap();
    await styleMatches(id);
    assert.equal((await (await post(tv, api + 'tv-state')).json()).remote.style, id);
    for (const width of [320,393,820]) {
      await page.setViewportSize({width,height:780});
      const shape = await page.evaluate(() => {
        const controls = [...document.querySelectorAll('main button,main .ck-watch-btn')].filter(b => b.getClientRects().length);
        const r = selector => getComputedStyle(document.querySelector(selector));
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          smallOrOutside: controls.filter(b => { const r = b.getBoundingClientRect(); return r.width < 43.99 || r.height < 43.99 || r.left < 0 || r.right > innerWidth + 1; }).map(b => b.textContent),
          skins: document.querySelectorAll('.ck-style-key').length, radius: parseFloat(r('.ck-view-key').borderTopLeftRadius),
          surface: r('.ck-watch-box').backgroundImage, active: r('.ck-style-key[aria-pressed=true]').backgroundImage,
          streamCount: new Set([...document.querySelectorAll('.ck-watch-btn')].map(b => getComputedStyle(b).backgroundImage)).size,
        };
      });
      assert.equal(shape.overflow, false, name + ' overflow at ' + width);
      assert.deepEqual(shape.smallOrOutside, [], name + ' touch targets at ' + width);
      assert.equal(shape.skins, 3); assert.equal(shape.streamCount, 3);
      assert.equal(shape.radius < 16, id === 'c');
      assert.ok(shape.surface.includes({d:'rgb(255, 255, 255)',c:'rgb(40, 38, 40)',f:'rgb(22, 27, 38)'}[id]));
      assert.ok(shape.active.includes({d:'rgb(13, 131, 187)',c:'rgb(238, 36, 74)',f:'rgb(255, 229, 138)'}[id]));
      if (width === 393 && process.env.CK_REMOTE_SCREENSHOTS) {
        await mkdir(process.env.CK_REMOTE_SCREENSHOTS,{recursive:true});
        await page.screenshot({path:join(process.env.CK_REMOTE_SCREENSHOTS, name + '.png'),fullPage:true});
      }
    }
  }
  await pick('View 5 Split').click();
  await page.waitForFunction(() => document.querySelector('[data-view="5"]').getAttribute('aria-pressed') === 'true');
  assert.equal((await (await post(tv,api+'tv-state')).json()).remote.view,5);
  await post(tv,api+'tv-sync',{style:'d'});
  await styleMatches('d');
  await page.reload();
  await styleMatches('d');
  assert.equal(await page.getByRole('link',{name:'League Pass',exact:true}).getAttribute('href'),'https://www.nba.com/watch/league-pass-stream');
  assert.deepEqual(faults, []);
});
