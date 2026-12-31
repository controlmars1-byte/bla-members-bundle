// Optional second-stage check for confirmed follow-up games only. Roll back by
// setting CK_KP_FOLLOWUP_VERSION=v1. The original trigger and history stay intact.
export function followupVersion(env = process.env) {
  const version = env.CK_KP_FOLLOWUP_VERSION ?? 'v2';
  return version === 'v2' ? 'v2' : 'v1';
}

const score = n => Number.isSafeInteger(n) && n >= 0;

// Older saved states only have the eligible scoring history. Use an actual
// dated appearance for the previous game (an injury exit can be ineligible).
function lastGame(player, row) {
  if (score(player.lastGamePoints)) return player.lastGamePoints;
  if (!Number.isSafeInteger(player.last) || !Array.isArray(row.logs)) return null;
  const date = new Date(player.last * 86400000);
  if (!Number.isFinite(date.getTime())) return null;
  const iso = date.toISOString().slice(0, 10);
  const short = iso.slice(5).replace('-', '/');
  const game = row.logs.find(g => g && (g.date === short || g.date === iso));
  return score(game?.pts) ? game.pts : null;
}

// Suppress only on positive evidence of BOTH conditions. The scoring history
// is chronological, excludes no-shows and injury exits, and ends before tip.
// Never substitute a card's cached hit rate, which may refer to another line.
export function skipFollowup(player, row) {
  if (!Number.isFinite(row?.line) || row.line <= 0 || !Array.isArray(player?.points)) return false;
  const last = lastGame(player, row);
  if (last == null || row.line - last < 5) return false;
  const prior = player.points.slice(-10);
  if (prior.length !== 10) return false;
  let hits = 0;
  for (const points of prior) {
    if (!score(points)) return false;
    if (points > row.line) hits++;
  }
  return hits <= 5;
}

// Pregame evidence recovered for the Dec 29 follow-ups that lacked a saved rule
// decision. These exact event/player/line keys never apply to a future pick.
const reviewedDec29 = new Map([
  ['401910218:3059318', {
    lines: [21.5, 23.5], lastGamePoints: 16, points: [26, 26, 14, 14, 24, 14, 14, 26, 30, 16],
  }],
  ['401910219:4684740', {
    lines: [16.5], lastGamePoints: 11, points: [18, 11, 12, 31, 26, 10, 16, 4, 20, 11],
  }],
]);

export function keepKingResult(row, version = followupVersion()) {
  if (version !== 'v2' || row.replay || row.kingRule === 'original' || row.market !== 'pts' || row.side !== 'over') return true;
  const prior = reviewedDec29.get(`${row.espnGameId}:${row.espnPlayerId}`);
  return !prior?.lines.includes(row.line) || !skipFollowup(prior, row);
}
