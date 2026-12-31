// Public Playbook Today NBA projections. Read-only, guest-safe fields only.
// Results, scorecards, Queen Alt records, member data and research cards stay out.

import { APPROVED_NATIVE_PORTRAITS } from './approved-native-portraits.mjs';
import { HOODIE_ROWS } from './hoodie-props-portraits.mjs';
import { CK_ZONES } from './scoring.mjs';
import { dvpGrade } from './dvp-grade.mjs';
import { paceMeterView } from './pace-meter.mjs';
import { buildPlayerStatsFilterContext } from './player-stats.mjs';
import {
  buildBeginnerConsiderations,
  buildUnderstandingThisPlayer,
  describeOpponentDefensePlain,
} from '../foundations/experience-mode.js';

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
const round1 = value => (num(value) === null ? null : Math.round(value * 10) / 10);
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

function projectAltQuote(value, { includeExtra = false } = {}) {
  if (!value || typeof value !== 'object') return null;
  const line = num(value.line);
  if (line === null) return null;
  const side = value.side === 'under' ? 'under' : 'over';
  const out = {
    line,
    side,
    decimalOdds: num(value.decimalOdds ?? value.odds),
    americanOdds: typeof value.americanOdds === 'string' || typeof value.americanOdds === 'number'
      ? String(value.americanOdds)
      : null,
  };
  if (includeExtra) {
    const bookmaker = str(value.bookmaker).trim();
    if (bookmaker) out.bookmaker = bookmaker;
    const reductionPct = num(value.reductionPct);
    if (reductionPct !== null) out.reductionPct = reductionPct;
  }
  return out;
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

function computeWindowHitRate(logs, line, side, count) {
  if (!Array.isArray(logs) || line === null) return null;
  const slice = logs.slice(0, count).filter(g => num(g?.stat) !== null);
  if (!slice.length) return null;
  let hits = 0;
  let decisions = 0;
  for (const g of slice) {
    if (g.stat === line) continue;
    decisions += 1;
    if (side === 'under' ? g.stat < line : g.stat > line) hits += 1;
  }
  if (!decisions) return { hits: 0, decisions: 0, pct: null };
  return { hits, decisions, pct: Math.round((100 * hits) / decisions) };
}

function projectPace(row) {
  const b = row?.breakdown;
  const meter = paceMeterView(b);
  if (!meter && !b?.paceAvailable) return null;
  return {
    speed: meter?.speed || null,
    marker: num(meter?.marker),
    headline: meter?.headline || null,
    trips: meter?.trips || null,
    teamPace: round1(b?.teamPace),
    oppPace: round1(b?.oppPace),
    gamePace: round1(b?.gamePace),
    paceChange: round1(b?.paceChange),
    pacePts: round1(b?.pacePts),
    projectedStatDelta: round1(b?.projectedStatDelta),
  };
}

function projectShotZones(row) {
  if (!row?.zones || typeof row.zones !== 'object') return null;
  const zoneMode = str(row.zoneMode) || null;
  const zones = [];
  let totalAtt = 0;
  let topZone = null;
  for (const z of CK_ZONES) {
    if (zoneMode === 'three' && !z.isThree) continue;
    const zd = row.zones[z.id];
    const fga = num(zd?.fga) ?? 0;
    const fgm = num(zd?.fgm);
    const fgPct = num(zd?.fgPct) ?? (fgm !== null && fga > 0 ? round1((100 * fgm) / fga) : null);
    const oppFgPct = num(zd?.oppFgPct);
    const oppRank = Number.isInteger(zd?.oppRank) ? zd.oppRank : null;
    totalAtt += fga;
    const item = {
      id: z.id,
      label: z.label,
      isThree: z.isThree,
      fga,
      ...(fgm !== null ? { fgm } : {}),
      ...(fgPct !== null ? { fgPct } : {}),
      oppFgPct,
      oppRank,
    };
    zones.push(item);
    if (fga > 0 && (!topZone || fga > topZone.fga)) topZone = item;
  }
  if (!totalAtt) return null;
  const b = row.breakdown || {};
  return {
    zonePts: round1(b.zonePts),
    zoneAttempts: num(b.zoneAttempts) ?? totalAtt,
    available: b.zonesAvailable === true,
    skipped: b.zonesSkipped === true,
    topZone: topZone
      ? {
          id: topZone.id,
          label: topZone.label,
          fga: topZone.fga,
          sharePct: Math.round((topZone.fga / totalAtt) * 100),
          oppFgPct: topZone.oppFgPct,
          oppRank: topZone.oppRank,
        }
      : null,
    zones,
  };
}

function projectPlayingTime(ns) {
  if (!ns || num(ns.seasonMpg) === null) return null;
  return {
    seasonMpg: round1(ns.seasonMpg),
    seasonMpgDisplay: str(ns.seasonMpgDisplay) || String(round1(ns.seasonMpg)),
    recentMpg: round1(ns.recentMpg),
    deltaMpg: round1(ns.deltaMpg),
    isFullLast5: ns.isFullLast5 === true,
    roleRising: ns.roleRising === true,
    roleFalling: ns.roleFalling === true,
  };
}

export function projectPlaybookProp(row) {
  if (!row || typeof row !== 'object') return null;
  const player = str(row.player).trim();
  const market = str(row.market).trim();
  const line = num(row.line);
  if (!player || !market || line === null) return null;
  const espnPlayerId = idOf(row.espnPlayerId);
  const ns = row.nbaStats && typeof row.nbaStats === 'object' ? row.nbaStats : null;
  const nbaPlayerId = idOf(row.nbaPlayerId ?? ns?.nbaPlayerId) || idOf(HOODIE_BY_ESPN.get(espnPlayerId)?.[0] || NATIVE_BY_ESPN.get(espnPlayerId)?.nba || SPECIAL_HOODIES.find(item => item.espn === espnPlayerId)?.nba);
  const team = TEAM.test(String(row.team || '').toUpperCase()) ? String(row.team).toUpperCase() : '';
  const side = row.side === 'under' ? 'under' : 'over';
  const logs = projectLogs(row.logs);
  const queenAltLine = projectAltQuote(row.queenAltLine);
  const lowAlt = projectAltQuote(row.queenAltLine, { includeExtra: true });
  const mediumAlt = projectAltQuote(row.queenAltMedium, { includeExtra: true });
  const dvpRank = Number.isInteger(row.dvpRank) && row.dvpRank >= 1 && row.dvpRank <= 30 ? row.dvpRank : null;
  const matchupGrade = dvpGrade(dvpRank);
  const dvpLabel = describeOpponentDefensePlain(row) || null;
  const pace = projectPace(row);
  const shotZones = projectShotZones(row);
  const playingTime = projectPlayingTime(ns);
  const seasonAvg = round1(ns?.seasonMarketAvg);
  const seasonGames = num(ns?.gp);
  const logs7 = logs.slice(0, 7).filter(g => g.stat !== null);
  const last7Avg = logs7.length > 0
    ? round1(logs7.reduce((sum, g) => sum + g.stat, 0) / logs7.length)
    : (num(row.recentStatAvg) !== null && num(row.sampleSize) > 0 ? round1(row.recentStatAvg) : null);
  const hitRates = {
    l5: computeWindowHitRate(logs, line, side, 5),
    l10: computeWindowHitRate(logs, line, side, 10),
    overallPct: num(row.hitPct),
  };
  const thingsToKnow = buildBeginnerConsiderations(row).slice(0, 3).map(item => ({
    tone: str(item?.tone) || 'neutral',
    text: str(item?.text),
  })).filter(item => item.text);
  const understanding = buildUnderstandingThisPlayer(row)
    .map(sentence => str(sentence).trim())
    .filter(Boolean);
  const regularQuote = {
    line,
    side,
    decimalOdds: num(row.decimalOdds),
    americanOdds: row.americanOdds == null || row.americanOdds === '' ? null : String(row.americanOdds),
    bookmaker: str(row.bookmaker) || null,
  };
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
    side,
    line,
    decimalOdds: regularQuote.decimalOdds,
    americanOdds: regularQuote.americanOdds,
    bookmaker: regularQuote.bookmaker,
    tipISO: str(row.tipISO) || null,
    position: str(row.verifiedPosition || row.position) || null,
    ...(row.questionable === true ? { questionable: true } : {}),
    score: num(row.score),
    matchupGrade,
    dvpRank,
    dvpAllowed: round1(row.dvpAllowed),
    dvpLabel,
    pace,
    isScoringMarket: row.isScoringMarket === true,
    zoneMode: str(row.zoneMode) || null,
    shotZones,
    seasonAvg,
    seasonGames,
    last7Avg,
    playingTime,
    hitRates,
    thingsToKnow,
    understanding,
    altLines: {
      regular: regularQuote,
      low: lowAlt,
      medium: mediumAlt,
    },
    logs,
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

export function projectPlaybookProps(slate, { playerStats = null } = {}) {
  const rawProps = Array.isArray(slate?.props) ? slate.props : [];
  const rawGames = Array.isArray(slate?.games) ? slate.games : [];
  let enrichedProps = rawProps;
  if (Array.isArray(playerStats?.players) && playerStats.players.length && rawProps.length) {
    const ctx = buildPlayerStatsFilterContext({
      players: playerStats.players,
      status: str(playerStats.status) || 'fresh',
      slateProps: rawProps,
      slateGames: rawGames,
    });
    if (ctx && typeof ctx.enrichRow === 'function') {
      enrichedProps = rawProps.map(row => (row && typeof row === 'object' ? ctx.enrichRow(row) : row));
    }
  }
  const props = enrichedProps
    .map(projectPlaybookProp)
    .filter(Boolean);
  const games = rawGames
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
