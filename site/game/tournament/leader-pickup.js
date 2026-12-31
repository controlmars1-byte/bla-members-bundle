// In-game arcade pickup rules. The server supplies the roster, item collection,
// race tick, and authoritative impact callback.
import { activeLeader } from "./race-ranking.js";
import { FLIGHT_TICKS, rocketAt } from "../shared/rocket-flight.js";
export const ROCKET_PICKUP_LIMIT = 10;

// A rocket with nobody to lock on to flies here instead: up into the air and down on an empty spot.
export const WILD_TARGET = -1;
// `always` lands a rocket on a racer who is falling at that moment too, instead of wasting it.
// `wild` launches a rocket that has no target (solo, or every rival is out) into the air, spent once and harmless.
export function makeLeaderPickupRound({ bench, showLock = () => {}, always = false, wild = false, wildRoll = Math.random }) {
  const remaining = new Set(Array.from({length:ROCKET_PICKUP_LIMIT},(_,i)=>i+1));
  const held = new Map(), incoming = new Set();
  // In the online heat, the leading rival is second when the shooter leads.
  function targetFor(racer, racers) {
    if (always) return activeLeader(racers.filter(r => r.id !== racer.id));
    const leader = activeLeader(racers);
    return leader && leader.id !== racer.id && ![...incoming].some(hit => hit.target === leader.id) ? leader : null;
  }
  function fire(racer, racers, tick, automatic = false) {
    if (!racer || racer.bot || racer.dnf || racer.sim.finished || (!automatic && racer.sim.falling) || !held.has(racer.id)) return null;
    const leader = targetFor(racer, racers);
    if (!leader && !wild) return null;
    held.delete(racer.id);
    const from = {x:racer.sim.x ?? 0,z:racer.sim.z}, startY = (racer.sim.y ?? 0)+1;
    const hit = { shooter:racer.id, target:leader ? leader.id : WILD_TARGET, firedAt:tick, from, startY, at:tick+FLIGHT_TICKS };
    // Nobody to hit: a random spot to the side and ahead, high in the air. It lands on nobody.
    if (!leader) hit.land = { x: Math.round((wildRoll() * 2 - 1) * 10 * 100) / 100, y: 4, z: Math.round((from.z + 18 + wildRoll() * 22) * 100) / 100 };
    incoming.add(hit);
    if (leader) showLock({...hit});
    return {...hit};
  }
  return {
    canFire: (racer, racers) => held.has(racer.id) && !racer.sim.falling && !!targetFor(racer, racers),
    // Call only after the existing server-side collision checks accept the pickup.
    collect(racer, pickup, deadline = Infinity) {
      if (!racer || racer.bot || racer.dnf || racer.sim.finished ||
          racer.sim.falling || held.has(racer.id) || !remaining.delete(pickup)) return false;
      held.set(racer.id, deadline);
      return true;
    },
    deadline: id => held.get(id),
    fire,
    resolve(racers, tick) {
      for (const [id, deadline] of held) {
        if (tick < deadline) continue;
        // A manual launch consumes the same charge. No queued shot survives
        // a lost opponent, disconnect, or the end of the three-second window.
        fire(racers.find(r => r.id === id), racers, tick, true);
        held.delete(id);
      }
      for (const hit of incoming) {
        if (hit.at>tick) continue;
        incoming.delete(hit);
        if (hit.target === WILD_TARGET) continue; // spent in the air: no hit, no award, no refund
        const target = racers.find(r => r.id===hit.target);
        if (target && !target.dnf && !target.sim.finished && (always || !target.sim.falling)) {
          bench(target, "leader-rocket", hit.shooter);
        }
      }
    },
    has: (id) => held.has(id),
    flying: () => [...incoming],
    available: (id) => remaining.has(id),
    visible(racers, tick) {
      const byId=new Map(racers.map(r=>[r.id,r.sim]));
      return Array.from(incoming).flatMap(hit => {
        const target=hit.land ?? byId.get(hit.target);
        if (!target || target.finished) return [];
        const k=Math.min(1,Math.max(0,(tick-hit.firedAt)/(hit.at-hit.firedAt)));
        return [{ target:hit.target, from:{...hit.from}, ...rocketAt(hit.from, hit.startY, target, k) }];
      });
    },
    remaining: () => remaining.size,
  };
}
