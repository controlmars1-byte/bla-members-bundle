import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('3D spinning basketball module uses Three.js r170 PBR textures with Canvas 2D fallback', () => {
  const src = read('site/gemini/ck-nav-ball3d.js');
  assert.match(src, /three@0\.170\.0\/build\/three\.module\.js/);
  assert.match(src, /buildPbrTextures/);
  assert.match(src, /bumpMap/);
  assert.match(src, /roughnessMap/);
  assert.match(src, /createCanvas2dWidget/);
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /decorateBetSlipTitle/);
});

test('menu bar and mobile drawer fit logo cleanly, fix red-black PROPS glow, and wire 3D basketball slots', () => {
  const navJs = read('site/gemini/ck-nav.js');
  const themeCss = read('site/gemini/ck-ui-theme.css');
  assert.match(navJs, /data-ck-ball3d="rail"/);
  assert.match(navJs, /setAttribute\("data-ck-ball3d", "bar"\)/);
  assert.match(navJs, /ck-nav-drawer-item/);
  assert.match(navJs, /\/gemini\/ck-nav-ball3d\.js/);
  assert.match(themeCss, /ck-nav-drawer-item\.is-on/);
  assert.match(themeCss, /\[data-gfx="nav-props"\][^}]*sepia/);
  assert.match(themeCss, /img\[data-ck-ui-logo\][^}]*transform:none!important/);
  assert.doesNotMatch(themeCss, /\{scale:1\.5\}/);
});

test('member profile card renders 3D holographic frame and Three.js spinning basketball gauges', () => {
  const js = read('site/gemini/member-card.js');
  const css = read('site/gemini/member-card.css');
  assert.match(js, /data-ck-ball3d="card-/);
  assert.match(js, /data-ball-style="classic"/);
  assert.match(js, /ck-nav-ball3d\.js/);
  assert.match(js, /ckmc-holo/);
  assert.match(css, /transform-style:\s*preserve-3d/);
  assert.match(css, /\.ckmc-ball-3d/);
});

test('popup Bet Slip and My Progress tracker ship 3D vault, bankroll tower, and betting form waterfall', () => {
  const boardCss = read('site/court-kings/board.css');
  assert.match(boardCss, /@keyframes cksSlipPop3d/);
  assert.match(boardCss, /\.cks-slip-title \.ck-slip-ball3d/);
  assert.match(boardCss, /\.ckmb-chart\.ckmb-chart-3d/);
  assert.match(boardCss, /\.ckmb-chip\.is-win/);
  assert.match(boardCss, /\.ckmb-wf-bar/);

  const box = {};
  vm.runInNewContext(read('site/gemini/my-bets.js'), Object.assign(box, { globalThis: box }));
  const html = box.CKMyBets.chartsHtml(
    {
      progress: {
        points: [
          { balance: 500, at: '2026-12-25T01:00:00Z' },
          { balance: 504.1, at: '2026-12-26T02:00:00Z' },
          { balance: 304.1, at: '2026-12-26T12:00:00Z' },
        ],
      },
    },
    {
      done: [
        { pnl: 4.1, status: 'HIT', unit: 'Coins', at: '2026-12-26T12:00:00Z' },
        { pnl: -5, status: 'MISS', unit: 'Coins', at: '2026-12-25T20:00:00Z' },
      ],
    }
  );
  assert.match(html, /ckmb-vault/);
  assert.match(html, /ckmb-track/);
  assert.match(html, /ckmb-col-bar/);
  assert.match(html, /ckmb-chip is-win"[^>]*>W</);
  assert.match(html, /ckmb-chip is-loss"[^>]*>L</);
  assert.match(html, /ckmb-wf-bar/);
  assert.match(html, /\$304\.10/);
  assert.match(html, /\+\$4\.10/);
});
