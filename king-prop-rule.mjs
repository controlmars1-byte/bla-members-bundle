// King Prop filter V1. Locked by Mars, 2026-12-28. Test variants as new rules.
const DAY = 86400000;
export const dayNumber = day => Date.parse(day + 'T00:00:00Z') / DAY;
const median = values => {
  const sorted = [...values].sort((a,b) => a-b), n = sorted.length;
  return n ? (sorted[Math.floor((n-1)/2)] + sorted[Math.floor(n/2)]) / 2 : null;
};

export function openingPoints(quotes, gameId, playerId, tip) {
  const first = new Map();
  for (const q of quotes) {
    const t = Date.parse(q.opened_at), m = q.market, line = Number(q.line_value);
    if (q.game_id !== gameId || q.player_id !== playerId || !q.vendor || q.prop_type !== 'points' ||
        m?.type !== 'over_under' || !Number(m.over_odds) || !Number(m.under_odds) ||
        !(t < Date.parse(tip)) || !Number.isFinite(line) || line <= 0) continue;
    const delta = Math.abs(m.over_odds - m.under_odds), prev = first.get(q.vendor);
    if (!prev || t < prev.t || (t === prev.t && (delta < prev.delta || (delta === prev.delta && q.id < prev.id))))
      first.set(q.vendor, {t, delta, id:q.id, line});
  }
  return median([...first.values()].map(q => q.line));
}

export function inWindow(player, date, cfg) {
  const gap = dayNumber(date) - player?.trigger;
  return cfg.days.includes(gap);
}

// V1 is a private data definition. Only bounded arithmetic over named numeric
// inputs is permitted. No code, property traversal, remote calls or dynamic imports.
function compute(cfg, inputs, loads) {
  const values = new Map(Object.entries(inputs));
  function read(term, depth = 0) {
    if (depth > 16) throw Error('Invalid King configuration');
    if (typeof term === 'string' && values.has(term)) return values.get(term);
    if (term === null || Number.isFinite(term)) return term;
    if (!Array.isArray(term) || term.length > 5) throw Error('Invalid King term');
    const [op, ...args] = term;
    const [a,b,c] = args.map(arg => read(arg,depth+1));
    switch (op) {
      case 'if': return a ? b : c;
      case 'and': return Boolean(a && b);
      case 'or': return a ?? b;
      case '==': return a === b;
      case '>': return a != null && a > b;
      case '>=': return a != null && a >= b;
      case '+': return a+b+(c ?? 0);
      case '-': return a == null || b == null ? null : a-b;
      case '*': return a*b;
      case '/': return a/b;
      case 'max': return Math.max(a,b);
      case 'min': return Math.min(a,b);
      case 'decay': return 2 ** (-a/b);
      case 'percentile': return loads.length ? 100 * loads.reduce((n,v) =>
        n + (v > a ? 1 : v === a ? .5 : 0),0) / loads.length : null;
      default: throw Error('Invalid King operation');
    }
  }
  if (!Array.isArray(cfg.steps) || cfg.steps.length > 64) throw Error('Invalid King steps');
  cfg.steps.forEach((step,i) => values.set('$'+i, read(step)));
  const [fast,slow,sample,decision] = [cfg.a,cfg.b,cfg.sample,cfg.decision].map(i=>values.get('$'+i));
  if (![fast,slow,sample].every(Number.isFinite) || typeof decision !== 'boolean') throw Error('Invalid King output');
  return {fast,slow,sample,decision};
}

// Complete a final in chronological order. No repeat can extend a window.
export function advance(player, game, cfg) {
  const day = dayNumber(game.date);
  if (!Number.isInteger(day) || !Number.isFinite(game.minutes) || game.minutes < 0 || !Number.isFinite(game.points) ||
      (player.last != null && player.last >= day)) throw Error('Invalid King Prop appearance');
  const { loads = [], minutes = [], points = [] } = player;
  const active = inWindow(player, game.date, cfg);
  const {fast,slow,sample,decision} = compute(cfg, {
    gap:day-(player.last ?? day-99), fast:player.fast || 0, slow:player.slow || 0,
    reset:!!game.reset, loadCount:loads.length, mid:median(minutes),
    minutes:game.minutes, ot:game.ot || 0, opening:game.opening ?? null,
    mean:points.length === cfg.avg ? points.reduce((a,b)=>a+b,0)/cfg.avg : null,
  }, loads);
  if (!active && game.starter === true && !game.reset && decision &&
      Number.isFinite(game.opening) && game.opening > 0) player.trigger = day;
  if (player.last != null) loads.push(sample);
  minutes.push(game.minutes);
  if (game.eligible !== false) points.push(game.points);
  Object.assign(player, {last:day,fast,slow,loads:loads.slice(-cfg.n),
    minutes:minutes.slice(-cfg.avg), points:points.slice(-cfg.avg), absences:0});
  return {selected:active && game.starter === true};
}
