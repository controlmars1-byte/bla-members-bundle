// Pure season calculations. These never feed into matchup scores or staking.
export const markets = Object.freeze({
  PTS: ['PTS'], REB: ['REB'], AST: ['AST'], '3PM': ['FG3M'],
  PRA: ['PTS', 'REB', 'AST'], PR: ['PTS', 'REB'], PA: ['PTS', 'AST'],
  RA: ['REB', 'AST'], STL: ['STL'], BLK: ['BLK'],
});

const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const melbourneDay = date => dateFormat.format(date);
export const labelYear = (date = new Date()) => melbourneDay(date).slice(0, 4);

// The season is a data constraint, never inferred from the label or a feed fallback.
export function regularSeason(date = new Date()) {
  const [year, month] = melbourneDay(date).split('-').map(Number);
  const start = month >= 10 ? year : year - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

const nameKey = name => String(name || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const aliases = { GS:'GSW', NO:'NOP', NY:'NYK', SA:'SAS', UTAH:'UTA', WSH:'WAS', PHO:'PHX', BRK:'BKN', CHO:'CHA' };
const teamKey = team => aliases[team] || team;
const byName = (a, b) => a.name.localeCompare(b.name, 'en') || a.id - b.id;

function propLookup(players) {
  const ids = new Map();
  const names = new Map();
  const withoutSuffix = new Map();
  for (const p of players) {
    ids.set(p.id, p);
    const key = nameKey(p.name);
    names.set(key, names.has(key) ? null : p);
    // Some slate providers omit Jr. Never merge two namesakes or override a team mismatch.
    const short = nameKey(p.name.replace(/[, ]+Jr\.?$/i, ''));
    withoutSuffix.set(short, withoutSuffix.has(short) ? null : p);
  }
  return prop => {
    // ESPN and BDL identifiers are not NBA identifiers. Fail closed on ambiguity.
    const key = nameKey(prop.player);
    let p = prop.nbaPlayerId != null ? ids.get(Number(prop.nbaPlayerId)) : names.get(key);
    if (prop.nbaPlayerId == null && !names.has(key)) {
      p = withoutSuffix.get(key);
      if (p?.team === 'TOT') return null;
    }
    if (!p || !prop.team || (p.team !== 'TOT' && p.team !== teamKey(prop.team))) return null;
    return p;
  };
}

export function leaders(players, market) {
  const components = markets[market];
  if (!components) return [];
  const ranked = players.filter(p => p.GP > 0 && components.every(key => Number.isFinite(p[key])))
    .map(p => {
      const total = components.reduce((sum, key) => sum + p[key], 0);
      return { ...p, total, average: total / p.GP };
    })
    .sort((a, b) => b.total - a.total || a.id - b.id)
    .slice(0, 50);
  // Equal totals share a competition rank. At the 50-player boundary use NBA ID.
  ranked.forEach((p, i) => {
    p.rank = i && p.total === ranked[i - 1].total ? ranked[i - 1].rank : i + 1;
  });
  return ranked;
}

export function playerRows(players, slate, { preset, minimum = 27, today = false, query = '' }, now = new Date()) {
  const matches = today || preset === 'under' ? propLookup(players) : null;
  const day = melbourneDay(now);
  const dates = new Map();
  const onDay = game => {
    if (!dates.has(game.tipISO)) dates.set(game.tipISO, Number.isFinite(Date.parse(game.tipISO)) &&
      melbourneDay(new Date(game.tipISO)) === day);
    return dates.get(game.tipISO);
  };
  const games = (slate.games || []).filter(onDay);
  const teams = new Set(games.flatMap(g => [teamKey(g.away), teamKey(g.home)]).filter(Boolean));
  const props = slate.props || [];
  const active = new Set();
  const todayProps = new Set();
  if (today) {
    for (const prop of props) {
      if (prop.tipISO ? !onDay(prop) : !games.some(g => g.gameKey && g.gameKey === prop.gameKey)) continue;
      todayProps.add(prop);
      const match = matches(prop);
      if (match) active.add(match.id);
    }
  }
  let rows;
  if (preset === 'under') {
    rows = [];
    for (const prop of props) {
      if (prop.side !== 'under' || !Number.isFinite(prop.line) || (today && !todayProps.has(prop))) continue;
      const p = matches(prop);
      if (p && p.GP > 0 && Number.isFinite(p.MIN) && p.MIN < 28 * p.GP) {
        rows.push({ ...p, team: teamKey(prop.team), mpg: p.MIN / p.GP, prop });
      }
    }
    rows.sort(byName);
  } else {
    rows = preset === 'minutes'
      ? players.filter(p => p.GP > 0 && Number.isFinite(p.MIN) && p.MIN >= minimum * p.GP)
        .map(p => ({ ...p, mpg: p.MIN / p.GP })).sort(byName)
      : leaders(players, preset);
    if (today) rows = rows.filter(p => teams.has(p.team) || active.has(p.id));
  }
  const needle = nameKey(query);
  return !needle ? rows : rows.filter(p => nameKey(p.name).includes(needle) || nameKey(p.team).includes(needle));
}
