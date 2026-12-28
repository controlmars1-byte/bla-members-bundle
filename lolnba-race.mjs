import { randomUUID } from 'node:crypto';
import { CHARACTERS } from './site/game/shared/characters.js';
import { HEAT_MS, makeHeat } from './lolnba-heat.mjs';

export const CAPACITY = 100, LOUNGE_MS = 60000, COUNTDOWN_MS = 15000;
export const CUTS = Object.freeze([50, 30, 20, 3]);
const themes = ['Streetball City', 'Midnight Marina', 'Solar Circuit', 'Polar Crown'];
const avatars = new Set(CHARACTERS.map(c => c.id));

export function createRace({ now = Date.now, heatFactory = makeHeat } = {}) {
  const waiting = new Map(), listeners = new Set();
  let members = new Map(), round = null, level = 0, deadline = null, raceId = null;
  const result = [];
  const stateOf = uid => members.has(uid) ? 'racing' : waiting.has(uid) ? 'queued' : 'idle';
  const estimatedNext = () => {
    if (!level) return deadline;
    const end = round ? deadline : deadline + HEAT_MS;
    return end + (CUTS.length - level) * (LOUNGE_MS + HEAT_MS) + COUNTDOWN_MS;
  };
  const clock = Object.freeze({
    forMember(uid) {
      const state = stateOf(uid), at = now();
      const startsAt = state === 'racing' ? round?.startedAt ?? deadline
        : state === 'queued' && !level && [...waiting.keys()].indexOf(uid) < CAPACITY ? estimatedNext() : null;
      return Object.freeze({ state, raceId: state === 'racing' ? raceId : null, now: at,
        startsAt, msToRace: startsAt == null ? null : Math.max(0, startsAt - at) });
    },
    onStart(fn) {
      if (typeof fn !== 'function') throw new TypeError('Listener required');
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  });

  function schedule(at) {
    if (level) return;
    if (waiting.size < 2) deadline = null;
    else deadline ??= at + COUNTDOWN_MS;
  }
  function leave(uid) {
    waiting.delete(uid);
    const p = round?.seats.get(uid);
    if (p) p.dnf = true;
    members.delete(uid);
    schedule(now());
  }
  function begin(at) {
    if (!level) {
      for (const [uid, avatar] of waiting) {
        if (members.size === CAPACITY) break;
        members.set(uid, { uid, avatar, seat: members.size + 1 });
        waiting.delete(uid);
      }
      level = 1;
    }
    raceId = randomUUID();
    deadline = at + HEAT_MS;
    round = heatFactory([...members.values()], at);
    for (const uid of members.keys()) {
      const event = Object.freeze({ uid, raceId, startsAt: at });
      for (const fn of listeners) {
        try { Promise.resolve(fn(event)).catch(listenerError); }
        catch { listenerError(); }
      }
    }
  }
  function listenerError() { console.error('Race start subscriber failed'); }

  function settle(at) {
    const ranked = round.ranked();
    const top = new Set(ranked.slice(0, CUTS[level-1]));
    const podium = level === CUTS.length ? ranked.slice(0, 3).map(r => r.seat) : [];
    // The first three for the results screen: seats and karts only, never a member ID.
    const best = ranked.slice(0, 3).map(r => ({ seat: r.seat, avatar: r.avatar, time: r.sim.finishTime }));
    for (const p of round.racers) {
      if (!members.has(p.uid)) continue;
      const advanced = level < CUTS.length && top.has(p);
      result.push({ uid: p.uid, raceId, level, place: ranked.indexOf(p) + 1 || null, podium,
        advanced, tokens: p.hits + p.collected.size, top: best, time: p.sim.finishTime ?? null, field: round.racers.length });
      if (!advanced) members.delete(p.uid);
    }
    round = null;
    if (members.size) {
      level++;
      deadline = at + LOUNGE_MS;
    } else {
      level = 0;
      deadline = raceId = null;
      schedule(at);
    }
  }
  function advance(at = now()) {
    if (round) {
      round.advance(at);
      if (at >= deadline || round.racers.every(r => r.dnf || r.sim.finished)) settle(at);
    } else if (level && !members.size) {
      level = 0;
      deadline = raceId = null;
      schedule(at);
    } else if (deadline != null && at >= deadline) begin(at);
  }

  return {
    clock, advance,
    get heat() { return round; },
    get id() { return raceId; },
    drain() { return result.splice(0); },
    join(uid, avatar) {
      if (!uid || !avatars.has(avatar)) return false;
      advance();
      if (members.has(uid) || waiting.has(uid)) return true;
      if (waiting.size >= 500) return false;
      waiting.set(uid, avatar);
      schedule(now());
      return true;
    },
    leave,
    control(uid, m) {
      if (!round || !members.has(uid) || m?.raceId !== raceId || now() >= deadline) return false;
      return round.control(uid, m);
    },
    view(uid) {
      const info = clock.forMember(uid);
      return { ...info, t: 'lobby', level, theme: themes[Math.max(0, level-1)],
        active: members.size, waiting: waiting.size, queue: [...waiting.keys()].indexOf(uid) + 1,
        phase: round ? 'race' : level ? 'lounge' : deadline ? 'countdown' : 'waiting',
        next: estimatedNext(), deadline, seat: members.get(uid)?.seat ?? null };
    },
  };
}

// One owner in the existing single Node web process. Only server modules import this.
export const siteRace = createRace();
export const raceClock = siteRace.clock;
