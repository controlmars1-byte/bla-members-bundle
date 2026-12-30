import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { HOODIE_ROWS, hoodiePropsPortraitFor } from '../site/court-kings/hoodie-props-portraits.mjs';
import { jokicPropsPortraitFor } from '../site/court-kings/jokic-props-portrait.mjs';

const originalManifest = JSON.parse(readFileSync(new URL('./fixtures/hoodie-portraits-200.json', import.meta.url), 'utf8'));
const reviewManifest = JSON.parse(readFileSync(new URL('./fixtures/hoodie-portraits-review-batches.json', import.meta.url), 'utf8'));
const manifest = [...originalManifest, ...reviewManifest];
const surfaces = ['beginner-card', 'pro-mobile-card', 'pro-desktop-row', 'props-top50', 'props-drawer'];
const bytes = f => readFileSync(new URL('../site/court-kings/heads/' + f, import.meta.url));

test('preserve the 200 original players plus every reviewed addition', () => {
  assert.equal(originalManifest.length, 200);
  assert.equal(HOODIE_ROWS.length, 199 + reviewManifest.length);
  for (const key of ['nba', 'espn', 'originalSha256']) assert.equal(new Set(manifest.map(m => m[key])).size, manifest.length, key);
  assert.deepEqual(manifest.filter(m => m.pilot).map(m => m.nba), ['203999']);
  assert.ok(jokicPropsPortraitFor({ team: 'DEN', nbaPlayerId: '203999' }, 'beginner-card'));
  for (const id of ['201939', '1630559', '203999']) assert.ok(!HOODIE_ROWS.some(r => r[0] === id), id + ' keeps its own file');
});

test('every file matches its recorded hash and is a real 1024px WebP', () => {
  for (const m of manifest.filter(x => !x.pilot)) {
    const b = bytes(m.file);
    assert.equal(createHash('sha256').update(b).digest('hex'), m.sha256, m.name);
    assert.equal(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), 'RIFFWEBP', m.name);
  }
});

test('every player resolves by exact ID on Props only; anything doubtful falls back', () => {
  for (const m of manifest.filter(x => !x.pilot)) {
    const path = '/court-kings/heads/' + m.file;
    for (const s of surfaces) for (const ids of [{ nbaPlayerId: m.nba }, { nbaStats: { nbaPlayerId: Number(m.nba) } }, { espnPlayerId: m.espn }])
      assert.equal(hoodiePropsPortraitFor({ team: m.team, ...ids }, s)?.path, path, m.name);
    const row = { player: m.name, team: m.team, nbaPlayerId: m.nba, espnPlayerId: m.espn };
    for (const bad of [{ team: 'XXX' }, { team: undefined }, { espnPlayerId: '1' }, { nbaStats: { nbaPlayerId: '1' } }, { nbaPlayerId: '0' + m.nba }, { nbaPlayerId: '1' }])
      assert.equal(hoodiePropsPortraitFor({ ...row, ...bad }, 'beginner-card'), null, m.name);
    for (const s of ['', undefined, 'slip', 'leaderboard', 'profile', 'watchlist']) assert.equal(hoodiePropsPortraitFor(row, s), null);
  }
  assert.equal(hoodiePropsPortraitFor({ player: 'Jayson Tatum', team: 'BOS' }, 'beginner-card'), null, 'a name alone is never enough');
  assert.equal(hoodiePropsPortraitFor(null, 'beginner-card'), null);
});

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { if (process.env.CI || e.code !== 'MODULE_NOT_FOUND') throw e; }
test('a real browser decodes all mapped hoodie files at 1024 by 1024', { skip: !chromium && 'Playwright required in CI', timeout: 120000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    return u.pathname === '/' ? r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }) : r.fulfill({ contentType: 'image/webp', body: bytes(u.pathname.slice(1)) });
  });
  await page.goto('http://art.test/');
  const bad = await page.evaluate(async files => {
    const out = [];
    for (const f of files) { const i = new Image(); i.src = '/' + f; try { await i.decode(); } catch { out.push(f); continue; } if (i.naturalWidth !== 1024 || i.naturalHeight !== 1024) out.push(f); }
    return out;
  }, manifest.filter(m => !m.pilot).map(m => m.file));
  assert.deepEqual(bad, []);
});
