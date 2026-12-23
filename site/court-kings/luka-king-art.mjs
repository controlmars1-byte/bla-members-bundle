const LUKA_NBA_ID = '1629029';
const LUKA_ESPN_ID = '3945274';

// Decoration only: still requires existing King Signal and known identity.
export function hasLukaKingArt(row, locallyQualifiedKing) {
  if (locallyQualifiedKing !== true || row?.isKingSignal !== true) return false;
  const nba = [row.nbaPlayerId, row.nbaStats?.nbaPlayerId].filter(id => id != null && id !== '').map(String);
  const espn = String(row.espnPlayerId ?? '');
  if (nba.some(id => id !== LUKA_NBA_ID)) return false;
  if (espn && espn !== LUKA_ESPN_ID) return false;
  return nba.includes(LUKA_NBA_ID) || espn === LUKA_ESPN_ID;
}
