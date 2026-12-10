// Presentation only. The authoritative room snapshot and all player inputs
// remain unchanged, and positions never extrapolate past a recorded snapshot.
const INITIAL_INTERVAL_MS = 75;
const MAX_SAMPLES = 8;
const MIN_BUFFER = 92;
const MAX_BUFFER = 240;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

export function makeRacePlayback(stepMs) {
  let samples = [];
  let identity = null;
  let interval, jitter, cursor, lastFrame, lastCadence;
  const reset = () => {
    samples = [];
    identity = null; interval = INITIAL_INTERVAL_MS; jitter = 0;
    cursor = null; lastFrame = null; lastCadence = null;
  };
  reset();

  function push(view, receivedAt) {
    const room = view?.room;
    if (!room || room.phase !== "race" || !Number.isFinite(room.tick) || !Number.isFinite(receivedAt)) {
      reset();
      return false;
    }
    const key = room.id + ":" + room.round?.number;
    if (identity !== key) { reset(); identity = key; }
    const previous = samples.at(-1);
    if (previous && room.tick < previous.view.room.tick) return false;
    const next = {
      view, receivedAt, serverAt: room.tick * stepMs,
      racers: new Map(room.racers.map(r => [r.id, r])),
      rockets: new Map(room.rockets.map(r => [r.target, r])),
      colours: new Map(view.avatars.map(a => [a.id, a.colour])),
      avatarIds: new Map(room.roster.map(m => [m.id, m.avatar])),
    };
    if (previous && room.tick === previous.view.room.tick) {
      // Same-tick action responses may update holdings; don't reset the clock
      // or feed them into network cadence.
      next.receivedAt = previous.receivedAt;
      samples[samples.length - 1] = next;
      return true;
    }
    if (previous) {
      const observed = clamp(receivedAt - previous.receivedAt, 32, 350);
      const delta = Math.abs(observed - (lastCadence ?? observed));
      interval += (observed - interval) * .25;
      jitter += (delta - jitter) * .22;
      lastCadence = observed;
    }
    samples.push(next);
    if (samples.length > MAX_SAMPLES) samples.shift();
    return true;
  }

  function sample(now, immediate = false) {
    const first = samples[0], newest = samples.at(-1);
    if (!newest || !Number.isFinite(now)) return null;
    const cushion = clamp(interval * 1.2 + jitter * .95, MIN_BUFFER, MAX_BUFFER);
    const target = clamp(newest.serverAt + Math.max(0, now - newest.receivedAt) - cushion, first.serverAt, newest.serverAt);
    if (immediate) {
      // Reduced motion retains the site's existing direct-pose behavior.
      cursor = newest.serverAt; lastFrame = now;
    } else if (cursor === null || lastFrame === null || now - lastFrame > 750) {
      cursor = Math.max(cursor ?? first.serverAt, target);
      lastFrame = now;
    } else {
      const dt = clamp(now - lastFrame, 0, 100);
      const rate = clamp(1 + (target - cursor - dt) / 180, .72, 1.22);
      // Don't drain the observed buffer during startup or late packets.
      cursor = Math.max(cursor, Math.min(cursor + dt * rate, target + 12, newest.serverAt));
      lastFrame = now;
    }
    cursor = clamp(cursor, first.serverAt, newest.serverAt);
    if (cursor >= newest.serverAt || samples.length === 1) return { current: newest, prior: null, k: 1, ms: newest.serverAt };
    for (let i=1;i<samples.length;i++) {
      const prior=samples[i-1], current=samples[i];
      if (cursor <= current.serverAt)
        return { prior, current, k: (cursor-prior.serverAt)/(current.serverAt-prior.serverAt), ms:cursor };
    }
    return { current: newest, prior: null, k: 1, ms: newest.serverAt };
  }
  return { push, sample, reset };
}
