// Synthetic test member against isolated localhost. No live site or credentials.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, pbkdf2Sync } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'ck-kelly-smoke-'));
const password = 'fixture-only-kelly';
const salt = randomBytes(16);
const hash = 'pbkdf2-sha256$100000$' + salt.toString('base64url') + '$' + pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('base64url');
const port = await new Promise(resolvePort => {
  const server = createServer();
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port;
    server.close(() => resolvePort(port));
  });
});
const origin = 'http://127.0.0.1:' + port;
const tip = new Date(Date.now() + 3600000).toISOString();
const props = [
  { id: 'kelly-example', player: 'Example Priced', odds: 2, l5: 80, l10: 70, exactSplits: { l5: { hit: 4, of: 5 }, l10: { hit: 7, of: 10 } } },
  { id: 'kelly-example-blank', player: 'Example Unpriced', odds: null },
].map(row => ({ game: 'EXA @ EXH', market: 'Points', line: 'Over 19.5', tip: 'TEST upcoming', tipAEDT: tip, ...row }));
// Imports intentionally have no price; seed the fictional admin-checked price separately.
const seed = { career: { startDate: '2026-01-01', startBankroll: 100, bets: [] },
  kv: { 'research/card-edits/v1': { 'kelly-example': { odds: 2, bookmaker: 'Example Book', priceReadAt: new Date().toISOString() } } } };

const child = spawn(process.execPath, ['server.mjs'], { cwd: root, env: {
  PATH: process.env.PATH || '', NODE_ENV: 'test', PORT: String(port), SITE_ORIGIN: origin, HOST: '127.0.0.1',
  SESSION_SECRET: randomBytes(48).toString('base64url'), DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString('base64'),
  TEST_MEMBER_USER: 'kelly-test@example.com', TEST_MEMBER_PASSWORD_HASH: hash,
  BLA_AI_WATCHING_CARDS: JSON.stringify({ batchId: 'kelly-example-browser', rows: props }),
  BLA_DATA_DIR: work, BLA_BLT_NO_TIMER: '1',
}, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
const ready = new Promise((done, fail) => {
  const timer = setTimeout(() => fail(new Error('server did not start: ' + output)), 15000);
  const read = data => { output += String(data); if (output.includes('members server up')) { clearTimeout(timer); done(); } };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.once('exit', code => { clearTimeout(timer); fail(new Error('server exited ' + code + ': ' + output)); });
});
const artifacts = process.env.ARTIFACT_DIR;
if (artifacts) mkdirSync(artifacts, { recursive: true });
let browser;
try {
  await ready;
  browser = await chromium.launch({ headless: true, executablePath: process.env.PILOT_CHROMIUM_PATH || undefined });
  for (const profile of [
    { name: 'desktop', viewport: { width: 1440, height: 1000 }, isMobile: false, hasTouch: false },
    { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  ]) {
    const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, hasTouch: profile.hasTouch, reducedMotion: 'reduce' });
    await context.route(url => url.origin !== origin, route => {
      const url = new URL(route.request().url());
      return route.fulfill({ json: url.hostname === 'open.er-api.com' ? { result: 'success', rates: { USD: 1, AUD: 1.5 } } : { events: [], boxscore: { players: [], teams: [] } }, headers: { 'access-control-allow-origin': '*' } });
    });
    await context.route(origin + '/api/nba*', route => route.fulfill({ json: { scoreboard: { games: [] }, game: null } }));
    try {
      const auth = await context.request.post(origin + '/api/auth/test-login', { headers: { origin }, data: { username: 'kelly-test@example.com', password } });
      assert.equal(auth.status(), 200);
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const errors = [], writes = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('request', req => {
        const url = new URL(req.url());
        if (url.origin === origin && url.pathname.startsWith('/api/') && !['GET', 'HEAD'].includes(req.method())) writes.push(req.method() + ' ' + url.pathname);
      });
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      const nav = page.locator(profile.isMobile ? '.mb-tabbar' : '.mb-side');
      await nav.getByRole('button', { name: 'AI Watching', exact: true }).click();
      const area = page.locator('[data-box="live-alerts"]');
      const group = area.getByTestId('aw-game').filter({ hasText: 'EXA @ EXH' });
      await group.locator(':scope > summary').click();
      const card = name => group.getByTestId('rt-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
      const priced = card('Example Priced').getByRole('button', { name: 'Size Bet', exact: true });
      if (profile.isMobile) await priced.tap(); else { await priced.focus(); await priced.press('Enter'); }
      const dialog = page.getByRole('dialog', { name: 'Bankroll / Kelly Calculator' });
      await dialog.waitFor();
      const input = field => dialog.locator('[data-kelly-input="' + field + '"]');
      assert.equal(await input('odds').inputValue(), '2');
      assert.equal(await input('win').inputValue(), '');
      assert.equal(await input('cap').inputValue(), '10');
      assert.equal(await dialog.getByRole('button', { name: 'Half Kelly', exact: true }).getAttribute('aria-pressed'), 'true');
      assert.match(await dialog.getByTestId('kelly-history').innerText(), /L5: 80.0% \(4\/5\) · L10: 70.0% \(7\/10\)/);
      assert.equal(await dialog.getByTestId('kelly-output').count(), 0, 'no suggested stake from history alone');
      await input('bankroll').fill('1000');
      await input('win').fill('55');
      const result = dialog.getByTestId('kelly-output');
      for (const match of [/50\.00%/, /5\.00%/, /10\.00% · (?:US|A|AU)?\$100\.00/, /5\.00% · (?:US|A|AU)?\$50\.00/]) assert.match(await result.innerText(), match);
      if (artifacts) await dialog.screenshot({ path: join(artifacts, 'kelly-' + profile.name + '.png') });
      await dialog.getByRole('button', { name: 'Quarter Kelly', exact: true }).click();
      assert.match(await result.innerText(), /2\.50% · (?:US|A|AU)?\$25\.00/);
      await input('cap').fill('2');
      assert.match(await result.innerText(), /2\.00% · (?:US|A|AU)?\$20\.00/);
      await dialog.getByTestId('kelly-cap-applied').waitFor();
      await input('win').fill('49');
      assert.match(await dialog.getByTestId('kelly-no-bet').innerText(), /No Bet \(Negative EV\) · (?:US|A|AU)?\$0\.00 stake/);
      const bounds = await dialog.evaluate(el => ({ viewport: innerWidth, root: document.documentElement.scrollWidth, own: el.scrollWidth, width: el.clientWidth }));
      assert.ok(bounds.root <= bounds.viewport + 1 && bounds.own <= bounds.width + 1, JSON.stringify(bounds));
      if (profile.isMobile) await dialog.getByRole('button', { name: 'Close calculator' }).tap(); else await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      assert.equal(await priced.evaluate(el => el === document.activeElement), true, 'focus returns to prop button');
      await card('Example Unpriced').getByRole('button', { name: 'Size Bet', exact: true }).click();
      await dialog.waitFor();
      assert.equal(await input('odds').inputValue(), '');
      assert.equal(await input('win').inputValue(), '');
      assert.match(await dialog.getByTestId('kelly-history').innerText(), /L5: Unavailable · L10: Unavailable/);
      await dialog.getByRole('button', { name: 'Close calculator' }).click();
      await dialog.waitFor({ state: 'detached' });
      // Reuse the existing Settings calculation entry, rather than a new top-level menu.
      const settings = nav.getByRole('button', { name: 'Settings', exact: true });
      if (await settings.count()) await settings.click();
      else await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
      await page.getByRole('button', { name: 'Bankroll / Kelly Calculator' }).click();
      const standalone = page.getByTestId('tool-kelly');
      await standalone.getByRole('heading', { name: 'Bankroll / Kelly Calculator' }).waitFor();
      assert.equal(await standalone.locator('[data-kelly-input="win"]').inputValue(), '');
      assert.equal(await standalone.locator('[data-kelly-input="cap"]').inputValue(), '10');
      assert.equal(await standalone.getByRole('button', { name: 'Half Kelly' }).getAttribute('aria-pressed'), 'true');
      assert.deepEqual(errors, [], 'no uncaught browser errors');
      assert.deepEqual(writes, [], 'calculator causes no API writes');
      console.log('Kelly calculator PASS: ' + profile.name + ', signed-in standalone and card drawer, price, history, math, cap, zero edge, keyboard/focus, and no writes.');
    } finally { await context.close(); }
  }
} finally {
  if (browser) await browser.close();
  const done = new Promise(resolveExit => child.once('exit', resolveExit));
  child.kill('SIGTERM');
  if (child.exitCode === null && child.signalCode === null) await done;
  rmSync(work, { recursive: true, force: true });
}
