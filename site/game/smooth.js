// Smooth movement on any screen.
// The race always moves in steps of 1/60 of a second, the same for everybody. Screens draw 60, 90 or 120 times a second, and a busy phone
// misses some. Showing "the latest step" would then move the world by no steps, one or two from picture to picture, which looks like juddering.

// Where the racer is at the moment of a picture: on the way from the step before to the latest one.
const PARTS = ["x", "y", "z", "facing"], FAR = 6;
export function makeGlide() {
  const before = {}, shown = {}, off = { x: 0, y: 0, z: 0 }; let known = false;
  const take = (p) => { for (const k of PARTS) before[k] = p[k]; known = true; };
  return {
    shown,
    before: take, // call just before every step
    // A new run, or a move that is not a movement: start again from here.
    reset(p) { take(p); off.x = off.y = off.z = 0; for (const k of PARTS) shown[k] = p[k]; },
    // The server put the racer somewhere slightly different. Ease over to it instead of jumping.
    correct(p) { const dx = shown.x - p.x, dy = shown.y - p.y, dz = shown.z - p.z; this.reset(p); if (Math.hypot(dx, dy, dz) < 12) { off.x = dx; off.y = dy; off.z = dz; } },
    // The same step again, worked out better: the movement goes on as it was and the difference is eased away.
    shift(from, to) { if (Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) >= 12) return this.reset(to); for (const k in off) { before[k] += to[k] - from[k]; off[k] += from[k] - to[k]; } },
    // `share` is how much of the next step has already passed, from 0 to 1.
    at(p, share, dt = 0) {
      const jump = !known || Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z) > FAR, fade = Math.exp(-5 * dt);
      for (const k of PARTS) shown[k] = jump || k === "facing" && Math.abs(p[k] - before[k]) > 1 ? p[k] : before[k] + (p[k] - before[k]) * share;
      for (const k in off) { off[k] *= fade; if (Math.abs(off[k]) < 0.004) off[k] = 0; shown[k] += off[k]; }
      return shown;
    },
  };
}

// Moves the camera after a point that went evenly from `from` to `to` during dt. The distance it trails by is the same at any frame rate.
const PULL = 7.32;
export function trail(rig, from, to, dt) {
  if (dt <= 0) return rig;
  const keep = Math.exp(-PULL * dt), over = 1 / (PULL * dt);
  for (const k of ["x", "y", "z"]) { const lag = (to[k] - from[k]) * over; rig[k] = to[k] - lag + (rig[k] - from[k] + lag) * keep; }
  return rig;
}

// Which screen refreshes to draw on. A phone that cannot fill a 120-a-second screen looks rough at seventy-something; a steady 60 looks smooth.
export function makePacer() {
  const gaps = []; let last = null, drawn = -Infinity, refresh = 0, weak = false, seen = 0;
  const twice = () => refresh > 0 && refresh < 9.6; // only where every second refresh is still about 60 a second
  return {
    get refresh() { return refresh; }, get half() { return weak && twice(); },
    // True when this refresh should be drawn. `busy` is false in the lobby, which never needs more than 60.
    due(now, busy = true) {
      const gap = last === null ? 0 : now - last; last = now;
      if (gap > 3 && gap < 100) { gaps.push(gap); if (gaps.length > 90) gaps.shift(); seen++; }
      if (gaps.length >= 45 && seen % 15 === 0) {
        refresh = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.2)];
        if (busy && !weak && twice()) weak = gaps.slice(-45).filter((g) => g < refresh * 1.5).length < 40;
      }
      if ((weak || !busy) && twice() && now - drawn < refresh * 1.5) return false;
      drawn = now; return true;
    },
  };
}

// Fewer dots before fewer frames: steps the sharpness down while pictures keep arriving late, never more than once a second.
export function makeSharpness({ top, floor = 1, apply }) {
  let now = top, late = 0, all = 0, since = 0;
  apply(now);
  return {
    get value() { return now; },
    set(value) { now = value; late = all = since = 0; apply(now); },
    sample(ms, wanted) {
      if (!(ms > 0) || ms > 250) return;
      all++; since += ms; if (ms > wanted * 1.35) late++;
      if (since < 1000) return;
      if (late / all > 0.12 && now > floor) { now = Math.max(floor, Math.round((now - 0.2) * 100) / 100); apply(now); }
      late = all = since = 0;
    },
  };
}

// Writing the same words again still makes a phone redo its layout, so only write what changed.
export function writer() {
  const kept = new Map();
  return (el, text) => { if (kept.get(el) !== text) { kept.set(el, text); el.textContent = text; } };
}
