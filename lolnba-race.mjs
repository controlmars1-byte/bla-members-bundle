import { randomUUID } from 'node:crypto';
import { CHARACTERS } from './site/game/shared/characters.js';
import { HEAT_MS, makeHeat } from './lolnba-heat.mjs';

export const CAPACITY = 100, LOUNGE_MS = 60000, COUNTDOWN_MS = 15000;
// Someone racing alone does not need the full minute between rounds.
export const SOLO_LOUNGE_MS = 20000;
// A round that is due waits this long for the save check. Between rounds it asks again, this many times, before the race is stopped.
export const SAVE_WAIT_MS = 5000, SAVE_TRIES = 8;
export const CUTS = Object.freeze([50, 30, 20, 3]);
const themes = ['Streetball City', 'Midnight Marina', 'Solar Circuit', 'Polar Crown'];
const avatars = new Set(CHARACTERS.map(c => c.id));

export function createRace({ now = Date.now, heatFactory = makeHeat } = {}) {
  const waiting = new Map(), listeners = new Set();
  let members = new Map(), round = null, level = 0, deadline = null, raceId = null, seats = 0;
  // One shared race. Until somebody has been knocked out, newcomers come in at the next round instead of waiting for the end.
  // The final is only for people who raced their way there.
  let open = true;
  // The site's own check that results can be saved right now, asked as each countdown ends. No yes, no start.
  let gate = null, asked = null, tries = 0;
  const refused = [];
  // Which place on the start line a member will have, if nobody else comes or goes: [place, how many].
  const grid = uid => { const list = [...(level ? members : waiting).keys()].slice(0, CAPACITY); return [list.indexOf(uid), list.length]; };
  const canJoinNext = () => open && level > 0 && (round ? level + 1 : level) < CUTS.length;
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
        : state === 'queued' && !level && [...waiting.keys()].indexOf(uid) < CAPACITY ? estimatedNext() : null; // joining a race under way: known once they are in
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
    if (!waiting.size) deadline = null; // one member is enough to start
    else deadline ??= at + COUNTDOWN_MS;
  }
  function admit() {
    for (const [uid, entry] of waiting) {
      if (members.size === CAPACITY) break;
      members.set(uid, { uid, ...entry, seat: ++seats });
      waiting.delete(uid);
    }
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
      seats = 0; open = true;
      admit();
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
  function due(at) {
    if (!gate) return begin(at);
    if (asked?.deadline !== deadline) {
      const mine = asked = { deadline, at, ok: null };
      Promise.resolve().then(gate).then(ok => { mine.ok = ok === true; }, () => { mine.ok = false; });
    }
    if (asked.ok === null && at - asked.at < SAVE_WAIT_MS) return; // the clock waits at zero
    const ok = asked.ok;
    asked = null;
    if (ok) { tries = 0; begin(at); return; }
    // Nobody starts a round whose tokens could be lost. A race under way waits and asks again; a new one goes back to the lobby.
    if (level && ++tries < SAVE_TRIES) { deadline = at + COUNTDOWN_MS; return; }
    refused.push(...members.keys(), ...waiting.keys());
    members.clear(); waiting.clear();
    level = tries = 0;
    deadline = raceId = null;
  }
  function listenerError() { console.error('Race start subscriber failed'); }

  function settle(at) {
    const ranked = round.ranked();
    const top = new Set(ranked.slice(0, CUTS[level-1]));
    const podium = level === CUTS.length ? ranked.slice(0, 3).map(r => r.seat) : [];
    // The first three for the results screen: seats and karts only, never a member ID.
    const best = ranked.slice(0, 3).map(r => ({ seat: r.seat, avatar: r.avatar, time: r.sim.finishTime ?? null, metres: Math.floor(r.sim.z) }));
    for (const p of round.racers) {
      if (!members.has(p.uid)) continue;
      const advanced = level < CUTS.length && top.has(p);
      result.push({ uid: p.uid, raceId, level, place: ranked.indexOf(p) + 1 || null, podium,
        advanced, tokens: p.hits + p.collected.size, top: best, time: p.sim.finishTime ?? null, metres: Math.floor(p.sim.z), field: round.racers.length });
      if (!advanced) members.delete(p.uid);
    }
    round = null;
    if (ranked.length > CUTS[level-1]) open = false;
    if (members.size) {
      level++;
      if (canJoinNext()) admit();
      deadline = at + (members.size === 1 ? SOLO_LOUNGE_MS : LOUNGE_MS);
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
    } else if (deadline != null && at >= deadline) due(at);
  }

  return {
    clock, advance,
    get heat() { return round; },
    get id() { return raceId; },
    get resting() { return !round && !level && deadline == null; }, // nothing is running and nothing is about to start
    drain() { return result.splice(0); },
    startWhen(fn) { gate = fn; },
    refused() { return refused.splice(0); },
    // `live` means this member's page sends the step number with its controls, so it can be driven step for step with it.
    join(uid, avatar, live = false) {
      if (!uid || !avatars.has(avatar)) return false;
      advance();
      if (members.has(uid) || waiting.has(uid)) return true;
      if (waiting.size >= 500) return false;
      waiting.set(uid, { avatar, live });
      if (canJoinNext() && !round) { // between rounds: straight in, with the full minute for everyone to get ready
        const alone = members.size === 1;
        admit();
        if (alone && members.size > 1) deadline = Math.max(deadline, now() + COUNTDOWN_MS);
        return true;
      }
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
        held: tries > 0, grid: grid(uid), phase: round ? 'race' : level ? 'lounge' : deadline ? 'countdown' : 'waiting',
        next: estimatedNext(), joinsNext: canJoinNext() && waiting.has(uid) && members.size < CAPACITY, deadline, seat: members.get(uid)?.seat ?? null };
    },
  };
}

// One owner in the existing single Node web process. Only server modules import this.
export const siteRace = createRace();
export const raceClock = siteRace.clock;
