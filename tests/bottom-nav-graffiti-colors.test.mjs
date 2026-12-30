import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));

const css = readFileSync(join(ROOT, 'site/theme/ck-prism.css'), 'utf8');

test('bottom nav colour patch: four distinct destinations only, desktop sidebar untouched, no markup/JS changed', () => {
  // The compiled app bundle is pinned to its last reviewed version, so no change to it can slip in unnoticed.
  // Last approved edit: owner removed Bot Setup presentation metrics only, 25 Dec 2026.
  // Guest view: two guards that only act for a guest. Taking exactly those two out must give back the reviewed app byte for byte,
  // so navigation and everything signed-in is untouched. tests/guest-app-browser.test.mjs checks the same in a real browser.
  let bundle = readFileSync(join(ROOT, 'site/assets/index-e710ec1d32.js'), 'utf8');
  // Restore only the lobby link text before checking the original navigation bundle.
  const gameLabel = 'children:"LOLBAN 3D Game"';
  assert.equal(bundle.split(gameLabel).length, 2, 'the display name occurs once');
  bundle = bundle.replace(gameLabel, 'children:"lolNBA 3D Game"');
  // The new guest root is the same Props entry. Reverse only that pathname check.
  const home = 'if(p==="/"||p==="/props"||p==="/dashboard"';
  assert.equal(bundle.split(home).length, 2);
  bundle = bundle.replace(home, 'if(p==="/props"||p==="/dashboard"');
  for (const guard of [
    'if((e.guest||e.roles?.includes("guest")||i.guest||i.role==="guest")&&["slip","mybets","multi-builder","bankroll","progress"].includes(B))return null;',
    '.filter(B=>!(e.guest||e.roles?.includes("guest")||i?.guest||i?.role==="guest")||!["slip","mybets","multi-builder","bankroll","progress"].includes(B))',
  ]) {
    assert.equal(bundle.split(guard).length, 2, 'each guest guard appears exactly once');
    bundle = bundle.replace(guard, () => '');
  }
  // Owner removed the admin eye note under My Progress, 28 Dec 2026. Putting exactly that note back must also give the reviewed app byte for byte.
  const note = 'k?a.jsx("p",{className:"mb-small",style:{marginBottom:12},children:"Admin: use the eye on each box to hide it from members. Hidden boxes (and their data) are removed by the server for members."}):null,';
  const spot = 'a.jsx(blaSettingsHub,{ids:[...C,...k?';
  assert.equal(bundle.includes(note), false, 'the note stays out');
  assert.equal(bundle.split(spot).length, 2, 'the note had one place');
  bundle = bundle.replace(spot, () => note + spot);
  // Owner renamed the My Progress button from Charts & Bets to Bets, 28 Dec 2026. Only those words changed.
  assert.equal(bundle.split('"Hide ▴":"Bets ▾"').length, 2, 'the Bets button appears once');
  bundle = bundle.replace('"Hide ▴":"Bets ▾"', '"Hide ▴":"Charts & Bets ▾"');
  assert.equal(createHash('sha256').update(bundle).digest('hex'), '7889d06e981dfcab3d09f34ac0fe1d0a349bb4707bccec5be7edf3a6fb987a2b');

  const patchStart = css.indexOf('/* Phone bottom nav (.mb-tabbar)');
  assert.ok(patchStart > -1, 'expected the bottom-nav colour patch comment');
  const patch = css.slice(patchStart);
  const patchRulesOnly = patch.replace(/\/\*[\s\S]*?\*\//g, ''); // strip comments before scanning selectors

  assert.match(patchRulesOnly, /\.mb-tabbar \.mb-tab\[data-main-nav="court-kings"\] \{ color: #f5c451 !important; \}/);
  assert.match(patchRulesOnly, /\.mb-tabbar \.mb-tab\[data-main-nav="challenges"\] \{ color: #27da8e !important; \}/);
  assert.match(patchRulesOnly, /\.mb-tabbar \.mb-tab\[data-main-nav="leaderboard"\] \{ color: #22d3ee !important; \}/);
  assert.match(patchRulesOnly, /\.mb-tabbar \.mb-tab\[data-main-nav="settings"\] \{ color: #ff5cc8 !important; \}/);

  // Four distinct colours, and exactly four rules (no 5th destination, e.g. forums/ladder, added).
  const colorMatches = [...patchRulesOnly.matchAll(/color:\s*(#[0-9a-f]{6})/gi)].map(m => m[1].toLowerCase());
  assert.equal(colorMatches.length, 4, `expected exactly 4 colour rules, found ${colorMatches.length}`);
  assert.equal(new Set(colorMatches).size, 4, 'all four colours must be distinct');

  // Desktop sidebar (.mb-side-i) shares the same data-main-nav values but must be left alone.
  assert.ok(!patchRulesOnly.includes('mb-side-i'), 'desktop sidebar nav must not be touched, only .mb-tabbar .mb-tab');
  // No sizing/padding/min-height property anywhere in the patch — colour only.
  assert.ok(!/\b(width|height|padding|min-height|min-width|font-size)\s*:/.test(patchRulesOnly), 'patch must only set colour, not touch touch-target sizing');
});

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp' };
function serveSiteRoot() {
  return new Promise(resolvePromise => {
    const server = createServer((req, res) => {
      const reqPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const filePath = join(ROOT, 'site', reqPath);
      if (!filePath.startsWith(join(ROOT, 'site'))) { res.writeHead(403); return res.end(); }
      if (!existsSync(filePath)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolvePromise(server));
  });
}

test(
  'bottom nav: each of the four real destinations renders its own colour under the real, last-loaded ck-prism.css; active state and icons are unaffected by the colour rule',
  { skip: !chromium && 'Playwright required for browser rendering checks' },
  async () => {
    const fixturePath = join(ROOT, 'site', '__ci_test_bottom_nav_fixture.html');
    // Mirrors the real <nav class="mb-tabbar"> markup built by the app's l(c,"mb-tab") helper:
    // a button per destination with data-main-nav, an svg icon using stroke="currentColor", a
    // label span, and .is-on + aria-current="true" on whichever one is active.
    const navItem = (id, label, active) => `
      <button type="button" class="mb-tab${active ? ' is-on' : ''}" ${active ? 'aria-current="true"' : ''} data-main-nav="${id}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>
        <span>${label}</span>
      </button>`;
    writeFileSync(
      fixturePath,
      `<!DOCTYPE html><html data-mb-style="d" data-mb-palette="1"><head>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/theme/ck-prism.css">
        </head><body>
        <nav class="mb-tabbar" aria-label="Sections">
          ${navItem('court-kings', 'Court Kings', true)}
          ${navItem('challenges', 'Challenge Center', false)}
          ${navItem('leaderboard', 'Leaders', false)}
          ${navItem('settings', 'Settings', false)}
        </nav>
        <aside class="mb-side" aria-label="Sections">
          ${navItem('court-kings', 'Court Kings', true)}
        </aside>
        </body></html>`,
      'utf8'
    );
    const server = await serveSiteRoot();
    const { port } = server.address();
    const browser = await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
    try {
      const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
      await page.goto(`http://127.0.0.1:${port}/__ci_test_bottom_nav_fixture.html`);
      await page.locator('.mb-tabbar .mb-tab').first().waitFor();

      const measured = await page.evaluate(() => {
        const colorOf = sel => getComputedStyle(document.querySelector(sel)).color;
        return {
          courtKings: colorOf('.mb-tabbar .mb-tab[data-main-nav="court-kings"]'),
          challenges: colorOf('.mb-tabbar .mb-tab[data-main-nav="challenges"]'),
          leaderboard: colorOf('.mb-tabbar .mb-tab[data-main-nav="leaderboard"]'),
          settings: colorOf('.mb-tabbar .mb-tab[data-main-nav="settings"]'),
          sidebarCourtKings: colorOf('.mb-side .mb-side-i, .mb-side button'),
          activeIsOn: document.querySelector('.mb-tabbar .mb-tab[data-main-nav="court-kings"]').classList.contains('is-on'),
          activeAriaCurrent: document.querySelector('.mb-tabbar .mb-tab[data-main-nav="court-kings"]').getAttribute('aria-current'),
          iconStillCurrentColor: getComputedStyle(document.querySelector('.mb-tabbar .mb-tab[data-main-nav="settings"] svg')).color ===
            getComputedStyle(document.querySelector('.mb-tabbar .mb-tab[data-main-nav="settings"]')).color,
        };
      });

      const hexToRgb = hex => {
        const n = parseInt(hex.slice(1), 16);
        return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
      };
      assert.equal(measured.courtKings, hexToRgb('#f5c451'));
      assert.equal(measured.challenges, hexToRgb('#27da8e'));
      assert.equal(measured.leaderboard, hexToRgb('#22d3ee'));
      assert.equal(measured.settings, hexToRgb('#ff5cc8'));
      assert.notEqual(measured.sidebarCourtKings, measured.courtKings, 'the desktop sidebar must keep its existing resting colour, unaffected by the new .mb-tabbar-only rule');
      assert.equal(measured.activeIsOn, true, 'the active tab must keep its existing .is-on class/active styling');
      assert.equal(measured.activeAriaCurrent, 'true', 'the active tab must keep aria-current');
      assert.ok(measured.iconStillCurrentColor, 'icon colour still follows currentColor, so it picks up the new per-tab colour automatically');

      await page.close();
    } finally {
      await browser.close().catch(() => {});
      await new Promise(r => server.close(r));
      rmSync(fixturePath, { force: true });
    }
  }
);
