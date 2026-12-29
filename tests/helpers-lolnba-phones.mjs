// Phones racing on the real server rules over a network that is slow, uneven and sometimes stalls. Each phone runs the page's own online code.
import { makeHeat } from '../lolnba-heat.mjs';
import { goOver, makeBalls, makeOthers, makeOwnRacer } from '../site/game/netplay.js';
import { HIT_TICKS } from '../site/game/shared/item-impact.js';
import { raceStep, startPlace } from '../site/game/shared/race-step.js';
import { makePlayerState, sanitiseInput } from '../site/game/shared/sim.js';
import { makeGlide } from '../site/game/smooth.js';

export const STEP = 1000 / 60, SEED = 4242;
export const rand = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const NETS = [{ delay: 20, uneven: 5 }, { delay: 60, uneven: 60 }, { delay: 110, uneven: 90, stall: 250 }];

// What the page does with one shared packet, in the same units.
export const listOf = (frame, mine) => frame.pos.filter((q) => q[0] !== mine && !q[4]).map(([id, x, y, z, , until, late, vx, vy, vz, steer, mode, bumped]) => ({ id, x: x / 100, y: y / 100, z: z / 100, tick: frame.tick - late, vx: vx / 10, vy: vy / 10, vz: vz / 10, steer: steer / 20, mode, until, bumped }));

// `drivers` is one { net, steer(step, sim), nap } per phone. Messages stay in order, as on a real socket, and a phone draws at its own uneven pace.
export function play({ drivers, seconds = 9, seed = 7, act = () => {}, set = () => {}, beat = 50 }) {
  const r = rand(seed), heat = makeHeat(drivers.map((_, i) => ({ uid: 'm' + i, seat: i + 1, avatar: 'nix-orbit', live: true })), 0, SEED); set(heat);
  const line = (d) => { let busy = 0; const rows = []; return { post(now, fn) { busy = Math.max(busy, now + d.delay + r() * d.uneven + (d.stall && r() < 0.01 ? d.stall : 0)); rows.push({ at: busy, fn }); }, run(now) { while (rows.length && rows[0].at <= now) rows.shift().fn(now); } }; };
  const phones = drivers.map(({ net, steer, nap }, i) => {
    const uid = 'm' + i, seat = i + 1, down = line(net), up = line(net), own = makeOwnRacer(), others = makeOthers(), balls = makeBalls(others), glide = makeGlide(), steps = new Map(), rows = [], bumps = [], fixes = [], hurts = [], kicks = [];
    let p = Object.assign(makePlayerState('nix-orbit', SEED), startPlace(i, drivers.length)), time = null, bank = 0, slow = 0, impact = 0, next = 0, last = 0; Object.assign(p, structuredClone(heat.racers[i].sim)); glide.reset(p); others.reset(seat); balls.reset(seat);
    down.post(0, (now) => { time = 0; last = now; });
    return { uid, seat, rows, steps, bumps, fixes, hurts, kicks, balls, down, up, get p() { return p; }, get time() { return time; },
      frame(now) {
        down.run(now); if (time === null || now < next || nap && now > nap[0] && now < nap[1]) return; const dt = Math.min(100, now - last); last = now; next = now + (r() < 0.3 ? 8.3 : 16.6) + (r() < 0.05 ? 16.6 : 0);
        const input = own.press(sanitiseInput(steer(time, p, others)), time, now, (m) => { up.post(now, () => heat.control(uid, { t: 'input', ...m })); });
        bank += dt / STEP * own.rate; while (bank >= 1) { glide.before(p); raceStep(p, input, time, slow, impact); time++; others.step(time); const hit = others.meet(p, time); if (hit) bumps.push(hit); const ball = balls.step(p, time, impact); if (ball === 'kick') kicks.push(time); if (ball === 'hurt') { hurts.push(time); impact = time + HIT_TICKS; others.slowed(impact); } own.note(time, input, p); steps.set(time, { x: p.x, z: p.z }); bank--; }
        const me = glide.at(p, bank, dt / 1000), them = [...others.at(time - 1 + bank)].map(([id, s]) => ({ id, ...s.at })); rows.push({ now, dt, tick: time, x: me.x, y: me.y, z: me.z, them, falling: !!p.falling });
      },
      hear(frame, self) { const take = (news) => { if (time === null) return news(); const fix = goOver(own, others, p, time, news); if (!fix) return; fixes.push({ tick: time, x: fix.p.x - p.x, z: fix.p.z - p.z }); if (fix.tick !== time) { p = fix.p; time = fix.tick; bank = 0; glide.correct(p); } else { glide.shift(p, fix.p); p = fix.p; } };
        down.post(heat.tick * STEP, () => { if (frame) take(() => { others.hear(listOf(frame, seat), time === null ? 0 : time - 1 + bank); balls.hear(frame.balls, frame.tick); }); if (self && time !== null) take(() => { const until = balls.until(self); if (until > impact + 30) hurts.push(-until); slow = self.slowUntil; impact = until; others.slowed(impact); own.hear({ ...self, impactUntil: until }, time); }); }); } };
  });
  let send = 0, odd = false;
  for (let now = 0; now < seconds * 1000; now += 1000 / 240) {
    for (const q of phones) q.up.run(now); act(heat, now); heat.advance(now); const shaken = heat.shaken();
    const due = now >= send; if (due) { send += beat; odd = !odd; } const frame = due || shaken.length ? structuredClone(heat.frame()) : null;
    phones.forEach((q, i) => { const self = due && odd || shaken.includes(q.uid) ? structuredClone(heat.self(heat.racers[i])) : null; if (due || self) q.hear(frame, self); }); for (const q of phones) q.frame(now);
  }
  return { heat, phones };
}
