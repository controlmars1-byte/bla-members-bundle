// Server-authoritative laser and turtle item rules for a single race.
// Call collect/fire only after validating the session and authoritative roster.
export const LASER_SLOW_TICKS = 48;
export const TURTLE_FLIGHT_TICKS = 36;
export const TURTLE_LANE_LIMIT = 13.5;
const LASER_LIMIT = 1;
const TURTLE_PICKUPS = 20;

export function createRaceItems({ racers, onSlow = () => {}, onBench = () => {} }) {
  const byId = new Map(racers.map(racer => [racer.id, racer]));
  const inventory = new Map(racers.map(racer => [racer.id, { laser: 1, turtle: 0 }]));
  const usedPickups = new Set();
  const projectiles = new Map();

  function validOpponent(shooterId, targetId) {
    const shooter = byId.get(shooterId);
    const target = byId.get(targetId);
    if (!shooter || !target || shooterId === targetId) return null;
    if (shooter.dnf || shooter.sim.finished || shooter.sim.falling ||
        target.dnf || target.sim.finished || target.sim.falling) return null;
    return { shooter, target };
  }

  return Object.freeze({
    collectTurtle(shooterId, pickupId) {
      const racer = byId.get(shooterId);
      const stock = inventory.get(shooterId);
      if (!racer || !stock || racer.minion || racer.dnf || racer.sim.finished ||
          racer.sim.falling || !Number.isSafeInteger(pickupId) ||
          pickupId < 1 || pickupId > TURTLE_PICKUPS || usedPickups.has(pickupId)) return false;
      usedPickups.add(pickupId);
      stock.turtle++;
      return true;
    },
    fire(shooterId, targetId, weapon, tick) {
      if (!Number.isSafeInteger(tick) || tick < 0) return false;
      const pair = validOpponent(shooterId, targetId);
      const stock = inventory.get(shooterId);
      if (!pair || !stock || !Object.hasOwn(stock, weapon) || stock[weapon] < 1) return false;
      stock[weapon]--;
      if (weapon === "laser") {
        onSlow(pair.target, tick + LASER_SLOW_TICKS, "laser");
        return true;
      }
      const id = `${shooterId}:${tick}:${projectiles.size}`;
      projectiles.set(id, {
        id, shooterId, targetId, firedAt: tick,
        fromX: pair.shooter.sim.x, fromZ: pair.shooter.sim.z,
        x: pair.shooter.sim.x, z: pair.shooter.sim.z,
        direction: Math.sign(pair.target.sim.x - pair.shooter.sim.x) || 1,
        bounces: 0,
      });
      return true;
    },
    step(tick) {
      for (const [id, shot] of projectiles) {
        const target = byId.get(shot.targetId);
        if (!target || target.dnf || target.sim.finished || target.sim.falling) {
          projectiles.delete(id);
          continue;
        }
        const elapsed = tick - shot.firedAt;
        const progress = Math.min(1, elapsed / TURTLE_FLIGHT_TICKS);
        const desiredX = shot.fromX + (target.sim.x - shot.fromX) * progress;
        shot.x = Math.max(-TURTLE_LANE_LIMIT,
          Math.min(TURTLE_LANE_LIMIT, shot.x + shot.direction * 1.2));
        if (shot.x === -TURTLE_LANE_LIMIT || shot.x === TURTLE_LANE_LIMIT) {
          shot.direction *= -1;
          shot.bounces++;
        }
        shot.z = shot.fromZ + (target.sim.z - shot.fromZ) * progress;
        if (elapsed >= TURTLE_FLIGHT_TICKS) {
          projectiles.delete(id);
          onBench(target, "turtle");
        } else if (Math.abs(shot.x - desiredX) < 1.5) {
          shot.direction = Math.sign(target.sim.x - shot.x) || shot.direction;
        }
      }
    },
    inventory(racerId) {
      const stock = inventory.get(racerId);
      return stock ? { ...stock } : null;
    },
    visible() {
      return [...projectiles.values()].map(shot => ({ ...shot }));
    },
    remainingPickups() {
      return TURTLE_PICKUPS - usedPickups.size;
    },
  });
}
