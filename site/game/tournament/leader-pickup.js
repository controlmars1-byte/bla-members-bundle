// In-game arcade pickup rules. The server supplies the roster, item collection,
// race tick, and authoritative impact callback.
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
      const hit = { shooter:racer.id, target:leader.id, firedAt:tick,
        from:{x:racer.sim.x ?? 0,z:racer.sim.z}, startY:(racer.sim.y ?? 0)+1, at:tick+WARNING_TICKS };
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
          bench(target, "leader-rocket", hit.shooter);
        }
      }
    },
    has: (id) => held.has(id),
    available: (id) => remaining.has(id),
    visible(racers, tick) {
      const byId=new Map(racers.map(r=>[r.id,r.sim]));
      return Array.from(incoming.values()).flatMap(hit => {
        const target=byId.get(hit.target);
        if (!target || target.finished) return [];
        const k=Math.min(1,Math.max(0,(tick-hit.firedAt)/(hit.at-hit.firedAt)));
        const endY=(target.y ?? 0)+1, top=Math.max(hit.startY,endY)+9;
        const y=k<.2 ? hit.startY+(top-hit.startY)*(k/.2) : k>.8 ? endY+(top-endY)*((1-k)/.2) : top;
        return [{ target:hit.target, from:{...hit.from},
          x:hit.from.x+((target.x ?? 0)-hit.from.x)*Math.min(1,Math.max(0,(k-.2)/.6)),
          z:hit.from.z+(target.z-hit.from.z)*Math.min(1,Math.max(0,(k-.2)/.6)),
          y, pitch:k<.2?0:k>.8?Math.PI:Math.PI/2 }];
      });
    },
    remaining: () => remaining.size,
  };
}
