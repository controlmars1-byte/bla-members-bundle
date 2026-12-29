// In-game arcade pickup rules. The server supplies the roster, item collection,
// race tick, and authoritative impact callback.
import { activeLeader } from "./race-ranking.js";
import { FLIGHT_TICKS, rocketAt } from "../shared/rocket-flight.js";
export const ROCKET_PICKUP_LIMIT = 10;

// `always` lands a rocket on a racer who is falling at that moment too, instead of wasting it.
export function makeLeaderPickupRound({ bench, showLock = () => {}, always = false }) {
  const remaining = new Set(Array.from({length:ROCKET_PICKUP_LIMIT},(_,i)=>i+1));
  const held = new Set(), incoming = new Map();
  // Whoever is in first, unless that is the racer holding it or another rocket is already on its way there.
  function targetFor(racer, racers) {
    const leader = activeLeader(racers);
    return leader && leader.id !== racer.id && !incoming.has(leader.id) ? leader : null;
  }
  return {
    canFire: (racer, racers) => held.has(racer.id) && !racer.sim.falling && !!targetFor(racer, racers),
    // Call only after the existing server-side collision checks accept the pickup.
    collect(racer, pickup) {
      if (!racer || racer.bot || racer.dnf || racer.sim.finished ||
          racer.sim.falling || held.has(racer.id) || !remaining.delete(pickup)) return false;
      held.add(racer.id);
      return true;
    },
    fire(racer, racers, tick) {
      const leader = racer && targetFor(racer, racers);
      if (!leader || racer.bot || racer.dnf || racer.sim.finished || racer.sim.falling || !held.delete(racer.id)) return null;
      const hit = { shooter:racer.id, target:leader.id, firedAt:tick,
        from:{x:racer.sim.x ?? 0,z:racer.sim.z}, startY:(racer.sim.y ?? 0)+1, at:tick+FLIGHT_TICKS };
      incoming.set(hit.target, hit);
      showLock({...hit});
      return {...hit};
    },
    resolve(racers, tick) {
      for (const [id, hit] of incoming) {
        if (hit.at>tick) continue;
        incoming.delete(id);
        const target = racers.find(r => r.id===id);
        if (target && !target.dnf && !target.sim.finished && (always || !target.sim.falling)) {
          bench(target, "leader-rocket", hit.shooter);
        }
      }
    },
    has: (id) => held.has(id),
    flying: () => [...incoming.values()],
    available: (id) => remaining.has(id),
    visible(racers, tick) {
      const byId=new Map(racers.map(r=>[r.id,r.sim]));
      return Array.from(incoming.values()).flatMap(hit => {
        const target=byId.get(hit.target);
        if (!target || target.finished) return [];
        const k=Math.min(1,Math.max(0,(tick-hit.firedAt)/(hit.at-hit.firedAt)));
        return [{ target:hit.target, from:{...hit.from}, ...rocketAt(hit.from, hit.startY, target, k) }];
      });
    },
    remaining: () => remaining.size,
  };
}
