// Smooth online racing on a slow or uneven connection. Everything here is about what this phone shows; the server alone decides the race.
import { PLAYER, SIM } from "./shared/constants.js";
import { sanitiseInput, stepPlayer } from "./shared/sim.js";
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// One step of an online race, with the slow-downs the server announces. The same sums as the server's own step.
export function onlineStep(p, input, tick, slowUntil, impactUntil) {
  if (tick < slowUntil && p.grounded && !p.rocketTicks && !p.purpleDashTicks) p.vz = Math.min(p.vz, PLAYER.baseSpeed * 0.56);
  const events = stepPlayer(p, input, tick * SIM.dt, tick < impactUntil);
  if (p.purpleFlight) p.purpleUsed = true;
  return events;
}

// My own racer. This phone and the server run the same race from the same rules, step for step: every control is sent with the number of the step
// it starts from, and the server uses it from exactly that step. So steering answers at once and both reach the same place, however long the
// message took. Only things this phone could not know, like being hit, need putting right.
const KEEP = 240, SEND_MS = 32, REPEAT_MS = 66;
export function makeOwnRacer() {
  let past = new Array(KEEP), leads = [], rate = 1, held = sanitiseInput(), sentAt = -Infinity, seq = 0;
  const same = (tick) => { const row = past[((tick % KEEP) + KEEP) % KEEP]; return row?.tick === tick ? row : null; };
  const reset = () => { past = new Array(KEEP); leads = []; rate = 1; held = sanitiseInput(); sentAt = -Infinity; };
  return {
    reset,
    // This phone's clock runs a touch faster or slower until it is level with the server's news again. Nobody can see it.
    get rate() { return rate; }, get held() { return held; },
    // What is pressed now. Returns the controls in force, which are always the ones the server was told about. `send` answers false if it could not.
    press(raw, tick, now, send) {
      const want = sanitiseInput({ ...raw, x: Math.round((raw.x ?? 0) * 20) / 20, forward: Math.round((raw.forward ?? 0) * 20) / 20 });
      const button = want.jump !== held.jump || want.dive !== held.dive, turned = want.x !== held.x || want.forward !== held.forward, age = now - sentAt;
      if ((button || turned && age >= SEND_MS || age >= REPEAT_MS) && send({ ...want, tick, seq: seq + 1 }) !== false) { seq++; held = want; sentAt = now; }
      return held;
    },
    // Controls and shots share one count.
    nextShot() { return ++seq; }, heardSeq(n) { seq = Math.max(seq, n); },
    // After every step: the step count, what was pressed for it, and where it put the racer.
    note(tick, input, p) { past[tick % KEEP] = { tick, input, x: p.x, y: p.y, z: p.z, falling: !!p.falling, stun: p.stun > 0 }; },
    // The server's news. Returns null to carry on, or { p, tick } with the racer put right and brought up to this moment.
    hear(m, tick, finished = false) {
      const server = m.now ?? m.tick; leads.push(tick - server); if (leads.length > 20) leads.shift();
      const lead = Math.min(...leads); rate = leads.length < 6 ? 1 : lead > 6 ? 0.97 : lead < -3 ? 1.05 : 1;
      if (m.sim.finished) return finished ? null : { p: m.sim, tick };
      const forward = (from, to) => { const p = structuredClone(m.sim); let input = same(from)?.input ?? sanitiseInput(); for (let t = from; t < to && !p.finished; t++) { input = same(t + 1)?.input ?? input; onlineStep(p, input, t, m.slowUntil ?? 0, m.impactUntil ?? 0); this.note(t + 1, input, p); } return p; };
      if (server > tick + 12 || leads.length === 20 && lead > 90) { reset(); return { p: forward(m.tick, server), tick: server }; } // this phone was asleep, or lost its place
      const was = same(m.tick); if (!was || m.tick > tick) return null; // from before this phone's memory
      const off = Math.abs(m.sim.x - was.x) > 0.3 || Math.abs(m.sim.y - was.y) > 0.4 || Math.abs(m.sim.z - was.z) > 0.3 || !!m.sim.falling !== was.falling || m.sim.stun > 0 !== was.stun;
      return off && !finished ? { p: forward(m.tick, tick), tick } : null;
    },
  };
}

// Everybody else. News of each racer comes about ten times a second and says where they were at a step of their own. They are drawn a moment
// behind that news, so there is always a next place to move to, and then moved forward along the track by that same moment, so a racer who is
// level with you looks level with you.
export function makeOthers() {
  const all = new Map(), shown = new Map(); let last = null;
  return {
    reset() { all.clear(); shown.clear(); last = null; },
    lag: (id) => all.get(id)?.lag ?? 0,
    // `places` lists [id, x, y, z, their step] in metres; `mine` is this phone's step now.
    hear(places, mine) {
      const here = new Set();
      for (const [id, x, y, z, tick] of places) {
        here.add(id); let r = all.get(id); if (!r) all.set(id, r = { news: [], ages: [], lag: 14, speed: 0 });
        r.ages.push(mine - tick); if (r.ages.length > 30) r.ages.shift();
        if (r.news.length && tick <= r.news.at(-1).tick) continue; r.news.push({ tick, x, y, z }); if (r.news.length > 16) r.news.shift();
      }
      for (const id of all.keys()) if (!here.has(id)) { all.delete(id); shown.delete(id); }
    },
    // `mine` counts this phone's steps and may be part of the way to the next. Gives id -> { at, from, next }.
    at(mine) {
      const dt = last === null ? 0 : clamp((mine - last) / 60, 0, 0.1); last = mine;
      for (const [id, r] of all) {
        const worst = [...r.ages].sort((a, b) => a - b)[Math.floor(r.ages.length * 0.9)], want = clamp(worst + 7, 7, 45); r.lag = shown.has(id) ? r.lag + (want - r.lag) * Math.min(1, dt * 0.8) : want;
        const when = mine - r.lag, n = r.news; let i = n.length - 1; while (i > 0 && n[i].tick > when) i--;
        const a = n[i], b = n[i + 1] ?? a, cut = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 20, k = b === a ? 0 : cut ? 1 : clamp((when - a.tick) / (b.tick - a.tick), 0, 1), wait = b === a ? clamp(when - a.tick, 0, 12) : 0;
        const speed = b === a || cut ? null : clamp((b.z - a.z) / (b.tick - a.tick), 0, 0.7), s = shown.get(id) ?? { at: {}, from: {}, next: {} }; if (!shown.has(id)) { shown.set(id, s); r.speed = speed ?? 0; }
        r.speed = cut ? 0 : speed === null ? r.speed : r.speed + (speed - r.speed) * Math.min(1, dt * 6);
        s.at.x = a.x + (b.x - a.x) * k; s.at.y = a.y + (b.y - a.y) * k; s.at.z = a.z + (b.z - a.z) * k + r.speed * (r.lag + wait);
        s.next.x = b.x; s.next.y = b.y; s.next.z = b.z; s.from.x = a.x; s.from.y = a.y; s.from.z = b.z - r.speed * 6; // as far as they go in a tenth of a second
      }
      return shown;
    },
  };
}
