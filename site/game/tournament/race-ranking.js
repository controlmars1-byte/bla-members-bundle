// Presentation uses the server's race state, never the order of client updates.
const eligible = r => r?.sim && !r.dnf && !r.sim.finished
  && Number.isFinite(r.sim.z) && !r.sim.falling;
function raceOrder(a, b) {
  return b.sim.z-a.sim.z || a.seat-b.seat || a.id.localeCompare(b.id);
}
export const activeLeader = racers => racers.filter(eligible).sort(raceOrder)[0] ?? null;

export function humanStandings(racers) {
  const humans = racers.filter(r => !r.bot && r.sim && Number.isFinite(r.sim.z)).sort((a,b) => {
    if (Boolean(a.dnf) !== Boolean(b.dnf)) return a.dnf ? 1 : -1;
    if (Boolean(a.sim.finished) !== Boolean(b.sim.finished)) return a.sim.finished ? -1 : 1;
    if (a.sim.finished && b.sim.finished) return a.sim.finishTime-b.sim.finishTime || raceOrder(a,b);
    return raceOrder(a,b);
  });
  return humans.map((r,i) => ({
    id:r.id, alias:r.alias, place:i<3 ? i+1 : null,
    band:r.dnf ? "out" : i<10 ? "top" : i>=humans.length-10 ? "bottom" : "middle",
  }));
}
