// COURT KINGZ — Court Kings Interactive Statistical Prop Board & Universal Staking/TV Tray
import {
  CK_MARKETS,
  CK_ZONES,
  computeFractionalKelly,
  rankCourtKingsBoard,
} from './scoring.mjs';
import { espnTrackerPlayers, normalizePersonalTvEntry } from '../tv-tracker/stats.mjs';
import { playerStatsView } from './player-stats-view.mjs';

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
      timeZone: 'Australia/Sydney',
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
  return `<span class="${cls}" style="--cks-team:${bg}" aria-hidden="true"><span class="cks-avatar-fallback">${esc(initials(row?.player))}</span>${imgTag}</span>`;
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
      <!-- Above the break 3 -->
      <path class="${cls('aboveArc', true)}" d="M 34 62 L 34 188 L 306 188 L 306 62 A 136 124 0 0 1 34 62 Z" stroke-width="1.5"/>
      <!-- Left Corner 3 -->
      <rect class="${cls('leftCorner', true)}" x="4" y="4" width="30" height="72" stroke-width="1.5"/>
      <!-- Right Corner 3 -->
      <rect class="${cls('rightCorner', true)}" x="306" y="4" width="30" height="72" stroke-width="1.5"/>
      <!-- Mid-range -->
      <path class="${cls('midRange', false)}" d="M 34 4 L 306 4 L 306 62 A 136 124 0 0 1 34 62 Z" stroke-width="1.5"/>
      <!-- Paint -->
      <rect class="${cls('paint', false)}" x="122" y="4" width="96" height="94" stroke-width="1.5"/>
      <!-- Restricted Area -->
      <path class="${cls('rim', false)}" d="M 140 22 A 30 30 0 0 0 200 22 Z" stroke-width="1.5"/>
      <!-- Hoop -->
      <circle cx="170" cy="18" r="5" fill="none" stroke="#f5c451" stroke-width="2"/>
      <!-- Rank Labels -->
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
    slate: { games: [], props: [], counts: {}, generatedAt: null, liveSource: '' },
    view: 'rankings', // 'rankings' | 'stats' | 'movers' | 'mylist' | 'watchlist'
    stats: { preset: 'PTS', minimum: 27, today: false, loading: false, data: null },
    includePace: true,
    paceWindow: 10,
    side: 'Over',
    market: 'all',
    game: '',
    q: '',
    sort: 'score',
    dir: 'desc',
    aligned: false,
    helps: false,
    hurts: false,
    match: false,
    zones: false,
    only: false,
    form: false,
    full: false,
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
    <div class="cks-brand">
      <span class="cks-crown" aria-hidden="true">♛</span>
      <div>
        <h1>Court Kings</h1>
        <p class="cks-sub" data-role="updated-label">0–100 Matchup · Shot Zones · Form · Pace Engine · Syncing upcoming NBA slate…</p>
      </div>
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

  function activeRankedRows(overrides = null) {
    const s = overrides ? { ...state, ...overrides } : state;
    const viewOpts = {
      includePace: s.includePace,
      paceWindow: s.paceWindow,
      side: s.view === 'watchlist' || s.view === 'mylist' ? 'Both' : s.side,
      market: s.market,
      game: s.game,
      q: s.q,
      sort: s.view === 'movers' && s.sort === 'score' ? 'move' : s.sort,
      dir: s.dir,
      aligned: s.aligned,
      helps: s.helps,
      hurts: s.hurts,
      match: s.match,
      zones: s.zones,
      only: s.only,
      form: s.form,
      full: s.full,
      idsOnly:
        s.view === 'watchlist'
          ? s.watchlist
          : s.view === 'mylist'
            ? new Set(s.universalList.map(i => i.id))
            : null,
    };
    return rankCourtKingsBoard(state.slate.props, viewOpts);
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
      const saved = await apiJson('court-kings/list', 'POST', { item });
      if (Array.isArray(saved?.items)) {
        state.universalList = saved.items;
        broadcastUniversalList();
      }
    } catch {
      // Keep local list if offline
    }
    if (state.autoTvSync) {
      await syncPropToTvTracker(item, true);
      render();
    }
  }

  function exportCsv(rows) {
    const headers = [
      'Rank', 'Player', 'Team', 'Opponent', 'Game', 'Side', 'Line', 'Market',
      'Best_Odds_Decimal', 'Best_Odds_US', 'Bookmaker', 'L10_Hit_Pct', 'Sample',
      'DvP_Rank', 'Defense_Pts', 'Zones_Pts', 'Form_Pts', 'Pace_Pts',
      'Rank_Delta', 'Score_With_Pace', 'Score_No_Pace', 'Coins_Eligible',
    ];
    const lines = [headers.join(',')];
    for (const r of rows) {
      const cols = [
        r.displayRank,
        `"${String(r.player || '').replace(/"/g, '""')}"`,
        r.team || '',
        r.opp || '',
        `"${String(r.game || '').replace(/"/g, '""')}"`,
        r.side === 'under' ? 'Under' : 'Over',
        r.line,
        `"${String(r.marketLabel || '').replace(/"/g, '""')}"`,
        r.decimalOdds ?? '',
        r.americanOdds ?? '',
        `"${String(r.bookmaker || '').replace(/"/g, '""')}"`,
        r.hitPct ?? '',
        r.sampleSize ?? '',
        r.dvpRank ?? '',
        r.breakdown.defenseDisplay ?? '',
        r.breakdown.zoneDisplay ?? '',
        r.breakdown.formDisplay ?? '',
        r.breakdown.paceDisplay ?? '',
        r.rankDelta,
        r.scoreWithPace,
        r.scoreWithoutPace,
        r.coinEligible ? 'Yes' : 'No',
      ];
      lines.push(cols.join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Court-Kings-NBA-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderBreakdownPanel(selected) {
    if (!selected) {
      return `
        <div class="cks-card-box">
          <p class="cks-neu" style="margin:0;font-size:0.84rem;">Select any prop row to inspect its 0–100 score math, half-court shot zones, pace impact, and recent game log.</p>
        </div>
      `;
    }
    const b = selected.breakdown;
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
            <div class="cks-prop-line">${esc([selected.team, selected.position, selected.opp ? `vs ${selected.opp}` : selected.game].filter(Boolean).join(' · '))}</div>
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
          <span>Defense vs ${esc(selected.position || 'Position')}</span>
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
      return typeof item.decimalOdds === 'number' && item.decimalOdds > 1.001 ? item.decimalOdds : null;
    };

    const allPriced = effectiveLegs.length > 0 && effectiveLegs.every(i => legOdds(i) !== null);
    const combinedOdds = allPriced
      ? Math.round(effectiveLegs.reduce((prod, i) => prod * legOdds(i), 1) * 100) / 100
      : null;

    const kelly = computeFractionalKelly({
      decimalOdds: combinedOdds || 1.91,
      edgePct: Number(state.kellyEdge),
      fraction: state.kellyFraction,
      bankroll: state.bankroll,
    });

    const coinReadyLegs = effectiveLegs.filter(i => i.coinEligible && (i.decimalOdds || legOdds(i)));

    return `
      <aside class="cks-dock" aria-label="Universal Court Kings Prop List and Staking Tools" data-testid="court-kings-dock">
        <div class="cks-dock-bar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong>Universal Prop List (${items.length})</strong>
            <span class="cks-sub" style="margin:0;">
              ${combinedOdds ? `${effectiveLegs.length}-leg odds: <b>${combinedOdds.toFixed(2)}</b>` : 'Add props to build Multis, size Kelly stakes, use Coins, or watch in TV Mode'}
            </span>
          </div>
          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.76rem;cursor:pointer;">
              <input type="checkbox" data-act="toggle-autotv" ${state.autoTvSync ? 'checked' : ''}>
              <span>Auto-sync to TV Mode</span>
            </label>
            <a class="cks-btn cks-btn-sm" href="/live?tv=1&layout=5&style=f#/live?tv=1">Watch TV Mode ↗</a>
            <button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="toggle-dock">
              ${state.dockOpen ? 'Hide Slip & Kelly ▼' : `Open Multi · Kelly · Coins ▲`}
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
                <!-- Fractional Kelly Stakes Calculator -->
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

                <!-- Multi Builder & My Bets / Rocket Ladder -->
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

                <!-- Virtual Coins / Tiffany_AI Board -->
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

  function render() {
    if (disposed) return;
    const statsOpen = state.view === 'stats';
    const ranked = statsOpen ? [] : activeRankedRows();
    const visible = ranked.slice(0, state.visibleLimit);
    const uniquePlayers = new Set(ranked.map(r => r.playerKey || r.player)).size;

    let selected = ranked.find(r => r.id === state.selectedId) || ranked[0] || null;
    if (selected && state.selectedId !== selected.id) state.selectedId = selected.id;

    const activeFilterCount = [
      state.aligned, state.helps, state.hurts, state.match,
      state.zones, state.only, state.form, state.full, Boolean(state.game),
    ].filter(Boolean).length;

    const updatedLabel = state.slate.generatedAt
      ? `Auto-updated ${fmtTipTime(state.slate.generatedAt)} AEDT · every ${state.slate.autoRefreshMinutes || 15}m`
      : 'Syncing upcoming NBA slate…';

    const subEl = headerEl.querySelector('[data-role="updated-label"]');
    if (subEl) subEl.textContent = statsOpen ? 'Player Stats · NBA regular season' : `0–100 Matchup · Shot Zones · Form · Pace Engine · ${updatedLabel}`;
    const expBtn = headerEl.querySelector('[data-role="export-btn"]');
    if (expBtn) expBtn.disabled = !ranked.length;
    for (const btn of headerEl.querySelectorAll('button')) btn.style.display = statsOpen ? 'none' : '';
    const searchInput = headerEl.querySelector('[data-act="search"]');
    if (searchInput && document.activeElement !== searchInput && searchInput.value !== state.q) {
      searchInput.value = state.q;
    }

    const activeChips = [];
    if (state.game) {
      const gObj = state.slate.games.find(x => x.gameKey === state.game);
      activeChips.push({ kind: 'game', label: gObj?.label || state.game });
    }
    if (state.market !== 'all') {
      const mObj = CK_MARKETS.find(m => m.id === state.market);
      activeChips.push({ kind: 'market', label: mObj?.label || state.market });
    }
    if (state.q.trim()) activeChips.push({ kind: 'q', label: `Search: "${state.q.trim()}"` });
    const flagLabels = [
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
      if (state[k]) activeChips.push({ kind: `flag:${k}`, label: lbl });
    }

    bodyEl.innerHTML = `
      <div class="cks-grid">
        <!-- Left Navigation & Upcoming Slate Pace Rail -->
        <aside class="cks-rail" aria-label="Court Kings views and upcoming NBA games">
          <div class="cks-nav-list" role="tablist" aria-label="Board views">
            <button type="button" class="cks-nav-btn ${state.view === 'rankings' ? 'is-active' : ''}" data-act="set-view" data-view="rankings">
              <span>Rankings</span><span class="cks-badge">${state.slate.props.length}</span>
            </button>
            <button type="button" class="cks-nav-btn ${statsOpen ? 'is-active' : ''}" data-act="set-view" data-view="stats">
              <span>Player Stats</span><span class="cks-badge">NBA</span>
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

          ${statsOpen ? '' : `
          <div class="cks-rail-head">
            <span>Games · L${state.paceWindow} Pace</span>
            ${state.game ? `<button type="button" class="cks-th-btn" style="color:var(--cks-green);" data-act="clear-game">Clear</button>` : ''}
          </div>
          <div class="cks-games-list">
            ${state.slate.games.length ? state.slate.games.map(g => {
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
            }).join('') : `<div class="cks-sub" style="padding:6px;">Upcoming NBA slate games appear here automatically as schedules post.</div>`}
          </div>
          `}
        </aside>

        ${statsOpen ? playerStatsView(state, esc) : `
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
              <button type="button" class="cks-btn cks-btn-sm ${state.aligned ? 'is-active' : ''}" data-act="quick-filter" data-filter="aligned">Matchup + pace</button>
              <button type="button" class="cks-btn cks-btn-sm ${state.helps ? 'is-active' : ''}" data-act="quick-filter" data-filter="helps">Pace helps</button>
              <button type="button" class="cks-btn cks-btn-sm ${activeFilterCount ? 'is-active' : ''}" data-act="open-filters">
                Filters${activeFilterCount ? ` (${activeFilterCount})` : ''}
              </button>
            </div>
          </div>

          ${activeChips.length ? `
            <div class="cks-active-chips" aria-label="Active filters">
              ${activeChips.map(c => `<button type="button" class="cks-active-chip" data-act="remove-chip" data-chip="${esc(c.kind)}"><span>${esc(c.label)}</span><span aria-hidden="true">✕</span></button>`).join('')}
              <button type="button" class="cks-active-chip is-reset" data-act="reset-filters">Clear all</button>
            </div>
          ` : ''}

          ${!state.includePace ? `<p class="cks-sub" style="margin:0 0 10px;color:var(--cks-gold);">Scores currently exclude pace. Rank Δ shows how many places adding pace moves each prop.</p>` : ''}

          ${state.loading ? `
            <div class="cks-card-box"><p role="status" style="margin:0;">Loading Court Kings statistical slate…</p></div>
          ` : state.error ? `
            <div class="cks-card-box"><p role="alert" style="margin:0;color:var(--cks-red);">${esc(state.error)}</p></div>
          ` : !visible.length ? `
            <div class="cks-card-box">
              <p style="margin:0 0 8px;font-weight:600;">No props match your active filters right now.</p>
              <p class="cks-sub" style="margin:0 0 10px;">${state.slate.props.length === 0 ? 'No active pre-game NBA props are posted yet for this window. Court Kings refreshes automatically every 15 minutes as the next NBA slate opens.' : 'Reset filters or switch Over / Under / Both to see all scored props.'}</p>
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
                                ${r.questionable ? '<span class="cks-q-badge">Q</span>' : ''}
                                ${r.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
                              </div>
                              <div class="cks-prop-line">
                                <span class="${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${r.side === 'under' ? 'U' : 'O'}</span>
                                ${r.line} ${esc(r.marketLabel)}
                                ${priceLabel ? ` · <b>${esc(priceLabel)}</b>` : ''}
                              </div>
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
                return `
                  <article class="cks-mcard ${selected?.id === r.id ? 'is-selected' : ''}">
                    <div class="cks-mcard-top">
                      <div class="cks-player-cell">
                        <span class="cks-rank-pill">#${r.displayRank}</span>
                        ${renderPlayerAvatar(r)}
                        <div>
                          <div class="cks-player-name">
                            <span>${esc(r.player)}</span>
                            ${r.questionable ? '<span class="cks-q-badge">Q</span>' : ''}
                            ${r.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
                          </div>
                          <div class="cks-prop-line">
                            <span class="${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${r.side === 'under' ? 'Under' : 'Over'} ${r.line}</span>
                            ${esc(r.marketLabel)} · <b>${esc(priceLabel)}</b>
                          </div>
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
        `}
      </div>

      ${renderUniversalDock()}

      ${state.filtersModalOpen ? `
        <div class="cks-modal-backdrop" data-act="backdrop-close">
          <div class="cks-modal" role="dialog" aria-modal="true" aria-label="Filters and sorting">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong>Filters &amp; sorting</strong>
              <button type="button" class="cks-btn cks-btn-sm" data-act="close-modals">Done</button>
            </div>
            <label class="cks-field" style="margin-bottom:10px;">
              <span>Game</span>
              <select class="cks-select" data-act="game-select" aria-label="Filter by game">
                <option value="" ${!state.game ? 'selected' : ''}>All games (${state.slate.props.length} props)</option>
                ${state.slate.games.map(g => `<option value="${esc(g.gameKey)}" ${state.game === g.gameKey ? 'selected' : ''}>${esc(g.label)}${typeof g.propCount === 'number' ? ` (${g.propCount} props)` : ''}</option>`).join('')}
              </select>
            </label>
            <label class="cks-field" style="margin-bottom:10px;">
              <span>Sort by</span>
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
                const matchCount = activeRankedRows(previewOverrides).length;
                return `
                  <label class="cks-check-item" style="justify-content:space-between;">
                    <span style="display:inline-flex;align-items:center;gap:10px;">
                      <input type="checkbox" data-act="toggle-filter" data-filter="${key}" ${state[key] ? 'checked' : ''}>
                      <span>${esc(label)}</span>
                    </span>
                    <span class="cks-badge">${matchCount}</span>
                  </label>
                `;
              }).join('')}
            </div>
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <button type="button" class="cks-btn" data-act="reset-filters">Reset all</button>
              <button type="button" class="cks-btn cks-btn-gold" data-act="close-modals">Show ${ranked.length} props</button>
            </div>
          </div>
        </div>
      ` : ''}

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
              <b>Rank Δ</b> ranks your exact current filtered list twice—once without pace and once with pace—so you can immediately see who jumps up or drops down because of game tempo. Missing inputs stay neutral (0.0) and are never invented.
            </p>
          </div>
        </div>
      ` : ''}
    `;
  }

  async function loadStats() {
    if (disposed || state.stats.loading) return;
    const stats = state.stats;
    stats.loading = true;
    render();
    try {
      stats.data = await apiJson('court-kings/player-stats');
    } catch {
      if (stats.data?.players?.length) stats.data.status = 'stale';
    } finally {
      stats.loading = false;
      if (state.view === 'stats') render();
    }
  }

  async function loadAllData() {
    try {
      const [slateRes, listRes, homeRes, bltRes] = await Promise.all([
        apiJson('court-kings/slate').catch(err => ({ __error: err.message })),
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
      const ranked = activeRankedRows();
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
    if (act === 'stats-mode' || act === 'stats-min') {
      if (act === 'stats-mode') {
        state.stats.preset = el.dataset.mode;
        state.stats.minimum = 27;
      } else {
        state.stats.minimum = Number(el.dataset.min);
      }
      render();
      bodyEl.querySelector(`[data-act="${act}"][aria-pressed="true"]`)?.focus({ preventScroll: true });
      return;
    }
    if (act === 'set-view') {
      state.view = el.dataset.view;
      if (state.view === 'stats') {
        if (state.stats.loading) render();
        else void loadStats();
        return;
      }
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
        aligned: false, helps: false, hurts: false, match: false,
        zones: false, only: false, form: false, full: false,
        game: '', q: '', market: 'all', side: 'Over', view: 'rankings', sort: 'score', dir: 'desc',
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
    if (act === 'export-csv') { exportCsv(activeRankedRows()); return; }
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
    if (act === 'stats-market' || act === 'stats-today') {
      if (act === 'stats-market') state.stats.preset = el.value;
      else state.stats.today = el.checked;
      render();
      bodyEl.querySelector(`[data-act="${act}"]`)?.focus({ preventScroll: true });
    } else if (act === 'pace-window') {
      state.paceWindow = Number(el.value) === 5 ? 5 : 10;
      render();
    } else if (act === 'toggle-filter') {
      const f = el.dataset.filter;
      setFilterFlag(f, el.checked);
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

  // Automatic 15-minute client refresh while tab is open
  const pollTimer = window.setInterval(() => {
    if (!document.hidden && !disposed) {
      if (state.view === 'stats') void loadStats();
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
    root.removeEventListener('click', onClick);
    root.removeEventListener('input', onInput);
    root.removeEventListener('change', onChange);
    root.removeEventListener('error', onImgError, true);
  };
}
