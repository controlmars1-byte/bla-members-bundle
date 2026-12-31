// Public Playbook Today NBA projections. Read-only, guest-safe fields only.
// Results, scorecards, Queen Alt records, member data and research cards stay out.

import { APPROVED_NATIVE_PORTRAITS } from './approved-native-portraits.mjs';
import { HOODIE_ROWS } from './hoodie-props-portraits.mjs';

const ID = /^[1-9][0-9]{0,11}$/;
const TEAM = /^[A-Z]{2,3}$/;
const HOODIE_BY_NBA = new Map(HOODIE_ROWS.map(row => [row[0], row]));
const HOODIE_BY_ESPN = new Map(HOODIE_ROWS.map(row => [row[1], row]));
const NATIVE_BY_NBA = new Map(APPROVED_NATIVE_PORTRAITS.map(entry => [entry.nba, entry]));
const NATIVE_BY_ESPN = new Map(APPROVED_NATIVE_PORTRAITS.map(entry => [entry.espn, entry]));
const SPECIAL_HOODIES = [
  { nba: '203999', espn: '3112335', team: 'DEN', path: '/court-kings/heads/203999-jokic-hoodie.bc3ab7464debaecb.webp' },
  { nba: '201939', espn: '3975', team: 'GSW', path: '/court-kings/heads/201939-warriors-hoodie.644150d59c56a884.webp' },
  { nba: '1630559', espn: '4066457', team: 'LAL', path: '/court-kings/heads/1630559-lakers-hoodie.5f24bf217e9c86e3.webp' },
];

export const PLAYBOOK_NBA_INDEX = Object.freeze({
  ok: true,
  guest: true,
  sport: 'nba',
  endpoints: Object.freeze({
    players: '/api/playbook/nba/players',
    player: '/api/playbook/nba/players?id={nbaPlayerId}',
    props: '/api/playbook/nba/props',
    portraits: '/api/playbook/nba/portraits?id={espnPlayerId}',
  }),
});

const str = value => typeof value === 'string' ? value : '';
const num = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const idOf = value => {
  if (value == null || value === '') return '';
  const id = String(value);
  return ID.test(id) ? id : '';
};

export function playbookNameKey(name) {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function perGame(total, gp) {
  if (num(total) === null || num(gp) === null || gp <= 0) return null;
  return Math.round((total / gp) * 10) / 10;
}

function localPortraitPath({ nbaId, espnId, team }) {
  const special = SPECIAL_HOODIES.find(row =>
    (nbaId && row.nba === nbaId) || (espnId && row.espn && row.espn === espnId)
  );
  if (special && (!team || team === special.team || team === 'TOT')) return special.path;
  const hoodie = (nbaId && HOODIE_BY_NBA.get(nbaId)) || (espnId && HOODIE_BY_ESPN.get(espnId));
  if (hoodie && (!team || team === hoodie[2] || team === 'TOT')) {
    return `/court-kings/heads/${hoodie[0]}-hoodie.${hoodie[3]}.webp`;
  }
  const native = (nbaId && NATIVE_BY_NBA.get(nbaId)) || (espnId && NATIVE_BY_ESPN.get(espnId));
  if (native) return native.path;
  return '';
}

export function playbookPortraitUrls({ nbaId, espnId, team } = {}) {
  const nba = idOf(nbaId);
  const espn = idOf(espnId);
  const club = TEAM.test(String(team || '').toUpperCase()) ? String(team).toUpperCase() : '';
  const portraitPath = localPortraitPath({ nbaId: nba, espnId: espn, team: club });
  return {
    nbaPlayerId: nba || null,
    espnPlayerId: espn || null,
    portraitPath: portraitPath || null,
    headshotPath: espn ? `/api/playbook/nba/portraits?id=${espn}` : null,
    nbaHeadshotUrl: nba ? `https://cdn.nba.com/headshots/nba/latest/260x190/${nba}.png` : null,
  };
}

export function playbookEspnIdForPlayer(player, espnPlayerIds = {}) {
  const fromMap = espnPlayerIds && typeof espnPlayerIds === 'object'
    ? idOf(espnPlayerIds[playbookNameKey(player?.name)])
    : '';
  if (fromMap) return fromMap;
  const nba = idOf(player?.id ?? player?.nbaPlayerId);
  if (!nba) return '';
  return idOf(HOODIE_BY_NBA.get(nba)?.[1] || NATIVE_BY_NBA.get(nba)?.espn || SPECIAL_HOODIES.find(row => row.nba === nba)?.espn);
}

export function projectPlaybookPlayer(player, espnPlayerIds = {}) {
  if (!player || typeof player !== 'object') return null;
  const nbaPlayerId = idOf(player.id ?? player.nbaPlayerId);
  const name = str(player.name).trim();
  if (!nbaPlayerId || !name) return null;
  const team = TEAM.test(String(player.team || '').toUpperCase()) ? String(player.team).toUpperCase() : '';
  const espnPlayerId = playbookEspnIdForPlayer({ ...player, id: nbaPlayerId, name }, espnPlayerIds);
  const gp = num(player.GP);
  return {
    nbaPlayerId,
    espnPlayerId: espnPlayerId || null,
    name,
    team: team || null,
    traded: player.traded === true,
    gp,
    min: num(player.MIN),
    pts: num(player.PTS),
    reb: num(player.REB),
    ast: num(player.AST),
    fg3m: num(player.FG3M),
    fg3a: num(player.FG3A),
    fg3Pct: num(player.FG3_PCT),
    stl: num(player.STL),
    blk: num(player.BLK),
    ppg: perGame(player.PTS, gp),
    rpg: perGame(player.REB, gp),
    apg: perGame(player.AST, gp),
    last5Mpg: num(player.last5Mpg),
    last5Games: num(player.last5Games),
    last5Complete: player.last5Complete === true,
    last10Ra: num(player.last10Ra),
    last10Games: num(player.last10Games),
    ...playbookPortraitUrls({ nbaId: nbaPlayerId, espnId: espnPlayerId, team }),
  };
}

export function projectPlaybookPlayers(stats, { espnPlayerIds = {}, id = '' } = {}) {
  const wanted = idOf(id);
  const players = (Array.isArray(stats?.players) ? stats.players : [])
    .map(player => projectPlaybookPlayer(player, espnPlayerIds))
    .filter(Boolean)
    .filter(player => !wanted || player.nbaPlayerId === wanted);
  return {
    ok: true,
    guest: true,
    sport: 'nba',
    season: str(stats?.season) || null,
    seasonType: str(stats?.seasonType) || 'Regular Season',
    source: str(stats?.source) || 'NBA.com Traditional',
    status: str(stats?.status) || (players.length ? 'fresh' : 'unavailable'),
    updated: num(stats?.updated),
    logsVerified: stats?.logsVerified === true,
    players,
  };
}

function projectQueenAltLine(value) {
  if (!value || typeof value !== 'object') return null;
  const line = num(value.line);
  if (line === null) return null;
  const side = value.side === 'under' ? 'under' : 'over';
  return {
    line,
    side,
    decimalOdds: num(value.decimalOdds ?? value.odds),
    americanOdds: typeof value.americanOdds === 'string' || typeof value.americanOdds === 'number'
      ? String(value.americanOdds)
      : null,
  };
}

function projectLogs(logs) {
  if (!Array.isArray(logs)) return [];
  return logs.slice(0, 10).map(row => ({
    date: str(row?.date) || null,
    opp: str(row?.opp) || null,
    minutes: num(row?.minutes),
    stat: num(row?.stat),
  })).filter(row => row.date || row.stat !== null);
}

export function projectPlaybookProp(row) {
  if (!row || typeof row !== 'object') return null;
  const player = str(row.player).trim();
  const market = str(row.market).trim();
  const line = num(row.line);
  if (!player || !market || line === null) return null;
  const espnPlayerId = idOf(row.espnPlayerId);
  const nbaPlayerId = idOf(row.nbaPlayerId) || idOf(HOODIE_BY_ESPN.get(espnPlayerId)?.[0] || NATIVE_BY_ESPN.get(espnPlayerId)?.nba || SPECIAL_HOODIES.find(item => item.espn === espnPlayerId)?.nba);
  const team = TEAM.test(String(row.team || '').toUpperCase()) ? String(row.team).toUpperCase() : '';
  const queenAltLine = projectQueenAltLine(row.queenAltLine);
  return {
    id: str(row.id) || null,
    player,
    team: team || null,
    opp: TEAM.test(String(row.opp || '').toUpperCase()) ? String(row.opp).toUpperCase() : (str(row.opp) || null),
    game: str(row.game) || null,
    gameKey: str(row.gameKey) || null,
    espnGameId: idOf(row.espnGameId) || null,
    espnPlayerId: espnPlayerId || null,
    market,
    marketLabel: str(row.marketLabel) || market,
    side: row.side === 'under' ? 'under' : 'over',
    line,
    decimalOdds: num(row.decimalOdds),
    americanOdds: row.americanOdds == null || row.americanOdds === '' ? null : String(row.americanOdds),
    bookmaker: str(row.bookmaker) || null,
    tipISO: str(row.tipISO) || null,
    position: str(row.verifiedPosition || row.position) || null,
    logs: projectLogs(row.logs),
    ...(queenAltLine ? { queenAltLine } : {}),
    ...playbookPortraitUrls({ nbaId: nbaPlayerId, espnId: espnPlayerId, team }),
  };
}

export function projectPlaybookGame(game) {
  if (!game || typeof game !== 'object') return null;
  const gameKey = str(game.gameKey);
  if (!gameKey) return null;
  return {
    gameKey,
    label: str(game.label) || gameKey,
    away: str(game.away) || null,
    home: str(game.home) || null,
    tipISO: str(game.tipISO) || null,
    espnGameId: idOf(game.espnGameId) || null,
    state: str(game.state) || null,
    propCount: num(game.propCount),
  };
}

export function projectPlaybookProps(slate) {
  const props = (Array.isArray(slate?.props) ? slate.props : [])
    .map(projectPlaybookProp)
    .filter(Boolean);
  const games = (Array.isArray(slate?.games) ? slate.games : [])
    .map(projectPlaybookGame)
    .filter(Boolean);
  return {
    ok: true,
    guest: true,
    public: true,
    sport: 'nba',
    generatedAt: str(slate?.generatedAt) || null,
    fetchedAt: str(slate?.fetchedAt) || null,
    games,
    props,
    counts: {
      games: games.length,
      totalProps: props.length,
      overProps: props.filter(row => row.side === 'over').length,
      underProps: props.filter(row => row.side === 'under').length,
    },
  };
}

export function playbookNbaRoute(route) {
  return route === 'playbook/nba' || String(route || '').startsWith('playbook/nba/');
}
