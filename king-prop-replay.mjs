// Retrospective only. Never insert these into the pre-tip ledger or the Elite record.
// US date, ESPN event and athlete, name, median first two-sided points quote per
// vendor (BALLDONTLIE), official final points (ESPN). Confirmed starts, no voids.
const replay = [
  ["2026-12-20", "401910154", "4278073", "Shai Gilgeous-Alexander", 30.5, 34],
  ["2026-12-20", "401910154", "4683778", "Jared McCain", 16.5, 25],
  ["2026-12-20", "401910152", "4873138", "Ace Bailey", 12.5, 24],
  ["2026-12-21", "401910163", "4278053", "Davion Mitchell", 13.5, 14],
  ["2026-12-21", "401910165", "5144091", "Jeremiah Fears", 13.5, 16],
  ["2026-12-21", "401910168", "4066648", "Rui Hachimura", 13.5, 23],
  ["2026-12-22", "401910169", "6583", "Anthony Davis", 23.5, 15],
  ["2026-12-23", "401910172", "5107199", "Daniss Jenkins", 15.5, 10],
  ["2026-12-25", "401909098", "4397424", "Neemias Queta", 10.5, 15],
  ["2026-12-25", "401909097", "5104157", "Victor Wembanyama", 29.5, 41],
  ["2026-12-25", "401909097", "4395630", "Devin Vassell", 10.5, 15],
  // Owner identified Booker as the existing King Signal. This opening-line
  // reconstruction is used only in the absence of that saved, authoritative pick.
  ["2026-12-26", "401910193", "3136193", "Devin Booker", 29.5, 31],
];

const nameKey = value => String(value || '').normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
export function replayAdditions(saved, today) {
  if (today <= '2026-12-26') return [];
  return replay.filter(([date, game, id, name, line]) => !saved.some(r =>
    r.date === date && (!r.espnGameId || String(r.espnGameId) === game) &&
    (r.espnPlayerId ? String(r.espnPlayerId) === id : nameKey(r.player) === nameKey(name)) &&
    (id === '3136193' || (r.side === 'over' && r.line === line))
  )).map(([date, game, id, player, line, points]) => ({
    date, espnGameId: game, espnPlayerId: id, player, market: 'pts', marketLabel: 'Points',
    snapshotKey: ['replay', game, id, line].join('|'), signals: ['King'], replay: true,
    side: 'over', line, finalStat: points, grade: points > line ? 'hit' : 'miss',
  }));
}
