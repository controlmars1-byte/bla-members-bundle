import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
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
  assert.match(src, /decorateProfileChips/);
  assert.match(src, /decorateBetSlipTitle/);
});

test('header profile chip replaces avatar picture with spinning 3D basketball and entire menu is interactive 3D neon emerald across all themes', () => {
  const navJs = read('site/gemini/ck-nav.js');
  const profileJs = read('site/gemini/profile.js');
  const themeCss = read('site/gemini/ck-ui-theme.css');
  assert.match(navJs, /mountBrandSpin3d\(railBrand, true\)/); // the menu shows the spinning crest since #722
  assert.doesNotMatch(navJs, /setAttribute\("data-ck-ball3d", "bar"\)/);
  assert.match(navJs, /ck-nav-drawer-item/);
  assert.match(navJs, /bindMenu3dPhysics/);
  assert.match(navJs, /ck-nav-ripple/);
  assert.match(navJs, /\/gemini\/ck-nav-ball3d\.js/);
  assert.match(profileJs, /data-ck-ball3d="profile"/);
  assert.match(profileJs, /is-ball3d/);
  assert.doesNotMatch(profileJs, /paintAvatar\(chip\.querySelector\("\[data-profile-dp\]"\)/);
  assert.match(themeCss, /\.ck-profile-chip \.ck-profile-ball3d/);
  assert.match(themeCss, /--ck-menu-neon:#22ff7a/);
  assert.match(themeCss, /@keyframes ckMenuSwingIn3d/);
  assert.match(themeCss, /@keyframes ckMenuGlowPulse/);
  assert.match(themeCss, /@keyframes ckMenuRipple3d/);
  assert.match(themeCss, /ck-nav-drawer-item\.is-on/);
  assert.doesNotMatch(themeCss, /\[data-ck-ui-theme="red-black"\][^\n]*\[data-gfx\^="nav-"\]/);
  assert.match(themeCss, /img\[data-ck-ui-logo\][^}]*transform:none!important/);
  assert.doesNotMatch(themeCss, /\{scale:1\.5\}/);
});

test('Straight Shot HUD buttons and Wind Compass are sculpted 3D and interactive', () => {
  const arenaCss = read('site/gemini/street-arena.css');
  const hoopJs = read('site/gemini/street-hoop.js');
  assert.match(arenaCss, /\.canvas-shell \.sa-wind\{[\s\S]*pointer-events:auto/);
  assert.match(arenaCss, /\.sa-arena \.sa-dial::before/);
  assert.match(arenaCss, /\.sa-arena \.sa-dial::after/);
  assert.match(arenaCss, /\.sa-gust\.is-on/);
  assert.match(hoopJs, /function pingCompass/);
  assert.match(hoopJs, /Interactive wind compass/);
  assert.match(hoopJs, /hear\("wind"\)/);
});

test('3D metallic notification bell plays bright coin-collect chime for AI and copied/followed member bets', () => {
  const bellJs = read('site/gemini/ck-tiffany-alerts.js');
  const bellCss = read('site/gemini/ck-tiffany-alerts.css');
  assert.match(bellJs, /function playCoinChime/);
  assert.match(bellJs, /987\.77/);
  assert.match(bellJs, /1318\.51/);
  assert.match(bellJs, /chimeForNewAlerts/);
  assert.match(bellJs, /isFollowBetItem/);
  assert.match(bellJs, /Following &amp; Copy Bets/);
  assert.match(bellJs, /ck-bell3d-svg/);
  assert.match(bellCss, /@keyframes ckBellSwing3d/);
  assert.match(bellCss, /\.ck-tiffany-alert-bell\.is-ringing/);
});

test('member profile card renders 3D holographic frame, spinning basketball gauges, and count-only copiers badge', () => {
  const js = read('site/gemini/member-card.js');
  const css = read('site/gemini/member-card.css');
  const server = read('server.mjs');
  assert.match(js, /data-ck-ball3d="card-/);
  assert.match(js, /data-ball-style="classic"/);
  assert.match(js, /ck-nav-ball3d\.js/);
  assert.match(js, /ckmc-holo/);
  assert.match(js, /data-testid="member-card-copiers"/);
  assert.match(js, /copying bets/);
  assert.match(css, /transform-style:\s*preserve-3d/);
  assert.match(css, /\.ckmc-ball-3d/);
  assert.match(css, /\.ckmc-copiers/);
  assert.match(server, /async function ckCopierCount/);
  assert.match(server, /copiers,\s*stats\b/);
});

test('member profile card API returns live count-only copiers without exposing follower identities', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const temp = await mkdtemp(join(tmpdir(), 'ck-copiers-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const tomorrow = new Date();
  tomorrow.setUTCHours(0, 0, 0, 0);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const eventTip = tomorrow.toISOString();
  const clock = new Date(+tomorrow - 3600000);
  const mock = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ scoreboard: { games: [{ gameId: '0022609999', gameTimeUTC: eventTip, gameStatus: 1, homeTeam: { teamTricode: 'LAL' }, awayTeam: { teamTricode: 'BOS' } }] } }));
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  t.after(() => { mock.closeAllConnections(); mock.close(); });
  const feed = 'http://127.0.0.1:' + mock.address().port;
  const reserve = createServer();
  reserve.listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = reserve.address().port;
  await new Promise((r) => reserve.close(r));
  const origin = 'http://localhost:' + port;
  const seed = { career: { startDate: '2026-01-01', startBankroll: 100, bets: [] }, kv: {} };
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      HOME: temp,
      NODE_ENV: 'test',
      BLA_DATA_DIR: temp,
      DATA_SEED: gzipSync(JSON.stringify(seed)).toString('base64'),
      WHOP_TEST_PAID_EMAILS: '*@example.com',
      SESSION_SECRET: randomBytes(40).toString('hex'),
      BLA_TEST_NOW: clock.toISOString(),
      BLA_BLT_NO_CACHE: '1',
      BLA_NBA_SCOREBOARD_URL: feed + '/schedule',
      BLA_LADDER_NO_TIMER: '1',
      PORT: String(port),
      SITE_ORIGIN: origin,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
  });
  let log = '';
  child.stderr.on('data', (b) => { log += b; });
  child.stdout.on('data', (b) => { log += b; });
  for (let i = 0; i < 120 && !log.includes('members server up'); i++) await new Promise((r) => setTimeout(r, 50));
  assert.match(log, /members server up/);

  const api = (path, cookie, body) => fetch(origin + '/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { origin, cookie: cookie || '', 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const sign = async (name) => {
    const r = await api('auth/signup', '', { email: name.toLowerCase() + '@example.com', displayName: name, password: 'synthetic-test-only' });
    assert.equal(r.status, 201);
    return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  };
  const alpha = await sign('AlphaLeader');
  const beta = await sign('BetaCopier');

  const alphaCard0 = await (await api('account/member-card', alpha)).json();
  assert.equal(alphaCard0.copiers, 0);

  const copied = await api('ladder/follow', beta, { action: 'copy-member', target: alphaCard0.id });
  assert.equal(copied.status, 200);

  const alphaCard1 = await (await api('account/member-card?id=' + encodeURIComponent(alphaCard0.id), beta)).json();
  assert.equal(alphaCard1.copiers, 1);
  assert.equal(alphaCard1.spin, undefined, 'another member card never exposes private spin state');
  assert.doesNotMatch(JSON.stringify(alphaCard1), /BetaCopier|betacopier@example\.com/i);
  assert.equal(alphaCard1.followers, undefined);
  assert.equal(alphaCard1.copierList, undefined);

  // Own card exposes daily small spin ready; spinning credits Token Leaders and blocks a duplicate same-day spin.
  assert.equal(alphaCard0.spin.small.ready, 1);
  assert.equal(alphaCard0.spin.big.ready, 0);
  const spinRes = await api('account/profile-spin', alpha, { ball: 'small' });
  assert.equal(spinRes.status, 200);
  const spun = await spinRes.json();
  assert.equal(spun.ok, true);
  assert.ok(spun.won >= 15 && spun.won <= 300);
  assert.equal(spun.tokens, spun.won);
  assert.equal(spun.spin.small.ready, 0);
  const tokView = await (await api('ladder/tokens', alpha)).json();
  assert.equal(tokView.me.tokens, spun.won, 'spin tokens credit Token Leaders balance directly');
  const dupSpin = await api('account/profile-spin', alpha, { ball: 'small' });
  assert.equal(dupSpin.status, 409);
  const lockedBig = await api('account/profile-spin', alpha, { ball: 'big' });
  assert.equal(lockedBig.status, 409);

  const stopped = await api('ladder/follow', beta, { action: 'stop-copy' });
  assert.equal(stopped.status, 200);
  const alphaCard2 = await (await api('account/member-card', alpha)).json();
  assert.equal(alphaCard2.copiers, 0);
});

test('Profile Card removes white dash, enlarges Mega Crown Ball, and awards higher tokens on Big Ball + streak unlocks', async () => {
  const { profileSpinView, claimProfileSpin } = await import('../game-tokens.mjs');
  const cardJs = read('site/gemini/member-card.js');
  const cardCss = read('site/gemini/member-card.css');
  const arenaJs = read('site/gemini/street-arena.js');
  const arenaCss = read('site/gemini/street-arena.css');

  assert.doesNotMatch(cardJs, /pct == null \? "\\u2014"/);
  assert.match(cardJs, /ckmc-ball-big/);
  assert.match(cardJs, /\/api\/account\/profile-spin/);
  assert.match(cardCss, /\.ckmc-ball-big \.ckmc-ball-stage/);
  assert.match(arenaJs, /requestFullscreen/);
  assert.match(arenaCss, /\.is-full \.sa-full\{[\s\S]*background:#000!important/);
  assert.doesNotMatch(arenaCss, /\.sa-ball\.is-held \.sa-spin\{animation-play-state:paused\}/);

  const day0 = 1798300800000; // aligned UTC day
  let state = null;
  // Spin 7 consecutive days -> Day 3 hits 1.5x, Day 5 hits 2x, Day 7 unlocks a free Big Crown Ball spin.
  let smallMid = 0;
  for (let d = 0; d < 7; d++) {
    const r = claimProfileSpin(state, { hits: 0, levelUps: 0, level: 1 }, 'small', day0 + d * 864e5, () => 0.5);
    assert.equal(r.ok, true);
    state = r.state;
    if (d === 0) smallMid = r.won;
    if (d === 2) assert.equal(r.mult, 1.5);
    if (d === 4) assert.equal(r.mult, 2);
    if (d === 6) assert.equal(r.unlockedBigFromStreak, true);
  }
  const viewAfter7 = profileSpinView(state, { hits: 1, levelUps: 1, level: 5 }, day0 + 6 * 864e5);
  assert.equal(viewAfter7.small.hitBonus, 1, 'bet hit unlocks +1 small ball spin');
  assert.equal(viewAfter7.big.ready, 2, '1 ladder level-up + 1 7-day streak bonus unlock 2 big ball spins');
  const bigSpin = claimProfileSpin(state, { hits: 1, levelUps: 1, level: 5 }, 'big', day0 + 6 * 864e5, () => 0.5);
  assert.equal(bigSpin.ok, true);
  assert.ok(bigSpin.won > smallMid * 3, `Big Crown Ball (${bigSpin.won}) pays substantially more than Small Ball (${smallMid})`);
  const jackpotSpin = claimProfileSpin(bigSpin.state, { hits: 1, levelUps: 1, level: 5 }, 'big', day0 + 6 * 864e5, () => 0.95);
  assert.equal(jackpotSpin.ok, true);
  assert.equal(jackpotSpin.jackpot, true);
  assert.equal(jackpotSpin.won, 1000);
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
