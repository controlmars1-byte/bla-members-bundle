// In-game arcade pickup rules. The server supplies the roster, item collection,
// race tick, and existing in-game bench callback.
import { activeLeader } from "./race-ranking.js";
export const ROCKET_PICKUP_LIMIT = 10;
const WARNING_TICKS = 50;

export function makeLeaderPickupRound({ bench, showLock = () => {} }) {
  const remaining = new Set(Array.from({length:ROCKET_PICKUP_LIMIT},(_,i)=>i+1));
  const held = new Set(), incoming = new Map();
  return {
    // Call only after the existing server-side collision checks accept the pickup.
    collect(racer, pickup) {
      if (!racer || racer.bot || racer.dnf || racer.sim.finished ||
          racer.sim.falling || held.has(racer.id) || !remaining.delete(pickup)) return false;
      held.add(racer.id);
      return true;
    },
    fire(racer, racers, tick) {
      const leader = activeLeader(racers);
      if (!leader || !racer || racer.bot || racer.dnf || racer.sim.finished || racer.sim.falling ||
          leader.id===racer.id || incoming.has(leader.id) || !held.delete(racer.id)) return null;
      const hit = { shooter:racer.id, target:leader.id, at:tick+WARNING_TICKS };
      incoming.set(hit.target, hit);
      showLock({...hit});
      return {...hit};
    },
    resolve(racers, tick) {
      for (const [id, hit] of incoming) {
        if (hit.at>tick) continue;
        incoming.delete(id);
        const target = racers.find(r => r.id===id);
        if (target && !target.dnf && !target.sim.finished && !target.sim.falling) {
          bench(target, "leader-rocket");
        }
      }
    },
    remaining: () => remaining.size,
  };
}
