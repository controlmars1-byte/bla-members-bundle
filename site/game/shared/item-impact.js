// A hit is a timed speed penalty, never a checkpoint reset.
export const HIT_TICKS = 120;
export const SLOW_TICKS = 72; // the laser
export function applyItemImpact(seat, tick) {
  if (!seat || seat.dnf || seat.sim.falling || seat.sim.finished || tick < (seat.impactUntil ?? 0)) return false;
  seat.impactUntil = tick + HIT_TICKS;
  return true;
}
// Rotation is presentation only. Finish exactly one turn, then return to neutral.
export function impactPose(until, tick) {
  const age = tick - (until - HIT_TICKS);
  if (!until || age < 0 || age >= 42) return { angle:0, lift:0 };
  const u=age/42;
  return { angle:-2*Math.PI*u, lift:1.7*Math.sin(Math.PI*u) };
}
