// Pages open faster (owner, 29 Dec 2026). What must hold: the same content, never an old file, never a small copy of a picture that has changed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createSiteSpeed } from '../site/site-speed.mjs';
import { site } from './helpers-lolnba-site.mjs';

const ROOT = new URL('..', import.meta.url).pathname, SITE = join(ROOT, 'site'), hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);
const GTM = '<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-TBKPG534"></script>';

function little(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'speed-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (address, body) => { mkdirSync(dirname(join(root, address)), { recursive: true }); writeFileSync(join(root, address), body); };
  for (const [address, body] of Object.entries(files)) put(address, body); return { root, put, text: async (speed, address) => (await speed.out(address)).bytes.toString() };
}

test('a page gets fingerprints, one import map, ready-made styles and the Google tag last', async (t) => {
  const css = '.x{background:url("/art/x.webp") 0 0;color:red}', { root, put, text } = little(t, {
    'fonts/site-fonts.css': "/* note */\n@font-face{font-family:'Inter';src:url(/assets/inter-latin-wght-normal-Dx4kXJAl.woff2)}\n", 'assets/inter-latin-wght-normal-Dx4kXJAl.woff2': 'font', 'theme/tailwind.css': '.p-4{padding:1rem}',
    'art/x.webp': 'picture', 'one.css': css, 'plain.js': 'x()', 'm/a.mjs': "import { b } from './b.mjs?v=2';\nimport('./c.mjs');", 'm/b.mjs': 'export const b = 1;', 'm/c.mjs': 'export {};', 'pic.png': 'png',
    'page.html': `<!doctype html><html><head>\n${GTM}\n<meta charset="UTF-8" />\n<link rel="manifest" href="/pic.png"><script src="https://cdn.tailwindcss.com"></script>\n<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">\n<link rel="stylesheet" href="/one.css?v=3">\n<script src="/plain.js" defer></script><script type="module" src="/m/a.mjs"></script></head><body><img src="/pic.png"><a href="/plain.js">x</a></body></html>` });
  const speed = createSiteSpeed({ root, recheckMs: 0 }), html = await text(speed, '/page.html');
  const sheet = await text(speed, '/one.css'); assert.equal(sheet, css.replace('/art/x.webp', `/art/x.webp?h=${hash('picture')}`), 'a stylesheet names its pictures by fingerprint');
  assert.ok(html.includes(`href="/one.css?v=3&h=${hash(sheet)}"`)); assert.ok(html.includes(`<script src="/plain.js?h=${hash('x()')}" defer fetchpriority="high">`), 'before the pictures'); assert.ok(html.includes('<img src="/pic.png"><a href="/plain.js">'), 'pictures and links in the page stay as they are'); assert.ok(html.includes('<link rel="manifest" href="/pic.png">'));
  const map = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports, a = `/m/a.mjs?h=${hash(readFileSync(join(root, 'm/a.mjs')))}`;
  assert.deepEqual(map, { '/m/a.mjs': a, '/m/b.mjs?v=2': `/m/b.mjs?h=${hash('export const b = 1;')}`, '/m/c.mjs': `/m/c.mjs?h=${hash('export {};')}` });
  assert.deepEqual([...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]), [a, map['/m/b.mjs?v=2']], 'only what the page needs at once is loaded at once'); assert.ok(html.includes(`<script type="module" src="${a}" fetchpriority="high">`));
  assert.ok(html.indexOf('importmap') < html.indexOf('type="module"')); assert.doesNotMatch(html, /cdn\.tailwindcss|fonts\.googleapis/); assert.match(html, /<link rel="stylesheet" href="\/theme\/tailwind\.css\?h=[0-9a-f]{12}">\n<\/head>/, 'last in the head, where the builder put its styles');
  assert.equal(html.match(/GTM-TBKPG534/g).length, 1); assert.ok(html.indexOf('GTM-TBKPG534') < html.indexOf('</head>')); assert.ok(!html.includes(GTM));
  put('m/b.mjs', 'export const b = 2;'); assert.ok((await text(speed, '/page.html')).includes(`/m/b.mjs?h=${hash('export const b = 2;')}`), 'an updated file has a new address');
  put('plain.html', '<html><head><script src="/plain.js"></script></head></html>'); assert.equal(await text(speed, '/plain.html'), '<html><head><script src="/plain.js"></script></head></html>', 'a page it does not understand goes out unchanged');
});

test('a script has one address, however the others write it, so it is loaded once and run once', async (t) => {
  const { root, text } = little(t, { 'a.mjs': "import './c.mjs?v=2'; import './b.mjs';", 'b.mjs': "import './c.mjs';", 'c.mjs': 'export {};', 'page.html': '<!doctype html><html><head><meta charset="UTF-8" /><script type="module" src="/a.mjs?v=kept-1"></script></head></html>' });
  const html = await text(createSiteSpeed({ root, recheckMs: 0 }), '/page.html'), map = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports;
  assert.equal(map['/c.mjs?v=2'], `/c.mjs?h=${hash('export {};')}`); assert.equal(map['/c.mjs'], map['/c.mjs?v=2']);
  const tag = html.match(/<script type="module" src="([^"]+)"/)[1]; assert.match(tag, /^\/a\.mjs\?v=kept-1&h=[0-9a-f]{12}$/, 'the address in a tag stays as written'); assert.equal(map['/a.mjs?v=kept-1'], tag); assert.ok(html.includes(`rel="modulepreload" href="${tag}"`));
});

test('a small copy of a picture goes out only while its original is unchanged', async (t) => {
  const { root, put } = little(t, { 'art/big.webp': 'the big one', 'art/other.webp': 'other', '_fast/abc.webp': 'small' }); put('_fast/manifest.json', JSON.stringify({ '/art/big.webp': [hash('the big one'), 'abc.webp'], '/art/other.webp': [hash('other'), null] }));
  const speed = createSiteSpeed({ root, recheckMs: 0 }), sent = async (address) => readFileSync((await speed.out(address)).file, 'utf8');
  assert.equal(await sent('/art/big.webp'), 'small'); assert.equal(await sent('/art/other.webp'), 'other'); put('art/big.webp', 'a new picture'); assert.equal(await sent('/art/big.webp'), 'a new picture');
  assert.equal(await speed.out('/../server.mjs'), null); assert.equal(await speed.out('/nothing.js'), null);
});

test('every small copy on the list is there, and nothing else', () => {
  const list = JSON.parse(readFileSync(join(SITE, '_fast/manifest.json'), 'utf8')), used = Object.values(list).map(([, small]) => small).filter(Boolean);
  assert.deepEqual(readdirSync(join(SITE, '_fast')).filter((f) => f !== 'manifest.json').sort(), [...new Set(used)].sort());
});

test('the ready-made Tailwind styles hold every class the pages use', { timeout: 60000 }, async (t) => {
  const tool = join(ROOT, 'node_modules/.bin/tailwindcss'); if (!existsSync(tool)) return t.skip('tailwindcss is not installed here');
  const out = join(mkdtempSync(join(tmpdir(), 'tailwind-')), 'out.css'); t.after(() => rmSync(dirname(out), { recursive: true, force: true }));
  await new Promise((ok, no) => execFile(tool, ['-c', 'scripts/tailwind.config.cjs', '-i', 'scripts/tailwind.in.css', '-o', out], { cwd: ROOT }, (e) => e ? no(e) : ok()));
  const rules = (css) => new Set(css.match(/^\s*[.@*:a-z\[][^{};]*\{/gm).map((s) => s.trim())), have = rules(readFileSync(join(SITE, 'theme/tailwind.css'), 'utf8'));
  assert.deepEqual([...rules(readFileSync(out, 'utf8'))].filter((rule) => !have.has(rule)), [], 'a page uses a new Tailwind class. Run: npx --yes tailwindcss@3.4.17 -c scripts/tailwind.config.cjs -i scripts/tailwind.in.css -o site/theme/tailwind.css');
});

test('the Challenge Center builds its old 3D steps only when the street court is missing', () => {
  const html = readFileSync(join(SITE, 'challenge-center.html'), 'utf8'), code = html.match(/const asleep = [^\n]+/)[0], asleep = vm.runInNewContext(code.replace('const asleep = ', 'let asleep; asleep = ') + ' asleep');
  assert.match(html, /const THREE = window\.CKStreetArena \? asleep : await import\('three'\);/); assert.doesNotMatch(html, /import \* as THREE/);
  const scene = new asleep.Scene(); scene.add(new asleep.Mesh(asleep.x, 1)); scene.fog = 1; assert.equal(+scene.position.x, 0); assert.equal(scene.then, undefined, 'never taken for a promise');
});

test('no style on the Props page looks at the whole page with :has()', () => {
  const page = readFileSync(join(SITE, 'index.html'), 'utf8'), found = [];
  for (const [, address] of page.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="(\/[^"?]+)/g)) for (const [, selectors] of readFileSync(join(SITE, address), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) if (/(?:^|[\s,(])(?:html|body|:root)(?:[.#[:][^\s,{>+~]*)?:(?:not\(:)?has\(/.test(selectors.trim())) found.push(address + ' ' + selectors.trim().slice(0, 90));
  assert.deepEqual(found, [], 'with such a rule a phone works out every style on the page again after each tap (up to half a second). Mark the page from a script instead, as header-mode.js does.');
});

test('the live server: named files are kept for good, anything else is asked for again, and all of it arrives whole', { timeout: 60000 }, async (t) => {
  const s = await site(t, [], {}), get = (path, enc = 'identity') => new Promise((ok, no) => http.get(s.origin + path, { headers: { 'accept-encoding': enc } }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts) })); }).on('error', no));
  for (const page of ['/', '/sign-in', '/challenge-center', '/leaderboard', '/props']) {
    const html = (await get(page)).body.toString(), own = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="(\/[^"]+\.(?:js|mjs|css|woff2)\?[^"]*h=[0-9a-f]{12})"/g)].map((m) => m[1]); assert.ok(own.length > 1, page); assert.doesNotMatch(html, /cdn\.tailwindcss|fonts\.googleapis/, page);
    // A script the page starts itself must not be imported by another one too: phones without import maps would run it twice.
    const entries = [...html.matchAll(/<script\b[^>]*type="module"[^>]*src="([^"]+)"/g)].map((m) => m[1].replace(/[?&]h=[0-9a-f]{12}/, '')), asked = new Set();
    for (const address of new Set(own)) { const file = await get(address); assert.equal(file.status, 200, address); assert.equal(file.headers['cache-control'], 'public, max-age=31536000, immutable', address); assert.equal(hash(file.body), /h=([0-9a-f]{12})/.exec(address)[1], address);
      if (/\.m?js\?/.test(address)) for (const [, to] of file.body.toString().matchAll(/(?:from|import)\s*\(?\s*["'`]((?:\.{1,2}\/|\/)[^"'`\s$]+\.m?js(?:\?[^"'`\s]*)?)["'`]/g)) asked.add(new URL(to, 'http://x' + address).href.slice(8)); }
    assert.deepEqual(entries.filter((one) => asked.has(one)), [], page);
    const scripts = new Map(); for (const [, address] of html.matchAll(/["'(](\/[^"'()\s]+\.m?js\?[^"'()\s]*h=[0-9a-f]{12})/g)) { const file = address.split('?')[0]; scripts.set(file, (scripts.get(file) ?? new Set()).add(address)); }
    assert.deepEqual([...scripts.values()].filter((list) => list.size > 1).map((list) => [...list]), [], `${page}: one script under two addresses`);
  }
  const wrong = await get('/public-shell.js?h=000000000000'); assert.equal(wrong.status, 200); assert.equal(wrong.headers['cache-control'], 'private, no-store', 'a file under a fingerprint that is not its own is never kept');
  assert.match((await get('/public-shell.js')).headers['cache-control'], /max-age=0/); assert.equal((await get('/site-speed.mjs')).status, 404);
  for (const path of ['/public-shell.js', '/challenge-center', '/api/membership']) { const plain = await get(path), br = await get(path, 'gzip, br'), gz = await get(path, 'gzip'); assert.equal(br.headers['content-encoding'], 'br', path); assert.equal(gz.headers['content-encoding'], 'gzip', path); assert.ok(brotliDecompressSync(br.body).equals(plain.body), path); assert.ok(gunzipSync(gz.body).equals(plain.body), path); assert.match(br.headers.vary, /Accept-Encoding/i); }
});

test('the Props page asks for its prices at once, and each answer is used once', async () => {
  const code = readFileSync(join(SITE, 'gemini/props-early.js'), 'utf8');
  const open = (pathname, hash = '', search = '') => { const calls = []; let n = 0; const fetch = (url, o) => { calls.push([String(url), o?.method ?? 'GET']); const id = ++n; return Promise.resolve({ id, clone: () => ({ id }) }); }; const window = { fetch }; const marks = {}; vm.runInNewContext(code, { window, location: { pathname, hash, search }, setTimeout: () => 0, setInterval: () => 0, addEventListener() {}, innerWidth: 390, document: { addEventListener() {}, documentElement: { setAttribute: (name) => { marks[name] = true; } } }, PerformanceObserver: class { observe() { throw Error('none'); } } }); return { window, calls, marks }; };
  const { window, calls } = open('/props'); assert.deepEqual(calls.map(([u]) => u), ['/api/session', '/api/court-kings/slate', '/api/court-kings/player-stats']);
  assert.equal((await window.fetch('/api/court-kings/slate', { credentials: 'same-origin' })).id, 2); assert.equal((await window.fetch('/api/court-kings/slate')).id, 4, 'the next time it is asked for again');
  assert.equal((await window.fetch('/api/session')).id, 1); assert.equal((await window.fetch('/api/session')).id, 1); assert.equal((await window.fetch('/api/session', { method: 'POST' })).id, 5); assert.equal((await window.fetch('https://site.api.espn.com/x')).id, 6);
  assert.deepEqual(open('/props').marks, { 'data-ck-cards-wait': true }); assert.deepEqual(open('/dashboard', '#/live?tv=1').marks, {}, 'TV Mode draws everything at once, as before');
  assert.equal(open('/').calls.length, 3, 'the homepage shows the same page'); assert.deepEqual(open('/').marks, { 'data-ck-cards-wait': true });
  for (const page of ['/challenge-center', '/leaderboard']) { const other = open(page); assert.deepEqual(other.calls.map(([u]) => u), ['/api/session'], page); assert.deepEqual(other.marks, {}); assert.equal((await other.window.fetch('/api/session')).id, 1); assert.equal((await other.window.fetch('https://site.api.espn.com/x')).id, 2); }
  const saved = open('/dashboard').window; await saved.fetch('/api/account/state', { method: 'PUT' }); assert.equal((await saved.fetch('/api/session')).id, 1); await saved.fetch('/api/profile', { method: 'POST' }); assert.equal((await saved.fetch('/api/session')).id, 6, 'after a new name was saved, the session is asked for again');
  assert.equal(open('/m').calls.length, 3); assert.equal(open('/dashboard', '#/?member=court-kings').calls.length, 3); assert.equal(open('/dashboard', '#/?member=results').calls.length, 1); assert.equal(open('/dashboard', '#/live?tv=1').calls.length, 0); assert.equal(open('/hub').calls.length, 0);
});
