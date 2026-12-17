// COURT KINGZ — Court Kings Interactive Statistical Prop Board & Universal Staking/TV Tray
import {
  CK_MARKETS,
  CK_ZONES,
  computeFractionalKelly,
  normalizeCkMarket,
  rankCourtKingsBoard,
  scorePropRow,
} from './scoring.mjs';
import {
  aiFilterReason,
  DEFAULT_PLAYER_STATS_FILTERS,
  LEADERBOARD_BY_CODE,
  LEADERBOARD_MARKETS,
  buildPlayerStatsFilterContext,
  countActivePlayerStatsFilters,
  formatMelbourneUpdated,
  formatMpgDisplay,
  formatSeasonDisplay,
  hasAnyPlayerStatsFilter,
  isPropOnMelbourneToday,
  labelYear,
  normalizeNbaTeam,
  normalizePlayerName,
  regularSeason,
  top50PresetLabel,
} from './player-stats.mjs';
import { espnTrackerPlayers, normalizePersonalTvEntry } from '../tv-tracker/stats.mjs';

const WATCHLIST_KEY = 'ck.stats.watchlist.v1';
const LOCAL_LIST_KEY = 'ck.universal.props.v1';
const AUTO_TV_KEY = 'ck.stats.autotv.v1';

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const fmtSigned = (num, digits = 1) => {
  if (typeof num !== 'number' || !Number.isFinite(num)) return '—';
  const rounded = Number(num.toFixed(digits));
  return rounded > 0 ? `+${rounded.toFixed(digits)}` : rounded < 0 ? `−${Math.abs(rounded).toFixed(digits)}` : '0.0';
};

const fmtRankDelta = delta => {
  if (!Number.isInteger(delta) || delta === 0) return '<span class="cks-neu">—</span>';
  return delta > 0
    ? `<span class="cks-pos">↑ ${delta}</span>`
    : `<span class="cks-neg">↓ ${Math.abs(delta)}</span>`;
};

const fmtTipTime = iso => {
  if (!iso || !Number.isFinite(Date.parse(iso))) return 'Upcoming';
  try {
    return new Intl.DateTimeFormat('en-AU', {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Australia/Melbourne',
    }).format(new Date(iso));
  } catch {
    return 'Upcoming';
  }
};

const initials = name =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0] || '')
    .join('')
    .toUpperCase() || 'CK';

const NBA_TEAM_COLORS = Object.freeze({
  ATL: '#C8102E', BOS: '#007A33', BKN: '#2A2E38', CHA: '#00788C', CHI: '#CE1141',
  CLE: '#860038', DAL: '#00538C', DEN: '#0E2240', DET: '#C8102E', GSW: '#1D428A',
  HOU: '#CE1141', IND: '#002D62', LAC: '#C8102E', LAL: '#552583', MEM: '#5D76A9',
  MIA: '#98002E', MIL: '#00471B', MIN: '#0C2340', NOP: '#0C2340', NYK: '#F58426',
  OKC: '#007AC1', ORL: '#0077C0', PHI: '#006BB6', PHX: '#1D1160', POR: '#E03A3E',
  SAC: '#5A2D81', SAS: '#3E4652', TOR: '#CE1141', UTA: '#002B5C', WAS: '#002B5C',
});

function renderPlayerAvatar(row, sizeClass = '') {
  const pid = row?.espnPlayerId && /^\d{1,12}$/.test(String(row.espnPlayerId)) ? String(row.espnPlayerId) : '';
  const bg = NBA_TEAM_COLORS[String(row?.team || '').toUpperCase()] || '#2b3145';
  const cls = sizeClass ? `cks-avatar ${sizeClass}` : 'cks-avatar';
  const imgTag = pid
    ? `<img class="cks-avatar-img" src="/api/court-kings/headshot?id=${esc(pid)}" alt="" loading="lazy" decoding="async">`
    : '';
  return `<span class="${cls}" style="--cks-team:${bg}" aria-hidden="true"><span class="cks-avatar-fallback">${esc(initials(row?.player || row?.name))}</span>${imgTag}</span>`;
}

async function apiJson(path, method = 'GET', payload = undefined) {
  const opts = {
    method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  };
  if (payload !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(payload);
  }
  const res = await fetch(`/api/${path}`, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || data?.reason || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

let sharedPlayerStatsPromise = null;
let sharedPlayerStatsUntil = 0;
function fetchSharedPlayerStats() {
  const now = Date.now();
  if (sharedPlayerStatsPromise && now < sharedPlayerStatsUntil) {
    return sharedPlayerStatsPromise;
  }
  sharedPlayerStatsUntil = now + 60_000;
  sharedPlayerStatsPromise = apiJson('court-kings/player-stats').catch(err => {
    sharedPlayerStatsUntil = 0;
    throw err;
  });
  return sharedPlayerStatsPromise;
}

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage quota/privacy block
  }
}

function zoneToneClass(oppRank, side, enabled) {
  if (!enabled) return 'cks-zone-dim';
  if (typeof oppRank !== 'number' || !Number.isFinite(oppRank)) return 'cks-zone-neutral';
  const helps = side === 'under' ? oppRank <= 10 : oppRank >= 21;
  const hurts = side === 'under' ? oppRank >= 21 : oppRank <= 10;
  return helps ? 'cks-zone-good' : hurts ? 'cks-zone-bad' : 'cks-zone-neutral';
}

function renderCourtSvg(row) {
  if (!row.isScoringMarket) return '';
  const z = row.zones || {};
  const side = row.side;
  const isThreeOnly = row.zoneMode === 'three';
  const rankLabel = id => (typeof z[id]?.oppRank === 'number' ? `#${z[id].oppRank}` : '—');
  const cls = (id, is3) => zoneToneClass(z[id]?.oppRank, side, !isThreeOnly || is3);

  return `
    <svg class="cks-court-svg" viewBox="0 0 340 192" role="img" aria-label="Opponent half-court shot zone defense ranks">
      <path class="${cls('aboveArc', true)}" d="M 34 62 L 34 188 L 306 188 L 306 62 A 136 124 0 0 1 34 62 Z" stroke-width="1.5"/>
      <rect class="${cls('leftCorner', true)}" x="4" y="4" width="30" height="72" stroke-width="1.5"/>
      <rect class="${cls('rightCorner', true)}" x="306" y="4" width="30" height="72" stroke-width="1.5"/>
      <path class="${cls('midRange', false)}" d="M 34 4 L 306 4 L 306 62 A 136 124 0 0 1 34 62 Z" stroke-width="1.5"/>
      <rect class="${cls('paint', false)}" x="122" y="4" width="96" height="94" stroke-width="1.5"/>
      <path class="${cls('rim', false)}" d="M 140 22 A 30 30 0 0 0 200 22 Z" stroke-width="1.5"/>
      <circle cx="170" cy="18" r="5" fill="none" stroke="#f5c451" stroke-width="2"/>
      <text x="19" y="44" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${rankLabel('leftCorner')}</text>
      <text x="321" y="44" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${rankLabel('rightCorner')}</text>
      <text x="170" y="42" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${rankLabel('rim')}</text>
      <text x="170" y="80" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${rankLabel('paint')}</text>
      <text x="170" y="122" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${rankLabel('midRange')}</text>
      <text x="170" y="172" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${rankLabel('aboveArc')}</text>
    </svg>
  `;
}

function renderSparkline(row) {
  const logs = Array.isArray(row.logs) ? row.logs.slice(0, 10).reverse() : [];
  let barsHtml = '';
  if (logs.length) {
    const maxStat = Math.max(row.line * 1.4, ...logs.map(l => Number(l.stat) || 0), 1);
    barsHtml = logs
      .map(l => {
        const h = Math.max(20, Math.round(((Number(l.stat) || 0) / maxStat) * 100));
        const tone = l.outcome === 'hit' ? 'is-hit' : l.outcome === 'miss' ? 'is-miss' : l.outcome === 'push' ? 'is-push' : '';
        return `<i class="${tone}" style="height:${h}%"></i>`;
      })
      .join('');
  } else if (typeof row.hitPct === 'number') {
    const hitBars = Math.round((row.hitPct / 100) * 10);
    barsHtml = Array.from({ length: 10 }, (_, idx) => `<i class="${idx < hitBars ? 'is-hit' : 'is-miss'}" style="height:${idx < hitBars ? 82 : 45}%"></i>`).join('');
  }
  const pctText = typeof row.hitPct === 'number' ? `${Math.round(row.hitPct)}%` : '—';
  const shortTag = row.sampleSize > 0 && row.sampleSize < 10 ? ` <small class="cks-neu">n=${row.sampleSize}</small>` : '';
  return `<span class="cks-spark">${barsHtml ? `<span class="cks-spark-bars" aria-hidden="true">${barsHtml}</span>` : ''}<span>${pctText}${shortTag}</span></span>`;
}

function renderRoleWarningBadge(ns) {
  if (!ns?.warning) return '';
  if (ns.warning === 'rising') {
    return `<span class="cks-warn-tag cks-warn-rising">${esc(ns.warningLabel)}</span>`;
  }
  if (ns.warning === 'increasing') {
    return `<span class="cks-warn-tag cks-warn-inc">${esc(ns.warningLabel)}</span>`;
  }
  if (ns.warning === 'falling') {
    return `<span class="cks-warn-tag cks-warn-falling">${esc(ns.warningLabel)}</span>`;
  }
  return '';
}

function renderRecentMpgText(ns) {
  if (!ns) return 'L5: Unavailable';
  if (ns.isFullLast5 && typeof ns.recentMpg === 'number') {
    return `L5: ${ns.recentMpg.toFixed(1)} MPG (${fmtSigned(ns.deltaMpg, 1)})`;
  }
  if (ns.isPartialRecent && typeof ns.recentMpg === 'number') {
    return `Partial (${ns.recentGames}G): ${ns.recentMpg.toFixed(1)} MPG`;
  }
  return 'L5: Unavailable';
}

function renderNbaRowContext(row, ps) {
  const ns = row.nbaStats;
  if (!ns) return '';
  const bits = [];
  if (ps.leaderboard && ns.leaderRank != null) {
    bits.push(
      `<b style="color:var(--cks-gold);">#${ns.leaderRank} ${esc(ps.leaderboard)}</b> · ${ns.leaderTotal} tot · ${ns.leaderAverage?.toFixed(1)}/G (${ns.gp} GP)`
    );
  }
  const showMinutes =
    ps.minutesMin > 0 ||
    ps.underSignals ||
    Boolean(ps.roleMode) ||
    ps.hideRisingFromUnder ||
    Boolean(ns.warning);
  if (showMinutes && ns.seasonMpg !== null) {
    bits.push(`${esc(ns.seasonMpgDisplay)} MPG (${ns.gp} GP) · ${esc(renderRecentMpgText(ns))}`);
  }
  if (ps.threePaMode && ns.fg3aPerGame !== null) {
    bits.push(
      `${ns.fg3aPerGame.toFixed(1)} 3PA/G · ${ns.fg3mPerGame !== null ? `${ns.fg3mPerGame.toFixed(1)} 3PM/G` : '—'} · ${ns.fg3Pct !== null ? `${ns.fg3Pct.toFixed(1)}% 3P` : '—'} (${ns.gp} GP)`
    );
  }
  if ((row.market === 'ra' && String(ps.l10RaMin || '').trim() !== '') && ns.l10Ra?.available) {
    bits.push(
      `L10 RA: ${ns.l10Ra.last10Ra.toFixed(1)}/G (${fmtSigned(ns.l10Ra.deltaRa, 1)} vs season ${ns.l10Ra.seasonRa?.toFixed(1) ?? '—'})`
    );
  }
  const badges = [];
  if (ns.smallSample && (ps.underSignals || ps.minutesMin > 0 || ps.leaderboard)) {
    badges.push(`<span class="cks-warn-tag cks-warn-sample">Small Sample (${ns.gp} GP)</span>`);
  }
  const roleBadge = renderRoleWarningBadge(ns);
  if (roleBadge) badges.push(roleBadge);
  if (!bits.length && !badges.length) return '';
  return `<div class="cks-nba-subline">${bits.map(x => `<span>${x}</span>`).join(' · ')} ${badges.join(' ')}</div>`;
}

async function resolveEspnBindingForProp(prop) {
  if (prop.espnGameId && prop.espnPlayerId) {
    return { gameId: String(prop.espnGameId), playerId: String(prop.espnPlayerId) };
  }
  try {
    let espnGameId = prop.espnGameId ? String(prop.espnGameId) : null;
    if (!espnGameId) {
      const sb = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard').then(r => (r.ok ? r.json() : null));
      for (const ev of Array.isArray(sb?.events) ? sb.events : []) {
        const comp = ev?.competitions?.[0];
        const away = comp?.competitors?.find(c => c.homeAway === 'away')?.team?.abbreviation;
        const home = comp?.competitors?.find(c => c.homeAway === 'home')?.team?.abbreviation;
        if (away && home && `${away}-${home}` === prop.gameKey) {
          espnGameId = String(ev.id);
          break;
        }
      }
    }
    if (!espnGameId) return null;
    const summary = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${encodeURIComponent(espnGameId)}`).then(r => (r.ok ? r.json() : null));
    if (!summary) return null;
    const roster = espnTrackerPlayers(summary, espnGameId);
    const wanted = String(prop.player || '').trim().toLowerCase();
    const hit = roster.find(p => String(p.name || '').trim().toLowerCase() === wanted);
    return hit ? { gameId: espnGameId, playerId: String(hit.id) } : null;
  } catch {
    return null;
  }
}

export function mountCourtKings(container, { notify = () => {}, navigate = () => {} } = {}) {
  let disposed = false;

  const state = {
    loading: true,
    error: '',
    slate: { games: [], props: [], counts: {}, generatedAt: null, liveSource: '', rosterPositions: {}, espnPlayerIds: {} },
    statsData: { season: regularSeason(), seasonType: 'Regular Season', source: 'NBA.com Traditional', status: 'loading', updated: null, players: [] },
    view: 'rankings', // 'rankings' | 'movers' | 'mylist' | 'watchlist'
    includePace: true,
    paceWindow: 10,
    side: 'Over',
    market: 'all',
    game: '',
    q: '',
    sort: 'score',
    dir: 'desc',
    aiFiltered: false,
    aligned: false,
    helps: false,
    hurts: false,
    match: false,
    zones: false,
    only: false,
    form: false,
    full: false,
    ps: { ...DEFAULT_PLAYER_STATS_FILTERS },
    openSections: {
      s01: true,
      s02: true,
      s03: true,
      s04: false,
      s05: false,
      s06: false,
      s07: false,
      s08: true,
    },
    visibleLimit: 64,
    selectedId: null,
    mobileDrawerOpen: false,
    zonesTableOpen: false,
    pickedLogIndex: 0,
    filtersModalOpen: false,
    guideModalOpen: false,
    watchlist: new Set(readJsonStorage(WATCHLIST_KEY, [])),
    universalList: readJsonStorage(LOCAL_LIST_KEY, []),
    tickedIds: new Set(),
    oddsOverrides: {},
    dockOpen: false,
    autoTvSync: Boolean(readJsonStorage(AUTO_TV_KEY, true)),
    bankroll: 500,
    unitStake: 10,
    currency: 'AUD',
    kellyEdge: '3.5',
    kellyFraction: 0.25,
    stakeInput: '10',
    coinsEnabled: false,
    coinsAccount: null,
    coinsStake: '5',
    actionFeedback: '',
    busyAction: false,
  };

  const root = document.createElement('div');
  root.className = 'cks-root';
  root.setAttribute('data-testid', 'court-kings-page');
  const headerEl = document.createElement('header');
  headerEl.className = 'cks-topbar';
  headerEl.innerHTML = `
    <h1 class="cks-sr-only">Court Kings</h1>
    <div class="cks-topbar-head">
      <div class="cks-topbar-games-title">
        <span class="cks-topbar-games-label" data-role="games-pace-title">Games · L10 Pace</span>
        <button type="button" class="cks-th-btn" data-role="top-clear-game" data-act="clear-game" style="color:var(--cks-green);display:none;">Clear game</button>
        <p class="cks-sub" data-role="updated-label">Syncing upcoming NBA slate…</p>
      </div>
      <div class="cks-top-actions">
        <input
          type="search"
          class="cks-search"
          placeholder="Search players or teams…"
          aria-label="Search players or teams"
          value=""
          data-act="search"
        >
        <button type="button" class="cks-btn" data-act="open-guide" title="How Court Kings 0-100 scoring works">Scoring guide</button>
        <button type="button" class="cks-btn" data-act="export-csv" data-role="export-btn" disabled>Export CSV</button>
      </div>
    </div>
    <div class="cks-top-games" data-role="top-games-list" aria-label="Upcoming NBA slate games"></div>
  `;
  const bodyEl = document.createElement('div');
  root.replaceChildren(headerEl, bodyEl);
  container.replaceChildren(root);

  function setFilterFlag(key, nextVal) {
    const val = Boolean(nextVal);
    state[key] = val;
    if (val && (key === 'helps' || key === 'aligned')) state.hurts = false;
    if (val && key === 'hurts') {
      state.helps = false;
      state.aligned = false;
    }
    state.visibleLimit = 64;
  }

  function broadcastUniversalList() {
    writeJsonStorage(LOCAL_LIST_KEY, state.universalList);
    window.dispatchEvent(new CustomEvent('ck:universal-props', { detail: { items: state.universalList } }));
  }

  function prepareBoardDataset() {
    const now = new Date();
    const psContext = buildPlayerStatsFilterContext({
      statsData: state.statsData,
      slate: state.slate,
      filters: state.ps,
      now,
    });
    const preScored = (Array.isArray(state.slate.props) ? state.slate.props : [])
      .filter(r => r && r.status !== 'Out')
      .map(r => psContext.enrichRow(scorePropRow(r, { paceWindow: state.paceWindow, includePace: state.includePace })));
    for (const row of preScored) {
      row.aiReason = aiFilterReason(row, psContext.gamesByKey.get(row.gameKey), state.statsData, now);
    }
    return { now, psContext, preScored };
  }

  function rowMatchesBaseAndPs(r, s, psFilters, psContext, diagnostics = null) {
    if (s.aiFiltered && r.aiReason !== null) return false;
    const idsOnly =
      s.view === 'watchlist'
        ? s.watchlist
        : s.view === 'mylist'
          ? new Set(s.universalList.map(i => i.id))
          : null;
    if (idsOnly instanceof Set && !idsOnly.has(r.id)) return false;
    const effSide = (s.view === 'watchlist' || s.view === 'mylist' ? 'Both' : s.side).toLowerCase();
    if (effSide === 'over' && r.side !== 'over') return false;
    if (effSide === 'under' && r.side !== 'under') return false;
    const normMarket = s.market && s.market !== 'all' ? (normalizeCkMarket(s.market) || s.market) : 'all';
    if (normMarket !== 'all' && r.market !== normMarket) return false;
    if (s.game && r.gameKey !== s.game && r.game !== s.game) return false;
    const query = typeof s.q === 'string' ? s.q.trim().toLowerCase() : '';
    if (query) {
      const hay = `${r.player || ''} ${r.team || ''} ${r.opp || ''} ${r.game || ''} ${r.marketLabel || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    const b = r.breakdown;
    if (s.aligned) {
      if (!(b.defenseAvailable && b.defensePts > 0)) return false;
      if (!(b.paceAvailable && b.pacePts > 0.05)) return false;
      if (r.isScoringMarket && !(b.zonesAvailable && b.zonePts > 0.05)) return false;
    }
    if (s.helps && !(b.paceAvailable && b.pacePts > 0.05)) return false;
    if (s.hurts && !(b.paceAvailable && b.pacePts < -0.05)) return false;
    if (s.match && !(b.defenseAvailable && b.defensePts > 0)) return false;
    if (s.zones && !(b.zonesAvailable && b.zonePts > 0.05)) return false;
    if (s.only && (r.questionable || r.availability === 'Q' || r.availability === 'D')) return false;
    if (s.form && !(typeof r.hitPct === 'number' && r.hitPct >= 60)) return false;
    if (s.full && !(r.sampleSize >= 10)) return false;
    if (!psContext.matchesFilters(r, psFilters, diagnostics)) return false;
    return true;
  }

  function activeRankedRows(dataset = null) {
    const ds = dataset || prepareBoardDataset();
    const diagnostics = { nbaUnavailable: false, toughUnavailableCount: 0, toughMissing: new Set() };
    const matching = ds.preScored.filter(r => rowMatchesBaseAndPs(r, state, state.ps, ds.psContext, diagnostics));
    const allowedIds = new Set(matching.map(r => r.id));
    const byId = new Map(matching.map(r => [r.id, r]));

    const ranked = rankCourtKingsBoard(state.slate.props, {
      includePace: state.includePace,
      paceWindow: state.paceWindow,
      side: state.view === 'watchlist' || state.view === 'mylist' ? 'Both' : state.side,
      market: state.market,
      game: state.game,
      q: state.q,
      sort: state.view === 'movers' && state.sort === 'score' ? 'move' : state.sort,
      dir: state.dir,
      aligned: state.aligned,
      helps: state.helps,
      hurts: state.hurts,
      match: state.match,
      zones: state.zones,
      only: state.only,
      form: state.form,
      full: state.full,
      idsOnly: allowedIds,
    }).map(r => {
      const rich = byId.get(r.id);
      return rich ? { ...r, nbaStats: rich.nbaStats, toughEval: rich.toughEval } : r;
    });

    return { ranked, diagnostics, ds };
  }

  function countPreviewMatches(ds, stateOverrides = {}, psOverrides = {}) {
    const nextState = { ...state, ...stateOverrides };
    const nextPs = { ...state.ps, ...psOverrides };
    const ctx =
      psOverrides.leaderboard && psOverrides.leaderboard !== state.ps.leaderboard
        ? buildPlayerStatsFilterContext({ statsData: state.statsData, slate: state.slate, filters: nextPs, now: ds.now })
        : ds.psContext;
    let count = 0;
    for (const r of ds.preScored) {
      if (rowMatchesBaseAndPs(r, nextState, nextPs, ctx, null)) count++;
    }
    return count;
  }

  async function syncPropToTvTracker(item, silent = false) {
    if (!item.tvMarket) {
      if (!silent) state.actionFeedback = `${item.marketLabel} is saved to your list (TV live counter supports box-score markets).`;
      return false;
    }
    const binding = await resolveEspnBindingForProp(item);
    if (!binding) {
      if (!silent) state.actionFeedback = `Saved ${item.player} to your universal list. Live ESPN roster ID unlocks closer to tip-off for TV Mode.`;
      return false;
    }
    const payload = {
      gameId: binding.gameId,
      playerId: binding.playerId,
      market: item.tvMarket,
      side: item.side,
      line: item.line,
      playerLabel: item.player,
      gameLabel: item.game,
      title: `${item.player} · ${item.side === 'under' ? 'Under' : 'Over'} ${item.line} ${item.marketLabel}`,
    };
    if (!normalizePersonalTvEntry(payload)) return false;
    try {
      await apiJson('tv/personal-tracker', 'POST', payload);
      window.dispatchEvent(new CustomEvent('ck:tracker-refresh'));
      if (!silent) state.actionFeedback = `${item.player} synced to My Tracker & TV Mode!`;
      return true;
    } catch (err) {
      if (!silent) state.actionFeedback = err.message || 'Could not sync to TV Mode.';
      return false;
    }
  }

  async function toggleUniversalProp(row) {
    const exists = state.universalList.some(x => x.id === row.id);
    if (exists) {
      state.universalList = state.universalList.filter(x => x.id !== row.id);
      state.tickedIds.delete(row.id);
      broadcastUniversalList();
      render();
      apiJson('court-kings/list', 'DELETE', { id: row.id }).catch(() => {});
      return;
    }
    const item = {
      id: row.id,
      player: row.player,
      team: row.team,
      opp: row.opp,
      game: row.game,
      gameKey: row.gameKey,
      market: row.market,
      marketLabel: row.marketLabel,
      tvMarket: row.tvMarket,
      bltMarket: row.bltMarket,
      side: row.side,
      line: row.line,
      decimalOdds: row.decimalOdds,
      americanOdds: row.americanOdds,
      bookmaker: row.bookmaker,
      score: row.score,
      rankDelta: row.rankDelta,
      coinEligible: row.coinEligible,
      marketId: row.marketId,
      espnGameId: row.espnGameId,
      espnPlayerId: row.espnPlayerId,
      tipISO: row.tipISO,
    };
    state.universalList = [item, ...state.universalList.filter(x => x.id !== item.id)].slice(0, 40);
    state.tickedIds.add(item.id);
    state.actionFeedback = `Added ${item.player} (${item.side === 'under' ? 'U' : 'O'} ${item.line} ${item.marketLabel}) to your Universal List.`;
    broadcastUniversalList();
    render();

    try {
      await apiJson('court-kings/list', 'POST', { item });
    } catch {
      // Kept in localStorage
    }
    if (state.autoTvSync) {
      await syncPropToTvTracker(item, true);
      render();
    }
  }

  function exportCsv(rows) {
    const cols = ['Rank', 'Player', 'Team', 'Opp', 'Game', 'Market', 'Side', 'Line', 'Odds', 'Book', 'Score', 'NoPaceScore', 'RankDelta', 'DvPRank', 'L10HitPct', 'SeasonMPG', 'Last5MPG', 'SeasonGP'];
    const csvCell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [cols.join(',')];
    for (const r of rows) {
      lines.push([
        r.displayRank,
        r.player,
        r.team,
        r.opp,
        r.game,
        r.marketLabel,
        r.side === 'under' ? 'Under' : 'Over',
        r.line,
        r.americanOdds || r.decimalOdds || '',
        r.bookmaker || '',
        r.score,
        r.scoreWithoutPace,
        r.rankDelta,
        r.dvpRank ?? '',
        r.hitPct ?? '',
        r.nbaStats?.seasonMpgDisplay ?? '',
        r.nbaStats?.isFullLast5 ? r.nbaStats.recentMpg.toFixed(1) : '',
        r.nbaStats?.gp ?? '',
      ].map(csvCell).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Court-Kings-NBA-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderNbaStatusBanner() {
    const st = state.statsData?.status || 'unavailable';
    const seasonLabel = `${formatSeasonDisplay(state.statsData?.season || regularSeason())} Regular Season`;
    const pillCls =
      st === 'fresh' ? 'cks-status-fresh' : st === 'stale' ? 'cks-status-stale' : 'cks-status-unavailable';
    const pillText = st === 'loading' ? 'Syncing' : st === 'fresh' ? 'Fresh' : st === 'stale' ? 'Stale' : 'Unavailable';
    const updatedStr = state.statsData?.updated
      ? `Updated ${formatMelbourneUpdated(state.statsData.updated)}`
      : st === 'loading'
        ? 'Loading verified snapshot…'
        : 'No verified official snapshot available';
    return `
      <div class="cks-nba-meta" role="status">
        <div>
          <strong style="color:var(--cks-gold);">${esc(seasonLabel)}</strong>
          <span> · Official NBA.com Traditional · ${esc(updatedStr)}</span>
        </div>
        <span class="cks-status-pill ${pillCls}">${esc(pillText)}</span>
      </div>
    `;
  }

  function renderInlineTop50Panel(ds) {
    if (!state.ps.leaderboard || !state.ps.inspectTop50) return '';
    const code = state.ps.leaderboard;
    const year = labelYear(ds.now);
    const title = top50PresetLabel(code, ds.now);
    if (!ds.psContext.statsAvailable) {
      return `
        <section class="cks-inline-top50" aria-label="${esc(title)} complete leaderboard">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong>${esc(title)} · Complete League Leaderboard</strong>
            <button type="button" class="cks-btn cks-btn-sm" data-act="toggle-inspect-top50">Hide Top 50</button>
          </div>
          <p class="cks-sub" style="margin:6px 0 0;">Official NBA.com 2026–27 Regular Season totals are currently unavailable.</p>
        </section>
      `;
    }
    const leaders = ds.psContext.leadersList;
    const todayTeams = new Set(
      (state.slate.games || [])
        .filter(g => isPropOnMelbourneToday(g, ds.psContext.gamesByKey, ds.now))
        .flatMap(g => [normalizeNbaTeam(g.away), normalizeNbaTeam(g.home)])
        .filter(Boolean)
    );
    const matchingPropByPlayerId = new Map();
    for (const r of ds.preScored) {
      if (r.nbaStats?.nbaPlayerId && r.market === LEADERBOARD_BY_CODE.get(code)?.ckMarket) {
        if (!state.ps.todayOnly || isPropOnMelbourneToday(r, ds.psContext.gamesByKey, ds.now)) {
          if (!matchingPropByPlayerId.has(r.nbaStats.nbaPlayerId)) {
            matchingPropByPlayerId.set(r.nbaStats.nbaPlayerId, r);
          }
        }
      }
    }

    const visibleLeaders = state.ps.todayOnly
      ? leaders.filter(p => todayTeams.has(p.team) || matchingPropByPlayerId.has(p.id))
      : leaders;

    const espnMap = state.slate.espnPlayerIds || {};
    return `
      <section class="cks-inline-top50" aria-label="${esc(title)} complete leaderboard">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <strong>${esc(title)} · Complete Top 50 (${visibleLeaders.length}${state.ps.todayOnly ? ' on Today’s slate — original league ranks preserved' : ' league-wide'})</strong>
            <div class="cks-sub">Ranked by verified ${esc(formatSeasonDisplay(state.statsData.season))} Regular Season totals · Ties share competition rank</div>
          </div>
          <button type="button" class="cks-btn cks-btn-sm" data-act="toggle-inspect-top50">Hide Top 50</button>
        </div>
        <div class="cks-inline-top50-scroll">
          <table class="cks-table" style="font-size:0.77rem;">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Team</th>
                <th>GP</th>
                <th>Total</th>
                <th>Avg/G</th>
                <th>Active Slate Prop</th>
              </tr>
            </thead>
            <tbody>
              ${visibleLeaders.map(p => {
                const liveProp = matchingPropByPlayerId.get(p.id) || null;
                const espnId = liveProp?.espnPlayerId || espnMap[normalizePlayerName(p.name)] || '';
                return `
                  <tr>
                    <td><b style="color:var(--cks-gold);">#${p.rank}</b></td>
                    <td>
                      <div class="cks-player-cell">
                        ${renderPlayerAvatar({ player: p.name, team: p.team, espnPlayerId: espnId }, 'cks-avatar-sm')}
                        <span>${esc(p.name)}</span>
                      </div>
                    </td>
                    <td>${esc(p.team)}</td>
                    <td>${p.GP}</td>
                    <td><b>${p.total}</b></td>
                    <td>${p.average.toFixed(1)}</td>
                    <td>${liveProp ? `<span class="${liveProp.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${liveProp.side === 'under' ? 'U' : 'O'} ${liveProp.line}</span> · Score ${liveProp.score.toFixed(1)}` : '<span class="cks-neu">No active prop on slate</span>'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderBreakdownPanel(selected) {
    if (!selected) {
      return `
        <div class="cks-card-box">
          <p class="cks-neu" style="margin:0;font-size:0.84rem;">Select any prop row to inspect its 0–100 score math, half-court shot zones, pace impact, official NBA season context, and recent game log.</p>
        </div>
      `;
    }
    const b = selected.breakdown;
    const ns = selected.nbaStats;
    const inList = state.universalList.some(x => x.id === selected.id);
    const isStarred = state.watchlist.has(selected.id);
    const oddsText = selected.americanOdds
      ? `${selected.americanOdds} (${selected.decimalOdds?.toFixed(2)})`
      : selected.decimalOdds
        ? selected.decimalOdds.toFixed(2)
        : 'No listed price';
    const paceHelps = b.paceAvailable && b.pacePts > 0.05;
    const paceHurts = b.paceAvailable && b.pacePts < -0.05;
    const paceTitle = !b.paceAvailable
      ? 'Pace awaiting team window'
      : paceHelps
        ? `Pace helps this ${selected.side}`
        : paceHurts
          ? `Pace hurts this ${selected.side}`
          : 'Neutral game pace';

    const logs = Array.isArray(selected.logs) ? selected.logs.slice(0, 10).reverse() : [];
    const pickedIdx = logs.length ? Math.min(state.pickedLogIndex, logs.length - 1) : -1;
    const pickedLog = pickedIdx >= 0 ? logs[pickedIdx] : null;
    const maxLogVal = logs.length ? Math.max(selected.line * 1.35, ...logs.map(g => Number(g.stat) || 0), 1) : 1;
    const lineBottomPct = Math.min(92, Math.max(8, Math.round((selected.line / maxLogVal) * 86)));

    let topZoneNote = '';
    if (selected.isScoringMarket && selected.zones) {
      let bestZone = null, totalAtt = 0;
      for (const z of CK_ZONES) {
        if (selected.zoneMode === 'three' && !z.isThree) continue;
        const att = Number(selected.zones[z.id]?.fga) || 0;
        totalAtt += att;
        if (att > 0 && (!bestZone || att > bestZone.att)) {
          bestZone = { label: z.label, att, rank: selected.zones[z.id]?.oppRank };
        }
      }
      if (bestZone && totalAtt > 0) {
        const share = Math.round((bestZone.att / totalAtt) * 100);
        topZoneNote = `<p class="cks-sub" style="margin:7px 0 0;">${share}% of ${esc(selected.player)}'s tracked attempts come from ${esc(bestZone.label.toLowerCase())}${bestZone.rank ? ` (${esc(selected.opp || 'Opp')} ranks #${bestZone.rank})` : ''}.</p>`;
      }
    }

    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <strong style="font-size:0.95rem;">Prop breakdown</strong>
        <div style="display:flex;gap:6px;">
          <button type="button" class="cks-star ${isStarred ? 'is-on' : ''}" data-act="star" data-id="${esc(selected.id)}" aria-label="Save to Watchlist">${isStarred ? '★' : '☆'}</button>
          <button type="button" class="cks-btn cks-btn-sm cks-drawer-close" data-act="close-drawer">Close</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;">
        <div class="cks-player-cell">
          ${renderPlayerAvatar(selected, 'cks-avatar-lg')}
          <div>
            <div class="cks-player-name">${esc(selected.player)} ${selected.questionable ? '<span class="cks-q-badge">Q</span>' : ''}</div>
            <div class="cks-prop-line">${esc([selected.team, selected.verifiedPosition || selected.position, selected.opp ? `vs ${selected.opp}` : selected.game].filter(Boolean).join(' · '))}</div>
          </div>
        </div>
        <button type="button" class="cks-btn cks-btn-sm ${inList ? 'cks-btn-green' : 'cks-btn-gold'}" data-act="toggle-list" data-id="${esc(selected.id)}">
          ${inList ? '✓ In My List' : '+ Add to List'}
        </button>
      </div>

      <div class="cks-card-box">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
          <strong><span class="${selected.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${selected.side === 'under' ? 'Under' : 'Over'} ${selected.line}</span> ${esc(selected.marketLabel)}</strong>
          <strong>${esc(oddsText)}</strong>
        </div>
        <div class="cks-sub">${selected.bookmaker ? `Best listed price at ${esc(selected.bookmaker)}` : esc(selected.source || 'Court Kingz Research')}${selected.coinEligible ? ' · <span class="cks-coin-tag">Coins Ready</span>' : ''}</div>
      </div>

      <div class="cks-card-box">
        <div class="cks-card-head">
          <span>NBA Season Context (${esc(formatSeasonDisplay(state.statsData?.season || regularSeason()))})</span>
          <span style="color:var(--cks-gold);">${ns ? `${ns.gp} GP` : 'Unavailable'}</span>
        </div>
        ${ns ? `
          <ul class="cks-waterfall" style="margin:6px 0 0;">
            <li><span>Season MPG</span><b>${esc(ns.seasonMpgDisplay)} MPG${ns.smallSample ? ' · <span class="cks-warn-tag cks-warn-sample">Small Sample</span>' : ''}</b></li>
            <li><span>Recent appearances MPG</span><b>${ns.isFullLast5 ? `${ns.recentMpg.toFixed(1)} MPG (Last 5)` : ns.isPartialRecent ? `${ns.recentMpg.toFixed(1)} MPG (Partial ${ns.recentGames}G)` : 'Unavailable (<3G)'}</b></li>
            <li><span>Minutes difference</span><b>${ns.deltaMpg !== null ? fmtSigned(ns.deltaMpg, 1) : 'Unavailable'} ${renderRoleWarningBadge(ns)}</b></li>
            <li><span>${esc(selected.marketLabel)} season total / avg</span><b>${ns.seasonMarketTotal !== null ? `${ns.seasonMarketTotal} (${ns.seasonMarketAvg.toFixed(1)}/G)` : 'Unavailable'}</b></li>
            <li><span>Player production rank (#1 = highest)</span><b>${ns.productionRank ? `#${ns.productionRank} of ${ns.productionTotalPlayers}` : 'Unavailable'}</b></li>
            <li><span>Opponent defense rank (#1 = fewest allowed)</span><b>${selected.dvpVerified?.teamsRanked === 30 ? `#${selected.dvpVerified.unscaledRank} of 30 (${selected.dvpVerified.oppGames}G)` : selected.dvpRank ? `#${selected.dvpRank} (partial coverage)` : 'Unavailable'}</b></li>
            <li><span>3-point volume (FG3A)</span><b>${ns.fg3aPerGame !== null ? `${ns.fg3aPerGame.toFixed(1)} 3PA/G · ${ns.fg3mPerGame?.toFixed(1) ?? '—'} 3PM/G (${ns.fg3Pct !== null ? `${ns.fg3Pct.toFixed(1)}%` : '—'})` : 'Unavailable'}</b></li>
            ${selected.market === 'ra' ? `<li><span>Last 10 RA/G</span><b>${ns.l10Ra?.available ? `${ns.l10Ra.last10Ra.toFixed(1)}/G (${fmtSigned(ns.l10Ra.deltaRa, 1)} vs season · ${esc(ns.l10Ra.source)})` : 'Unavailable (<10G)'}</b></li>` : ''}
          </ul>
        ` : `<p class="cks-sub" style="margin:0;">Verified official NBA.com season record unavailable for this player/team; matchup score remains unaffected.</p>`}
      </div>

      <div class="cks-card-box">
        <div class="cks-card-head">
          <span>${esc(paceTitle)}</span>
          <span class="${b.pacePts > 0.05 ? 'cks-pos' : b.pacePts < -0.05 ? 'cks-neg' : 'cks-neu'}">${b.paceAvailable ? `${fmtSigned(b.pacePts)} score pts` : 'Unavailable'}</span>
        </div>
        ${b.paceAvailable ? `
          <div class="cks-pace-trio">
            <div><small>${esc(selected.team || 'Team')}</small><strong>${b.teamPace?.toFixed(1)}</strong></div>
            <div><small>Matchup</small><strong>${b.gamePace?.toFixed(1)}</strong></div>
            <div><small>${esc(selected.opp || 'Opp')}</small><strong>${b.oppPace?.toFixed(1)}</strong></div>
          </div>
          <div class="cks-sub">
            ${fmtSigned(b.paceChange, 2)} possessions per 48 vs ${esc(selected.team || 'team')}'s L${state.paceWindow}.${b.projectedStatDelta !== null ? ` At the same rate, that's ${fmtSigned(b.projectedStatDelta, 2)} ${esc(selected.marketLabel.toLowerCase())}.` : ''}
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.76rem;margin-top:7px;padding-top:6px;border-top:1px solid var(--cks-border);">
            <span>No pace <b>#${selected.noPaceRank}</b></span>
            <span>With pace <b>#${selected.withPaceRank}</b></span>
            <span>${fmtRankDelta(selected.rankDelta)}</span>
          </div>
        ` : `<p class="cks-sub" style="margin:0;">Team L${state.paceWindow} pace is treated as neutral (0.0) until verified completed games load.</p>`}
      </div>

      ${selected.isScoringMarket ? `
        <div class="cks-card-box">
          <div class="cks-card-head">
            <span>Shot zones</span>
            <span class="${b.zonePts > 0.05 ? 'cks-pos' : b.zonePts < -0.05 ? 'cks-neg' : 'cks-neu'}">${b.zonesAvailable ? `${fmtSigned(b.zonePts)} pts` : 'Unavailable'}</span>
          </div>
          ${renderCourtSvg(selected)}
          ${topZoneNote}
          ${selected.zones ? `
            <button type="button" class="cks-btn cks-btn-sm" style="width:100%;margin-top:8px;" data-act="toggle-zones-table">
              ${state.zonesTableOpen ? 'Hide zone table' : `All zones · ${b.zoneAttempts} attempts`}
            </button>
            ${state.zonesTableOpen ? `
              <table class="cks-table" style="margin-top:6px;font-size:0.75rem;">
                <thead><tr><th>Zone</th><th>FGA</th><th>Opp FG%</th><th>Rank</th></tr></thead>
                <tbody>
                  ${CK_ZONES.filter(z => selected.zoneMode !== 'three' || z.isThree).map(z => {
                    const zd = selected.zones?.[z.id];
                    return `<tr><td>${esc(z.label)}</td><td>${zd?.fga ?? 0}</td><td>${zd?.oppFgPct != null ? `${zd.oppFgPct}%` : '—'}</td><td>${zd?.oppRank ? `#${zd.oppRank}` : '—'}</td></tr>`;
                  }).join('')}
                </tbody>
              </table>
            ` : ''}
          ` : '<p class="cks-sub" style="margin:6px 0 0;">Zone attempt breakdown unavailable; treated as neutral (0.0).</p>'}
        </div>
      ` : ''}

      <div class="cks-card-box">
        <div class="cks-card-head">
          <span>Defense vs ${esc(selected.verifiedPosition || selected.position || 'Position')}</span>
          <span class="${b.defensePts > 0 ? 'cks-pos' : b.defensePts < 0 ? 'cks-neg' : 'cks-neu'}">${selected.dvpRank ? `#${selected.dvpRank} of 30` : 'Unavailable'}</span>
        </div>
        <div class="cks-sub">
          ${selected.dvpRank
            ? `${selected.dvpAllowed != null ? `${selected.dvpAllowed} allowed per game · ` : ''}Rank #1 allows the fewest, #30 allows the most.`
            : 'Opponent position defense rank unavailable; scored neutrally (0.0).'}
        </div>
      </div>

      <div class="cks-card-box">
        <div class="cks-card-head">
          <span>Matchup score math</span>
          <strong>Rank #${selected.displayRank} · ${selected.score.toFixed(1)} / 100</strong>
        </div>
        <ul class="cks-waterfall">
          <li><span>Starting baseline</span><span>50.0</span></li>
          <li><span>Defense vs position (±20)</span><span class="${b.defensePts > 0 ? 'cks-pos' : b.defensePts < 0 ? 'cks-neg' : 'cks-neu'}">${b.defenseAvailable ? fmtSigned(b.defensePts) : 'Unavailable (0.0)'}</span></li>
          <li><span>Shot zones (±8)</span><span class="${b.zonePts > 0 ? 'cks-pos' : b.zonePts < 0 ? 'cks-neg' : 'cks-neu'}">${b.zonesSkipped ? 'Skipped' : b.zonesAvailable ? fmtSigned(b.zonePts) : 'Unavailable (0.0)'}</span></li>
          <li><span>Recent form (±16)</span><span class="${b.formPts > 0 ? 'cks-pos' : b.formPts < 0 ? 'cks-neg' : 'cks-neu'}">${b.formAvailable ? fmtSigned(b.formPts) : 'Unavailable (0.0)'}</span></li>
          <li><span>Pace adjustment (±6)</span><span class="${!state.includePace ? 'cks-neu' : b.pacePts > 0 ? 'cks-pos' : b.pacePts < 0 ? 'cks-neg' : 'cks-neu'}">${!state.includePace ? 'Off' : b.paceAvailable ? fmtSigned(b.pacePts) : 'Unavailable (0.0)'}</span></li>
          <li class="cks-wf-total"><span>Court Kings Score</span><span>${selected.score.toFixed(1)} / 100</span></li>
        </ul>
      </div>

      <div class="cks-card-box">
        <div class="cks-card-head">
          <span>Last 10 appearances</span>
          <span>${selected.sampleSize ? `${selected.hits}/${selected.sampleSize - selected.pushes} hit (${selected.hitPct ?? 0}%)` : (selected.hitPct != null ? `${selected.hitPct}% hit` : 'Awaiting game logs')}</span>
        </div>
        ${logs.length ? `
          <div class="cks-l10-chart">
            <div class="cks-l10-line" style="bottom:${lineBottomPct}%" title="Line ${selected.line}"></div>
            ${logs.map((g, idx) => {
              const barPct = Math.max(8, Math.min(98, Math.round(((Number(g.stat) || 0) / maxLogVal) * 86)));
              const cls = g.outcome === 'hit' ? 'is-hit' : g.outcome === 'miss' ? 'is-miss' : g.outcome === 'push' ? 'is-push' : '';
              return `<button type="button" class="cks-l10-bar ${cls} ${idx === pickedIdx ? 'is-picked' : ''}" data-act="pick-log" data-idx="${idx}" aria-label="${esc(g.date)} ${g.stat} ${esc(selected.marketLabel)}"><span style="height:${barPct}%"></span></button>`;
            }).join('')}
          </div>
          ${pickedLog ? `<div class="cks-sub">${esc(pickedLog.date || 'Game')}${pickedLog.opp ? ` vs ${esc(pickedLog.opp)}` : ''}${pickedLog.minutes != null ? ` · ${pickedLog.minutes} min` : ''} · <b>${pickedLog.stat} ${esc(selected.marketLabel)}</b></div>` : ''}
        ` : `<div class="cks-sub">Box-score bars populate automatically when completed appearances load.</div>`}
      </div>
    `;
  }

  function renderUniversalDock() {
    const items = state.universalList;
    const selectedItems = items.filter(i => state.tickedIds.has(i.id));
    const effectiveLegs = selectedItems.length ? selectedItems : items.slice(0, 2);

    const legOdds = item => {
      const ov = Number(state.oddsOverrides[item.id]);
      if (Number.isFinite(ov) && ov > 1.001) return ov;
      if (typeof item.decimalOdds === 'number' && item.decimalOdds > 1.001) return item.decimalOdds;
      return null;
    };

    const allHaveOdds = effectiveLegs.length > 0 && effectiveLegs.every(i => legOdds(i) !== null);
    const combinedOdds = allHaveOdds
      ? Math.round(effectiveLegs.reduce((prod, i) => prod * legOdds(i), 1) * 100) / 100
      : null;

    const kelly = computeFractionalKelly({
      decimalOdds: combinedOdds || 1.91,
      edgePct: Number(state.kellyEdge),
      fraction: state.kellyFraction,
      bankroll: state.bankroll,
    });

    const coinReadyLegs = effectiveLegs.filter(i => i.coinEligible);

    return `
      <aside class="cks-dock" aria-label="Universal Prop List, Multi Builder, Kelly Calculator and TV Sync">
        <div class="cks-dock-bar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong style="color:var(--cks-gold);">♛ Universal Prop List (${items.length})</strong>
            <span class="cks-sub">
              ${combinedOdds ? `${effectiveLegs.length}-Leg Combined: <b style="color:var(--cks-text)">${combinedOdds.toFixed(2)}x</b>` : 'Add props to build Multis, size Kelly stakes, place Coins slips & watch in TV Mode'}
            </span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.76rem;color:var(--cks-muted);cursor:pointer;">
              <input type="checkbox" data-act="toggle-autotv" ${state.autoTvSync ? 'checked' : ''}> Auto-sync TV Mode
            </label>
            <button type="button" class="cks-btn cks-btn-sm" data-act="go-page" data-page="tv">Watch TV Mode ↗</button>
            <button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="toggle-dock">
              ${state.dockOpen ? 'Hide Staking & Multi Tray' : `Open Multi & Kelly (${items.length})`}
            </button>
          </div>
        </div>

        ${state.actionFeedback ? `<div style="padding:0 14px 8px;font-size:0.78rem;color:var(--cks-green);" role="status">${esc(state.actionFeedback)}</div>` : ''}

        ${state.dockOpen ? `
          <div class="cks-dock-body">
            <div class="cks-dock-grid">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong style="font-size:0.84rem;">Saved Props (tick 2+ for Multi Builder)</strong>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="cks-btn cks-btn-sm" data-act="sync-all-tv">Sync ticked to TV Mode</button>
                    ${items.length ? `<button type="button" class="cks-btn cks-btn-sm" data-act="clear-list">Clear</button>` : ''}
                  </div>
                </div>
                ${items.length ? `
                  <ul class="cks-tray-list">
                    ${items.map(item => {
                      const curOdds = state.oddsOverrides[item.id] ?? (item.decimalOdds ? item.decimalOdds.toFixed(2) : '');
                      return `
                        <li class="cks-tray-item">
                          <label style="display:flex;align-items:center;gap:8px;min-width:0;cursor:pointer;">
                            <input type="checkbox" data-act="tick-leg" data-id="${esc(item.id)}" ${state.tickedIds.has(item.id) ? 'checked' : ''}>
                            ${renderPlayerAvatar(item, 'cks-avatar-sm')}
                            <span>
                              <b>${esc(item.player)}</b> · <span class="${item.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${item.side === 'under' ? 'U' : 'O'} ${item.line}</span> ${esc(item.marketLabel)}
                              <small class="cks-neu">(${esc(item.game)}${item.score != null ? ` · Score ${item.score}` : ''})</small>
                              ${item.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
                            </span>
                          </label>
                          <div style="display:flex;align-items:center;gap:6px;">
                            <input type="number" step="0.01" min="1.01" max="1000" placeholder="Dec odds" value="${esc(curOdds)}" data-act="leg-odds" data-id="${esc(item.id)}" aria-label="Decimal odds for ${esc(item.player)}" style="width:74px;min-height:34px;padding:0 6px;border-radius:7px;border:1px solid var(--cks-border);background:var(--cks-bg);color:var(--cks-text);font-size:0.78rem;">
                            <button type="button" class="cks-btn cks-btn-sm" data-act="tv-one" data-id="${esc(item.id)}" title="Push to TV Mode">TV</button>
                            <button type="button" class="cks-btn cks-btn-sm" data-act="remove-item" data-id="${esc(item.id)}" aria-label="Remove ${esc(item.player)}">✕</button>
                          </div>
                        </li>
                      `;
                    }).join('')}
                  </ul>
                ` : `<p class="cks-sub">Tap <b>+ Add</b> on any prop row above to add it to your universal list.</p>`}
              </div>

              <div style="display:flex;flex-direction:column;gap:10px;">
                <div class="cks-card-box" style="margin-top:0;">
                  <div class="cks-card-head">
                    <span>Fractional Kelly Stakes Calculator</span>
                    <span class="cks-neu">Bankroll: ${state.currency === 'AUD' ? 'A$' : '$'}${state.bankroll.toFixed(2)}</span>
                  </div>
                  <div class="cks-seg" role="group" aria-label="Kelly fraction">
                    ${[[0.25, '¼ Kelly'], [0.5, '½ Kelly'], [1, 'Full Kelly']].map(([val, lbl]) => `
                      <button type="button" class="${state.kellyFraction === val ? 'is-active' : ''}" data-act="kelly-frac" data-val="${val}">${lbl}</button>
                    `).join('')}
                  </div>
                  <div class="cks-field-row">
                    <label class="cks-field">
                      <span>Your Edge %</span>
                      <input type="number" step="0.5" min="0" max="50" value="${esc(state.kellyEdge)}" data-act="kelly-edge">
                    </label>
                    <label class="cks-field">
                      <span>Target Dec Odds</span>
                      <input type="text" readonly value="${combinedOdds ? combinedOdds.toFixed(2) : '1.91 (set odds)'}">
                    </label>
                    <button type="button" class="cks-btn cks-btn-sm cks-btn-green" data-act="apply-kelly">
                      Use ${state.currency === 'AUD' ? 'A$' : '$'}${kelly.stake.toFixed(2)} (${kelly.fractionPct}%)
                    </button>
                  </div>
                  <p class="cks-sub" style="margin:6px 0 0;">${esc(kelly.warning || kelly.tip)}</p>
                </div>

                <div class="cks-card-box" style="margin-top:0;">
                  <div class="cks-card-head">
                    <span>Multi Builder (2+ Legs) & Rocket Ladder</span>
                    <span>${combinedOdds ? `Combined: ${combinedOdds.toFixed(2)}x` : 'Enter leg odds'}</span>
                  </div>
                  <div class="cks-field-row">
                    <label class="cks-field">
                      <span>Stake (${state.currency === 'AUD' ? 'A$' : '$'})</span>
                      <input type="number" step="0.5" min="1" value="${esc(state.stakeInput)}" data-act="stake-input">
                    </label>
                    <button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="save-multi" ${state.busyAction ? 'disabled' : ''}>
                      Save ${effectiveLegs.length}-Leg Multi
                    </button>
                    <button type="button" class="cks-btn cks-btn-sm" data-act="log-single-bet" ${state.busyAction ? 'disabled' : ''}>
                      Log Bet / Ladder
                    </button>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                    <button type="button" class="cks-btn cks-btn-sm" data-act="go-page" data-page="multi-builder">Open Multi Builder ↗</button>
                    <button type="button" class="cks-btn cks-btn-sm" data-act="go-page" data-page="ladder">Open Ladder Challenge ↗</button>
                  </div>
                </div>

                <div class="cks-card-box" style="margin-top:0;">
                  <div class="cks-card-head">
                    <span>Virtual Coins (Tiffany_AI Slip)</span>
                    <span style="color:var(--cks-gold);">
                      ${state.coinsAccount ? `Balance: ${Number(state.coinsAccount.balance || 0).toFixed(2)} Coins` : state.coinsEnabled ? 'Wallet closed' : 'Coins closed'}
                    </span>
                  </div>
                  ${state.coinsEnabled && !state.coinsAccount ? `
                    <button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="open-coins">Open Free Coins Wallet</button>
                  ` : `
                    <div class="cks-field-row">
                      <label class="cks-field">
                        <span>Coins Stake</span>
                        <input type="number" step="1" min="1" value="${esc(state.coinsStake)}" data-act="coins-stake">
                      </label>
                      <button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="stake-coins-single" ${!coinReadyLegs.length || state.busyAction ? 'disabled' : ''}>
                        Stake Single (${coinReadyLegs.length})
                      </button>
                      <button type="button" class="cks-btn cks-btn-sm" data-act="stake-coins-multi" ${coinReadyLegs.length < 2 || state.busyAction ? 'disabled' : ''}>
                        Stake Coins Multi
                      </button>
                      <button type="button" class="cks-btn cks-btn-sm" data-act="go-page" data-page="slip">Bet Slip ↗</button>
                    </div>
                    <p class="cks-sub" style="margin:6px 0 0;">Virtual Coins only (no cash value). Props tagged <b>Coins</b> from Today's Props, AI Watching & Tiffany_AI can be staked directly.</p>
                  `}
                </div>
              </div>
            </div>
          </div>
        ` : ''}
      </aside>
    `;
  }

  function collectConflictExplanations(diagnostics, rankedCount, ds) {
    const notes = [];
    if (state.ps.underSignals && state.side === 'Over' && state.view !== 'watchlist' && state.view !== 'mylist') {
      const underMatchCount = countPreviewMatches(ds, { side: 'Under' }, {});
      notes.push({
        text: `Prop Side is currently set to Over, while Under 28 MPG · Under Signals only includes Under props.`,
        act: 'fix-side-under',
        btn: `Switch Side to Under (${underMatchCount} props)`,
      });
    }
    if (state.ps.leaderboard) {
      const lbMeta = LEADERBOARD_BY_CODE.get(state.ps.leaderboard);
      if (lbMeta && state.market !== 'all' && state.market !== lbMeta.ckMarket) {
        const mLabel = CK_MARKETS.find(m => m.id === state.market)?.label || state.market;
        notes.push({
          text: `Active market tab (${mLabel}) conflicts with ${top50PresetLabel(lbMeta.code, ds.now)} (${lbMeta.label} props).`,
          act: 'fix-market-all',
          btn: 'Show All Props Market',
        });
      }
    }
    const raMin = String(state.ps.l10RaMin || '').trim();
    if (raMin !== '' && Number(raMin) > 0 && state.market !== 'all' && state.market !== 'ra') {
      const mLabel = CK_MARKETS.find(m => m.id === state.market)?.label || state.market;
      notes.push({
        text: `Active market tab (${mLabel}) conflicts with Last 10 RA/G threshold (Reb + Ast props).`,
        act: 'fix-market-ra',
        btn: 'Switch Market to Reb + Ast',
      });
    }
    if (state.ps.threePaMode === 'custom') {
      const minV = String(state.ps.threePaMin || '').trim();
      const maxV = String(state.ps.threePaMax || '').trim();
      if (minV !== '' && maxV !== '' && Number(minV) > Number(maxV)) {
        notes.push({
          text: `Custom 3PA minimum (${minV}) exceeds custom maximum (${maxV}).`,
          act: 'reset-sec',
          sec: 's07',
          btn: 'Reset 3PA Range',
        });
      }
    }
    if (diagnostics.nbaUnavailable) {
      notes.push({
        text: 'Official NBA.com 2026–27 Regular Season player statistics are currently UNAVAILABLE. NBA season filters fail closed rather than substituting another provider or zeros.',
        act: '',
        btn: '',
      });
    }
    if (state.ps.toughMatchup && diagnostics.toughUnavailableCount > 0 && rankedCount === 0) {
      notes.push({
        text: `Tough Matchup defensive coverage is UNAVAILABLE for ${diagnostics.toughUnavailableCount} candidate prop(s): ${[...diagnostics.toughMissing].slice(0, 3).join('; ')}.`,
        act: '',
        btn: '',
      });
    }
    return notes;
  }

  function renderCollapsibleSection(secKey, num, title, hasActive, resetKey, innerHtml) {
    const isOpen = Boolean(state.openSections[secKey]);
    return `
      <div class="cks-fsec" data-sec="${secKey}">
        <div class="cks-fsec-head">
          <button type="button" class="cks-fsec-toggle" data-act="toggle-fsec" data-sec="${secKey}" aria-expanded="${isOpen}">
            <span class="cks-fsec-num">${num}</span>
            <span>${esc(title)}</span>
            <span class="cks-neu" style="margin-left:auto;font-size:0.75rem;">${isOpen ? '▾' : '▸'}</span>
          </button>
          ${hasActive && resetKey ? `<button type="button" class="cks-fsec-reset" data-act="reset-sec" data-sec="${resetKey}">Reset</button>` : ''}
        </div>
        ${isOpen ? `<div class="cks-fsec-body">${innerHtml}</div>` : ''}
      </div>
    `;
  }

  function renderFiltersSectionsHtml(ds, ranked, diagnostics) {
    const ps = state.ps;
    const conflicts = collectConflictExplanations(diagnostics, ranked.length, ds);

    // 01 — Game selection
    const todayMatchCount = countPreviewMatches(ds, {}, { todayOnly: true });
    const s01Html = `
      <label class="cks-field" style="margin-bottom:8px;">
        <span>Game</span>
        <select class="cks-select" data-act="game-select" aria-label="Filter by game">
          <option value="" ${!state.game ? 'selected' : ''}>All games (${state.slate.props.length} props)</option>
          ${state.slate.games.map(g => `<option value="${esc(g.gameKey)}" ${state.game === g.gameKey ? 'selected' : ''}>${esc(g.label)}${typeof g.propCount === 'number' ? ` (${g.propCount} props)` : ''}</option>`).join('')}
        </select>
      </label>
      <label class="cks-check-item ${ps.todayOnly ? 'is-checked' : ''}">
        <span style="display:inline-flex;align-items:center;gap:10px;">
          <input type="checkbox" role="switch" data-act="ps-today" ${ps.todayOnly ? 'checked' : ''}>
          <span>Today’s slate (Melbourne date · preserves league ranks)</span>
        </span>
        <span class="cks-badge">${todayMatchCount}</span>
      </label>
    `;

    // 02 — Sort by
    const s02Html = `
      <label class="cks-field">
        <span>Sort order</span>
        <select class="cks-select" data-act="sort-select" aria-label="Sort props by">
          ${[
            ['score:desc', 'Score · High to low'],
            ['score:asc', 'Score · Low to high'],
            ['move:desc', 'Rank Δ · Biggest pace gainers'],
            ['move:asc', 'Rank Δ · Biggest pace droppers'],
            ['l10:desc', 'L10 Hit % · High to low'],
            ['l10:asc', 'L10 Hit % · Low to high'],
            ['matchup:desc', 'Matchup DvP · Best first'],
            ['matchup:asc', 'Matchup DvP · Toughest first'],
            ['zones:desc', 'Shot Zones · Best fit first'],
            ['zones:asc', 'Shot Zones · Worst fit first'],
            ['pace:desc', 'Pace impact · Most helpful first'],
            ['pace:asc', 'Pace impact · Most adverse first'],
          ].map(([v, l]) => `<option value="${v}" ${`${state.sort}:${state.dir}` === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </label>
    `;

    // 03 — Season leaderboards (exact 10 presets, ranked by totals)
    const s03Html = `
      <p class="cks-sub" style="margin:0 0 8px;">League-wide Top 50 by official ${esc(formatSeasonDisplay(state.statsData?.season || regularSeason()))} Regular Season TOTALS (combo components summed before ranking).</p>
      <div class="cks-preset-grid" role="group" aria-label="Season Top 50 leaderboards">
        ${LEADERBOARD_MARKETS.map(m => {
          const active = ps.leaderboard === m.code;
          const cnt = countPreviewMatches(ds, {}, { leaderboard: m.code });
          return `
            <button type="button" class="cks-preset-btn ${active ? 'is-active' : ''}" data-act="ps-leaderboard" data-code="${m.code}" aria-pressed="${active}">
              <span>${esc(top50PresetLabel(m.code, ds.now))}</span>
              <span class="cks-badge">${ds.psContext.statsAvailable ? cnt : '—'}</span>
            </button>
          `;
        }).join('')}
      </div>
      ${ps.leaderboard ? `
        <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.78rem;cursor:pointer;">
            <input type="checkbox" data-act="ps-inspect-top50" ${ps.inspectTop50 ? 'checked' : ''}>
            <span>Inspect complete Top 50 inline (including players without active props)</span>
          </label>
        </div>
      ` : ''}
    `;

    // 04 — Playing time (27+ MPG default when activated, 30+ MPG option)
    const min27Cnt = countPreviewMatches(ds, {}, { minutesMin: 27 });
    const min30Cnt = countPreviewMatches(ds, {}, { minutesMin: 30 });
    const s04Html = `
      <p class="cks-sub" style="margin:0 0 8px;">Inclusive cutoffs using unrounded raw season MPG (Total MIN ÷ GP).</p>
      <div class="cks-check-list">
        <label class="cks-check-item ${ps.minutesMin === 27 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-minutes" data-min="27" ${ps.minutesMin === 27 ? 'checked' : ''}>
            <span>27+ MPG (default playing-time threshold)</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min27Cnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.minutesMin === 30 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-minutes" data-min="30" ${ps.minutesMin === 30 ? 'checked' : ''}>
            <span>30+ MPG</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min30Cnt : '—'}</span>
        </label>
      </div>
    `;

    // 05 — Under Signals + Tough Matchup + Optional Low Per-36
    const underCnt = countPreviewMatches(ds, {}, { underSignals: true });
    const underIfSideUnderCnt = state.side === 'Over' ? countPreviewMatches(ds, { side: 'Under' }, { underSignals: true }) : underCnt;
    const min10Cnt = countPreviewMatches(ds, {}, { underMinGp10: true });
    const hideRiseCnt = countPreviewMatches(ds, {}, { hideRisingFromUnder: true });
    const toughCnt = countPreviewMatches(ds, {}, { toughMatchup: true });
    const lowP36Cnt = countPreviewMatches(ds, {}, { lowPer36: true });

    const s05Html = `
      <p class="cks-sub" style="margin:0 0 8px;">Research view only: strictly Under props with unrounded season MPG &lt; 28.0. Players averaging 27.0–27.999 MPG can qualify for both 27+ MPG and Under Signals.</p>
      <div class="cks-check-list">
        <label class="cks-check-item ${ps.underSignals ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="underSignals" ${ps.underSignals ? 'checked' : ''}>
            <span>Under 28 MPG · Under Signals</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? underCnt : '—'}</span>
        </label>
        ${state.side === 'Over' ? `
          <div class="cks-sub" style="padding:6px 9px;border-radius:8px;background:rgba(245,196,81,0.1);color:var(--cks-gold);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;">
            <span>Side toggle is currently Over (${underIfSideUnderCnt} Under Signals available on Under side).</span>
            <button type="button" class="cks-btn cks-btn-sm" data-act="fix-side-under">Switch Side to Under</button>
          </div>
        ` : ''}
        <label class="cks-check-item ${ps.underMinGp10 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="underMinGp10" ${ps.underMinGp10 ? 'checked' : ''}>
            <span>Minimum 10-game season sample (GP ≥ 10)</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min10Cnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.toughMatchup ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="toughMatchup" ${ps.toughMatchup ? 'checked' : ''}>
            <span>Tough Matchup (verified 30-team, 10+ opp GP, exact position &amp; market)</span>
          </span>
          <span class="cks-badge">${toughCnt}</span>
        </label>
        ${ps.toughMatchup ? `
          <label class="cks-field" style="margin:2px 0 4px;">
            <span>Tough Matchup tier (#1 opponent rank = allows fewest)</span>
            <select class="cks-select" data-act="ps-tough-mode" aria-label="Tough Matchup tier">
              <option value="standard" ${ps.toughMode === 'standard' ? 'selected' : ''}>Standard · Opponent rank #1–#8 (10+ opp GP · 30 teams)</option>
              <option value="expanded10" ${ps.toughMode === 'expanded10' ? 'selected' : ''}>Expanded · Opponent rank #1–#10 (10+ opp GP · 30 teams)</option>
              <option value="strict" ${ps.toughMode === 'strict' ? 'selected' : ''}>Stricter · #1–#10 + Pace Δ ≤ +0.75 + Shot-Zone Rank ≤ #13</option>
            </select>
          </label>
        ` : ''}
        <label class="cks-check-item ${ps.lowPer36 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="lowPer36" ${ps.lowPer36 ? 'checked' : ''}>
            <span>Optional Low Per-36 Production (Bottom 25% pos-adjusted · 15+ GP &amp; 300+ MIN)</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? lowP36Cnt : '—'}</span>
        </label>
      </div>
      <p class="cks-sub" style="margin:4px 0 0;">Opponent Defensive Rank (#1 allows fewest) is distinct from Player Production Rank (#1 highest player total). Raw low totals are never auto-required to avoid double-counting playing time.</p>
    `;

    // 06 — Recent role changes (Playing Role Changes)
    const roleOpts = [
      ['rising', 'Role Rising (+3.0 MPG or higher vs season)'],
      ['falling', 'Role Falling (−3.0 MPG or lower vs season)'],
      ['stable', 'Stable Minutes (between −3.0 and +3.0 MPG)'],
      ['l5_28', 'Last 5 MPG at least 28.0'],
    ];
    const s06Html = `
      <p class="cks-sub" style="margin:0 0 8px;">Calculated from each player’s 5 most recent verified appearances (DNPs &amp; missed team games excluded). Partial 3–4G samples are labelled and excluded from full L5 filters.</p>
      <div class="cks-check-list">
        ${roleOpts.map(([val, lbl]) => {
          const active = ps.roleMode === val;
          const cnt = countPreviewMatches(ds, {}, { roleMode: val });
          return `
            <label class="cks-check-item ${active ? 'is-checked' : ''}">
              <span style="display:inline-flex;align-items:center;gap:10px;">
                <input type="checkbox" data-act="ps-role" data-role-mode="${val}" ${active ? 'checked' : ''}>
                <span>${esc(lbl)}</span>
              </span>
              <span class="cks-badge">${ds.psContext.statsAvailable ? cnt : '—'}</span>
            </label>
          `;
        }).join('')}
        <label class="cks-check-item ${ps.hideRisingFromUnder ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="hideRisingFromUnder" ${ps.hideRisingFromUnder ? 'checked' : ''}>
            <span>Hide rising-minute players from Under Signals</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? hideRiseCnt : '—'}</span>
        </label>
      </div>
    `;

    // 07 — Shooting volume (3PA Per Game)
    const tpaOpts = [
      ['6.0+', '6.0+ attempts per game (GP ≥ 10)'],
      ['6.5+', '6.5+ attempts per game (GP ≥ 10)'],
      ['under3.5', 'Under 3.5 attempts per game (GP ≥ 10)'],
      ['custom', 'Custom minimum / maximum 3PA/G'],
    ];
    const s07Html = `
      <p class="cks-sub" style="margin:0 0 8px;">Official NBA.com three-point attempts (Total FG3A ÷ GP), independent of 3PM shooting percentage.</p>
      <div class="cks-check-list">
        ${tpaOpts.map(([val, lbl]) => {
          const active = ps.threePaMode === val;
          const cnt = val === 'custom'
            ? countPreviewMatches(ds, {}, { threePaMode: 'custom' })
            : countPreviewMatches(ds, {}, { threePaMode: val });
          return `
            <label class="cks-check-item ${active ? 'is-checked' : ''}">
              <span style="display:inline-flex;align-items:center;gap:10px;">
                <input type="checkbox" data-act="ps-3pa" data-mode="${val}" ${active ? 'checked' : ''}>
                <span>${esc(lbl)}</span>
              </span>
              <span class="cks-badge">${ds.psContext.statsAvailable ? cnt : '—'}</span>
            </label>
          `;
        }).join('')}
      </div>
      ${ps.threePaMode === 'custom' ? `
        <div class="cks-field-row" style="margin-top:6px;">
          <label class="cks-field">
            <span>Min 3PA / game</span>
            <input type="number" step="0.1" min="0" max="25" placeholder="e.g. 5.5" value="${esc(ps.threePaMin)}" data-act="ps-3pa-min" aria-label="Custom minimum 3PA per game">
          </label>
          <label class="cks-field">
            <span>Max 3PA / game</span>
            <input type="number" step="0.1" min="0" max="25" placeholder="e.g. 9.0" value="${esc(ps.threePaMax)}" data-act="ps-3pa-max" aria-label="Custom maximum 3PA per game">
          </label>
        </div>
      ` : ''}
    `;

    // 08 — Existing matchup and performance filters + compact optional Last 10 RA threshold
    const s08Html = `
      <div class="cks-check-list">
        ${[
          ['aligned', 'Matchup and pace both help'],
          ['helps', 'Pace helps'],
          ['hurts', 'Pace hurts'],
          ['match', 'Favorable defense (DvP)'],
          ['zones', 'Favorable shot zones'],
          ['only', 'Available players only (hide Q)'],
          ['form', 'At least 60% L10 hits'],
          ['full', 'Full 10-game sample (n=10)'],
        ].map(([key, label]) => {
          const previewOverrides = { [key]: true };
          if (key === 'helps' || key === 'aligned') previewOverrides.hurts = false;
          if (key === 'hurts') { previewOverrides.helps = false; previewOverrides.aligned = false; }
          const matchCount = countPreviewMatches(ds, previewOverrides, {});
          return `
            <label class="cks-check-item ${state[key] ? 'is-checked' : ''}">
              <span style="display:inline-flex;align-items:center;gap:10px;">
                <input type="checkbox" data-act="toggle-filter" data-filter="${key}" ${state[key] ? 'checked' : ''}>
                <span>${esc(label)}</span>
              </span>
              <span class="cks-badge">${matchCount}</span>
            </label>
          `;
        }).join('')}
      </div>
      <label class="cks-field" style="margin-top:8px;">
        <span>Optional Reb + Ast · Min Last 10 RA per game (requires 10 verified appearances)</span>
        <input type="number" step="0.5" min="0" max="35" placeholder="Off (e.g. 8.5 for RA props)" value="${esc(ps.l10RaMin)}" data-act="ps-l10-ra" aria-label="Minimum Last 10 RA per game">
      </label>
    `;

    return `
      ${renderNbaStatusBanner()}

      ${conflicts.length ? `
        <div class="cks-card-box" style="margin:0 0 10px;border-color:rgba(245,196,81,0.45);">
          ${conflicts.map(c => `
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;font-size:0.78rem;margin-bottom:4px;">
              <span style="color:var(--cks-gold);">${esc(c.text)}</span>
              ${c.act ? `<button type="button" class="cks-btn cks-btn-sm" data-act="${esc(c.act)}" ${c.sec ? `data-sec="${esc(c.sec)}"` : ''}>${esc(c.btn)}</button>` : ''}
            </div>
          `).join('')}
        </div>
      ` : ''}

      <label class="cks-check-item ${state.aiFiltered ? 'is-checked' : ''}">
        <span><input type="checkbox" data-act="toggle-filter" data-filter="aiFiltered" ${state.aiFiltered ? 'checked' : ''}> AI Filtered</span>
        <span class="cks-badge">${countPreviewMatches(ds, { aiFiltered: true })}</span>
      </label>
      <p class="cks-sub" style="margin-bottom:10px">Today before tip-off · minutes, form and defence must agree. Uses your selected side.</p>
      ${renderCollapsibleSection('s01', '01', 'Game selection', Boolean(state.game || ps.todayOnly), 's01', s01Html)}
      ${renderCollapsibleSection('s02', '02', 'Sort by', `${state.sort}:${state.dir}` !== 'score:desc', 's02', s02Html)}
      ${renderCollapsibleSection('s03', '03', 'Season leaderboards', Boolean(ps.leaderboard), 's03', s03Html)}
      ${renderCollapsibleSection('s04', '04', 'Playing time', ps.minutesMin > 0, 's04', s04Html)}
      ${renderCollapsibleSection('s05', '05', 'Under Signals', Boolean(ps.underSignals || ps.underMinGp10 || ps.toughMatchup || ps.lowPer36), 's05', s05Html)}
      ${renderCollapsibleSection('s06', '06', 'Recent role changes', Boolean(ps.roleMode || ps.hideRisingFromUnder), 's06', s06Html)}
      ${renderCollapsibleSection('s07', '07', 'Shooting volume', Boolean(ps.threePaMode), 's07', s07Html)}
      ${renderCollapsibleSection('s08', '08', 'Existing matchup and performance filters', Boolean(state.aligned || state.helps || state.hurts || state.match || state.zones || state.only || state.form || state.full || String(ps.l10RaMin || '').trim()), 's08', s08Html)}
    `;
  }

  function renderInlineRailFilters(ds, ranked, diagnostics, totalActiveFilters) {
    if (state.filtersModalOpen) return '';
    return `
      <div class="cks-rail-filters" aria-label="Filters and sorting">
        <div class="cks-rail-head" style="margin-top:2px;">
          <span>Filters &amp; sorting${totalActiveFilters ? ` (${totalActiveFilters})` : ''}</span>
          ${totalActiveFilters || state.q || state.market !== 'all' ? `<button type="button" class="cks-th-btn" style="color:var(--cks-gold);" data-act="reset-filters">Reset all</button>` : ''}
        </div>
        <div class="cks-sub" style="margin:0 0 8px;">${ranked.length} matching props</div>
        <div class="cks-rail-filters-scroll">
          ${renderFiltersSectionsHtml(ds, ranked, diagnostics)}
        </div>
      </div>
    `;
  }

  function renderFiltersModal(ds, ranked, diagnostics, totalActiveFilters) {
    if (!state.filtersModalOpen) return '';
    return `
      <div class="cks-modal-backdrop" data-act="backdrop-close">
        <div class="cks-modal" role="dialog" aria-modal="true" aria-label="Filters and sorting">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <div>
              <strong>Filters &amp; sorting${totalActiveFilters ? ` (${totalActiveFilters} active)` : ''}</strong>
              <div class="cks-sub">${ranked.length} matching props</div>
            </div>
            <button type="button" class="cks-btn cks-btn-sm" data-act="close-modals">Done</button>
          </div>

          ${renderFiltersSectionsHtml(ds, ranked, diagnostics)}

          <div class="cks-modal-footer">
            <button type="button" class="cks-btn" data-act="reset-filters">Reset all</button>
            <button type="button" class="cks-btn cks-btn-gold" data-act="close-modals">Show ${ranked.length} props</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildActiveFilterChips(now) {
    const chips = [];
    const ps = state.ps;
    if (state.game) {
      const gObj = state.slate.games.find(x => x.gameKey === state.game);
      chips.push({ kind: 'game', label: gObj?.label || state.game });
    }
    if (ps.todayOnly) chips.push({ kind: 'ps:todayOnly', label: 'Today’s slate' });
    if (state.market !== 'all') {
      const mObj = CK_MARKETS.find(m => m.id === state.market);
      chips.push({ kind: 'market', label: mObj?.label || state.market });
    }
    if (state.q.trim()) chips.push({ kind: 'q', label: `Search: "${state.q.trim()}"` });
    if (ps.leaderboard) chips.push({ kind: 'ps:leaderboard', label: top50PresetLabel(ps.leaderboard, now) });
    if (ps.minutesMin === 27 || ps.minutesMin === 30) chips.push({ kind: 'ps:minutesMin', label: `${ps.minutesMin}+ MPG` });
    if (ps.underSignals) chips.push({ kind: 'ps:underSignals', label: 'Under 28 MPG · Under Signals' });
    if (ps.underMinGp10) chips.push({ kind: 'ps:underMinGp10', label: '10+ Season GP' });
    if (ps.toughMatchup) {
      const tier = ps.toughMode === 'strict' ? 'Strict #1–#10' : ps.toughMode === 'expanded10' ? '#1–#10' : '#1–#8';
      chips.push({ kind: 'ps:toughMatchup', label: `Tough Matchup (${tier})` });
    }
    if (ps.lowPer36) chips.push({ kind: 'ps:lowPer36', label: 'Low Per-36 (Bottom 25%)' });
    if (ps.roleMode) {
      const roleLabels = {
        rising: 'Role Rising (+3.0+ MPG)',
        falling: 'Role Falling (−3.0− MPG)',
        stable: 'Stable Minutes (±3.0 MPG)',
        l5_28: 'Last 5 MPG ≥ 28',
      };
      chips.push({ kind: 'ps:roleMode', label: roleLabels[ps.roleMode] || ps.roleMode });
    }
    if (ps.hideRisingFromUnder) chips.push({ kind: 'ps:hideRisingFromUnder', label: 'Hide Rising Minutes' });
    if (ps.threePaMode) {
      const tpaLabel =
        ps.threePaMode === 'custom'
          ? `3PA/G: ${ps.threePaMin || '0'}–${ps.threePaMax || '∞'}`
          : `3PA/G: ${ps.threePaMode === 'under3.5' ? '< 3.5' : ps.threePaMode}`;
      chips.push({ kind: 'ps:threePaMode', label: tpaLabel });
    }
    if (String(ps.l10RaMin || '').trim() !== '' && Number(ps.l10RaMin) > 0) {
      chips.push({ kind: 'ps:l10RaMin', label: `L10 RA ≥ ${ps.l10RaMin}/G` });
    }
    const flagLabels = [
      ['aiFiltered', 'AI Filtered'],
      ['aligned', 'Matchup + pace'],
      ['helps', 'Pace helps'],
      ['hurts', 'Pace hurts'],
      ['match', 'Favorable defense'],
      ['zones', 'Favorable shot zones'],
      ['only', 'Available only'],
      ['form', '60%+ L10 hits'],
      ['full', 'Full L10 sample'],
    ];
    for (const [k, lbl] of flagLabels) {
      if (state[k]) chips.push({ kind: `flag:${k}`, label: lbl });
    }
    return chips;
  }

  let aiExpiry;
  function render() {
    if (disposed) return;
    window.clearTimeout(aiExpiry);
    if (state.aiFiltered) {
      const now = Date.now();
      const deadlines = state.slate.games.map(g => Date.parse(g.tipISO));
      deadlines.push(state.statsData?.updated + 6 * 3600000);
      const next = Math.min(...deadlines.filter(t => t > now));
      if (Number.isFinite(next)) aiExpiry = window.setTimeout(render, Math.min(next - now + 10, 86400000));
    }

    // Preserve active numeric filter input focus & cursor position inside modal
    const activeEl = document.activeElement;
    const preserveInputAct =
      activeEl && bodyEl.contains(activeEl) && ['ps-3pa-min', 'ps-3pa-max', 'ps-l10-ra'].includes(activeEl.dataset?.act)
        ? { act: activeEl.dataset.act, start: activeEl.selectionStart }
        : null;
    const modalScrollEl = bodyEl.querySelector('.cks-modal');
    const prevModalScroll = modalScrollEl ? modalScrollEl.scrollTop : 0;
    const railScrollEl = bodyEl.querySelector('.cks-rail-filters-scroll');
    const prevRailScroll = railScrollEl ? railScrollEl.scrollTop : 0;

    const ds = prepareBoardDataset();
    const { ranked, diagnostics } = activeRankedRows(ds);
    const visible = ranked.slice(0, state.visibleLimit);
    const uniquePlayers = new Set(ranked.map(r => r.playerKey || r.player)).size;

    let selected = ranked.find(r => r.id === state.selectedId) || ranked[0] || null;
    if (selected && state.selectedId !== selected.id) state.selectedId = selected.id;

    const baseFilterCount = [
      state.aiFiltered,
      state.aligned, state.helps, state.hurts, state.match,
      state.zones, state.only, state.form, state.full, Boolean(state.game),
    ].filter(Boolean).length;
    const psFilterCount = countActivePlayerStatsFilters(state.ps);
    const activeFilterCount = baseFilterCount + psFilterCount;

    const updatedLabel = state.slate.generatedAt
      ? `Auto-updated ${fmtTipTime(state.slate.generatedAt)} · every ${state.slate.autoRefreshMinutes || 15}m`
      : 'Syncing upcoming NBA slate…';

    const paceTitleEl = headerEl.querySelector('[data-role="games-pace-title"]');
    if (paceTitleEl) paceTitleEl.textContent = `Games · L${state.paceWindow} Pace`;
    const clearGameBtn = headerEl.querySelector('[data-role="top-clear-game"]');
    if (clearGameBtn) clearGameBtn.style.display = state.game ? '' : 'none';
    const subEl = headerEl.querySelector('[data-role="updated-label"]');
    if (subEl) subEl.textContent = updatedLabel;
    const expBtn = headerEl.querySelector('[data-role="export-btn"]');
    if (expBtn) expBtn.disabled = !ranked.length;
    const searchInput = headerEl.querySelector('[data-act="search"]');
    if (searchInput && document.activeElement !== searchInput && searchInput.value !== state.q) {
      searchInput.value = state.q;
    }
    const topGamesEl = headerEl.querySelector('[data-role="top-games-list"]');
    if (topGamesEl) {
      topGamesEl.innerHTML = state.slate.games.length
        ? state.slate.games
            .map(g => {
              const p = state.paceWindow === 5 ? g.paceL5 : g.paceL10;
              const pCount = typeof g.propCount === 'number' ? `${g.propCount} props` : `L${state.paceWindow}`;
              return `
                <button type="button" class="cks-game-card ${state.game === g.gameKey ? 'is-active' : ''}" data-act="pick-game" data-game="${esc(g.gameKey)}">
                  <div class="cks-game-meta"><span>${esc(fmtTipTime(g.tipISO))}</span><span>${esc(pCount)}</span></div>
                  <div class="cks-game-row"><strong>${esc(g.away)}</strong><span>${p?.away != null ? p.away.toFixed(1) : '—'}</span></div>
                  <div class="cks-game-row"><strong>${esc(g.home)}</strong><span>${p?.home != null ? p.home.toFixed(1) : '—'}</span></div>
                  <div class="cks-game-foot"><span>Game pace</span><b>${p?.game != null ? p.game.toFixed(1) : '—'}</b></div>
                </button>
              `;
            })
            .join('')
        : `<div class="cks-sub" style="padding:4px 0;">Upcoming NBA slate games appear here automatically as schedules post.</div>`;
    }

    const activeChips = buildActiveFilterChips(ds.now);
    const conflicts = collectConflictExplanations(diagnostics, ranked.length, ds);

    bodyEl.innerHTML = `
      <div class="cks-grid">
        <!-- Left Navigation & Inline Filters & Sorting Rail -->
        <aside class="cks-rail" aria-label="Court Kings views and filters">
          <div class="cks-nav-list" role="tablist" aria-label="Board views">
            <button type="button" class="cks-nav-btn ${state.view === 'rankings' ? 'is-active' : ''}" data-act="set-view" data-view="rankings">
              <span>Rankings</span><span class="cks-badge">${state.slate.props.length}</span>
            </button>
            <button type="button" class="cks-nav-btn ${state.view === 'movers' ? 'is-active' : ''}" data-act="set-view" data-view="movers">
              <span>Pace movers</span><span class="cks-badge">Δ</span>
            </button>
            <button type="button" class="cks-nav-btn ${state.view === 'mylist' ? 'is-active' : ''}" data-act="set-view" data-view="mylist">
              <span>My Universal List</span><span class="cks-badge">${state.universalList.length}</span>
            </button>
            <button type="button" class="cks-nav-btn ${state.view === 'watchlist' ? 'is-active' : ''}" data-act="set-view" data-view="watchlist">
              <span>Watchlist ★</span><span class="cks-badge">${state.watchlist.size}</span>
            </button>
          </div>

          ${renderInlineRailFilters(ds, ranked, diagnostics, activeFilterCount)}
        </aside>

        <!-- Center Scored Prop Board -->
        <section class="cks-main" aria-label="NBA prop rankings">
          <div class="cks-markets" role="tablist" aria-label="Prop markets">
            ${CK_MARKETS.map(m => `
              <button type="button" class="cks-pill ${state.market === m.id ? 'is-active' : ''}" data-act="pick-market" data-market="${esc(m.id)}">
                ${esc(m.label)}
              </button>
            `).join('')}
          </div>

          <div class="cks-toolbar">
            <div class="cks-toolbar-group">
              <div class="cks-seg" role="group" aria-label="Prop side">
                ${['Over', 'Under', 'Both'].map(s => `
                  <button type="button" class="${state.side === s ? 'is-active' : ''}" data-act="pick-side" data-side="${s}">${s}</button>
                `).join('')}
              </div>
              <span class="cks-count-line">${ranked.length} props · ${uniquePlayers} players</span>
            </div>

            <div class="cks-toolbar-group">
              <button type="button" class="cks-btn cks-btn-sm ${state.includePace ? 'is-active' : ''}" data-act="toggle-pace" aria-pressed="${state.includePace}">
                ⚡ ${state.includePace ? 'Pace on' : 'Pace off'}
              </button>
              <select class="cks-select" aria-label="Pace sample window" data-act="pace-window">
                <option value="10" ${state.paceWindow === 10 ? 'selected' : ''}>L10 Pace</option>
                <option value="5" ${state.paceWindow === 5 ? 'selected' : ''}>L5 Pace</option>
              </select>
              <button type="button" class="cks-btn cks-btn-sm ${state.aiFiltered ? 'is-active' : ''}" aria-pressed="${state.aiFiltered}" data-act="quick-filter" data-filter="aiFiltered">AI Filtered</button>
              <button type="button" class="cks-btn cks-btn-sm ${state.aligned ? 'is-active' : ''}" data-act="quick-filter" data-filter="aligned">Matchup + pace</button>
              <button type="button" class="cks-btn cks-btn-sm ${state.helps ? 'is-active' : ''}" data-act="quick-filter" data-filter="helps">Pace helps</button>
              <button type="button" class="cks-btn cks-btn-sm ${activeFilterCount ? 'is-active' : ''}" data-act="open-filters">
                Filters${activeFilterCount ? ` (${activeFilterCount})` : ''}
              </button>
            </div>
          </div>

          ${state.market === 'ra' ? `
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;font-size:0.77rem;">
              <span class="cks-neu">Reb + Ast optional filter:</span>
              ${[['', 'All RA'], ['6', 'L10 RA 6.0+'], ['8', 'L10 RA 8.0+'], ['10', 'L10 RA 10.0+']].map(([val, lbl]) => `
                <button type="button" class="cks-btn cks-btn-sm ${String(state.ps.l10RaMin || '') === val ? 'is-active' : ''}" data-act="ps-ra-chip" data-val="${val}">${lbl}</button>
              `).join('')}
            </div>
          ` : ''}

          ${state.aiFiltered ? `
            <details class="cks-card-box" style="margin-bottom:10px">
              <summary>AI Filtered · ${ranked.length} pregame matches today · Melbourne</summary>
              <p class="cks-sub">Rules only. At least 6 hits in 10 appearances, no doubtful or questionable flag, 10+ season games and five recent appearances. Each rank compares 30 teams for this position and stat, with 10+ opponent games.</p>
              <p class="cks-sub">Over · 27+ minutes, drop under 3 minutes, defence #23–30. Under · season and recent minutes below 28, rise under 3 minutes, defence #1–8. For threes, attempts per game must be 6+ for Over or below 3.5 for Under.</p>
              <p class="cks-sub">Across the full board · first reason each row was excluded</p>
              ${Object.entries(ds.preScored.reduce((counts, r) => {
                if (r.aiReason) counts[r.aiReason] = (counts[r.aiReason] || 0) + 1;
                return counts;
              }, {})).map(([reason, count]) => `<div class="cks-sub">${esc(reason)} · ${count}</div>`).join('')}
              <p class="cks-sub">Missing evidence excludes a row. Historical results are not a prediction. The original score is unchanged.</p>
            </details>` : ''}
          ${hasAnyPlayerStatsFilter(state.ps) ? `
            ${renderNbaStatusBanner()}
            ${state.ps.leaderboard ? `
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;">
                <button type="button" class="cks-btn cks-btn-sm ${state.ps.inspectTop50 ? 'is-active' : ''}" data-act="toggle-inspect-top50">
                  ${state.ps.inspectTop50 ? 'Hide complete Top 50' : `Inspect complete ${top50PresetLabel(state.ps.leaderboard, ds.now)}`}
                </button>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.78rem;cursor:pointer;">
                  <input type="checkbox" role="switch" data-act="ps-today" ${state.ps.todayOnly ? 'checked' : ''}>
                  <span>Today’s slate</span>
                </label>
              </div>
            ` : ''}
          ` : ''}

          ${activeChips.length ? `
            <div class="cks-active-chips" aria-label="Active filters">
              ${activeChips.map(c => `<button type="button" class="cks-active-chip" data-act="remove-chip" data-chip="${esc(c.kind)}"><span>${esc(c.label)}</span><span aria-hidden="true">✕</span></button>`).join('')}
              <button type="button" class="cks-active-chip is-reset" data-act="reset-filters">Clear all</button>
            </div>
          ` : ''}

          ${renderInlineTop50Panel(ds)}

          ${!state.includePace ? `<p class="cks-sub" style="margin:0 0 10px;color:var(--cks-gold);">Scores currently exclude pace. Rank Δ shows how many places adding pace moves each prop.</p>` : ''}

          ${state.loading ? `
            <div class="cks-card-box"><p role="status" style="margin:0;">Loading Court Kings statistical slate…</p></div>
          ` : state.error ? `
            <div class="cks-card-box"><p role="alert" style="margin:0;color:var(--cks-red);">${esc(state.error)}</p></div>
          ` : !visible.length ? `
            <div class="cks-card-box">
              <p style="margin:0 0 8px;font-weight:600;">${state.aiFiltered && !ds.preScored.some(r => r.aiReason !== 'Outside today’s pregame window') ? 'No upcoming props today in Melbourne.' : 'No props match your active filters right now.'}</p>
              ${conflicts.length ? conflicts.map(c => `
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin:0 0 8px;font-size:0.81rem;color:var(--cks-gold);">
                  <span>${esc(c.text)}</span>
                  ${c.act ? `<button type="button" class="cks-btn cks-btn-sm" data-act="${esc(c.act)}" ${c.sec ? `data-sec="${esc(c.sec)}"` : ''}>${esc(c.btn)}</button>` : ''}
                </div>
              `).join('') : `<p class="cks-sub" style="margin:0 0 10px;">${state.slate.props.length === 0 ? 'No active pre-game NBA props are posted yet for this window. Court Kings refreshes automatically every 15 minutes as the next NBA slate opens.' : 'Reset filters or switch Over / Under / Both to see all scored props.'}</p>`}
              ${activeFilterCount || state.q || state.market !== 'all' || state.view !== 'rankings' ? `<button type="button" class="cks-btn cks-btn-sm" data-act="reset-filters">Reset filters</button>` : ''}
            </div>
          ` : `
            <!-- Desktop Dense Table -->
            <div class="cks-table-wrap">
              <table class="cks-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player &amp; Line</th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="l10">L10 ${state.sort === 'l10' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="matchup">Matchup ${state.sort === 'matchup' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="zones">Zones ${state.sort === 'zones' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="pace">Pace ${state.sort === 'pace' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="move">Rank Δ ${state.sort === 'move' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th style="text-align:right;"><button type="button" class="cks-th-btn" data-act="sort-col" data-col="score">Score ${state.sort === 'score' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th style="text-align:right;">List</th>
                  </tr>
                </thead>
                <tbody>
                  ${visible.map(r => {
                    const b = r.breakdown;
                    const inList = state.universalList.some(x => x.id === r.id);
                    const starred = state.watchlist.has(r.id);
                    const dvpTone = !r.dvpRank ? 'cks-neu' : b.defensePts > 0 ? 'cks-pos' : b.defensePts < 0 ? 'cks-neg' : 'cks-neu';
                    const zoneTone = b.zonesSkipped || !b.zonesAvailable ? 'cks-neu' : b.zonePts > 0.05 ? 'cks-pos' : b.zonePts < -0.05 ? 'cks-neg' : 'cks-neu';
                    const paceTone = !b.paceAvailable ? 'cks-neu' : b.pacePts > 0.05 ? 'cks-pos' : b.pacePts < -0.05 ? 'cks-neg' : 'cks-neu';
                    const priceLabel = r.americanOdds || (r.decimalOdds ? r.decimalOdds.toFixed(2) : '');
                    const rowContextHtml = renderNbaRowContext(r, state.ps);
                    return `
                      <tr class="cks-row ${selected?.id === r.id ? 'is-selected' : ''}" data-act="select-row" data-id="${esc(r.id)}">
                        <td style="white-space:nowrap;">
                          <span class="cks-neu">${r.displayRank}</span>
                          <button type="button" class="cks-star ${starred ? 'is-on' : ''}" data-act="star" data-id="${esc(r.id)}" aria-label="Star ${esc(r.player)}">${starred ? '★' : '☆'}</button>
                        </td>
                        <td>
                          <div class="cks-player-cell">
                            ${renderPlayerAvatar(r)}
                            <div>
                              <div class="cks-player-name">
                                <span>${esc(r.player)}</span>
                                <small class="cks-neu">${esc(r.team || '')}</small>
                                ${r.questionable ? '<span class="cks-q-badge">Q</span>' : ''}
                                ${r.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
                              </div>
                              <div class="cks-prop-line">
                                <span class="${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${r.side === 'under' ? 'U' : 'O'}</span>
                                ${r.line} ${esc(r.marketLabel)}
                                ${priceLabel ? ` · <b>${esc(priceLabel)}</b>` : ''}
                              </div>
                              ${rowContextHtml}
                            </div>
                          </div>
                        </td>
                        <td>${renderSparkline(r)}</td>
                        <td><span class="${dvpTone}">${r.opp ? `${esc(r.opp)} ` : ''}${r.dvpRank ? `#${r.dvpRank}` : '—'}</span></td>
                        <td><span class="${zoneTone}">${b.zonesSkipped || !b.zonesAvailable ? '—' : fmtSigned(b.zonePts)}</span></td>
                        <td><span class="${paceTone}">${!b.paceAvailable ? '—' : fmtSigned(b.pacePts)}</span></td>
                        <td>${fmtRankDelta(r.rankDelta)}</td>
                        <td style="text-align:right;">
                          <span class="cks-score-cell">
                            <span class="cks-score-val">${r.score.toFixed(1)}</span>
                            <span class="cks-score-bar"><span style="width:${Math.round(r.score)}%"></span></span>
                          </span>
                        </td>
                        <td style="text-align:right;">
                          <button type="button" class="cks-btn cks-btn-sm ${inList ? 'cks-btn-green' : ''}" data-act="toggle-list" data-id="${esc(r.id)}">
                            ${inList ? '✓ Added' : '+ Add'}
                          </button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>

            <!-- Mobile App Touch Card Stack -->
            <div class="cks-mobile-cards">
              ${visible.map(r => {
                const b = r.breakdown;
                const inList = state.universalList.some(x => x.id === r.id);
                const priceLabel = r.americanOdds || (r.decimalOdds ? r.decimalOdds.toFixed(2) : 'No price');
                const rowContextHtml = renderNbaRowContext(r, state.ps);
                return `
                  <article class="cks-mcard ${selected?.id === r.id ? 'is-selected' : ''}">
                    <div class="cks-mcard-top">
                      <div class="cks-player-cell">
                        <span class="cks-rank-pill">#${r.displayRank}</span>
                        ${renderPlayerAvatar(r)}
                        <div>
                          <div class="cks-player-name">
                            <span>${esc(r.player)}</span>
                            <small class="cks-neu">${esc(r.team || '')}</small>
                            ${r.questionable ? '<span class="cks-q-badge">Q</span>' : ''}
                            ${r.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
                          </div>
                          <div class="cks-prop-line">
                            <span class="${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${r.side === 'under' ? 'Under' : 'Over'} ${r.line}</span>
                            ${esc(r.marketLabel)} · <b>${esc(priceLabel)}</b>
                          </div>
                          ${rowContextHtml}
                        </div>
                      </div>
                      <div style="text-align:right;">
                        <div class="cks-score-val">${r.score.toFixed(1)}</div>
                        <div style="font-size:0.74rem;">${fmtRankDelta(r.rankDelta)}</div>
                      </div>
                    </div>
                    <div class="cks-mcard-metrics">
                      <span>L10: ${renderSparkline(r)}</span>
                      <span>DvP: <b class="${b.defensePts > 0 ? 'cks-pos' : b.defensePts < 0 ? 'cks-neg' : 'cks-neu'}">${r.dvpRank ? `#${r.dvpRank}` : '—'}</b></span>
                      <span>Zones: <b>${b.zonesSkipped || !b.zonesAvailable ? '—' : fmtSigned(b.zonePts)}</b></span>
                      <span>Pace: <b class="${b.pacePts > 0.05 ? 'cks-pos' : b.pacePts < -0.05 ? 'cks-neg' : 'cks-neu'}">${b.paceAvailable ? fmtSigned(b.pacePts) : '—'}</b></span>
                    </div>
                    <div class="cks-mcard-actions">
                      <button type="button" class="cks-btn cks-btn-sm" style="flex:1;" data-act="open-mobile-breakdown" data-id="${esc(r.id)}">Math &amp; Zones</button>
                      <button type="button" class="cks-btn cks-btn-sm ${inList ? 'cks-btn-green' : 'cks-btn-gold'}" style="flex:1;" data-act="toggle-list" data-id="${esc(r.id)}">
                        ${inList ? '✓ In Universal List' : '+ Add to My List'}
                      </button>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>

            ${ranked.length > state.visibleLimit ? `
              <div style="margin-top:12px;text-align:center;">
                <button type="button" class="cks-btn" data-act="show-more">Show more props (${ranked.length - state.visibleLimit} remaining)</button>
              </div>
            ` : ''}
          `}
        </section>

        <!-- Right Prop Breakdown Drawer / Mobile Slide-Up Sheet -->
        <aside class="cks-drawer ${state.mobileDrawerOpen ? 'is-mobile-open' : ''}" aria-label="Prop breakdown">
          ${renderBreakdownPanel(selected)}
        </aside>
      </div>

      ${renderUniversalDock()}
      ${renderFiltersModal(ds, ranked, diagnostics, activeFilterCount)}

      ${state.guideModalOpen ? `
        <div class="cks-modal-backdrop" data-act="backdrop-close">
          <div class="cks-modal" role="dialog" aria-modal="true" aria-label="Court Kings scoring guide">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong>How Court Kings 0–100 Scoring Works</strong>
              <button type="button" class="cks-btn cks-btn-sm" data-act="close-modals">Close</button>
            </div>
            <p class="cks-sub" style="line-height:1.5;">
              Every prop starts at <b>50.0</b> (neutral) and adds four verified NBA matchup factors. <b>Betting odds never affect the score</b>—use the score to spot theoretical matchup + pace edges, then check the price and size responsibly with ¼ Kelly.
            </p>
            <ul class="cks-waterfall" style="margin:12px 0;">
              <li><span>1. Defense vs Position</span><b>Up to ±20 pts</b></li>
              <li><span>2. Attempt-Weighted Shot Zones</span><b>Up to ±8 pts</b></li>
              <li><span>3. Recent L10 Form (shrunk for small n)</span><b>Up to ±16 pts</b></li>
              <li><span>4. Matchup Pace Delta (L10 or L5)</span><b>Up to ±6 pts</b></li>
            </ul>
            <p class="cks-sub" style="line-height:1.5;margin-bottom:0;">
              <b>Rank Δ</b> ranks your exact current filtered list twice—once without pace and once with pace—so you can immediately see who jumps up or drops down because of game tempo. Official NBA.com season filters narrow research candidates without modifying any 0–100 matchup score.
            </p>
          </div>
        </div>
      ` : ''}
    `;

    const nextModalEl = bodyEl.querySelector('.cks-modal');
    if (nextModalEl && prevModalScroll > 0) nextModalEl.scrollTop = prevModalScroll;
    const nextRailScrollEl = bodyEl.querySelector('.cks-rail-filters-scroll');
    if (nextRailScrollEl && prevRailScroll > 0) nextRailScrollEl.scrollTop = prevRailScroll;
    if (preserveInputAct) {
      const targetInput = bodyEl.querySelector(`[data-act="${preserveInputAct.act}"]`);
      if (targetInput) {
        targetInput.focus({ preventScroll: true });
        if (typeof preserveInputAct.start === 'number' && targetInput.setSelectionRange) {
          try { targetInput.setSelectionRange(preserveInputAct.start, preserveInputAct.start); } catch {}
        }
      }
    }
  }

  async function loadAllData() {
    try {
      const [slateRes, statsRes, listRes, homeRes, bltRes] = await Promise.all([
        apiJson('court-kings/slate').catch(err => ({ __error: err.message })),
        fetchSharedPlayerStats().catch(() => null),
        apiJson('court-kings/list').catch(() => null),
        apiJson('home').catch(() => null),
        apiJson('blt').catch(() => null),
      ]);
      if (disposed) return;

      if (slateRes?.__error) {
        state.error = slateRes.__error;
      } else if (slateRes) {
        state.slate = slateRes;
      }
      if (statsRes && typeof statsRes === 'object') {
        state.statsData = statsRes;
      } else {
        state.statsData = {
          season: regularSeason(),
          seasonType: 'Regular Season',
          source: 'NBA.com Traditional',
          status: 'unavailable',
          updated: null,
          players: [],
        };
      }
      if (Array.isArray(listRes?.items) && listRes.items.length) {
        state.universalList = listRes.items;
        for (const item of state.universalList.slice(0, 4)) state.tickedIds.add(item.id);
        broadcastUniversalList();
      }
      if (homeRes?.sizing) {
        if (typeof homeRes.sizing.available === 'number' && homeRes.sizing.available > 0) {
          state.bankroll = homeRes.sizing.available;
        } else if (typeof homeRes.sizing.bankroll === 'number' && homeRes.sizing.bankroll > 0) {
          state.bankroll = homeRes.sizing.bankroll;
        }
        if (typeof homeRes.sizing.unit === 'number' && homeRes.sizing.unit > 0) {
          state.unitStake = homeRes.sizing.unit;
          state.stakeInput = String(homeRes.sizing.unit);
        }
        if (homeRes.sizing.currency) state.currency = homeRes.sizing.currency;
      }
      if (bltRes && typeof bltRes === 'object') {
        state.coinsEnabled = Boolean(bltRes.enabled);
        state.coinsAccount = bltRes.account || null;
      }
    } finally {
      state.loading = false;
      render();
    }
  }

  async function handleSaveMulti() {
    const picked = state.universalList.filter(i => state.tickedIds.has(i.id));
    const legsSource = picked.length >= 2 ? picked : state.universalList;
    if (legsSource.length < 2) {
      state.actionFeedback = 'Select at least 2 props in your Universal List to save a Multi.';
      render();
      return;
    }
    const legs = [];
    for (const item of legsSource.slice(0, 12)) {
      const odds = Number(state.oddsOverrides[item.id] ?? item.decimalOdds);
      if (!Number.isFinite(odds) || odds <= 1.001) {
        state.actionFeedback = `Enter decimal odds (> 1.01) for ${item.player} before saving your Multi.`;
        render();
        return;
      }
      legs.push({
        player: item.player,
        market: item.marketLabel,
        line: `${item.side === 'under' ? 'Under' : 'Over'} ${item.line}`,
        odds: Math.round(odds * 100) / 100,
      });
    }
    const stake = Number(state.stakeInput);
    if (!Number.isFinite(stake) || stake <= 0) {
      state.actionFeedback = 'Enter a positive stake amount.';
      render();
      return;
    }
    state.busyAction = true;
    render();
    try {
      const res = await apiJson('multis', 'POST', { legs, stake });
      state.actionFeedback = `Saved ${legs.length}-leg Multi (${res.multi?.odds}x · stake ${state.currency === 'AUD' ? 'A$' : '$'}${stake.toFixed(2)}) to Multi Builder!`;
      notify(state.actionFeedback);
    } catch (err) {
      state.actionFeedback = err.message;
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleLogSingleBet() {
    const picked = state.universalList.filter(i => state.tickedIds.has(i.id));
    const item = picked[0] || state.universalList[0];
    if (!item) {
      state.actionFeedback = 'Add a prop to your Universal List first.';
      render();
      return;
    }
    const stake = Number(state.stakeInput);
    const odds = Number(state.oddsOverrides[item.id] ?? item.decimalOdds);
    const legText = `${item.player} ${item.side === 'under' ? 'Under' : 'Over'} ${item.line} ${item.marketLabel} (${item.game})`;
    state.busyAction = true;
    render();
    try {
      const res = await apiJson('bets', 'POST', {
        label: legText.slice(0, 80),
        legs: [legText],
        stake: Number.isFinite(stake) && stake > 0 ? stake : state.unitStake,
        ...(Number.isFinite(odds) && odds > 1.01 ? { odds } : {}),
        ...(item.bookmaker ? { bookie: item.bookmaker } : {}),
      });
      if (res?.sizing?.available) state.bankroll = res.sizing.available;
      state.actionFeedback = `Logged ${res.entry?.trackId || 'bet'} to My Bets (eligible for Rocket Ladder verification once settled WON)!`;
      notify(state.actionFeedback);
    } catch (err) {
      state.actionFeedback = err.message;
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleOpenCoins() {
    state.busyAction = true;
    render();
    try {
      const res = await apiJson('blt/open', 'POST', {});
      state.coinsAccount = res.account || null;
      state.actionFeedback = `Coins wallet opened! Balance: ${Number(state.coinsAccount?.balance || 0).toFixed(2)} Coins.`;
    } catch (err) {
      state.actionFeedback = err.message;
    } finally {
      state.busyAction = false;
      render();
    }
  }

  async function handleStakeCoins(mode) {
    const picked = state.universalList.filter(i => state.tickedIds.has(i.id));
    const pool = (picked.length ? picked : state.universalList).filter(i => i.coinEligible);
    if (!pool.length || (mode === 'multi' && pool.length < 2)) {
      state.actionFeedback = mode === 'multi'
        ? 'Select at least 2 Coins-eligible props (from Today’s Props, AI Watching, or Tiffany_AI).'
        : 'Select a Coins-eligible prop first.';
      render();
      return;
    }
    const stake = Number(state.coinsStake);
    if (!Number.isFinite(stake) || stake < 1) {
      state.actionFeedback = 'Stake at least 1 Coin.';
      render();
      return;
    }
    const legs = pool.map(item =>
      item.marketId
        ? { marketId: item.marketId }
        : {
            player: item.player,
            market: item.bltMarket || item.marketLabel,
            side: item.side,
            lineNum: item.line,
            odds: Number(state.oddsOverrides[item.id] ?? item.decimalOdds),
            game: item.game,
          }
    );
    state.busyAction = true;
    render();
    try {
      const res = await apiJson('blt/slips', 'POST', { mode, stake, legs });
      if (state.coinsAccount && typeof res.balance === 'number') {
        state.coinsAccount = { ...state.coinsAccount, balance: res.balance };
      }
      state.actionFeedback = `Placed ${res.placed?.length || 1} Coins slip(s) against Tiffany_AI! New balance: ${Number(res.balance || 0).toFixed(2)} Coins.`;
      notify(state.actionFeedback);
    } catch (err) {
      state.actionFeedback = err.message;
    } finally {
      state.busyAction = false;
      render();
    }
  }

  function resetSection(sec) {
    if (sec === 's01') {
      state.game = '';
      state.ps.todayOnly = false;
    } else if (sec === 's02') {
      state.sort = 'score';
      state.dir = 'desc';
    } else if (sec === 's03') {
      state.ps.leaderboard = '';
      state.ps.inspectTop50 = false;
    } else if (sec === 's04') {
      state.ps.minutesMin = 0;
    } else if (sec === 's05') {
      state.ps.underSignals = false;
      state.ps.underMinGp10 = false;
      state.ps.toughMatchup = false;
      state.ps.toughMode = 'standard';
      state.ps.lowPer36 = false;
    } else if (sec === 's06') {
      state.ps.roleMode = '';
      state.ps.hideRisingFromUnder = false;
    } else if (sec === 's07') {
      state.ps.threePaMode = '';
      state.ps.threePaMin = '';
      state.ps.threePaMax = '';
    } else if (sec === 's08') {
      Object.assign(state, {
        aligned: false, helps: false, hurts: false, match: false,
        zones: false, only: false, form: false, full: false,
      });
      state.ps.l10RaMin = '';
    }
    state.visibleLimit = 64;
  }

  const onClick = ev => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;

    if (act === 'star') {
      ev.stopPropagation();
      const id = el.dataset.id;
      if (state.watchlist.has(id)) state.watchlist.delete(id);
      else state.watchlist.add(id);
      writeJsonStorage(WATCHLIST_KEY, [...state.watchlist]);
      render();
      return;
    }
    if (act === 'toggle-list') {
      ev.stopPropagation();
      const { ranked } = activeRankedRows();
      const row = ranked.find(r => r.id === el.dataset.id) || state.slate.props.find(r => r.id === el.dataset.id);
      if (row) void toggleUniversalProp(row);
      return;
    }
    if (act === 'select-row') {
      state.selectedId = el.dataset.id;
      state.pickedLogIndex = 0;
      render();
      return;
    }
    if (act === 'open-mobile-breakdown') {
      state.selectedId = el.dataset.id;
      state.pickedLogIndex = 0;
      state.mobileDrawerOpen = true;
      render();
      return;
    }
    if (act === 'close-drawer') {
      state.mobileDrawerOpen = false;
      render();
      return;
    }
    if (act === 'set-view') {
      state.view = el.dataset.view;
      state.visibleLimit = 64;
      if (state.view === 'movers') {
        state.sort = 'move';
        state.dir = 'desc';
      } else if (state.sort === 'move') {
        state.sort = 'score';
        state.dir = 'desc';
      }
      render();
      return;
    }
    if (act === 'pick-game') {
      state.game = state.game === el.dataset.game ? '' : el.dataset.game;
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'clear-game') {
      state.game = '';
      render();
      return;
    }
    if (act === 'pick-market') {
      state.market = el.dataset.market;
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'pick-side') {
      state.side = el.dataset.side;
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'fix-side-under') {
      state.side = 'Under';
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'fix-market-all') {
      state.market = 'all';
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'fix-market-ra') {
      state.market = 'ra';
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'toggle-pace') {
      state.includePace = !state.includePace;
      render();
      return;
    }
    if (act === 'quick-filter') {
      const f = el.dataset.filter;
      setFilterFlag(f, !state[f]);
      render();
      return;
    }
    if (act === 'toggle-fsec') {
      const sec = el.dataset.sec;
      state.openSections[sec] = !state.openSections[sec];
      render();
      return;
    }
    if (act === 'reset-sec') {
      resetSection(el.dataset.sec);
      render();
      return;
    }
    if (act === 'ps-leaderboard') {
      const code = el.dataset.code;
      state.ps.leaderboard = state.ps.leaderboard === code ? '' : code;
      if (!state.ps.leaderboard) state.ps.inspectTop50 = false;
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'toggle-inspect-top50') {
      state.ps.inspectTop50 = !state.ps.inspectTop50;
      render();
      return;
    }
    if (act === 'ps-ra-chip') {
      state.ps.l10RaMin = el.dataset.val || '';
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'remove-chip') {
      const chip = String(el.dataset.chip || '');
      if (chip === 'game') state.game = '';
      else if (chip === 'market') state.market = 'all';
      else if (chip === 'q') {
        state.q = '';
        const sIn = headerEl.querySelector('[data-act="search"]');
        if (sIn) sIn.value = '';
      } else if (chip.startsWith('flag:')) {
        const k = chip.slice(5);
        state[k] = false;
      } else if (chip.startsWith('ps:')) {
        const k = chip.slice(3);
        if (k === 'leaderboard') { state.ps.leaderboard = ''; state.ps.inspectTop50 = false; }
        else if (k === 'minutesMin') state.ps.minutesMin = 0;
        else if (k === 'roleMode') state.ps.roleMode = '';
        else if (k === 'threePaMode') { state.ps.threePaMode = ''; state.ps.threePaMin = ''; state.ps.threePaMax = ''; }
        else if (k === 'l10RaMin') state.ps.l10RaMin = '';
        else if (k in state.ps) state.ps[k] = false;
      }
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'sort-col') {
      const col = el.dataset.col;
      if (state.sort === col) state.dir = state.dir === 'desc' ? 'asc' : 'desc';
      else { state.sort = col; state.dir = 'desc'; }
      render();
      return;
    }
    if (act === 'open-filters') { state.filtersModalOpen = true; render(); return; }
    if (act === 'open-guide') { state.guideModalOpen = true; render(); return; }
    if (act === 'close-modals') { state.filtersModalOpen = false; state.guideModalOpen = false; render(); return; }
    if (act === 'backdrop-close') {
      if (ev.target === el) {
        state.filtersModalOpen = false;
        state.guideModalOpen = false;
        render();
      }
      return;
    }
    if (act === 'reset-filters') {
      Object.assign(state, {
        aiFiltered: false,
        aligned: false, helps: false, hurts: false, match: false,
        zones: false, only: false, form: false, full: false,
        game: '', q: '', market: 'all', side: 'Over', view: 'rankings', sort: 'score', dir: 'desc',
        ps: { ...DEFAULT_PLAYER_STATS_FILTERS },
        visibleLimit: 64,
      });
      const sIn = headerEl.querySelector('[data-act="search"]');
      if (sIn) sIn.value = '';
      render();
      return;
    }
    if (act === 'show-more') { state.visibleLimit += 64; render(); return; }
    if (act === 'toggle-zones-table') { state.zonesTableOpen = !state.zonesTableOpen; render(); return; }
    if (act === 'pick-log') { state.pickedLogIndex = Number(el.dataset.idx) || 0; render(); return; }
    if (act === 'export-csv') { exportCsv(activeRankedRows().ranked); return; }
    if (act === 'toggle-dock') { state.dockOpen = !state.dockOpen; render(); return; }
    if (act === 'remove-item') {
      const id = el.dataset.id;
      state.universalList = state.universalList.filter(x => x.id !== id);
      state.tickedIds.delete(id);
      broadcastUniversalList();
      render();
      apiJson('court-kings/list', 'DELETE', { id }).catch(() => {});
      return;
    }
    if (act === 'clear-list') {
      state.universalList = [];
      state.tickedIds.clear();
      broadcastUniversalList();
      render();
      apiJson('court-kings/list', 'DELETE', { clear: true }).catch(() => {});
      return;
    }
    if (act === 'tv-one') {
      const item = state.universalList.find(x => x.id === el.dataset.id);
      if (item) void syncPropToTvTracker(item, false).then(() => render());
      return;
    }
    if (act === 'sync-all-tv') {
      const targets = state.universalList.filter(x => state.tickedIds.has(x.id));
      const list = targets.length ? targets : state.universalList;
      Promise.all(list.map(i => syncPropToTvTracker(i, true))).then(results => {
        const count = results.filter(Boolean).length;
        state.actionFeedback = count
          ? `Synced ${count} prop(s) to My Tracker & TV Mode!`
          : 'Props saved to your universal list (ESPN live IDs bind as game lineups post).';
        render();
      });
      return;
    }
    if (act === 'kelly-frac') { state.kellyFraction = Number(el.dataset.val) || 0.25; render(); return; }
    if (act === 'apply-kelly') {
      const items = state.universalList.filter(i => state.tickedIds.has(i.id));
      const legs = items.length ? items : state.universalList.slice(0, 2);
      const getOdds = i => Number(state.oddsOverrides[i.id] ?? i.decimalOdds) || null;
      const comb = legs.length && legs.every(i => getOdds(i))
        ? legs.reduce((p, i) => p * getOdds(i), 1)
        : 1.91;
      const k = computeFractionalKelly({
        decimalOdds: comb,
        edgePct: Number(state.kellyEdge),
        fraction: state.kellyFraction,
        bankroll: state.bankroll,
      });
      if (k.stake > 0) {
        state.stakeInput = k.stake.toFixed(2);
        state.actionFeedback = `Applied ${state.kellyFraction === 0.25 ? '¼' : state.kellyFraction === 0.5 ? '½' : 'Full'} Kelly stake: ${state.currency === 'AUD' ? 'A$' : '$'}${k.stake.toFixed(2)}.`;
      }
      render();
      return;
    }
    if (act === 'save-multi') { void handleSaveMulti(); return; }
    if (act === 'log-single-bet') { void handleLogSingleBet(); return; }
    if (act === 'open-coins') { void handleOpenCoins(); return; }
    if (act === 'stake-coins-single') { void handleStakeCoins('singles'); return; }
    if (act === 'stake-coins-multi') { void handleStakeCoins('multi'); return; }
    if (act === 'go-page') { navigate(el.dataset.page); }
  };

  const onInput = ev => {
    const el = ev.target;
    const act = el.dataset?.act;
    if (act === 'search') {
      state.q = el.value;
      state.visibleLimit = 64;
      render();
    } else if (act === 'ps-3pa-min') {
      state.ps.threePaMode = 'custom';
      state.ps.threePaMin = el.value;
      state.visibleLimit = 64;
      render();
    } else if (act === 'ps-3pa-max') {
      state.ps.threePaMode = 'custom';
      state.ps.threePaMax = el.value;
      state.visibleLimit = 64;
      render();
    } else if (act === 'ps-l10-ra') {
      state.ps.l10RaMin = el.value;
      state.visibleLimit = 64;
      render();
    } else if (act === 'leg-odds') {
      state.oddsOverrides[el.dataset.id] = el.value;
    } else if (act === 'kelly-edge') {
      state.kellyEdge = el.value;
    } else if (act === 'stake-input') {
      state.stakeInput = el.value;
    } else if (act === 'coins-stake') {
      state.coinsStake = el.value;
    }
  };

  const onChange = ev => {
    const el = ev.target;
    const act = el.dataset?.act;
    if (act === 'pace-window') {
      state.paceWindow = Number(el.value) === 5 ? 5 : 10;
      render();
    } else if (act === 'toggle-filter') {
      const f = el.dataset.filter;
      setFilterFlag(f, el.checked);
      render();
    } else if (act === 'ps-today') {
      state.ps.todayOnly = Boolean(el.checked);
      state.visibleLimit = 64;
      render();
    } else if (act === 'ps-inspect-top50') {
      state.ps.inspectTop50 = Boolean(el.checked);
      render();
    } else if (act === 'ps-minutes') {
      const min = Number(el.dataset.min);
      state.ps.minutesMin = el.checked ? min : 0;
      state.visibleLimit = 64;
      render();
    } else if (act === 'ps-toggle') {
      const key = el.dataset.key;
      if (key in state.ps) {
        state.ps[key] = Boolean(el.checked);
        state.visibleLimit = 64;
        render();
      }
    } else if (act === 'ps-tough-mode') {
      state.ps.toughMode = String(el.value || 'standard');
      state.visibleLimit = 64;
      render();
    } else if (act === 'ps-role') {
      const mode = el.dataset.roleMode;
      state.ps.roleMode = el.checked ? mode : '';
      state.visibleLimit = 64;
      render();
    } else if (act === 'ps-3pa') {
      const mode = el.dataset.mode;
      state.ps.threePaMode = el.checked ? mode : '';
      state.visibleLimit = 64;
      render();
    } else if (act === 'game-select') {
      state.game = String(el.value || '');
      state.visibleLimit = 64;
      render();
    } else if (act === 'sort-select') {
      const [s, d] = String(el.value).split(':');
      state.sort = s || 'score';
      state.dir = d === 'asc' ? 'asc' : 'desc';
      state.visibleLimit = 64;
      render();
    } else if (act === 'tick-leg') {
      if (el.checked) state.tickedIds.add(el.dataset.id);
      else state.tickedIds.delete(el.dataset.id);
      render();
    } else if (act === 'toggle-autotv') {
      state.autoTvSync = el.checked;
      writeJsonStorage(AUTO_TV_KEY, state.autoTvSync);
      render();
    } else if (['leg-odds', 'kelly-edge', 'stake-input', 'coins-stake'].includes(act)) {
      render();
    }
  };

  const onImgError = ev => {
    const img = ev.target;
    if (img && img.tagName === 'IMG' && img.classList?.contains('cks-avatar-img')) {
      img.remove();
    }
  };

  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('error', onImgError, true);

  // Automatic 15-minute slate poll; filter changes never trigger NBA.com requests
  const pollTimer = window.setInterval(() => {
    if (!document.hidden && !disposed) {
      if (state.aiFiltered) void fetchSharedPlayerStats().then(data => {
        if (!disposed && data) { state.statsData = data; render(); }
      }).catch(() => {});
      apiJson('court-kings/slate')
        .then(slate => {
          if (!disposed && slate?.props) {
            state.slate = slate;
            render();
          }
        })
        .catch(() => {});
    }
  }, 15 * 60 * 1000);

  render();
  void loadAllData();

  return () => {
    disposed = true;
    window.clearInterval(pollTimer);
    window.clearTimeout(aiExpiry);
    root.removeEventListener('click', onClick);
    root.removeEventListener('input', onInput);
    root.removeEventListener('change', onChange);
    root.removeEventListener('error', onImgError, true);
  };
}
