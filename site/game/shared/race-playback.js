// Presentation only. The authoritative room snapshot and all player inputs
// remain unchanged, and positions never extrapolate past a recorded snapshot.
const MAX_SAMPLES = 8;
const MIN_BUFFER = 145;
const MAX_BUFFER = 325;
const NETWORK_RESERVE = 65;
const MAX_FRAME_STEP = 50;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

export function makeRacePlayback(stepMs) {
  let samples = [];
  let identity = null;
  let cushion, receiveOffset, cursor, lastFrame;
  const reset = () => {
    samples = [];
    identity = null; cushion = MIN_BUFFER; receiveOffset = 0;
    cursor = null; lastFrame = null;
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
    samples.push(next);
    if (samples.length > MAX_SAMPLES) {
      // Keep the active lower bound during a burst of queued replies.
      if (cursor !== null && samples[0].serverAt <= cursor && cursor < samples[1].serverAt) samples.splice(1,1);
      else samples.shift();
    }
    const offsets = samples.map(s => s.receivedAt - s.serverAt).sort((a,b) => a-b);
    // Estimate arrival clock from multiple observations, not the last packet.
    // Lower-quartile offset rejects positive spikes without anchoring forever
    // to a lucky early packet or assuming the server always ticks at 60 Hz.
    const observedOffset = offsets[Math.floor((offsets.length-1)*.25)];
    receiveOffset = previous ? receiveOffset + clamp(observedOffset-receiveOffset,-30,30)*.65 : observedOffset;
    const gaps = samples.slice(1).map((s,i) => s.receivedAt-samples[i].receivedAt).sort((a,b) => a-b);
    if (gaps.length) {
      const reserve = clamp(gaps[Math.floor(gaps.length*.75)]+45,MIN_BUFFER,MAX_BUFFER);
      cushion += (reserve-cushion)*(reserve>cushion ? .55 : .16);
    }
    return true;
  }

  function sample(now, immediate = false) {
    const first = samples[0], newest = samples.at(-1);
    if (!newest || !Number.isFinite(now)) return null;
    const target = clamp(now - receiveOffset - cushion, first.serverAt, newest.serverAt);
    if (immediate) {
      // Reduced motion retains the site's existing direct-pose behavior.
      cursor = newest.serverAt; lastFrame = now;
    } else if (cursor === null || lastFrame === null || now - lastFrame > 750) {
      cursor = Math.max(cursor ?? first.serverAt, target);
      lastFrame = now;
    } else {
      const dt = clamp(now - lastFrame, 0, MAX_FRAME_STEP);
      const reserve = newest.serverAt - cursor;
      const tracking = clamp(1 + (target - cursor - dt) / 240,.60,1.12);
      // Slow down before the known frontier rather than repeatedly arriving
      // at it early and freezing. A long outage still settles on a real pose.
      const nearEdge = clamp(reserve/NETWORK_RESERVE,0,1);
      const delta = dt*Math.min(tracking,nearEdge*1.25);
      const next = Math.max(cursor,Math.min(cursor+delta,target+18,newest.serverAt));
      cursor = reserve<.5 && target>=newest.serverAt ? newest.serverAt : next;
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

// Auto-run has no ordinary backward movement. Preserve actual knockback and
// the fall-to-respawn cut, but don't mistake a large legal forward interval
// (late polls or a spring shortcut) for a teleport. Only show the new pose
// after the replay clock reaches its authoritative tick.
export function racerPoseMode(prior, current, progress) {
  if (!prior || progress >= 1) return "current";
  return prior.falling && !current.falling || current.z < prior.z ? "prior" : "blend";
}

// Match the existing 25% lerp at 60 Hz, without making pursuit progressively
// lazier when the phone renders fewer frames. A long main-thread stall stays
// bounded; new rounds, reduced motion and real resets still snap at the caller.
export function raceChaseBlend(elapsedMs) {
  const frameMs = Number.isFinite(elapsedMs) ? clamp(elapsedMs,0,100) : 0;
  return 1 - .75 ** (frameMs/(1000/60));
}
