// ---- Leaderboards (owner, 26 Dec 2026) ----
// Ladder board: of the ladders that ended in a result the site settled itself, how many finished all 10 levels.
export function ladderStrike(log) {
  const won = (log || []).filter((r) => r.status === 'HIT' && Number(r.level) === 10).length, lost = (log || []).filter((r) => r.status === 'MISS').length, runs = won + lost;
  return { ladderWins: won, ladderRuns: runs, ladderStrike: runs ? Math.round(1000 * won / runs) / 10 : null };
}
// Pro board: weeks in a row (Monday, Sydney) that ended in profit. This week counts once it is ahead; a week with no profit ends the run.
export function weeksUp(results, weekStart, nowMs) {
  const net = new Map();
  for (const r of results || []) {
    const ms = Date.parse(r.at);
    if (Number.isFinite(ms) && Number.isFinite(r.net)) { const k = weekStart(ms); net.set(k, (net.get(k) || 0) + r.net); }
  }
  let k = weekStart(nowMs), n = net.get(k) > 1e-9 ? 1 : 0;
  for (k = weekStart(Date.parse(k) - 36e5); net.get(k) > 1e-9; k = weekStart(Date.parse(k) - 36e5)) n++;
  return n;
}
