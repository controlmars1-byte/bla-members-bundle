// Smooth online racing on a slow or uneven connection. Everything here is about what this phone shows; the server alone decides the race.
import { SIM } from "./shared/constants.js";
import { HIT_TICKS } from "./shared/item-impact.js";
import { makeBallPlay } from "./shared/loose-balls.js";
import { KART, MODE, WAIT, canTouch, coast, isHit, raceStep, touch } from "./shared/race-step.js";
import { sanitiseInput } from "./shared/sim.js";

// My own racer. This phone and the server run the same race from the same rules, step for step: every control is sent with the number of the step
// it starts from, and the server uses it from exactly that step. So steering answers at once and both reach the same place, however long the
// message took. Only things this phone could not know, like being hit, need putting right.
const KEEP = 240, SEND_MS = 32, REPEAT_MS = 66;
const cloneSim = (s) => ({
  ...s,
  springShortcut: s.springShortcut ? { ...s.springShortcut } : null,
  purpleFlight: s.purpleFlight ? { ...s.purpleFlight } : null,
});
export function makeOwnRacer() {
  let past = new Array(KEEP), leads = [], rate = 1, held = sanitiseInput(), sentAt = -Infinity, seq = 0, base = null;
  const same = (tick) => { const row = past[((tick % KEEP) + KEEP) % KEEP]; return row?.tick === tick ? row : null; };
  const reset = () => { past = new Array(KEEP); leads = []; rate = 1; held = sanitiseInput(); sentAt = -Infinity; base = null; };
  // After every step: the step count, what was pressed for it, and where it put the racer.
  const note = (tick, input, p) => {
    const idx = ((tick % KEEP) + KEEP) % KEEP;
    let slot = past[idx];
    if (!slot) past[idx] = slot = { tick: 0, input: null, x: 0, y: 0, z: 0, falling: false, stun: false };
    slot.tick = tick; slot.input = input; slot.x = p.x; slot.y = p.y; slot.z = p.z; slot.falling = !!p.falling; slot.stun = p.stun > 0;
  };
  // From the server's last word on my racer to step `to`, with everything pressed since then. `meet(p, step)` bumps it into anybody it touches.
  function replay(to, meet) {
    const p = cloneSim(base.sim); let input = same(base.tick)?.input ?? sanitiseInput();
    for (let t = base.tick; t < to && !p.finished; t++) { input = same(t + 1)?.input ?? input; raceStep(p, input, t, base.slowUntil ?? 0, base.impactUntil ?? 0); meet(p, t + 1); note(t + 1, input, p); }
    return p;
  }
  return {
    reset, note,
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
    // The server's word on my racer: `m.sim` is where it was after step `m.tick` of its own. With others close by that is the last step the server
    // has worked out for all of them, so whatever happened between us after it is worked out here in the same way.
    hear(m, tick) { base = m; leads.push(tick - (m.now ?? m.tick)); if (leads.length > 20) leads.shift(); const lead = Math.min(...leads); rate = leads.length < 6 ? 1 : lead > 6 ? 0.97 : lead < -3 ? 1.05 : 1; },
    // Is my racer, at step `tick`, where the server's word and everybody's news say it should be? Null if so. Otherwise { p, tick }, put right.
    check(p, tick, others) {
      if (!base) return null; const server = base.now ?? base.tick, meet = (q, n) => others?.meet(q, n);
      if (base.sim.finished) return p.finished ? null : { p: base.sim, tick };
      if (server > tick + 12 || leads.length === 20 && Math.min(...leads) > 90) { const word = base; reset(); base = word; return { p: replay(server, meet), tick: server }; } // this phone was asleep, or lost its place
      const was = same(base.tick); if (!was || p.finished || base.tick > tick) return null; // from before this phone's memory
      const off = (a, b) => Math.abs(a.x - b.x) > 0.02 || Math.abs(a.y - b.y) > 0.02 || Math.abs(a.z - b.z) > 0.02 || !!a.falling !== !!b.falling || a.stun > 0 !== (b.stun === true || b.stun > 0);
      if (!off(base.sim, was) && !others?.close(p.z)) return null;
      const q = replay(tick, meet); return off(q, p) || Math.abs(q.vx - p.vx) > 0.01 || Math.abs(q.vz - p.vz) > 0.01 ? { p: q, tick } : null;
    },
  };
}

// Everybody else. News of each racer comes ten or twenty times a second and says where they were at a step of their own, how fast they were going and
// what they were pressing. From there this phone drives them on by the same rules to the step it is showing, so everybody on the screen is at the same
// moment of the race, and two karts that touch on the screen are two karts that touch. When the next news says otherwise they ease over to it.
const SAVE = 64, EASE = 9, LEAN_STEPS = 18, PARTS = ["x", "y", "z"];
const netBodyA = { seat: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, grounded: true, hit: false };
const netBodyB = { seat: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, hit: false };
const coastScratch = { n: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false, wait: 0 };
const writeSlot = (dst, n, g) => { dst.n = n; dst.x = g.x; dst.y = g.y; dst.z = g.z; dst.vx = g.vx; dst.vy = g.vy; dst.vz = g.vz; dst.air = g.air; dst.wait = g.wait; return dst; };
export const lean = (bump, step) => { const k = bump ? (step - bump.n) / LEAN_STEPS : 1; return k > 0 && k < 1 ? bump.way * Math.sin(Math.PI * k) : 0; };
export function makeOthers() {
  const all = new Map(), shown = new Map(); let last = null, seat = null, until = 0;
  const find = (path, n) => { const g = path[((n % SAVE) + SAVE) % SAVE]; return g?.n === n ? g : null; };
  const put = (path, n, g) => {
    const i = ((n % SAVE) + SAVE) % SAVE;
    let slot = path[i];
    if (!slot) path[i] = slot = { n: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false, wait: 0 };
    writeSlot(slot, n, g);
  };
  // `path` is what the news says. `hit` starts at the step where my own racer bumped into them, for as long as the news does not know about it yet.
  const row = (r, n) => r.hit && n >= r.hit.from ? find(r.hit.path, n) : find(r.path, n);
  const drive = (path, r, from, to) => {
    for (let n = Math.max(from, to - SAVE + 2); n < to; n++) {
      const g = find(path, n) ?? find(path, from); if (!g) return;
      writeSlot(coastScratch, n, g);
      put(path, n + 1, coast(coastScratch, r.steer, r.mode, isHit(n, r.until)));
    }
  };
  const on = (r, to) => { if (r.to >= to) return; drive(r.path, r, r.to, to); if (r.hit) drive(r.hit.path, r, r.to, to); r.to = to; };
  // Where a racer is part of the way between two steps.
  function place(r, at, out = { x: 0, y: 0, z: 0, vz: 0 }) {
    const b = row(r, Math.min(Math.ceil(at), r.to)) ?? row(r, r.to) ?? r.news, a = row(r, b.n - 1) ?? b, k = Math.min(1, Math.max(0, at - b.n + 1)), cut = Math.abs(b.z - a.z) > 12;
    out.vz = b.vz;
    for (const key of PARTS) out[key] = cut ? b[key] : a[key] + (b[key] - a[key]) * k;
    return out;
  }
  return {
    reset(mine = null) { all.clear(); shown.clear(); last = null; seat = mine; until = 0; },
    // Until when my own racer is slowed by a hit. It matters for who is pushed how far.
    slowed(tick) { until = tick; },
    // Remember where everybody is drawn, before news changes it, and afterwards ease over from there.
    hold() { for (const r of all.values()) r.was = last === null ? null : place(r, last, r.wasObj ??= { x: 0, y: 0, z: 0, vz: 0 }); },
    ease() {
      const tmp = { x: 0, y: 0, z: 0, vz: 0 };
      for (const r of all.values()) {
        if (!r.was) continue;
        const is = place(r, last, tmp);
        for (const k of PARTS) r.off[k] += r.was[k] - is[k];
        if (Math.hypot(r.off.x, r.off.y, r.off.z) > 9) { r.off.x = 0; r.off.y = 0; r.off.z = 0; }
        r.was = null;
      }
    },
    // `list` holds { id, tick, x, y, z, vx, vy, vz, steer, mode, until, bumped } in metres and seconds. `mine` is this phone's step now.
    hear(list, mine) {
      const here = new Set(), now = Math.ceil(mine);
      for (const m of list) {
        here.add(m.id); let r = all.get(m.id); const fresh = !r;
        if (fresh) all.set(m.id, r = { path: new Array(SAVE), tick: m.tick, to: m.tick, off: { x: 0, y: 0, z: 0 }, hit: null, bump: null, news: { n: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false, wait: 0 }, wasObj: null });
        if (m.tick < r.tick) continue;
        r.hit = null; if (m.until > (r.until ?? 0)) r.flip = now; if (m.bumped > (r.bump?.n ?? 0) + 12) r.bump = { n: now, way: Math.sign(m.vx) || 1 };
        // The steps between the last news and this one are known better now. After a bump the server went back to that moment, so this phone does too.
        const g = { ...m, air: !!(m.mode & MODE.air), wait: Math.floor(m.mode / WAIT) }, from = Math.max(m.tick - SAVE + 2, m.bumped ? Math.min(r.tick, m.bumped) : r.tick), a = find(r.path, from), span = m.tick - from;
        if (a && span > 1 && Math.abs(g.z - a.z) < 12) {
          const ax = a.x, ay = a.y, az = a.z, aAir = a.air, vx = (g.x - ax) / (span * SIM.dt), vy = (g.y - ay) / (span * SIM.dt), vz = (g.z - az) / (span * SIM.dt);
          for (let n = 1; n < span; n++) put(r.path, from + n, { vx, vy, vz, x: ax + (g.x - ax) * n / span, y: ay + (g.y - ay) * n / span, z: az + (g.z - az) * n / span, air: aAir && g.air, wait: 0 });
        }
        r.tick = m.tick; r.steer = m.steer; r.mode = m.mode; r.until = m.until; put(r.path, m.tick, g); writeSlot(r.news, m.tick, g); r.to = m.tick; on(r, now);
      }
      for (const id of all.keys()) if (!here.has(id)) { all.delete(id); shown.delete(id); }
    },
    // This phone's own racer has just made step n: everybody else makes it too.
    step(n) { for (const r of all.values()) on(r, n); },
    // Is anybody near enough to matter in the next moment?
    close(z) { for (const r of all.values()) { const g = row(r, r.to); if (r.hit || g && Math.abs(g.z - z) < 9) return true; } return false; },
    // Everybody within sight of `z` at step n, as the loose balls need to know them.
    bodies(z, n) { const out = []; for (const [id, r] of all) { const g = row(r, n); if (g && Math.abs(g.z - z) < 70) out.push({ seat: id, x: g.x, y: g.y, z: g.z, vz: g.vz, can: !(r.mode & MODE.clear), hurt: isHit(n, r.until) }); } return out; },
    // Forget the bumps this phone worked out itself, to work them out again with the latest news.
    clear() { for (const r of all.values()) r.hit = null; },
    // Is my racer, at step n, touching anybody? The server's own rule, so a bump shows at once and the server comes to the same answer.
    meet(p, n) {
      let hit = null; if (!canTouch(p, n)) return hit;
      const selfHit = isHit(n, until);
      netBodyA.seat = seat; netBodyA.x = p.x; netBodyA.y = p.y; netBodyA.z = p.z; netBodyA.grounded = p.grounded; netBodyA.hit = selfHit;
      for (const [id, r] of all) {
        const g = row(r, n); if (!g || r.mode & MODE.clear || Math.abs(g.z - p.z) >= KART.long || Math.abs(g.x - p.x) >= KART.wide || Math.abs(g.y - p.y) >= KART.high) continue;
        netBodyA.vx = p.vx; netBodyA.vz = p.vz;
        netBodyB.seat = id; netBodyB.x = g.x; netBodyB.y = g.y; netBodyB.z = g.z; netBodyB.vx = g.vx; netBodyB.vz = g.vz; netBodyB.grounded = !g.air; netBodyB.hit = isHit(n, r.until);
        const both = touch(netBodyA, netBodyB, n);
        if (!both) continue;
        p.vx = both[0].vx; p.vz = both[0].vz; const hits = r.hit ??= { from: n, path: new Array(SAVE) }; put(hits.path, n, { ...g, ...both[1] }); drive(hits.path, r, n, r.to);
        const way = Math.sign(g.x - p.x) || (seat < id ? 1 : -1); if (!r.bump || n > r.bump.n + 12) r.bump = { n, way }; hit = { n, way: -way, id };
      }
      return hit;
    },
    // `mine` counts this phone's steps and may be part of the way to the next. Gives id -> { at, from, next, r }.
    at(mine) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, (mine - last) * SIM.dt)), fade = Math.exp(-EASE * dt); last = mine;
      for (const [id, r] of all) {
        on(r, Math.ceil(mine));
        let s = shown.get(id);
        if (!s) { s = { r: null, at: { x: 0, y: 0, z: 0, vz: 0 }, next: null, from: { x: 0, y: 0, z: 0 } }; shown.set(id, s); }
        const at = place(r, mine, s.at);
        s.r = r;
        for (const k of PARTS) { r.off[k] *= fade; if (Math.abs(r.off[k]) < 0.004) r.off[k] = 0; at[k] += r.off[k]; }
        s.next = at; s.from.x = at.x; s.from.y = at.y; s.from.z = at.z - at.vz * 0.1; // as far as they go in a tenth of a second
      }
      return shown;
    },
  };
}

// The loose balls. This phone knocks them away itself, for its own racer and for the others it can see, and the server's word takes over when it
// comes. A ball that is about to hit my racer is one the server has already spoken of, so the flip starts at the same step for both.
export function makeBalls(others) {
  const play = makeBallPlay(); let seat = null, struck = 0;
  return {
    reset(mine = null) { play.clear(); seat = mine; struck = 0; },
    hear(rows, tick) { play.hear(rows ?? [], tick); },
    // My racer has just made step n, and so has everybody else. `until` is until when it is slowed by a hit. Says "hurt", "kick" or null.
    step(p, n, until) {
      const me = { seat, x: p.x, y: p.y, z: p.z, vz: p.vz, can: canTouch(p, n), hurt: isHit(n, until) }, them = others.bodies(p.z, n), all = () => [me, ...them];
      for (const q of them) play.step(q, n, all);
      const got = play.step(me, n, all, (f) => f.sure); if (!got) return null;
      if (got.hurt) struck = n; return got.hurt ? "hurt" : "kick";
    },
    // Until when my racer is slowed: what the server says, and a ball this phone has seen hit it at a step the server has not come to yet.
    until: (m) => struck > m.tick ? Math.max(m.impactUntil ?? 0, struck + HIT_TICKS) : m.impactUntil ?? 0,
    at: (i, n) => play.at(i, n),
  };
}

// News has come, about my racer or about the others. Take it in, go over the steps since the server's last word on my racer once more, and see where
// everybody is now. `p` is my racer at step `tick`. Returns null when nothing changed for it, or { p, tick }.
export function goOver(own, others, p, tick, hear) {
  others.hold(); hear(); others.clear(); const fix = own.check(p, tick, others); others.ease(); return fix;
}
