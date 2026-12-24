// Read-only feed provenance, not authorization to debit virtual Coins.
// BALLDONTLIE /v2/odds/player_props uses provider-specific IDs. They must
// never be substituted for the official NBA settlement identifiers.
const MAX_AGE_MS = 30 * 60 * 1000;
const positiveInt = value => Number.isSafeInteger(value) && value > 0;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const OFFICIAL_GAME_ID_RE = /^\d{10}$/;
const TRI_RE = /^[A-Z]{3}$/;

export function bdlQuoteProvenance(item, requestedGameId, { line, side, market, decimalOdds, nowMs }) {
  if (
    !positiveInt(item?.id) ||
    !positiveInt(item?.game_id) ||
    item.game_id !== requestedGameId ||
    !positiveInt(item?.player_id) ||
    typeof item.vendor !== 'string' ||
    !item.vendor.trim() ||
    typeof item.updated_at !== 'string' ||
    !ISO_RE.test(item.updated_at) ||
    !Number.isFinite(nowMs)
  ) {
    return null;
  }
  const quoted = Date.parse(item.updated_at);
  if (
    !Number.isFinite(quoted) ||
    quoted > nowMs ||
    nowMs - quoted >= MAX_AGE_MS ||
    !Number.isFinite(line) ||
    line <= 0 ||
    !Number.isFinite(decimalOdds) ||
    decimalOdds <= 1 ||
    !market ||
    !['over', 'under'].includes(side)
  ) {
    return null;
  }
  const kind = item.market?.type;
  if (kind !== 'over_under' && !(kind === 'milestone' && side === 'over')) return null;
  return {
    source: 'BALLDONTLIE',
    quoteId: String(item.id),
    quotedAt: item.updated_at,
    providerEventId: String(item.game_id),
    providerPlayerId: String(item.player_id),
    vendor: item.vendor,
    market,
    side,
    line,
    decimalOdds,
    expiresAt: quoted + MAX_AGE_MS,
  };
}

export function readOnlyQuoteFields(quote, nowMs) {
  const active =
    quote &&
    Number.isFinite(nowMs) &&
    Number.isFinite(quote.expiresAt) &&
    Date.parse(quote.quotedAt) <= nowMs &&
    nowMs < quote.expiresAt
      ? quote
      : null;
  return { quoteId: active?.quoteId ?? null, quotedAt: active?.quotedAt ?? null, providerQuote: active };
}

function normPlayerKey(name) {
  return typeof name === 'string'
    ? name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    : '';
}

/**
 * Normalizes official NBA.com CommonAllPlayers response (`IsOnlyCurrentSeason=1`, `LeagueID=00`)
 * into the exact `NBA:official-current-roster` contract expected by Astra's #513 collector.
 * Rejects season-totals substitutes (`LeagueDashPlayerStats`), `'TOT'` rows, duplicate IDs,
 * or incomplete responses covering fewer than all 30 NBA teams.
 */
export function normalizeOfficialActiveRosterSnapshot(raw, { season, capturedAt } = {}) {
  if (!raw || typeof raw !== 'object' || !season || !Number.isFinite(capturedAt)) return null;
  const params = raw.parameters;
  if (
    !params ||
    String(params.LeagueID) !== '00' ||
    String(params.Season) !== String(season) ||
    String(params.IsOnlyCurrentSeason) !== '1'
  ) {
    return null;
  }
  if (Array.isArray(raw.resultSets) && raw.resultSets.some(rs => rs?.name === 'LeagueDashPlayerStats')) {
    return null; // Reject season-totals substitute
  }
  const table = Array.isArray(raw.resultSets)
    ? raw.resultSets.find(rs => rs?.name === 'CommonAllPlayers')
    : null;
  const required = ['PERSON_ID', 'DISPLAY_FIRST_LAST', 'ROSTERSTATUS', 'TEAM_ID', 'TEAM_ABBREVIATION'];
  if (
    !table ||
    !Array.isArray(table.headers) ||
    !Array.isArray(table.rowSet) ||
    !table.rowSet.length ||
    !required.every(h => table.headers.includes(h))
  ) {
    return null;
  }

  const idx = Object.fromEntries(table.headers.map((h, i) => [h, i]));
  const seenIds = new Set();
  const activeRows = [];
  const teamsSeen = new Set();

  for (const row of table.rowSet) {
    if (!Array.isArray(row) || row.length !== table.headers.length) return null;
    const id = row[idx.PERSON_ID];
    const name = String(row[idx.DISPLAY_FIRST_LAST] ?? '').trim();
    const rosterStatus = Number(row[idx.ROSTERSTATUS]);
    const teamId = Number(row[idx.TEAM_ID]);
    const team = String(row[idx.TEAM_ABBREVIATION] ?? '').trim().toUpperCase();

    if (!positiveInt(id) || !name) return null;
    if (seenIds.has(id)) return null; // Duplicate person ID -> fail closed
    seenIds.add(id);

    // Inactive / unrostered players in the current season index are skipped, never marked active
    if (rosterStatus !== 1) continue;
    if (!positiveInt(teamId) || !TRI_RE.test(team) || team === 'TOT') return null;

    teamsSeen.add(team);
    activeRows.push({
      id,
      name,
      team,
      active: true,
      traded: false,
    });
  }

  if (teamsSeen.size !== 30 || activeRows.length < 300) return null;

  // Flag any ambiguous duplicate normalized names so downstream crosswalk fails closed
  const nameCounts = new Map();
  for (const r of activeRows) {
    const k = normPlayerKey(r.name);
    nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
  }

  return {
    source: 'NBA:official-current-roster',
    season: String(season),
    complete: true,
    teamsCount: teamsSeen.size,
    ambiguousNames: [...nameCounts.entries()].filter(([, c]) => c > 1).map(([k]) => k),
    capturedAt,
    rows: activeRows,
  };
}

/**
 * Validates official NBA scoreboard payload (`scoreboard.games[]`) with 10-digit NBA game IDs,
 * exact 3-letter away/home tricodes, ISO UTC tip timestamps, and integer status codes.
 * Rejects 9-digit ESPN IDs or synthetic fallbacks.
 */
export function normalizeOfficialScoreboardSnapshot(raw, { capturedAt } = {}) {
  const games = raw?.scoreboard?.games;
  if (!Array.isArray(games) || !games.length || !Number.isFinite(capturedAt)) return null;
  const rows = [];
  const seen = new Set();
  for (const g of games) {
    const gameId = String(g?.gameId ?? '');
    const away = String(g?.awayTeam?.teamTricode ?? '');
    const home = String(g?.homeTeam?.teamTricode ?? '');
    const tipUTC = g?.gameTimeUTC;
    const status = g?.gameStatus;
    if (
      !OFFICIAL_GAME_ID_RE.test(gameId) ||
      seen.has(gameId) ||
      !TRI_RE.test(away) ||
      !TRI_RE.test(home) ||
      away === home ||
      typeof tipUTC !== 'string' ||
      !ISO_RE.test(tipUTC) ||
      !Number.isFinite(Date.parse(tipUTC)) ||
      !Number.isInteger(status)
    ) {
      return null;
    }
    seen.add(gameId);
    rows.push({ gameId, away, home, tipUTC, status });
  }
  return {
    source: 'NBA:official-scoreboard',
    capturedAt,
    rows,
  };
}

/**
 * Parses exact playing-time duration to integer seconds from NBA ISO duration ("PT08M15.00S")
 * or strict "MM:SS" ("0:00", "12:00"). Rejects ambiguous whole-minute strings like "0" or "24".
 */
export function parseVerifiedPeriodSeconds(rawMin) {
  if (typeof rawMin !== 'string') return null;
  const s = rawMin.trim();
  const isoMatch = /^PT(\d{1,2})M(\d{1,2})(?:\.(\d+))?S$/.exec(s);
  if (isoMatch) {
    const mins = Number(isoMatch[1]);
    const secs = Number(isoMatch[2]);
    const frac = isoMatch[3] ? Number(`0.${isoMatch[3]}`) : 0;
    if (secs >= 60) return null;
    const total = mins * 60 + secs + frac;
    return total > 0 && total < 1 ? 1 : Math.round(total);
  }
  const mmss = /^(\d{1,2}):([0-5]\d)$/.exec(s);
  if (mmss) {
    return Number(mmss[1]) * 60 + Number(mmss[2]);
  }
  return null;
}

/**
 * Validates an official NBA final boxscore (`gameStatus === 3`, 10-digit `gameId`) for `#513`
 * settlement (`source: 'NBA:official-boxscore'`) and optionally verifies exact period 1..4
 * playing-time seconds per player without inferring from aggregate minutes or whole-minute "0".
 */
export function validateOfficialFinalAndQuarterMinutes(rawBox, { expectedGameId, periodBoxes = null } = {}) {
  const box = rawBox?.game ?? rawBox;
  if (
    !box ||
    !OFFICIAL_GAME_ID_RE.test(String(expectedGameId ?? '')) ||
    String(box.gameId ?? '') !== String(expectedGameId) ||
    Number(box.gameStatus) !== 3
  ) {
    return null;
  }
  const homePlayers = Array.isArray(box.homeTeam?.players) ? box.homeTeam.players : null;
  const awayPlayers = Array.isArray(box.awayTeam?.players) ? box.awayTeam.players : null;
  if (!homePlayers || !awayPlayers || !homePlayers.length || !awayPlayers.length) return null;

  const homeScore = box.homeTeam?.score;
  const awayScore = box.awayTeam?.score;
  const hasFinalScores =
    Number.isInteger(homeScore) && homeScore >= 0 && Number.isInteger(awayScore) && awayScore >= 0;
  if (!hasFinalScores) return null;

  const seenPlayers = new Set();
  for (const p of [...homePlayers, ...awayPlayers]) {
    const pid = Number(p?.personId ?? p?.playerId);
    if (!positiveInt(pid) || seenPlayers.has(pid)) return null;
    seenPlayers.add(pid);
    if (String(p.played) !== '0' && String(p.played) !== '1') return null;
  }

  let quarterMinutesByPlayer = null;
  if (periodBoxes && typeof periodBoxes === 'object') {
    quarterMinutesByPlayer = new Map();
    const requiredPeriods = [1, 2, 3, 4];
    const hasAllFour = requiredPeriods.every(q => periodBoxes[q] && typeof periodBoxes[q] === 'object');
    if (hasAllFour) {
      for (const pid of seenPlayers) {
        const perQuarter = {};
        let allVerified = true;
        for (const q of requiredPeriods) {
          const qBox = periodBoxes[q]?.game ?? periodBoxes[q];
          if (String(qBox?.gameId ?? '') !== String(expectedGameId)) {
            allVerified = false;
            break;
          }
          const qAll = [
            ...(Array.isArray(qBox?.homeTeam?.players) ? qBox.homeTeam.players : []),
            ...(Array.isArray(qBox?.awayTeam?.players) ? qBox.awayTeam.players : []),
          ];
          const match = qAll.filter(x => Number(x?.personId ?? x?.playerId) === pid);
          if (match.length !== 1) {
            allVerified = false;
            break;
          }
          const row = match[0];
          if (String(row.played) === '0') {
            perQuarter[q] = 0;
          } else {
            const sec = parseVerifiedPeriodSeconds(row?.statistics?.minutes ?? row?.min);
            if (sec === null) {
              allVerified = false;
              break;
            }
            perQuarter[q] = sec;
          }
        }
        if (allVerified) {
          quarterMinutesByPlayer.set(String(pid), {
            q1ToQ3Seconds: perQuarter[1] + perQuarter[2] + perQuarter[3],
            q4Seconds: perQuarter[4],
            quarters: perQuarter,
            verified: true,
          });
        }
      }
    }
  }

  return {
    source: 'NBA:official-boxscore',
    verified: true,
    gameId: String(box.gameId),
    awayScore,
    homeScore,
    finalMargin: Math.abs(homeScore - awayScore),
    box,
    quarterMinutesByPlayer,
  };
}
