import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('../site/gemini/street-hoop.js', import.meta.url), 'utf8');
const win = {}; new Function('window', js)(win);
const H = win.CKStreetHoop;

test('the game is only a toy: no requests, and its tokens never touch the website coins', () => {
  assert.doesNotMatch(js, /fetch\(|sessionStorage|XMLHttpRequest|header-balance|bankroll|ck:coins-change|\/api\//);
  assert.deepEqual([...new Set(js.match(/localStorage\.\w+\([^,)]*/g))], ['localStorage.getItem(KEY', 'localStorage.setItem(KEY']);
});
test('pulling down and back sends the ball up and forward; a weak or upward pull never scores', () => {
  const s = H.shot(57.6, 25.5, [-1, 8.7]);
  assert.ok(s.vx > 0 && s.up > 0);
  for (const pull of [[0, 0], [0, -9], [2, 3]]) assert.equal(H.shot(57.6, 25.5, pull).call, 'miss');
  assert.ok(Math.hypot(...H.clampPull(50, 50)) <= H.MAX + 1e-9);
});
test('wind bends a shot the way the compass points, and is the only random part', () => {
  assert.equal(js.split('Math.random').length - 1, 3, 'the next wind, where the ball hops in a Blitz, and which fair wind a trick shot gets');
  assert.doesNotMatch(js.slice(js.indexOf('function result('), js.indexOf('const newRun')), /random/i, 'never the result of a shot');
  const pull = [-1, 8.7], off = (wind) => H.shot(57.6, 25.5, pull, 1, wind).off;
  assert.ok(off({ deg: 0, speed: 12 }) > off(null) + 1, 'blows right');
  assert.ok(off({ deg: 180, speed: 12 }) < off(null) - 1, 'blows left');
  assert.ok(off({ deg: 0, speed: 20 }) > off({ deg: 0, speed: 5 }), 'stronger wind pushes further');
  for (let i = 0; i < 200; i++) { const w = H.newWind(); assert.ok(w.speed >= 3 && w.speed <= 20 && w.deg >= 0 && w.deg < 360); }
});
test('Level 1 is very hard, and every level up makes the hoop easier', () => {
  const share = (level) => {
    let hits = 0, all = 0;
    for (let a = 5; a < 14; a += 0.1) for (let b = -6; b < 6; b += 0.1) { all++; if (H.shot(57.6 + b, 25.5 + a, [b, a], level).call === 'in') hits++; }
    return hits / all;
  };
  const all = Array.from({ length: 10 }, (_, i) => share(i + 1));
  assert.ok(all[0] > 0 && all[0] < 0.06, 'rare at Level 1: ' + all[0]);
  for (let i = 1; i < 10; i++) assert.ok(all[i] > all[i - 1], `Level ${i + 1} is easier than Level ${i}`);
  assert.ok(all[9] > all[0] * 3, 'much easier at Level 10: ' + all[9] / all[0]);
  assert.equal(H.help(0), 0); assert.equal(H.help(99), H.help(10));
});
test('a scoring shot really passes through the middle of the rim on the way down', () => {
  let s; for (let b = -3; b < 3 && s?.call !== 'in'; b += 0.02) s = H.shot(57.6 + b, 25.5 + 8.7, [b, 8.7]);
  assert.equal(s.call, 'in'); assert.ok(Math.abs(s.off) <= H.RIM.roll); assert.ok(-s.up + H.G * s.land > 0);
});
// Every kind of result that some pull can reach from a level's spot, in calm air.
const spots = { 4: [47.8, 35], 7: [64.1, 25.5] };
function reach(level, opts, wind = null) {
  const [x, y] = spots[level] || spots[7], found = {};
  for (let a = 3; a < 14; a += 0.1) for (let b = -10; b < 8; b += 0.1) { if (Math.hypot(a, b) > H.MAX) continue; const r = H.result(x + b, y + a, [b, a], level, wind, opts); found[r.kind] = (found[r.kind] || 0) + 1; assert.equal(r.make, !!H.TOKENS[r.kind]); }
  return found;
}
test('every level from 1 to 10 unlocks its own part of the game, with words that explain it', () => {
  assert.deepEqual(H.UNLOCKS.map(([level, id]) => [level, id]), [[1, 'play'], [2, 'blitz'], [3, 'trick'], [4, 'glass'], [5, 'fire'], [6, 'wall'], [7, 'chest'], [8, 'rebound'], [9, 'ghost'], [10, 'money']]);
  assert.ok(H.UNLOCKS.every(([, , name, how, pays]) => name && how.length > 20 && /token|X/.test(pays)));
  assert.equal(Object.values(H.opened(1)).filter(Boolean).length, 1); assert.ok(Object.values(H.opened(10)).every(Boolean));
  assert.equal(H.nextUnlock(1)[1], 'blitz'); assert.equal(H.nextUnlock(7)[1], 'rebound'); assert.equal(H.nextUnlock(10), null);
  assert.deepEqual([H.GHOST.times, H.MONEY.times], [10, 100]);
  assert.equal(H.BLITZ.seconds, 24); assert.equal(H.BLITZ.times, 10); assert.equal(H.TRICK.times, 20);
});
test('bank, wall and chest shots only count when they are open, and each one can be made', () => {
  const shut = reach(7, {}); assert.ok(shut.swish && shut.brick && !shut.bank && !shut.glass && !shut.wall && !shut.chest);
  assert.ok(reach(7, { glass: true }).glass); assert.ok(reach(7, { lit: true }).bank > reach(7, { glass: true }).glass, 'the lit square is bigger');
  const all = reach(7, { wall: true, jackpot: true }); assert.ok(all.wall && all.chest); assert.ok(all.wall < all.swish && all.chest < all.swish, 'the big ones are harder than a swish');
});
test('streaks light the ball, a miss puts it out, and Blitz and trick shots pay a fixed rate', () => {
  let run = H.newRun(); for (const won of [10, 10, 20, 20, 20, 30]) { run = H.count(run, 'swish'); assert.equal(run.won, won); }
  assert.equal(run.tokens, 110); assert.equal(run.best, 6);
  run = H.count(run, 'brick'); assert.deepEqual([run.makes, run.times, run.won, run.tokens, run.best], [0, 1, 0, 110, 6]);
  assert.equal(H.count(run, 'swish', { fixed: 10 }).won, 100); assert.equal(H.count(run, 'bank', { fixed: 20 }).won, 500);
  let cold = H.newRun(); for (let i = 0; i < 6; i++) cold = H.count(cold, 'swish', { fire: false }); assert.equal(cold.tokens, 60, 'no fire before it is unlocked');
});
test('the trick shot only counts off the glowing step, and can be made from every level that has it', () => {
  const w = { addEventListener() {} }; new Function('window', readFileSync(new URL('../site/gemini/street-arena.js', import.meta.url), 'utf8'))(w);
  for (let own = 3; own <= 10; own++) for (const day of [0, 1]) {
    const n = H.glowing(day, own); assert.notEqual(n, own);
    const [sx, sy] = w.CKStreetArena.spot(n), [x, by] = w.CKStreetArena.spot(own), y = by - 3.04, step = { x: sx, y: sy - 2, half: 3 }; let made = 0;
    for (const speed of [3, 6, 10]) for (let d = 0; d < 16; d++) for (let a = 2; a < 14; a += 0.4) for (let b = -10; b < 10; b += 0.4) {
      if (Math.hypot(a, b) > H.MAX) continue;
      const r = H.result(x + b, y + a, [b, a], own, { deg: d * 22.5, speed }, { step }); if (r.kind !== 'step') continue;
      made++; assert.ok(Math.abs(r.wall.path(r.t)[0] - H.RIM.x) < 0.01 && Math.abs(r.wall.path(r.t)[1] - H.RIM.y) < 0.01, 'ends in the hoop');
    }
    assert.ok(made > 5, `Level ${own}, step ${n}: ${made}`);
  }
});
test('a rebound is tipped in only near the top of its bounce', () => { assert.ok(H.TIP.near * 2 / H.TIP.g < 0.2, 'the window is under a fifth of a second'); assert.equal(H.TOKENS.rebound, 50); });
const page = (p) => readFileSync(new URL('../site/' + p, import.meta.url), 'utf8');
test('the level list lives in Settings, Game Info, word for word the same as the rules in the game', () => {
  const info = page('info.html');
  for (const [, , name, how, pays] of H.UNLOCKS) assert.ok(info.includes(`<li><strong>${name}</strong>: ${how} ${pays}</li>`), name);
  assert.match(info, /id="info-tab-game"[^>]*aria-controls="info-panel-game"/); assert.doesNotMatch(page('gemini/street-arena.js'), /What each level unlocks/);
});
test('each level is its own game: only its own kind of shot counts, and a new level pops up its rules', () => {
  assert.deepEqual(H.NEED.glass[0], ['bank', 'glass']); assert.deepEqual(H.NEED.wall[0], ['wall']); assert.deepEqual(H.NEED.trick[0], ['step']);
  assert.match(js, /can = \(\) => \(\{ \[kind\(\)\]: true \}\)/); assert.match(js, /levelCard\(own\)/); assert.match(js, /if \(!level \|\| seen\.has\(level\)\) return;/, 'a swiped card never comes back'); assert.match(js, /"role", "dialog"/);
});
test('Settled progress and Pending are drop-down boxes that start closed', () => {
  const html = page('challenge-center.html'); for (const c of ['sa-settled', 'sa-pending']) { const tag = html.match(new RegExp(`<details class="sa-card ${c}"[^>]*>`)); assert.ok(tag, c); assert.doesNotMatch(tag[0], / open/); }
});

test('the panel has LOL NBA, All games with the rules inside, and Sound; the solo game has full screen', async () => {
  const { readFileSync } = await import('node:fs'), read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const js = read('site/gemini/street-hoop.js'), game = read('site/game/index.html');
  assert.match(js, /class="sa-lol" href="\/game\/index\.html"/); assert.doesNotMatch(js, /data-hoop="rules"/);
  assert.match(js, /<small>\$\{rules\} \$\{pay\}<\/small>/);
  assert.match(game, /id="btn-full"/); assert.match(game, /full-screen\.js/);
});
