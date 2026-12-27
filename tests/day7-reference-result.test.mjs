import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import vm from 'node:vm';
import { ckOfficialLadderView } from '../site/ladder-official.mjs';
import { tally, tiffanyLadder } from '../site/gemini/bot-records.mjs';
const { chromium } = await import('playwright').catch(() => ({}));
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(read('site/gemini/day7-reference.js'), { window });
const { daySeven, awaiting } = window.CKDaySeven;

test('the Day 7 reference keeps the published picks, the box score and no combined price', () => {
  assert.deepEqual([...daySeven.legs].map(l => [l.player, l.line, l.odds, l.need, l.scored, l.reached, l.nbaId, l.espnId]), [
    ['Luka Dončić', 'Over 24.5 (25+)', 1.15, 25, 24, false, '1629029', '3945274'],
    ['Austin Reaves', 'Over 17.5 (18+)', 1.24, 18, 18, true, '1630559', '4066457'],
  ]);
  assert.equal(daySeven.odds, null);
  assert.equal(daySeven.outcome, 'PENDING', 'no official grade is claimed');
  assert.match(daySeven.status, /not recorded in the official ladder/);
  assert.match(daySeven.note, /injury and void terms were not checked/);
  assert.doesNotMatch(JSON.stringify(daySeven), /accepted|receipt|stakeAud|returnAud|1\.42|1\.43/i);
  assert.ok(Object.isFrozen(daySeven) && daySeven.legs.every(Object.isFrozen));
  assert.doesNotMatch(read('site/gemini/day7-reference.js').replace(/\/\/.*/g, ''), /fetch|POST|localStorage/);
});

test('it shows only while the official ladder has six done and no Day 7, and never enters the hit rate', () => {
  const official = ckOfficialLadderView();
  assert.equal(awaiting(official), true);
  assert.equal(official.days.some(d => d.day === 7), false, 'the official record is untouched');
  assert.deepEqual([tally(tiffanyLadder(official)).hit, tally(tiffanyLadder(official)).miss], [6, 0]);
  for (const change of [{ locked: true }, { level: 8, done: 7 }, { source: 'x' }, { days: [...official.days, { day: 7 }] }]) assert.equal(awaiting({ ...official, ...change }), false);
  assert.equal(awaiting(null), false);
});

const types = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', html: 'text/html', webp: 'image/webp', png: 'image/png' };
for (const width of [390, 1440]) test(`Bot page and Challenge Center show the missed reference at ${width}px, reading only`, { skip: !chromium }, async () => {
  const official = ckOfficialLadderView();
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path.startsWith('/api/')) {
      const body = path === '/api/ladder/official' ? official : path === '/api/session' ? { id: 't', name: 'Test' } : path === '/api/props/picks' ? { picks: [] } : {};
      res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(body));
    }
    const file = new URL(`../site${/\.\w+$/.test(path) ? path : `${path}.html`}`, import.meta.url);
    if (!existsSync(file)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', types[path.split('.').pop()] || (path.includes('.') ? 'application/octet-stream' : 'text/html')); res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 } }), writes = [], base = `http://127.0.0.1:${server.address().port}`;
    page.on('request', r => { if (r.method() !== 'GET') writes.push(r.url()); });
    await page.route('https://**/*', r => r.abort());
    await page.goto(`${base}/bot`); await page.waitForSelector('#bot-panels[data-ready="1"]');
    const list = page.locator('#list-tiffany'), slip = list.locator('.is-reference');
    assert.equal(await slip.count(), 1);
    const text = await slip.innerText();
    assert.match(text, /Target missed/i); assert.match(text, /Miss: scored 24, needed 25/); assert.match(text, /Hit: scored 18, needed 18/);
    assert.doesNotMatch(text, /no combined odds|not recorded in the official ladder|Result notes/); // owner removed these, 25 Dec
    assert.doesNotMatch(await list.innerText(), /next pick not published/);
    const total = await page.locator('#score-tiffany').innerText();
    assert.match(total, /6 of 6 settled/); assert.match(total, /Day 7 is not counted here/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    if (process.env.ARTIFACT_DIR) await page.locator('#bot-panels').screenshot({ path: `${process.env.ARTIFACT_DIR}/day7-bot-${width}.png` });
    await page.goto(`${base}/challenge-center`);
    const card = page.locator('details.lp-card.is-reference'); await card.waitFor();
    assert.match(await card.locator('summary.lp-face').innerText(), /Target missed[\s\S]*24 of 25\+[\s\S]*18 of 18\+[\s\S]*Reference only/i);
    for (const n of await card.locator('.lp-row > *').all()) assert.ok(await n.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'not cut off');
    await card.locator('summary.lp-face').click();
    const more = card.locator('details.lp-more');
    assert.equal(await more.getAttribute('open'), null, 'reference detail stays collapsed until More info');
    assert.match(await more.locator('summary').innerText(), /Day 7 · Reference · 2-leg parlay — More info/i);
    assert.equal(await more.locator('[data-reference-summary]').isVisible(), false);
    await more.locator('summary').click();
    assert.match(await card.innerText(), /Missed by one point/);
    assert.match(await card.innerText(), /NBA game page/);
    assert.match(await card.innerText(), /ESPN box score/);
    assert.match(await card.innerText(), /Play Coins have no cash value/);
    if (process.env.ARTIFACT_DIR) await card.screenshot({ path: `${process.env.ARTIFACT_DIR}/day7-center-${width}.png` });
    assert.deepEqual(writes, []);
  } finally { await browser.close(); await new Promise(r => server.close(r)); }
});
