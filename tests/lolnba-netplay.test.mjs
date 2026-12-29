import test from 'node:test';
import assert from 'node:assert/strict';
import { LATE, makeHeat } from '../lolnba-heat.mjs';
import { makeGlide } from '../site/game/smooth.js';
import { makeOthers, makeOwnRacer, onlineStep } from '../site/game/netplay.js';
import { makePlayerState, sanitiseInput } from '../site/game/shared/sim.js';

const STEP = 1000 / 60, SEED = 4242, rand = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// One way through the first stretch without a fall or a hit, found by trying: hold a lane, and jump where the course needs it.
const clean = (() => { for (let n = 0; n < 4000; n++) { const r = rand(n + 1), lane = r() * 20 - 10, hops = [r() * 300 + 60, r() * 300 + 260].map(Math.floor), go = (t, x) => ({ x: Math.max(-1, Math.min(1, (lane - x) / 2)), jump: t >= hops[0] && t < hops[0] + 5 || t >= hops[1] && t < hops[1] + 5 }); let p = makePlayerState('nix-orbit', SEED), ok = true; const at = [];
  for (let t = 0; t < 620 && ok; t++) { const i = go(t, p.x); at.push(i); onlineStep(p, sanitiseInput(i), t, 0, 0); ok = !p.falling && !(p.stun > 0) && p.z > t * 0.42 - 12; } if (ok) return at; } throw new Error('no clean way found'); })();
const steady = (t) => clean[Math.min(Math.max(t, 0), clean.length - 1)];

// A real heat on the server and two phones, each running the page's own online code, with a network that is slow, uneven and sometimes stalls.
// Messages stay in order, as on a real socket. A phone draws at its own uneven pace.
function play({ delay = 50, uneven = 30, stall = 0, seconds = 9, seed = 7, act = () => {}, steer = steady, far = null, nap = null }) {
  const r = rand(seed), heat = makeHeat([{ uid: 'me', seat: 1, avatar: 'nix-orbit', live: true }, { uid: 'ben', seat: 2, avatar: 'hex-drift', live: true }], 0, SEED);
  const line = (d) => { let busy = 0; const rows = []; return { post(now, fn) { busy = Math.max(busy, now + d.delay + r() * d.uneven + (d.stall && r() < 0.01 ? d.stall : 0)); rows.push({ at: busy, fn }); }, run(now) { while (rows.length && rows[0].at <= now) rows.shift().fn(now); } }; };
  const phone = (uid, net) => { const down = line(net), up = line(net), own = makeOwnRacer(), others = makeOthers(), glide = makeGlide(), steps = new Map(); let p = makePlayerState('nix-orbit', SEED), time = null, bank = 0, slow = 0, impact = 0, fixes = 0, next = 0, last = 0; const rows = []; glide.reset(p);
    down.post(0, (now) => { time = 0; last = now; }); const seat = heat.seats.get(uid);
    return { rows, down, up, uid, steps, get fixes() { return fixes; }, get p() { return p; },
      frame(now) { down.run(now); if (time === null || now < next || nap && now > nap[0] && now < nap[1]) return; const dt = Math.min(100, now - last); last = now; next = now + (r() < 0.3 ? 8.3 : 16.6) + (r() < 0.05 ? 16.6 : 0);
        const input = own.press(sanitiseInput(steer(time, p)), time, now, (m) => { up.post(now, () => heat.control(uid, { t: 'input', ...m })); });
        bank += dt / STEP * own.rate; while (bank >= 1) { glide.before(p); onlineStep(p, input, time, slow, impact); time++; own.note(time, input, p); steps.set(time, p.z); bank--; }
        const me = glide.at(p, bank, dt / 1000), them = others.at(time - 1 + bank).get(3 - seat.seat); rows.push({ now, dt, tick: time, x: me.x, z: me.z, them: them?.at.z, themX: them?.at.x, falling: !!p.falling }); },
      hear(frame, self) { down.post(heat.tick * STEP, () => { others.hear(frame.pos.filter((q) => q[0] !== seat.seat).map(([id, x, y, z, , , late = 0]) => [id, x / 100, y / 100, z / 100, frame.tick - late]), time ?? 0); if (time === null) return; slow = self.slowUntil; impact = self.impactUntil; const fix = own.hear(self, time, p.finished); if (fix) { fixes++; p = fix.p; if (fix.tick !== time) { time = fix.tick; bank = 0; } glide.correct(p); } }); } }; };
  const me = phone('me', { delay, uneven, stall }), ben = phone('ben', far ?? { delay, uneven, stall }); let send = 0;
  for (let now = 0; now < seconds * 1000; now += 1000 / 240) { me.up.run(now); ben.up.run(now); act(heat, now); heat.advance(now); if (now >= send) { send += 100; for (const q of [me, ben]) q.hear(structuredClone(heat.frame()), structuredClone(heat.self(heat.seats.get(q.uid)))); } me.frame(now); ben.frame(now); }
  return { me, ben, heat };
}
// How much the speed on screen changes from picture to picture, in metres a second. Driving is 31.
const jerk = (rows, key, from = 60) => { let most = 0; for (let i = from + 1; i < rows.length; i++) { const v = (a, b) => (b[key] - a[key]) / b.dt * 1000, [a, b, c] = [rows[i - 2], rows[i - 1], rows[i]]; if (b.dt > 40 || c.dt > 40) continue; most = Math.max(most, Math.abs(v(b, c) - v(a, b))); } return most; };
const NETS = [{ delay: 20, uneven: 5 }, { delay: 60, uneven: 60 }, { delay: 110, uneven: 90, stall: 250 }];

test('steering and jumping answer at once and the server agrees, step for step, on good and bad connections', () => {
  for (const net of NETS) { const { me, heat } = play(net), seat = heat.seats.get('me'), row = me.rows.at(-1);
    assert.equal(me.fixes, 0, JSON.stringify(net) + ' nothing had to be put right'); assert.equal(seat.sim.falling, false); assert.ok(seat.sim.z > 230, 'no jump was missed because the news was late: ' + seat.sim.z.toFixed(0));
    assert.ok(jerk(me.rows, 'z') < 1, JSON.stringify(net) + ' ' + jerk(me.rows, 'z').toFixed(2)); assert.ok(row.tick - seat.tick <= LATE + 2); }
});

test('the other racer moves evenly, and level looks level on both phones', () => {
  for (const [net, far] of [[NETS[0]], [NETS[1]], [NETS[0], { delay: 90, uneven: 50 }]]) { const { me, ben } = play({ ...net, far });
    for (const q of [me, ben]) { const rows = q.rows.slice(120); assert.ok(jerk(rows, 'them', 2) < 6, JSON.stringify([net, far]) + ' ' + jerk(rows, 'them', 2).toFixed(1)); const gap = rows.map((x) => Math.abs(x.them - x.z)).sort((a, b) => a - b); assert.ok(gap[Math.floor(gap.length * 0.95)] < 1, 'they drive the same way, so side by side: ' + gap[Math.floor(gap.length * 0.95)].toFixed(2)); } }
});

test('a hit this phone could not know about is taken from the server and eased in', () => {
  let done = false; const { me, heat } = play({ ...NETS[1], seconds: 7, act(h, now) { if (!done && now > 4000) { done = true; const s = h.seats.get('me'); s.impactUntil = s.tick + 120; } } }), seat = heat.seats.get('me');
  assert.ok(done && me.fixes >= 1 && me.fixes <= 3, 'put right ' + me.fixes); assert.ok(Math.abs(me.steps.get(seat.tick) - seat.sim.z) < 0.01, 'the same place at the same step again: ' + [me.steps.get(seat.tick), seat.sim.z]); const near = me.rows.filter((r) => r.now > 3900 && r.now < 4900 && !r.falling), back = Math.min(...near.slice(1).map((r, i) => (r.z - near[i].z) / r.dt * 16.7)); assert.ok(back > -0.6, 'eased, not thrown back: ' + back.toFixed(2));
});

test('a phone that slept comes back level with the race', () => {
  const { me, heat } = play({ ...NETS[1], seconds: 8, nap: [3000, 4800] }), seat = heat.seats.get('me'), last = me.rows.at(-1); assert.ok(heat.tick - last.tick < 14, 'level again: ' + (heat.tick - last.tick)); assert.ok(Math.abs(last.z - (seat.sim.z + (last.tick - seat.tick) * 0.5158)) < 6 || seat.sim.falling || me.p.falling, 'and in the same place');
});

test('nobody can run ahead of the server, go back in time or hold the race up', () => {
  const h = makeHeat([{ uid: 'a', seat: 1, avatar: 'nix-orbit', live: true }, { uid: 'b', seat: 2, avatar: 'nix-orbit' }], 0, SEED), [a, b] = h.racers;
  h.control('a', { t: 'input', seq: 1, tick: 5000, x: 0 }); h.advance(200); assert.ok(a.tick <= h.tick && a.heard <= h.tick + 2, 'not ahead'); assert.equal(b.tick, h.tick, 'a racer without step numbers keeps the server\'s time');
  h.advance(700); h.advance(1200); assert.ok(h.tick - a.tick <= LATE, 'a silent racer is driven on: ' + (h.tick - a.tick)); const at = a.tick; h.control('a', { t: 'input', seq: 2, tick: 3, x: 1 }); assert.equal(a.tick, at); h.advance(1300); assert.ok(a.tick >= at); assert.equal(h.self(a).tick, a.tick); assert.equal(h.frame().pos[0].at(-1), h.tick - a.tick, 'the packet says how far behind they are');
});
