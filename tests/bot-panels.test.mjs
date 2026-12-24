import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { latest, memberLadder, memberPro, tally, tiffanyLadder } from '../site/gemini/bot-records.mjs';
const { chromium } = await import('playwright').catch(() => ({}));
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// TEST DATA ONLY: made-up names, in the shapes the real read endpoints return.
const official = {
  resultedBets: [
    { day: 1, date: '2026-12-06', outcome: 'HIT', odds: 1.5, note: 'Test note', legs: [{ player: 'Test One', market: 'Points', line: '10+' }], priorAttempts: [{ legs: ['Test Zero Over 1.5 Rebounds'], date: '2026-12-05', odds: 1.6, result: 'VOID', declaredNote: 'Test void' }] },
    { day: 2, date: '2026-12-08', outcome: 'LOST', odds: null, legs: [{ player: 'Test Two', market: 'Assists', line: '5+' }] },
    { day: 3, date: '2026-12-09', outcome: 'SOMETHING ELSE', legs: [] },
  ],
  pendingPicks: [{ day: 4, placeholder: true, legs: [] }],
};
const ladder = { run: { pick: { day: '2026-12-08', level: 2, status: 'HIT', stake: 100, odds: 1.7, legs: [{ player: 'Test Three', market: 'PTS', side: 'over', lineNum: 12.5 }] } } };
const pro = { picks: [
  { id: 'a', auto: true, player: 'Test Four', market: 'Points', side: 'over', line: 9.5, odds: 1.9, coins: 10, result: 'LOST', createdAt: '2026-12-08T02:00:00Z' },
  { id: 'b', auto: true, player: 'Test Five', market: 'Points', side: 'under', line: 9.5, odds: 1.9, coins: 10, result: 'PENDING', createdAt: '2026-12-09T02:00:00Z' },
  { id: 'c', player: 'Hand <img src=x onerror=alert(1)>', market: 'Points', line: '20+', odds: 2, coins: 10, result: 'WON', createdAt: '2026-12-08T02:00:00Z' },
] };

test('hit rate is hits / (hits + misses); void, pending and unknown stay out; a placeholder is not a pick', () => {
  const t = tally(tiffanyLadder(official));
  assert.deepEqual(t, { hit: 1, miss: 1, void: 1, pending: 0, unavailable: 1, settled: 2, rate: 0.5 });
  assert.equal(tally([]).rate, null);
  assert.throws(() => tiffanyLadder({ error: 'x' }), /Unexpected/);
});

test('member results count only when the site settled them; hand-marked wins never count', () => {
  const p = memberPro(pro);
  assert.equal(p.counted.length, 2); assert.equal(p.byHand.length, 1);
  assert.deepEqual(tally([...memberLadder(ladder), ...p.counted]), { hit: 1, miss: 1, void: 0, pending: 1, unavailable: 0, settled: 2, rate: 0.5 });
  assert.deepEqual(memberLadder({ run: null }), []);
});

test('history lists show the 30 newest results and every open pick; the hit rate still counts everything', () => {
  const day = i => new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10);
  const make = n => Array.from({ length: n }, (_, i) => ({ id: i, date: day(i), status: i % 2 ? 'hit' : 'miss' }));
  for (const [n, shown, hidden] of [[0, 0, 0], [1, 1, 0], [30, 30, 0], [31, 30, 1], [75, 30, 45]]) {
    const all = make(n), copy = structuredClone(all), r = latest(all);
    assert.deepEqual([r.rows.length, r.hidden, r.finished], [shown, hidden, n]);
    assert.deepEqual(r.rows.map(x => x.id), all.map(x => x.id).reverse().slice(0, 30), 'newest first');
    assert.deepEqual(all, copy, 'source records untouched'); assert.equal(tally(all).settled, n);
  }
  const open = Array.from({ length: 25 }, (_, i) => ({ id: `p${i}`, date: day(-i), status: 'pending' }));
  assert.equal(latest([...make(60), ...open]).rows.filter(x => x.status === 'pending').length, 25, 'open picks are never capped');
});

test('unknown and pending results never displace the 30 newest decided results on a busy day', () => {
  const picks = Array.from({ length: 35 }, (_, i) => ({
    id: i, auto: true, result: ['WON', 'LOST', 'VOID'][i % 3],
    createdAt: `2026-12-08T02:${String(i).padStart(2, '0')}:00Z`,
  }));
  picks.push({ id: 'open', auto: true, result: 'PENDING', createdAt: '2026-12-09' },
    { id: 'unknown', auto: true, result: 'UNCONFIRMED', createdAt: '2026-12-10' });
  const { counted } = memberPro({ picks });
  const { rows, hidden, finished } = latest(counted);
  assert.equal(finished, 35); assert.equal(hidden, 5);
  assert.deepEqual(rows.map(r => r.id), ['m-pro-unknown', 'm-pro-open',
    ...Array.from({ length: 30 }, (_, i) => `m-pro-${34-i}`)]);
  assert.equal(tally(counted).settled, 24);
});

test('member detail history uses the same limit on the Bot and Challenge Center pages', () => {
  for (const f of ['bot.js', 'challenge-ladder.js']) {
    const src = read(`site/gemini/${f}`), at = src.indexOf('  function latestHistory('), body = src.slice(at, src.indexOf('\n  }\n', at) + 5);
    const run = new Function('outcomeOf', `${body}; return latestHistory;`)(c => c.outcome);
    const make = (n, extra) => Array.from({ length: n }, (_, i) => ({ date: `2026-${String(1 + (i / 28 | 0)).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`, outcome: ['HIT', 'MISS', 'VOID'][i % 3], ...extra }));
    for (const n of [0, 1, 30, 31]) assert.equal(run(make(n)).length, Math.min(n, 30), f);
    const mixed = run([{ outcome: 'PENDING' }, ...make(40), ...make(40, { units: 1 })]);
    assert.equal(mixed.length, 61, 'one open pick, 30 Ladder and 30 Pro, no shared limit');
    const dates = mixed.slice(1).map(c => c.date); assert.deepEqual(dates, [...dates].sort().reverse());
  }
});

test('panels are read-only, carry no mockup numbers, and replace the old canned picks', () => {
  const src = ['bot-panels.js', 'bot-records.mjs'].map(f => read(`site/gemini/${f}`)).join('\n'), html = read('site/bot.html');
  assert.doesNotMatch(src, /POST|PUT|DELETE|sendBeacon|ladder\/follow|innerHTML/);
  assert.doesNotMatch(src + html, /\bXP\b|VPC|CBB|NCAAB|74\.2|18,420|4,200/);
  assert.doesNotMatch(read('site/gemini/bot.js'), /Dyson Daniels|CANONICAL/, 'an old pick is never shown as pending');
  const used = new Set([...(html + src + read('site/gemini/bot-panels.css')).matchAll(/\/art\/bot\/([\w-]+\.(?:webp|png))/g)].map(m => m[1]));
  for (const f of used) assert.ok(existsSync(new URL(`../site/art/bot/${f}`, import.meta.url)), f);
  for (const keep of ['member-alert-list', 'follow-bet-panel', 'tiffany-level-cards', 'rocket-active-climbers', 'bot-rocket-lb', 'member-drawer', 'member-alerts']) assert.match(html, new RegExp(`id="${keep}"`), `${keep} still works below the panels`);
});

const exe = process.env.CHROME_BIN || undefined;
test('panels work for guests and members, by keyboard, on phone and desktop', { skip: chromium && (process.env.CI || exe) ? false : 'browser not available' }, async () => {
  let member = false; const calls = [];
  const api = createServer((q, r) => {
    calls.push(`${q.method} ${q.url}`); r.setHeader('content-type', 'application/json');
    if (q.url === '/api/ladder/official') return r.end(JSON.stringify(member ? official : { locked: true, level: 4, resultedBets: [], pendingPicks: [] }));
    if (!member) { r.statusCode = 401; return r.end('{}'); }
    if (!/^\/api\/(session|ladder\/personal|props\/picks)/.test(q.url)) return r.end('{}');
    r.end(JSON.stringify(q.url === '/api/session' ? { name: 'Test Member' } : q.url.startsWith('/api/ladder/personal') ? ladder : pro));
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  const html = read('site/bot.html'), section = html.slice(html.indexOf('<section class="bp"'), html.indexOf('<article class="glass-card rounded-2xl p-4" data-box="ai-tiffany"'));
  const types = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' };
  const web = createServer(async (q, r) => {
    if (q.url.startsWith('/api/')) { const x = await fetch(`http://127.0.0.1:${api.address().port}${q.url}`, { method: q.method }); r.writeHead(x.status, { 'content-type': 'application/json' }); return r.end(await x.text()); }
    if (q.url === '/panels') { r.setHeader('content-type', 'text/html'); return r.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/gemini/ck-emerald.css"><link rel="stylesheet" href="/gemini/bot-panels.css"><body style="margin:12px">${section}<script type="module" src="/gemini/bot-panels.js"></script>`); }
    try { r.setHeader('content-type', types[q.url.split('.').pop()] || 'application/octet-stream'); r.end(readFileSync(new URL(`../site${q.url}`, import.meta.url))); } catch { r.statusCode = 404; r.end(); }
  });
  await new Promise(r => web.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${web.address().port}`, browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  try {
    assert.doesNotMatch(section, /All dates|All slates|These filters|f-slate/);
    for (const width of [320, 390, 768, 1024, 1440]) for (member of [false, true]) {
      calls.length = 0;
      const page = await browser.newPage({ viewport: { width, height: 900 } }), errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto(`${base}/panels`); await page.waitForSelector('#bot-panels[data-ready]');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: overflow`);
      const tiffany = await page.locator('#panel-tiffany').innerText();
      if (member) assert.match(tiffany, /50\.0%/); else { assert.match(tiffany, /for signed-in members/); assert.doesNotMatch(tiffany, /%|Hits/, 'a locked answer is never shown as zero results'); }
      if (width < 960) {
        assert.equal(await page.locator('#panel-member').isVisible(), false);
        await page.locator('#tab-tiffany').focus(); await page.keyboard.press('ArrowRight');
        assert.equal(await page.locator('#tab-member').getAttribute('aria-selected'), 'true');
        assert.equal(await page.locator('#panel-tiffany').isVisible(), false);
      } else {
        const [a, b] = await Promise.all(['#panel-tiffany', '#panel-member'].map(s => page.locator(s).boundingBox()));
        assert.ok(Math.abs(a.width - b.width) < 1 && a.y === b.y, `${width}: equal panels`);
      }
      const mine = page.locator('#panel-member'), text = await mine.innerText();
      if (member) {
        assert.match(text, /50\.0%/); assert.match(text, /not counted/); assert.equal(await mine.locator('img[src="x"]').count(), 0);
      } else {
        assert.match(text, /Sign in to see your own picks/); assert.doesNotMatch(text, /Test (Three|Four)/);
        assert.equal(calls.some(c => /personal|picks/.test(c)), false, 'guests trigger no member requests');
      }
      const before = calls.length; await page.locator('[name=follow][value=both]').check({ force: true }); await page.waitForTimeout(150);
      assert.equal(calls.length, before, 'follow choice sends nothing');
      assert.ok(calls.every(c => c.startsWith('GET ')));
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); web.close(); api.close(); }
});
