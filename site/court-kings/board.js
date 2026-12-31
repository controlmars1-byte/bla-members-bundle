import { mediumFor, mediumId, asAltSelection } from './prop-choices.mjs';
import { kingPropRows } from './king-props.mjs';

import { resolveDefaultProp } from './default-prop-preview.mjs';
import { paceMeterView } from './pace-meter.mjs';
import { breakdownScorePresentation, propIndicatorTone } from './breakdown-style.mjs';
import { austinPropsPortraitFor } from './austin-props-portrait.mjs';
import { curryPropsPortraitFor } from './curry-props-portrait.mjs';
import { jokicPropsPortraitFor } from './jokic-props-portrait.mjs';
import { hoodiePropsPortraitFor } from './hoodie-props-portraits.mjs';
import { queenPicks, queenLeaders, queenResearchLabel, eligibleAltPrice, genuineQueenAlt, exactLineHitRate, proAltRowHtml, altAllGreen, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-10';
// COURT KINGZ — Dual-Mode (Beginner & Pro) Interactive Statistical Prop Board, 3D Cards & Universal Tray
// Shares ONE verified statistical calculation engine (scoring.mjs + player-stats.mjs) across both modes.
import {
  CK_MARKETS,
  CK_ZONES,
  computeFractionalKelly,
  normalizeCkMarket,
  rankCourtKingsBoard,
  scorePropRow,
} from './scoring.mjs?v=cushion-1';
import {
  DEFAULT_PLAYER_STATS_FILTERS,
  LEADERBOARD_BY_CODE,
  SEASON_RANK_PRESETS,
  buildPlayerStatsFilterContext,
  countActivePlayerStatsFilters,
  formatMelbourneUpdated,
  formatSeasonDisplay,
  hasAnyPlayerStatsFilter,
  isPropOnMelbourneToday,
  normalizeNbaTeam,
  normalizePlayerName,
  regularSeason,
  seasonRankLabel,
} from './player-stats.mjs';
import {
  beginnerMarketLabel,
  buildBeginnerConsiderations,
  buildUnderstandingThisPlayer,
  completeOnboarding,
  describeOpponentDefensePlain,
  describePlayingTimeChangePlain,
  describeRecentTargetHistory,
  explainTargetLine,
  getExperienceMode,
  isOnboardingCompleted,
  setExperienceMode,
} from '../foundations/experience-mode.js';
import { welcomeEligible, welcomeSeen, markWelcomeSeen, welcomePopupHtml, coinsPerUnit, reviewOnlyPrompt, normalizeAiPrompt } from './welcome-popup.mjs?v=8';
import { espnTrackerPlayers, normalizePersonalTvEntry } from '../tv-tracker/stats.mjs';
import { averageMinutes, formatEtSlateDate, MIN_SEASON_MPG, partitionPregameTopGroup, pinKingSignal } from './top-group.mjs?v=two-greens-1';
import { selectStatLeaderSignal } from './scorecard-signals.mjs?v=signal-results-4';
import { getCourtKingsSlipController } from './slip-drawer.js';
import { renderPropScorecardHtml, renderSavedKingPending } from './scorecard.js?v=king-props-3';
import { renderStarCrown } from './star-crown.mjs';
import { meshyHeadFor } from './meshy-heads.mjs?v=2';
import { nativePortraitFor } from './approved-native-portraits.mjs?v=1';
import { dvpMark } from './dvp-grade.mjs';
import { createStableRenderer } from './stable-render.mjs';
import { alike, moment, readList } from './fresh-list.mjs';

const WATCHLIST_KEY = 'ck.stats.watchlist.v1';
const LOCAL_LIST_KEY = 'ck.universal.props.v1';
const AUTO_TV_KEY = 'ck.stats.autotv.v1';
const PRO_ALT_LINES_KEY = 'ck.pro.altlines.v1';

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

const fmtFullGameTime = iso => {
  if (!iso || !Number.isFinite(Date.parse(iso))) return 'Upcoming NBA game';
  try {
    return (
      new Intl.DateTimeFormat('en-AU', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Australia/Melbourne',
      }).format(new Date(iso)) + ' (Melbourne)'
    );
  } catch {
    return 'Upcoming NBA game';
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

const NBA_TEAM_CITIES = Object.freeze({
  ATL: 'Atlanta', BOS: 'Boston', BKN: 'Brooklyn', CHA: 'Charlotte', CHI: 'Chicago',
  CLE: 'Cleveland', DAL: 'Dallas', DEN: 'Denver', DET: 'Detroit', GSW: 'Golden State',
  HOU: 'Houston', IND: 'Indiana', LAC: 'LA Clippers', LAL: 'LA Lakers', MEM: 'Memphis',
  MIA: 'Miami', MIL: 'Milwaukee', MIN: 'Minnesota', NOP: 'New Orleans', NYK: 'New York',
  OKC: 'Oklahoma City', ORL: 'Orlando', PHI: 'Philadelphia', PHX: 'Phoenix', POR: 'Portland',
  SAC: 'Sacramento', SAS: 'San Antonio', TOR: 'Toronto', UTA: 'Utah', WAS: 'Washington',
});

function teamCityName(code) {
  const key = String(code || '').trim().toUpperCase();
  return NBA_TEAM_CITIES[key] || key || 'NBA';
}

function teamMatchupLabel(team, opp, fallback = 'Upcoming matchup') {
  if (team && opp) return `${teamCityName(team)} vs ${teamCityName(opp)}`;
  if (team) return teamCityName(team);
  return fallback;
}

function renderCrownBasketballIcon(cls = 'cks-crown-bball') {
  return `<svg class="${cls}" viewBox="0 0 36 36" aria-hidden="true" data-testid="ck-crown-bball-icon">
    <path d="M8 14.5 L10.5 7 L15 11.2 L18 5.2 L21 11.2 L25.5 7 L28 14.5 Z" fill="#f5c451" stroke="#2c1d02" stroke-width="0.9" stroke-linejoin="round"/>
    <rect x="8.5" y="14.1" width="19" height="2.2" rx="1" fill="#ffd978"/>
    <circle cx="18" cy="23.2" r="8.2" fill="none" stroke="#f5c451" stroke-width="1.75"/>
    <path d="M10 23.2 Q18 25.4 26 23.2 M18 15 V31.4 M12.4 17.4 Q16.2 23.2 12.4 29 M23.6 17.4 Q19.8 23.2 23.6 29" fill="none" stroke="#a6ff36" stroke-width="1.25" stroke-linecap="round"/>
  </svg>`;
}

function renderNeonHoop3dArt() {
  return `<svg class="cks-neon-hoop-art" viewBox="0 0 120 96" aria-hidden="true" data-testid="ck-card-3d-hoop-art">
    <g fill="none" stroke="#a8ff2e" stroke-linecap="round" stroke-linejoin="round">
      <path d="M26 6 V16 H34 L42 12" stroke-width="2.1" opacity="0.9"/>
      <ellipse cx="68" cy="10" rx="28" ry="5.2" stroke-width="2.2"/>
      <path d="M40 10 C45 25 49 38 47 48 M49 13 C53 27 56 39 53 50 M59 15 C61 29 63 40 61 52 M69 15 C68 29 68 41 69 53 M79 14 C76 28 74 40 76 51 M88 12 C83 26 80 39 81 49 M96 10 C89 24 85 37 84 47" stroke-width="1.35" opacity="0.88"/>
      <path d="M42 18 Q68 26 93 17 M45 27 Q68 35 89 26 M47 37 Q67 44 85 36 M48 46 Q66 52 83 45" stroke-width="1.25" opacity="0.78"/>
      <circle cx="62" cy="70" r="17.5" stroke-width="2.15"/>
      <path d="M45 68 Q62 59 79 69 M52 55.5 Q67 69 55 86.5 M69 54.5 Q57 70 73 84.5 M47.5 78.5 Q62 71 76.5 80" stroke-width="1.45" opacity="0.9"/>
    </g>
  </svg>`;
}

function ensurePlayerCartoonFilter() {
  if (typeof document === 'undefined' || document.getElementById('cks-player-cartoon-svg')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('id', 'cks-player-cartoon-svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = `<filter id="cks-player-cartoon" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.35" result="blur"></feGaussianBlur>
    <feColorMatrix in="blur" type="saturate" values="1.24" result="sat"></feColorMatrix>
    <feComponentTransfer in="sat" result="cel">
      <feFuncR type="discrete" tableValues="0.04 0.16 0.28 0.40 0.52 0.64 0.76 0.88 1"></feFuncR>
      <feFuncG type="discrete" tableValues="0.04 0.16 0.28 0.40 0.52 0.64 0.76 0.88 1"></feFuncG>
      <feFuncB type="discrete" tableValues="0.04 0.16 0.28 0.40 0.52 0.64 0.76 0.88 1"></feFuncB>
    </feComponentTransfer>
    <feConvolveMatrix in="SourceGraphic" order="3" kernelMatrix="0 -1 0 -1 4 -1 0 -1 0" preserveAlpha="false" result="edges"></feConvolveMatrix>
    <feColorMatrix in="edges" type="luminanceToAlpha" result="edgeAlpha"></feColorMatrix>
    <feComponentTransfer in="edgeAlpha" result="inkMask">
      <feFuncA type="discrete" tableValues="0 0 1 1 1"></feFuncA>
    </feComponentTransfer>
    <feMorphology in="inkMask" operator="dilate" radius="0.55" result="inkThick"></feMorphology>
    <feFlood flood-color="#12141a" flood-opacity="0.78" result="inkColor"></feFlood>
    <feComposite in="inkColor" in2="inkThick" operator="in" result="ink"></feComposite>
    <feComposite in="ink" in2="cel" operator="over" result="inked"></feComposite>
    <feComposite in="inked" in2="SourceGraphic" operator="in"></feComposite>
  </filter>`;
  document.body.appendChild(svg);
}

function renderPlayerAvatar(row, sizeClass = '', propsSurface = '') {
  const pid = row?.espnPlayerId && /^\d{1,12}$/.test(String(row.espnPlayerId)) ? String(row.espnPlayerId) : '';
  const bg = NBA_TEAM_COLORS[String(row?.team || '').toUpperCase()] || '#2b3145';
  const cls = sizeClass ? `cks-avatar ${sizeClass}` : 'cks-avatar';
  const scoped = propsSurface
    ? austinPropsPortraitFor(row, propsSurface) ?? curryPropsPortraitFor(row, propsSurface) ?? jokicPropsPortraitFor(row, propsSurface) ?? hoodiePropsPortraitFor(row, propsSurface)
    : null;
  const head = scoped ? null : meshyHeadFor(row?.player || row?.name);
  const native = scoped ?? (head ? null : nativePortraitFor(row));
  const imgTag = head
    ? `<img class="cks-avatar-img cks-avatar-meshy-img" src="/court-kings/heads/${esc(head)}.webp" alt="" loading="lazy" decoding="async">`
    : native
      ? `<img class="cks-avatar-img cks-avatar-native-img" src="${esc(native.path)}" alt="" loading="lazy" decoding="async">`
      : pid
        ? `<img class="cks-avatar-img" src="/api/court-kings/headshot?id=${esc(pid)}" alt="" loading="lazy" decoding="async">`
        : '';
  const nativeStyle = native ? `;--cks-native-pad:${native.pad}%;--cks-native-y:${native.shift}%;--cks-native-clip:${native.clip}%` : '';
  return `<span class="${cls}${head ? ' cks-avatar-meshy' : native ? ' cks-avatar-native' : ''}" style="--cks-team:${bg}${nativeStyle}" aria-hidden="true"><span class="cks-avatar-fallback">${esc(initials(row?.player || row?.name))}</span>${imgTag}${renderStarCrown(row)}</span>`;
}

const CK_KING_CROWN_SVG = '<svg class="cks-king-crown" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M11 2h2v2h2v2h-2v2.6l3.4 4L22 9l-2.6 9H4.6L2 9l5.6 3.6 3.4-4V6H9V4h2V2zM5 20h14v2H5v-2z"/></svg>';
const CK_KING_SIGNAL_BADGE = `<span class="cks-king-badge">${CK_KING_CROWN_SVG} King Props</span>`;
const CK_QUALIFIED_KING_MURAL = `<img class="cks-qualified-king-mural" src="/court-kings/king-props-badge.webp" alt="King Props" width="256" height="256" loading="lazy" decoding="async">`;
function withQualifiedKingPortrait(avatar, mural) {
  return mural ? `<span class="cks-avatar-with-king">${avatar}${mural}</span>` : avatar;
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
  // A second tab may have signed in since the public shell loaded.
  const publicResults = document.documentElement.dataset.ckOwner === 'guest' &&
    path.split('?')[0] === 'court-kings/scorecard';
  if (publicResults) Object.assign(opts, { credentials: 'omit', cache: 'no-store' });
  const res = await fetch(`/api/${path}`, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || data?.reason || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  if (publicResults && data?.guest !== true) throw new Error('Public results unavailable');
  return data;
}

function signalPicks(rows, players, options, market) {
  return selectStatLeaderSignal(rows, players, options, market);
}

let sharedPlayerStatsPromise = null;
let sharedPlayerStatsUntil = 0;
function fetchSharedPlayerStats() {
  const now = Date.now();
  if (sharedPlayerStatsPromise && now < sharedPlayerStatsUntil) {
    return sharedPlayerStatsPromise;
  }
  sharedPlayerStatsUntil = now + 60_000;
  sharedPlayerStatsPromise = apiJson('court-kings/player-stats').then(stats => {
    if (stats?.players?.length) sharedPlayerStatsUntil = Date.now() + 10 * 60_000; // season averages: they change after a night of games
    return stats;
  }).catch(err => {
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

function renderWhatButton(termKey, label = 'What does this mean?', custom = null) {
  if (custom && custom.title && custom.body) {
    return `<button type="button" class="ckx-what-btn" data-ckx-open-glossary data-ck-glossary-title="${esc(custom.title)}" data-ck-glossary-body="${esc(custom.body)}"><span aria-hidden="true">?</span><span>${esc(label)}</span></button>`;
  }
  return `<button type="button" class="ckx-what-btn" data-ckx-open-glossary data-ck-glossary-term="${esc(termKey)}"><span aria-hidden="true">?</span><span>${esc(label)}</span></button>`;
}

function renderInfoDropdown(dropId, summaryLabel, bodyHtml, openDrops) {
  const isOpen = openDrops?.has(dropId);
  return `
    <details class="cks-info-drop" data-drop-id="${esc(dropId)}" ${isOpen ? 'open' : ''}>
      <summary>
        <span class="cks-info-drop-title"><span class="cks-info-dot" aria-hidden="true">i</span><span>${esc(summaryLabel)}</span></span>
        <span class="cks-info-caret" aria-hidden="true">▾</span>
      </summary>
      <div class="cks-info-drop-body">${bodyHtml}</div>
    </details>
  `;
}

function zoneToneClass(oppRank, side, enabled) {
  if (!enabled) return 'cks-zone-dim';
  if (typeof oppRank !== 'number' || !Number.isFinite(oppRank)) return 'cks-zone-neutral';
  const helps = side === 'under' ? oppRank <= 10 : oppRank >= 21;
  const hurts = side === 'under' ? oppRank >= 21 : oppRank <= 10;
  return helps ? 'cks-zone-good' : hurts ? 'cks-zone-bad' : 'cks-zone-neutral';
}

const COURT_ZONE_SPOTS = Object.freeze({
  rim: { x: 432, y: 318, rankX: 382, rankY: 304, short: 'Rim' },
  paint: { x: 486, y: 410, rankX: 428, rankY: 400, short: 'Paint' },
  midRange: { x: 534, y: 472, rankX: 466, rankY: 468, short: 'Mid-Range' },
  leftCorner: { x: 162, y: 438, rankX: 132, rankY: 378, short: 'L Corner 3' },
  rightCorner: { x: 642, y: 336, rankX: 684, rankY: 286, short: 'R Corner 3' },
  aboveArc: { x: 604, y: 538, rankX: 498, rankY: 586, short: 'Above Break 3' },
});

const GRAFFITI_GLYPH_W = 76;
const GRAFFITI_GLYPH_H = 92;
const GRAFFITI_SHEET_W = 836;
const GRAFFITI_SHEET_H = 552;

// Every # rank uses the painted numerals: green helps the bet, red hurts it, gold is in between.
function oppRankTone(rank, side) {
  if (typeof rank !== 'number' || !Number.isFinite(rank)) return 'mid';
  if (rank <= 10) return side === 'under' ? 'good' : 'bad';
  if (rank >= 21) return side === 'under' ? 'bad' : 'good';
  return 'mid';
}

function rankArt(rank, tone = 'mid') {
  const glyphs = String(rank).split('').map(d => `<i style="--g:${Number(d) + 1}"></i>`).join('');
  return `<span class="cks-rank-art is-${tone}"><span class="cks-sr-only">#${rank}</span><span aria-hidden="true"><i style="--g:0"></i>${glyphs}</span></span>`;
}

function resolveGraffitiNumeralStyle(oppRank, side) {
  const clamped = Math.max(1, Math.min(30, Math.round(oppRank)));
  const fav = side === 'under' ? (31 - clamped) : clamped;
  // Scale from compact (#1 tough defense = 0.72) up to big bold (#30 favorable green/teal = 1.00)
  const scale = Number((0.72 + ((fav - 1) / 29) * 0.28).toFixed(3));
  const tone = oppRankTone(clamped, side);
  const rowIdx = tone === 'good' ? 0 : tone === 'bad' ? 4 : 3; // green, red, gold
  return { rowIdx, scale, tone };
}

function renderGraffitiRankGlyphs(zoneId, rawRank, side, enabled) {
  if (!enabled || typeof rawRank !== 'number' || !Number.isFinite(rawRank)) return '';
  const rank = Math.round(rawRank);
  if (rank < 1 || rank > 30) return '';
  const spot = COURT_ZONE_SPOTS[zoneId];
  if (!spot) return '';
  const { rowIdx, scale, tone } = resolveGraffitiNumeralStyle(rank, side);
  const chars = ['#', ...String(rank).split('')];
  const gw = Math.round(GRAFFITI_GLYPH_W * scale);
  const gh = Math.round(GRAFFITI_GLYPH_H * scale);
  const kern = Math.round(-16 * scale);
  const totalW = chars.length * gw + (chars.length - 1) * kern;
  let curX = Math.round(spot.rankX - totalW / 2);
  const topY = Math.round(spot.rankY - gh / 2);

  const slices = chars
    .map(ch => {
      const colIdx = ch === '#' ? 0 : Number(ch) + 1;
      const sx = colIdx * GRAFFITI_GLYPH_W;
      const sy = rowIdx * GRAFFITI_GLYPH_H;
      const x = curX;
      curX += gw + kern;
      return `<svg x="${x}" y="${topY}" width="${gw}" height="${gh}" viewBox="${sx} ${sy} ${GRAFFITI_GLYPH_W} ${GRAFFITI_GLYPH_H}" overflow="hidden" aria-hidden="true"><image href="/court-kings/court-art/Graffiti-Numerals-Sprite.webp" x="0" y="0" width="${GRAFFITI_SHEET_W}" height="${GRAFFITI_SHEET_H}"/></svg>`;
    })
    .join('');

  return `<g class="cks-graffiti-rank is-${tone}" data-zone-rank="${esc(zoneId)}" data-rank="${rank}" transform="rotate(-8 ${spot.rankX} ${spot.rankY})" pointer-events="none"><title>#${rank}</title>${slices}</g>`;
}

function resolveActiveCourtZone(row, pickedZoneId) {
  const z = row?.zones || {};
  const isThreeOnly = row?.zoneMode === 'three';
  const eligibleZones = CK_ZONES.filter(item => !isThreeOnly || item.isThree);
  if (pickedZoneId && eligibleZones.some(item => item.id === pickedZoneId)) {
    return pickedZoneId;
  }
  let bestId = eligibleZones[0]?.id || 'aboveArc';
  let bestAtt = -1;
  for (const item of eligibleZones) {
    const att = Number(z[item.id]?.fga) || 0;
    if (att > bestAtt) {
      bestAtt = att;
      bestId = item.id;
    }
  }
  return bestId;
}

function hasShotZoneData(row) {
  return CK_ZONES.some(zone => (row.zoneMode !== 'three' || zone.isThree) &&
    Number.isFinite(row.zones?.[zone.id]?.fga) && row.zones[zone.id].fga > 0);
}

function renderInteractiveCourtStage(row, pickedZoneId, isBeginner = false) {
  if (!hasShotZoneData(row)) return '';
  const z = row.zones || {};
  const side = row.side;
  const isThreeOnly = row.zoneMode === 'three';
  const activeId = resolveActiveCourtZone(row, pickedZoneId);
  const zoneAttrs = (id, is3) => {
    const enabled = !isThreeOnly || is3;
    const tone = zoneToneClass(z[id]?.oppRank, side, enabled);
    const active = enabled && activeId === id ? ' is-zone-active' : '';
    const actAttr = enabled ? ` data-act="pick-court-zone" data-zone="${id}"` : '';
    return `class="cks-zone-shape ${tone}${active}"${actAttr}`;
  };

  const spot = COURT_ZONE_SPOTS[activeId] || COURT_ZONE_SPOTS.aboveArc;
  const hoopX = 432;
  const hoopY = 128;
  const ctrlX = Math.round((spot.x + hoopX) / 2 + (spot.x >= hoopX ? 34 : -26));
  const dist = Math.hypot(spot.x - hoopX, spot.y - hoopY);
  const ctrlY = Math.max(22, Math.round(Math.min(spot.y, hoopY) - Math.min(110, dist * 0.22)));
  const arcD = `M ${spot.x} ${spot.y - 16} Q ${ctrlX} ${ctrlY} ${hoopX} ${hoopY}`;

  const eligibleZones = CK_ZONES.filter(item => !isThreeOnly || item.isThree);
  let totalAtt = 0;
  for (const item of eligibleZones) {
    totalAtt += Number(z[item.id]?.fga) || 0;
  }
  const activeMeta = CK_ZONES.find(item => item.id === activeId) || CK_ZONES[0];
  const activeData = z[activeId] || null;
  const activeFga = Number(activeData?.fga) || 0;
  const activeShare = totalAtt > 0 ? Math.round((activeFga / totalAtt) * 100) : null;
  const activeRank = typeof activeData?.oppRank === 'number' ? activeData.oppRank : null;
  const rankHelps = activeRank !== null && (side === 'under' ? activeRank <= 10 : activeRank >= 21);
  const rankHurts = activeRank !== null && (side === 'under' ? activeRank >= 21 : activeRank <= 10);
  const rankTone = rankHelps ? 'cks-pos' : rankHurts ? 'cks-neg' : 'cks-neu';

  const pillButtons = CK_ZONES.map(item => {
    const enabled = !isThreeOnly || item.isThree;
    const shortName = COURT_ZONE_SPOTS[item.id]?.short || item.label;
    return `<button type="button" class="cks-zone-pill ${activeId === item.id ? 'is-active' : ''}" data-act="pick-court-zone" data-zone="${item.id}" ${enabled ? '' : 'disabled'} aria-pressed="${activeId === item.id}">${esc(shortName)}</button>`;
  }).join('');

  return `
    <div class="cks-court-stage cks-graffiti-court-stage">
      <div class="cks-court-deck cks-graffiti-court-deck">
        <svg class="cks-court-svg cks-graffiti-court-svg" viewBox="0 0 877 828" role="img" aria-label="Interactive 3D graffiti half-court shot zone chart">
          <!-- Authentic Gemini 3D Isometric Graffiti Half-Court Base Plate -->
          <image href="/court-kings/court-art/Graffiti-Half-Court-Base.webp" x="0" y="0" width="877" height="828" preserveAspectRatio="xMidYMid meet" pointer-events="none"/>

          <!-- Aligned Isometric Interactive 6 Half-Court Shot Zones -->
          <polygon ${zoneAttrs('aboveArc', true)} points="207,450 340,548 566,534 686,394 794,578 316,722"/>
          <polygon ${zoneAttrs('leftCorner', true)} points="59,326 118,308 207,450 145,470"/>
          <polygon ${zoneAttrs('rightCorner', true)} points="572,224 625,207 746,356 686,394"/>
          <polygon ${zoneAttrs('midRange', false)} points="122,308 292,270 374,456 518,422 474,324 572,224 686,394 566,534 340,548 207,450"/>
          <polygon ${zoneAttrs('paint', false)} points="328,356 474,324 518,422 374,456"/>
          <polygon ${zoneAttrs('rim', false)} points="292,270 426,238 474,324 328,356"/>

          <!-- Dynamic Verified 1-30 Gemini 3D Graffiti Rank Numerals -->
          ${renderGraffitiRankGlyphs('leftCorner', z.leftCorner?.oppRank, side, true)}
          ${renderGraffitiRankGlyphs('rightCorner', z.rightCorner?.oppRank, side, true)}
          ${renderGraffitiRankGlyphs('rim', z.rim?.oppRank, side, !isThreeOnly)}
          ${renderGraffitiRankGlyphs('paint', z.paint?.oppRank, side, !isThreeOnly)}
          ${renderGraffitiRankGlyphs('midRange', z.midRange?.oppRank, side, !isThreeOnly)}
          ${renderGraffitiRankGlyphs('aboveArc', z.aboveArc?.oppRank, side, true)}

          <!-- Parabolic 3D Glowing Dashed Gold Shot Arc to 3D Hoop -->
          <path class="cks-shot-arc cks-graffiti-shot-arc" d="${arcD}"/>

          <!-- Interactive 3D Cartoon Graffiti Basketball + Floor Shadow (ID-free so inline + mobile portal never collide) -->
          <g class="cks-bball" data-testid="ck-interactive-basketball" data-zone="${esc(activeId)}">
            <ellipse cx="${spot.x + 2}" cy="${spot.y + 30}" rx="32" ry="12" fill="rgba(0,0,0,0.54)" pointer-events="none"/>
            <ellipse cx="${spot.x}" cy="${spot.y + 26}" rx="40" ry="15" fill="none" stroke="rgba(255,204,88,0.58)" stroke-width="3.2" pointer-events="none"/>
            <g class="cks-bball-orb">
              <circle cx="${spot.x}" cy="${spot.y - 4}" r="33" fill="#c94b0d"/>
              <circle cx="${spot.x - 4}" cy="${spot.y - 8}" r="27" fill="#ef7e22"/>
              <circle cx="${spot.x - 9}" cy="${spot.y - 14}" r="16" fill="#ffad48" opacity="0.72"/>
              <circle cx="${spot.x}" cy="${spot.y - 4}" r="33" fill="none" stroke="#1e0c04" stroke-width="3.8"/>
              <path d="M ${spot.x - 32} ${spot.y - 3} Q ${spot.x} ${spot.y + 9} ${spot.x + 32} ${spot.y - 5}" fill="none" stroke="#1e0c04" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M ${spot.x - 3} ${spot.y - 36} Q ${spot.x - 9} ${spot.y - 4} ${spot.x + 3} ${spot.y + 28}" fill="none" stroke="#1e0c04" stroke-width="3.2" stroke-linecap="round"/>
              <path d="M ${spot.x - 23} ${spot.y - 26} Q ${spot.x - 9} ${spot.y - 4} ${spot.x - 21} ${spot.y + 19}" fill="none" stroke="#1e0c04" stroke-width="2.9" stroke-linecap="round"/>
              <path d="M ${spot.x + 22} ${spot.y - 27} Q ${spot.x + 10} ${spot.y - 4} ${spot.x + 22} ${spot.y + 18}" fill="none" stroke="#1e0c04" stroke-width="2.9" stroke-linecap="round"/>
              <ellipse cx="${spot.x - 11}" cy="${spot.y - 17}" rx="7.5" ry="3.8" transform="rotate(-28 ${spot.x - 11} ${spot.y - 17})" fill="rgba(255,246,214,0.62)"/>
            </g>
          </g>
        </svg>
      </div>
    </div>
    <div class="cks-zone-pills" role="group" aria-label="Tap a court zone to move the basketball">
      ${pillButtons}
    </div>
    <div class="cks-zone-readout cks-graffiti-readout" data-testid="ck-zone-readout">
      <div class="cks-zone-readout-top">
        <span>🏀 ${esc(activeMeta.label)}</span>
        <span class="${rankTone}">${
          activeRank !== null
            ? `${esc(row.opp || 'Opp')} ${rankArt(activeRank, oppRankTone(activeRank, side))} of 30${activeData?.oppFgPct != null ? ` · ${activeData.oppFgPct}% FG` : ''}`
            : 'Defence rank unavailable'
        }</span>
      </div>
      <div class="cks-sub" style="margin-top:3px;">
        ${
          row.zones && totalAtt > 0
            ? isBeginner
              ? `${esc(row.player)} takes <b>${activeShare}%</b> of their tracked shots here (${activeFga} shots). Tap any court zone to move the ball.`
              : `Player volume: <b>${activeShare}%</b> (${activeFga}/${totalAtt} tracked FGA) · Tap court or pills to inspect zones.`
            : 'Tap any zone on the 3D court to move the basketball.'
        }
      </div>
    </div>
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

function renderRoleWarningBadge(ns, isBeginner = false) {
  if (!ns?.warning) return '';
  if (ns.warning === 'rising') {
    return `<span class="cks-warn-tag cks-warn-rising">${esc(isBeginner ? 'Playing more minutes recently' : ns.warningLabel)}</span>`;
  }
  if (ns.warning === 'increasing') {
    return `<span class="cks-warn-tag cks-warn-inc">${esc(isBeginner ? 'Minutes increasing' : ns.warningLabel)}</span>`;
  }
  if (ns.warning === 'falling') {
    return `<span class="cks-warn-tag cks-warn-falling">${esc(isBeginner ? 'Playing fewer minutes recently' : ns.warningLabel)}</span>`;
  }
  return '';
}

// The signed change only; the averages around it stay plain. Zero or unknown gets no colour.
function minutesDeltaHtml(delta) {
  const text = fmtSigned(delta, 1), n = parseFloat(String(text).replace('−', '-'));
  return `<span class="cks-min-delta${n > 0 ? ' is-up' : n < 0 ? ' is-down' : ''}">${esc(text)}</span>`;
}

function renderRecentMpgText(ns) {
  if (!ns) return 'LAST 5 Unavailable';
  if (ns.isFullLast5 && typeof ns.recentMpg === 'number') {
    return `LAST 5 ${ns.recentMpg.toFixed(1)} MPG ${minutesDeltaHtml(ns.deltaMpg)}`;
  }
  if (ns.isPartialRecent && typeof ns.recentMpg === 'number') {
    return `Partial (${ns.recentGames}G): ${ns.recentMpg.toFixed(1)} MPG`;
  }
  return 'LAST 5 Unavailable';
}

function renderNbaRowContext(row, ps, showCardMinutes = false) {
  const ns = row.nbaStats;
  if (!ns) return '';
  const bits = [];
  if (ps.leaderboard && ns.leaderRank != null) {
    bits.push(
      `<b style="color:var(--cks-gold);">#${ns.leaderRank} ${esc(ps.leaderboard)}</b> · ${ns.leaderTotal} tot · ${ns.leaderAverage?.toFixed(1)}/G (${ns.gp} GP)`
    );
  }
  const showMinutes =
    showCardMinutes || ps.minutesMin > 0 ||
    ps.underSignals ||
    Boolean(ps.roleMode) ||
    ps.hideRisingFromUnder ||
    Boolean(ns.warning);
  if (showMinutes && Number.isFinite(ns.seasonMpg)) {
    bits.push(renderRecentMpgText(ns)); // the season average lives in Player Details only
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
  const roleBadge = renderRoleWarningBadge(ns, false);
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
  ensurePlayerCartoonFilter();
  let disposed = false;
  const slipCtrl = getCourtKingsSlipController();

  function readHashSubPage() {
    try {
      const h = String(window.location.hash || '');
      const qIdx = h.indexOf('?');
      if (qIdx < 0) return 'board';
      const params = new URLSearchParams(h.slice(qIdx + 1));
      if (params.get('view') === 'scorecard' || params.get('member') === 'prop-scorecard') {
        return 'scorecard';
      }
    } catch {}
    return 'board';
  }

  function guestVisitor() {
    const html = document.documentElement;
    return html.classList.contains('ck-guest') || !html.classList.contains('ck-auth-on');
  }

  // Visitors see the same cards and breakdown as members; filters, slip and saving stay members-only.
  const guestPreview = () => document.documentElement.dataset.ckOwner === 'guest';
  const memberActions = () => !guestPreview() && !guestVisitor();
  const PUBLIC_PAGE = !guestPreview() && location.pathname.replace(/\/+$/, '') === '/props';
  const GUEST_BLOCKED_ACTS = new Set(['toggle-list','star','toggle-dock','toggle-slip','open-filters','toggle-filter','reset-filters','toggle-pro-alt','quick-start','ps-leaderboard','pick-market','sort-select','sort-col']);
  const GUEST_BLOCKED_VIEWS = new Set(['movers', 'mylist', 'watchlist']);
  const GUEST_BLOCKED_QS = new Set(['leaders', 'cushion', 'minutes_up', 'threes', 'form', 'defense', 'saved']);

  function stripGuestBoardHash() {
    if (!guestVisitor()) return;
    try {
      const h = String(window.location.hash || '');
      const qIdx = h.indexOf('?');
      if (qIdx < 0) return;
      const params = new URLSearchParams(h.slice(qIdx + 1));
      let changed = false;
      const view = params.get('view') || '';
      if (view && view !== 'scorecard' && view !== 'rankings') {
        params.delete('view');
        changed = true;
      }
      if (params.has('qs') || params.has('preset') || params.has('board')) {
        params.delete('qs');
        params.delete('preset');
        params.delete('board');
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', `${h.slice(0, qIdx)}?${params.toString()}`);
      }
    } catch {}
  }

  function clampGuestBoardState() {
    if (!guestVisitor()) return;
    stripGuestBoardHash();
    if (GUEST_BLOCKED_VIEWS.has(state.view)) {
      state.view = 'rankings';
      if (state.sort === 'move') {
        state.sort = 'score';
        state.dir = 'desc';
      }
    }
    state.form = false;
    state.cushion = false;
    state.aligned = false;
    if (state.ps.leaderboard === 'PTS') state.ps.leaderboard = '';
    if (state.ps.roleMode === 'rising') state.ps.roleMode = '';
    if (state.ps.threePaMode === '6.0+') state.ps.threePaMode = '';
  }

  const state = {
    mode: getExperienceMode(),
    onboardingDone: isOnboardingCompleted(),
    subPage: readHashSubPage(), // 'board' | 'scorecard'
    scorecardLoading: false,
    scorecardError: '',
    scorecardData: null,
    scorecardWeek: null,
    scorecardTab: 'all', // misses must be visible under the full-slate counts
    scorecardGrade: 'all',
    scorecardDate: '',
    scorecardPinned: false,
    scorecardSignal: '',
    chartLineModeByProp: {},
    mediumOfferByProp: {},
    savedBoardScrollY: 0,
    filtersScrollY: null,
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
    queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false, threePmSignal: false, arSignal: false,
    proAltLines: readJsonStorage(PRO_ALT_LINES_KEY, true) !== false,
    aligned: false,
    helps: false,
    hurts: false,
    match: false,
    zones: false,
    only: false,
    form: false,
    cushion: false,
    full: false,
    ps: { ...DEFAULT_PLAYER_STATS_FILTERS },
    openSections: {
      s00: true,
      s09: true,
      s01: true,
      s02: false,
      s03: false,
      s04: true,
      s05: true,
      s06: false,
      s07: false,
      s08: true,
    },
    openDrops: new Set(),
    visibleLimit: 64,
    selectedId: null,
    explicitSelectedId: null,
    mobileDrawerOpen: false,
    breakdownTrigger: null,
    zonesTableOpen: true,
    pickedZoneId: null,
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

  const welcomeEl = document.createElement('div');
  const headerEl = document.createElement('header');
  headerEl.className = 'cks-topbar';
  headerEl.innerHTML = `
    <h1 class="cks-sr-only">${guestPreview() && location.pathname === '/' ? 'COURT KINGZ NBA Player Props' : 'Court Kings'}</h1>
    <div class="cks-topbar-head">
      <div class="cks-top-actions">
        <div class="cks-search-filter-row">
          <div class="cks-search-wrap">
            <input
              type="search"
              class="cks-search"
              placeholder="Search players or teams…"
              aria-label="Search players or teams"
              value=""
              data-act="search"
            >
          </div>
        </div>
        <div class="cks-top-right-tools">
          <button
            type="button"
            class="cks-btn cks-btn-sm cks-top-prop-results-btn"
            data-act="open-scorecard"
            data-testid="ck-open-scorecard-btn"
            title="View top-prop results"
            aria-label="top-prop results"
          >Top Prop Results</button>
          <button
            type="button"
            class="cks-btn cks-btn-sm"
            data-act="quick-start"
            data-qs="leaders"
            data-role="top-leaders-btn"
            data-testid="ck-top-leaders-btn"
            title="The 50 highest scorers this season."
          >Top 50 Scorers</button>
          <button
            type="button"
            class="cks-btn cks-top-filters-btn"
            data-act="open-filters"
            data-role="top-filters-btn"
            data-testid="ck-top-filters-btn"
          >Filters</button>
        </div>
        <div class="cks-top-mode-tools">
          <div class="ckx-mode-switch" role="group" aria-label="Court Kings experience mode" data-testid="ck-board-mode-switch">
            <button type="button" class="ckx-mode-btn" data-act="set-mode" data-mode="beginner">Beginner</button>
            <button type="button" class="ckx-mode-btn" data-act="set-mode" data-mode="pro">Pro</button>
          </div>
        </div>
      </div>
    </div>
    <div class="cks-top-games" data-role="top-games-list" aria-label="Upcoming NBA slate games"></div>
  `;
  const bodyEl = document.createElement('div');
  bodyEl.className = 'cks-board-body';
  const filtersPortalEl = document.createElement('div');
  filtersPortalEl.className = 'cks-root cks-filters-portal';
  document.body.appendChild(filtersPortalEl);
  // Same prop: change only what differs. New prop, page or list: a normal fresh render.
  const stablePortal = createStableRenderer(filtersPortalEl);
  const stableBody = createStableRenderer(bodyEl);
  try { window.dataLayer = window.dataLayer || []; window.dataLayer.push({ event: 'props_board_open', guest: guestVisitor() }); } catch {}
  const welcomePopupEl = document.createElement('div');
  welcomePopupEl.className = 'cks-root cks-wp-host';
  document.body.appendChild(welcomePopupEl);
  let welcomeOpen = false;
  let welcomeMode = 'many';
  let welcomeSaved = { coins: 500, pct: 2, username: '', aiPrompt: '' };
  let welcomeBusy = false;
  let welcomeMax = 10000;
  let welcomeSetupDone = null;
  let welcomeSetupFetchStarted = false;
  const welcomeStore = () => { try { return window.localStorage; } catch { return null; } };
  const welcomeIsPhone = () => typeof window !== 'undefined' && window.innerWidth <= 760;
  function paintWelcome(error = '') {
    welcomePopupEl.innerHTML = welcomePopupHtml({ isPhone: welcomeIsPhone(), mode: welcomeMode, coins: welcomeSaved.coins, pct: welcomeSaved.pct, username: welcomeSaved.username || '', aiPrompt: welcomeSaved.aiPrompt || '', error, max: welcomeMax });
    welcomeRefresh();
  }
  function syncWelcomePopup() {
    if (welcomeOpen || disposed) return;
    if (guestVisitor() || welcomeSeen(welcomeStore()) || welcomeSetupDone === true) return;
    if (welcomeSetupDone == null) {
      if (welcomeSetupFetchStarted) return;
      welcomeSetupFetchStarted = true;
      apiJson('account/welcome-setup').then(r => {
        welcomeSetupDone = r && r.done === true;
        const max = Number(r?.maxCoins);
        if (max > welcomeMax) welcomeMax = max;
        if (!disposed) { syncWelcomePopup(); renderWelcomeBanner(); }
      }).catch(() => {
        welcomeSetupDone = isOnboardingCompleted();
        if (!disposed) syncWelcomePopup();
      });
      return;
    }
    const eligible = welcomeEligible({ guest: guestVisitor(), onboardingCompleted: isOnboardingCompleted(), seen: welcomeSeen(welcomeStore()), setupDone: welcomeSetupDone });
    if (!eligible) return;
    welcomeOpen = true;
    paintWelcome();
    loadWelcomeLimit();
    renderWelcomeBanner();
  }
  function closeWelcomePopup() {
    markWelcomeSeen(welcomeStore());
    welcomeSetupDone = true;
    welcomeOpen = false;
    welcomePopupEl.innerHTML = '';
  }
  // Yearly members can start higher. Update the limit in place so nothing typed is lost.
  function loadWelcomeLimit() {
    apiJson('account/welcome-setup').then(r => {
      const max = Number(r?.maxCoins), input = welcomePopupEl.querySelector('[data-wp-coins]');
      if (!(max > welcomeMax) || !input) return;
      welcomeMax = max; input.max = String(max);
      input.closest('label').firstChild.textContent = 'Starting Play Coins (100 or more, no limit on your yearly plan)';
      welcomeRefresh();
    }).catch(() => {});
  }
  const welcomeInputs = () => ({
    coins: welcomePopupEl.querySelector('[data-wp-coins]')?.value,
    username: (welcomePopupEl.querySelector('[data-wp-username]')?.value || '').trim().replace(/^@/, ''),
    pct: Number(welcomePopupEl.querySelector('[data-wp-pct].is-on')?.dataset.wpPct),
    aiPrompt: welcomePopupEl.querySelector('[data-wp-prompt]')?.value || '',
  });
  function welcomeRefresh() {
    const { coins, pct, username, aiPrompt } = welcomeInputs();
    const unit = coinsPerUnit(coins, pct, welcomeMax);
    const out = welcomePopupEl.querySelector('[data-wp-result]');
    if (out) out.textContent = unit == null ? `Enter a whole number from 100 to ${welcomeMax.toLocaleString('en-US')} Play Coins.` : `${pct}% of ${Number(coins).toLocaleString('en-US')} Play Coins = ${unit.toLocaleString('en-US')} Play Coins per unit`;
    const save = welcomePopupEl.querySelector('[data-act="welcome-save"]');
    if (save) save.disabled = !/^[A-Za-z0-9_]{3,12}$/.test(username) || !normalizeAiPrompt(aiPrompt) || unit == null || !Number.isInteger(Number(coins)) || welcomeBusy;
  }
  async function welcomeSave() {
    const { coins, pct, username, aiPrompt } = welcomeInputs();
    const prompt = normalizeAiPrompt(aiPrompt);
    if (!/^[A-Za-z0-9_]{3,12}$/.test(username) || !prompt) return;
    if (welcomeBusy || coinsPerUnit(coins, pct, welcomeMax) == null || !Number.isInteger(Number(coins))) return;
    welcomeBusy = true; welcomeRefresh();
    try {
      const res = await apiJson('account/welcome-setup', 'POST', { coins: Number(coins), pct, username, aiPrompt: prompt });
      // Only ever show and copy what the server confirms it saved (a replay may keep the original values).
      const sv = res && res.saved;
      if (!sv || !Number.isFinite(Number(sv.coins)) || !Number.isFinite(Number(sv.pct))) throw new Error('Could not confirm your saved setup. Please try again.');
      await apiJson('account/stake-cap', 'PUT', { maxStakePct: Number(sv.pct) });
      welcomeSaved = { coins: Number(sv.coins), pct: Number(sv.pct), username: sv.username || username, aiPrompt: sv.aiPrompt || prompt };
      state.bankroll = welcomeSaved.coins;
      state.unitStake = Math.round(welcomeSaved.coins * welcomeSaved.pct) / 100;
      try {
        localStorage.setItem('ck.unit.value.v1', JSON.stringify({ unit: state.unitStake, currency: state.currency || 'USD' }));
        localStorage.setItem('ck.ai.personalPrompt.v1', welcomeSaved.aiPrompt);
      } catch {}
      markWelcomeSeen(welcomeStore());
      welcomeBusy = false;
      closeWelcomePopup();
    } catch (e) {
      welcomeBusy = false;
      const msg = String(e && e.message || '');
      if (/already exists/i.test(msg)) { closeWelcomePopup(); return; }
      paintWelcome(msg || 'Could not save. Please try again.');
    }
  }
  welcomePopupEl.addEventListener('click', ev => {
    const pctBtn = ev.target.closest('[data-wp-pct]');
    if (pctBtn) {
      welcomePopupEl.querySelectorAll('[data-wp-pct]').forEach(x => x.classList.toggle('is-on', x === pctBtn));
      welcomeRefresh();
      return;
    }
    const modeBtn = ev.target.closest('[data-wp-mode]');
    if (modeBtn) {
      welcomeMode = modeBtn.dataset.wpMode === 'one' ? 'one' : 'many';
      welcomePopupEl.querySelectorAll('[data-wp-mode]').forEach(x => x.closest('.cks-wp-pcard')?.classList.toggle('is-on', x === modeBtn));
      const ta = welcomePopupEl.querySelector('[data-wp-prompt]');
      const c = Number(welcomePopupEl.querySelector('[data-wp-coins]')?.value);
      const pc = Number(welcomePopupEl.querySelector('[data-wp-pct].is-on')?.dataset.wpPct);
      if (ta) ta.value = reviewOnlyPrompt({ coins: c, pct: pc, max: welcomeMax, mode: welcomeMode });
      return;
    }
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'welcome-copy') {
      const ta = welcomePopupEl.querySelector('[data-wp-prompt]');
      const txt = el.dataset.copyText || ta?.value || '';
      try { void navigator.clipboard.writeText(txt); } catch { ta?.select?.(); }
      el.textContent = 'Copied';
      return;
    }
    if (act === 'welcome-save') { ev.preventDefault(); void welcomeSave(); }
  });
  welcomePopupEl.addEventListener('input', welcomeRefresh);
  root.replaceChildren(welcomeEl, headerEl, bodyEl);
  container.replaceChildren(root);

  let scorecardRequest = 0;
  const publicBoard = guestPreview();
  let lastResultRequestAt = 0;
  let lastScorecardHtml = '';
  let lastScorecardPayload = '';
  function scorecardPayloadKey(data) {
    if (!data || typeof data !== 'object') return '';
    try {
      // Ignore fetch timestamps so identical graded snapshots do not rebuild the audit DOM.
      return JSON.stringify({
        slateDate: data.slateDate || '',
        availableDates: Array.isArray(data.availableDates) ? data.availableDates : [],
        missingSnapshotGames: Array.isArray(data.missingSnapshotGames) ? data.missingSnapshotGames : [],
        hits: Array.isArray(data.hits) ? data.hits : [],
        allResults: Array.isArray(data.allResults) ? data.allResults : [],
        summary: data.summary || null,
        settledHistory: data.settledHistory,
        signalsBreakdown: data.signalsBreakdown,
      });
    } catch {
      return '';
    }
  }
  let weekInFlight;
  let weekResultsAt = 0;
  async function loadWeekResults() {
    if (publicBoard || guestVisitor() || Date.now() - weekResultsAt < 55000) return;
    try {
      const week = await apiJson('court-kings/week-results');
      if (disposed || week?.ok !== true) return;
      return week;
    } catch {
      weekResultsAt = 0;
    }
  }
  function readWeekResults() {
    return weekInFlight ??= loadWeekResults().finally(() => { weekInFlight = null; });
  }
  async function refreshPendingKingProps() {
    if (!canSeePremium()) return;
    const week = await readWeekResults();
    if (!week || disposed || guestPreview() !== publicBoard) return;
    state.scorecardWeek = week;
    weekResultsAt = Date.now();
    if (state.kingSignal && state.subPage !== 'scorecard') render();
  }
  async function loadScorecardData(dateParam = state.scorecardDate) {
    // Join overlapping requests. Publish the matching history and totals in one paint.
    const totals = readWeekResults();
    const request = ++scorecardRequest;
    lastResultRequestAt = Date.now();
    const dateMismatch = Boolean(
      dateParam && state.scorecardData?.slateDate && dateParam !== state.scorecardData.slateDate
    );
    if (dateMismatch) {
      state.scorecardData = null;
      lastScorecardPayload = '';
    }
    // Keep the already-rendered audit on screen during live/SSE/poll/manual refreshes.
    // The loading placeholder is only for the first paint, or after a slate-date change clears data.
    const initialLoad = !state.scorecardData;
    if (initialLoad) {
      state.scorecardLoading = true;
      state.scorecardError = '';
      render();
    }
    try {
      const qs = dateParam ? `?date=${encodeURIComponent(dateParam)}` : '';
      const [res, week] = await Promise.all([apiJson(`court-kings/scorecard${qs}`), totals]);
      if (disposed || request !== scorecardRequest) return;
      if (guestPreview() !== publicBoard) return;
      if (week) { state.scorecardWeek = week; weekResultsAt = Date.now(); }
      const payload = scorecardPayloadKey(res);
      const unchanged = Boolean(state.scorecardData) && payload === lastScorecardPayload;
      if (!unchanged) {
        state.scorecardData = res;
        lastScorecardPayload = payload;
        if (!dateParam && res?.slateDate) state.scorecardDate = res.slateDate;
      } else if (!dateParam && res?.slateDate) {
        state.scorecardDate = res.slateDate;
      }
      state.scorecardError = '';
      state.scorecardLoading = false;
      if (initialLoad || !unchanged || week) render();
    } catch (err) {
      if (disposed || request !== scorecardRequest) return;
      if (!state.scorecardData) {
        state.scorecardError = err?.message || 'Could not load top-prop results.';
        state.scorecardLoading = false;
        render();
      } else {
        state.scorecardLoading = false;
      }
    }
  }

  function setScorecardHash(open) {
    try {
      const h = String(window.location.hash || '#/?member=court-kings');
      const qIdx = h.indexOf('?');
      const base = qIdx >= 0 ? h.slice(0, qIdx) : '#/';
      const params = new URLSearchParams(qIdx >= 0 ? h.slice(qIdx + 1) : 'member=court-kings');
      params.set('member', 'court-kings');
      if (open) params.set('view', 'scorecard');
      else params.delete('view');
      const nextHash = `${base}?${params.toString()}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    } catch {}
  }

  function captureOpenDrops() {
    for (const det of [...bodyEl.querySelectorAll('details[data-drop-id]'), ...filtersPortalEl.querySelectorAll('details[data-drop-id]')]) {
      const id = det.dataset.dropId;
      if (!id) continue;
      if (det.open) state.openDrops.add(id);
      else state.openDrops.delete(id);
    }
  }

  // Pro only: Alt Lines switch. On by default; the member's choice is kept on this device and never reaches Beginner.
  function canSeePremium() {
    return !guestVisitor() && Boolean(state.slate) && (document.documentElement.hasAttribute('data-ck-owner') ? state.slate.premiumSignals === true : state.slate.premiumSignals !== false);
  }
  function proAltLinesOn() {
    return state.mode === 'pro' && canSeePremium() && state.proAltLines;
  }
  // Top of the filters: Pro gets the one Remove Alt Lines switch here. Beginner, Queen and guests keep the count.
  function altSwitchOrCount(count, isBeginner) {
    if (state.mode !== 'pro' || !canSeePremium() || state.queenSignal) {
      return `<div class="cks-sub" style="margin:0 0 8px;">${count} matching ${isBeginner ? 'results' : 'props'}</div>`;
    }
    const removed = !state.proAltLines;
    return `<button type="button" class="cks-btn cks-btn-sm ${removed ? 'is-active' : ''}" style="margin:0 0 8px;min-height:40px;" data-act="toggle-pro-alt" data-testid="ck-remove-alt-lines-toggle" aria-pressed="${removed}">Remove Alt Lines: ${removed ? 'ON' : 'OFF'}</button>`;
  }
  // Queen shows the genuine alternate quote in both modes. Otherwise only Pro with Alt Lines on does.
  function rowAltLine(r) {
    if (!canSeePremium()) return '';
    if (!state.queenSignal && !proAltLinesOn()) return '';
    const mid = !state.slate?.stale && mediumFor(r);
    const name = state.queenSignal ? 'Queen Alt Line' : 'Alt Line';
    const low = state.mode === 'pro'
      ? proAltRowHtml(r, sourceLogsOf(r), mid ? 'Low' : name)
      : queenResearchLabel(r, mid ? 'Low' : name);
    if (!mid) return low;
    return low + `<small class="cks-queen-research cks-mid-caption">Medium · Over ${esc(mid.line)} · ${esc(mid.decimalOdds.toFixed(2))} · ${esc(mid.bookmaker)}</small>`;
  }
  // The slate's own game logs keep the void markers that scoring removes.
  function sourceLogsOf(r) {
    return (state.slate.props || []).find(p => p.id === r.id)?.logs || r.logs;
  }
  // Pro: the alternate price sits beside the regular one as "regular ALT LINE alternate". Same posted prices, nothing calculated.
  function proOddsHtml(r, regular) {
    const alt = !guestVisitor() && (state.queenSignal || proAltLinesOn()) && genuineQueenAlt(r) ? formatCardDecimalOdds(r.queenAltLine) : '';
    if (!alt) return esc(regular);
    const altPrice = altAllGreen(r, sourceLogsOf(r), state.includePace)
      ? `<strong class="cks-alt-hot" title="Matchup, zones and pace are all green, and the last 5 games all cleared this Alt line">${esc(alt)}</strong>`
      : `<span class="cks-alt-odds-price">${esc(alt)}</span>`;
    return `<span class="cks-sr-only">Regular line price </span><span class="cks-regular-odds">${esc(regular)}</span><span class="cks-alt-odds"><span class="cks-alt-odds-label">ALT LINE</span><span class="cks-sr-only">Over ${esc(r.queenAltLine.line)} price </span>${altPrice}</span>`;
  }

  function setFilterFlag(key, nextVal) {
    const val = Boolean(nextVal);
    if (key === 'kingSignal' && val) {
      // Remove the last signal's automatic subfilters before opening the combined list.
      if (state.threePmSignal) setFilterFlag('threePmSignal', false);
      if (state.arSignal) setFilterFlag('arSignal', false);
      state.market = 'all';
      state.side = 'Over';
      void refreshPendingKingProps();
    }
    state[key] = val;
    const signalKeys = ['queenSignal', 'reboundSignal', 'blockSignal', 'stealSignal', 'kingSignal', 'threePmSignal', 'arSignal'];
    if (val && signalKeys.includes(key)) {
      for (const other of signalKeys) state[other] = other === key;
    }
    const sigMarketMap = { reboundSignal: 'reb', blockSignal: 'blk', stealSignal: 'stl' };
    if (key in sigMarketMap) {
      if (val) state.market = sigMarketMap[key];
      else if (state.market === sigMarketMap[key]) state.market = 'all';
    } else if (val && (key === 'queenSignal' || key === 'kingSignal') && ['reb', 'blk', 'stl'].includes(state.market)) {
      state.market = 'all';
    }
    // 3PM Signal combo: 3PM category + Top 20 3PM + Good Shot Zones + More Minutes + 60% hit Last 10
    if (val && key === 'threePmSignal') {
      state.market = 'fg3m';
      state.zones = true;
      state.form = true;
      state.ps = { ...state.ps, roleMode: 'rising' };
    } else if (!val && key === 'threePmSignal') {
      state.zones = false;
      state.form = false;
      if (state.market === 'fg3m') state.market = 'all';
      state.ps = { ...state.ps, roleMode: null };
    }
    // A+R Signal combo: RA category + Top 30 A+R + Matchup + Pace aligned + Pace on
    if (val && key === 'arSignal') {
      state.market = 'ra';
      state.aligned = true;
      state.includePace = true;
    } else if (!val && key === 'arSignal') {
      state.aligned = false;
      if (state.market === 'ra') state.market = 'all';
    }
    if (val && key === 'queenSignal' && state.side === 'Under') state.side = 'Over';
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
    const nowMs = now.getTime();
    const preScored = (Array.isArray(state.slate.props) ? state.slate.props : [])
      .filter(r => r && r.status !== 'Out')
      .filter(r => { // hide props once game tips off
        if (!r.tipISO) return true;
        const tip = Date.parse(r.tipISO);
        return !Number.isFinite(tip) || tip > nowMs;
      })
      .map(r => psContext.enrichRow(scorePropRow(r, { paceWindow: state.paceWindow, includePace: state.includePace })));
    const combined = !canSeePremium() ? [] : kingPropRows(state.slate, nowMs);
    return { now, psContext, preScored, kingIds: new Set(combined.map(r => r.id)) };
  }

  function rowMatchesBaseAndPs(r, s, psFilters, psContext, diagnostics = null) {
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
      cushion: state.cushion,
      full: state.full,
      idsOnly: allowedIds,
    }).map(r => {
      const rich = byId.get(r.id);
      return rich ? { ...r, nbaStats: rich.nbaStats, toughEval: rich.toughEval, queenAltLine: r.queenAltLine || rich.queenAltLine || null, queenAltMedium: rich.queenAltMedium || null } : r;
    });

    const isAltListRow = r => Boolean(r?.isQueenAltLine === true || r?.isAltLine === true || r?.selectionKind === 'alt');
    const visibleRanked = ranked.filter(r => !isAltListRow(r) || (proAltLinesOn() && !state.queenSignal && eligibleAltPrice(r.decimalOdds)));

    if (state.queenSignal) {
      if (!canSeePremium()) {
        const ids=new Set(state.slate.regularQueenIds || []);
        ds.signalIds=ids;
        return {ranked:visibleRanked.filter(r=>r.side==='over' && ids.has(r.id)),diagnostics,ds};
      }
      const picks = queenPicks(visibleRanked, { postedRows: state.slate.props, includePace: state.includePace,
        slateStale: Boolean(state.slate?.stale), nowMs: ds.now.getTime(),
        leaders: ds.psContext.statsAvailable && state.statsData?.status === 'fresh' ? queenLeaders(state.statsData) : null });
      ds.signalIds = new Set(picks.map(r => r.id));
      return { ranked: picks, diagnostics, ds };
    }
    if (state.kingSignal) {
      const picks = visibleRanked.filter(r => r.side === 'over' && r.market === 'pts' && !isAltListRow(r) && ds.kingIds.has(r.id));
      ds.signalIds = ds.kingIds;
      return { ranked: picks, diagnostics, ds };
    }
    if (state.reboundSignal || state.blockSignal || state.stealSignal) {
      const preById = new Map(ds.preScored.map(r => [r.id, r]));
      const fullSlateRanked = rankCourtKingsBoard(state.slate.props, {
        includePace: state.includePace,
        paceWindow: state.paceWindow,
        side: state.view === 'watchlist' || state.view === 'mylist' ? 'Both' : state.side,
        market: 'all',
      }).map(r => {
        const rich = preById.get(r.id);
        return rich ? { ...r, nbaStats: rich.nbaStats, toughEval: rich.toughEval, queenAltLine: r.queenAltLine || rich.queenAltLine || null, queenAltMedium: rich.queenAltMedium || null } : r;
      });
      const sigMatches = signalPicks(fullSlateRanked, ds.psContext.statsAvailable ? state.statsData.players : [], {
        includePace: state.includePace, slateStale: Boolean(state.slate?.stale),
      }, state.stealSignal ? 'STL' : state.blockSignal ? 'BLK' : 'REB');
      const sigSet = new Set(sigMatches.map(r => r.id));
      const picks = visibleRanked.filter(r => sigSet.has(r.id));
      ds.signalIds = sigSet;
      return { ranked: picks, diagnostics, ds };
    }
    // Combo signals: 3PM and A+R use combined filters (already applied above)
    if (state.threePmSignal || state.arSignal) {
      const picks = visibleRanked.filter(r => averageMinutes(r) >= MIN_SEASON_MPG);
      ds.signalIds = new Set(picks.map(r => r.id));
      return { ranked: picks, diagnostics, ds };
    }
    return { ranked: visibleRanked, diagnostics, ds };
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
      if (ds.signalIds && !ds.signalIds.has(r.id)) continue;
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
    const addedToSlip = slipCtrl.toggle(
      {
        ...row,
        oddsStale: Boolean(state.slate?.stale || row.oddsStale || row.stale),
      },
      { autoOpen: true }
    );
    const exists = state.universalList.some(x => x.id === row.id);
    if (!addedToSlip && exists) {
      state.universalList = state.universalList.filter(x => x.id !== row.id);
      state.tickedIds.delete(row.id);
      broadcastUniversalList();
      render();
      apiJson('court-kings/list', 'DELETE', { id: row.id }).catch(() => {});
      return;
    }
    if (!addedToSlip) {
      render();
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
      ...(row.isQueenAltLine ? { isQueenAltLine:true, selectionKind:'alt', altTier:row.altTier, quoteId:row.quoteId, quotedAt:row.quotedAt, source:row.source } : {}),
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
    state.actionFeedback = `Added ${item.player} (${item.side === 'under' ? 'Under' : 'Over'} ${item.line} ${item.marketLabel}) to Court Kings Slip.`;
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
  if (typeof window !== 'undefined') {
    window.__ckExportCsv = () => exportCsv(activeRankedRows().ranked);
  }

  // Only show a compact data-quality alert when NBA season data is genuinely STALE or UNAVAILABLE
  function renderDataQualityAlert(isBeginner) {
    const st = state.statsData?.status || 'unavailable';
    if (st === 'fresh' || st === 'loading') return '';
    if (!hasAnyPlayerStatsFilter(state.ps)) return '';
    const updatedStr = state.statsData?.updated
      ? formatMelbourneUpdated(state.statsData.updated)
      : '';
    if (st === 'stale') {
      return `
        <div class="cks-nba-alert" role="status">
          <span>${isBeginner ? `These season statistics haven’t updated recently${updatedStr ? ` (last verified ${esc(updatedStr)})` : ''}.` : `Official NBA.com ${esc(formatSeasonDisplay(state.statsData?.season || regularSeason()))} snapshot is stale${updatedStr ? ` (updated ${esc(updatedStr)})` : ''}.`}</span>
          <span class="cks-status-pill cks-status-stale">${isBeginner ? 'Stale data' : 'Stale'}</span>
        </div>
      `;
    }
    return `
      <div class="cks-nba-alert" role="status">
        <span>${isBeginner ? 'We don’t have enough verified NBA season totals right now.' : 'Official NBA.com season statistics are currently unavailable.'}</span>
        <span class="cks-status-pill cks-status-unavailable">Unavailable</span>
      </div>
    `;
  }

  function renderWelcomeBanner() {
    if (welcomeOpen || state.onboardingDone || (typeof window !== 'undefined' && window.innerWidth <= 760)) {
      welcomeEl.innerHTML = '';
      return;
    }
    welcomeEl.innerHTML = `
      <section class="cks-welcome-banner" aria-labelledby="cks-welcome-title" data-testid="ck-welcome-banner">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div>
            <p class="ckx-eyebrow">WELCOME TO COURT KINGZ</p>
            <h2 id="cks-welcome-title" style="margin:0;font-size:1.08rem;">How would you like to use Court Kingz?</h2>
            <p class="cks-sub" style="margin-top:4px;">Explore players, understand their statistics, and follow your favourite teams. You can change this anytime.</p>
          </div>
          <button type="button" class="cks-btn cks-btn-sm" data-act="onboarding-skip">Skip</button>
        </div>
        <div class="cks-welcome-grid">
          <button type="button" class="cks-welcome-opt ${state.mode === 'beginner' ? 'is-selected' : ''}" data-act="onboarding-pick" data-mode="beginner">
            <strong>Beginner Mode</strong>
            <span>Simple everyday English, guided player cards, and clear explanations. No basketball knowledge required.</span>
          </button>
          <button type="button" class="cks-welcome-opt ${state.mode === 'pro' ? 'is-selected' : ''}" data-act="onboarding-pick" data-mode="pro">
            <strong>Pro Mode</strong>
            <span>Detailed statistical tables, DvP &amp; shot-zone rankings, and advanced research tools.</span>
          </button>
        </div>
      </section>
    `;
  }

  function renderQuickStartBar(isBeginner) {
    const shortcuts = [
      {
        id: 'today',
        label: 'All upcoming games',
        active: state.view === 'rankings' && !hasAnyPlayerStatsFilter(state.ps) && !state.queenSignal && !state.reboundSignal && !state.blockSignal && !state.stealSignal && !state.kingSignal && !state.aligned && !state.form && !state.cushion && !state.match && state.market === 'all',
        tip: 'Every prop for the upcoming games.',
      },
      {
        id: 'leaders',
        label: 'Top 50 scorers',
        active: state.ps.leaderboard === 'PTS',
        tip: 'The 50 highest scorers this season.',
      },
      {
        id: 'cushion',
        label: 'Cushion',
        active: state.cushion,
        tip: 'Last 5 games average beats the line by 15% or more, so he clears it easily, not just scrapes over.',
      },
      {
        id: 'minutes_up',
        label: 'More minutes',
        tip: 'Playing 3+ more minutes a game lately.',
        active: state.ps.roleMode === 'rising',
      },
      {
        id: 'threes',
        label: 'Big 3pt shooters',
        tip: 'Takes 6+ three-pointers a game.',
        active: state.ps.threePaMode === '6.0+',
      },
      {
        id: 'form',
        label: 'Hot form',
        tip: 'Hit this line in 6+ of his last 10 games.',
        active: state.form,
      },
      {
        id: 'defense',
        label: 'Easy matchup',
        tip: 'Weak defence against this stat, plus a fast pace.',
        active: state.aligned,
      },
      {
        id: 'saved',
        label: `Saved (${state.universalList.length + state.watchlist.size})`,
        tip: 'Your saved and watched players.',
        active: state.view === 'mylist' || state.view === 'watchlist',
      },
    ];
    return `
      <div class="cks-quickstart" role="region" aria-label="Quick start research shortcuts">
        ${shortcuts
          .filter(s => s.id !== 'leaders')
          .map(
            s => `
            <button type="button" class="cks-qs-chip ${s.active ? 'is-active' : ''}" data-act="quick-start" data-qs="${s.id}" aria-pressed="${s.active}"${s.tip ? ` title="${esc(s.tip)}"` : ''}>
              ${esc(s.label)}
            </button>
          `
          )
          .join('')}
      </div>
    `;
  }

  function renderInlineTop50Panel(ds, isBeginner) {
    if (!state.ps.leaderboard || !state.ps.inspectTop50) return '';
    const code = state.ps.leaderboard;
    const title = seasonRankLabel(code);
    if (!ds.psContext.statsAvailable) {
      return `
        <section class="cks-inline-top50" aria-label="${esc(title)} complete leaderboard">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong>${esc(title)}</strong>
            <button type="button" class="cks-btn cks-btn-sm" data-act="toggle-inspect-top50">Hide list</button>
          </div>
          <p class="cks-sub" style="margin:6px 0 0;">We don’t have enough verified NBA season totals right now.</p>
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
            <strong>${esc(title)}</strong>
          </div>
          <button type="button" class="cks-btn cks-btn-sm" data-act="toggle-inspect-top50">Hide list</button>
        </div>
        <div class="cks-inline-top50-scroll">
          <table class="cks-table" style="font-size:0.78rem;">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Team</th>
                <th>${isBeginner ? 'Games played' : 'GP'}</th>
                <th>${isBeginner ? 'Season total' : 'Total'}</th>
                <th>${isBeginner ? 'Average' : 'Avg/G'}</th>
                <th>${isBeginner ? 'Current target' : 'Active Slate Prop'}</th>
              </tr>
            </thead>
            <tbody>
              ${visibleLeaders
                .map(p => {
                  const liveProp = matchingPropByPlayerId.get(p.id) || null;
                  const espnId = liveProp?.espnPlayerId || espnMap[normalizePlayerName(p.name)] || '';
                  return `
                  <tr>
                    <td><b>${rankArt(p.rank)}</b></td>
                    <td>
                      <div class="cks-player-cell">
                        ${renderPlayerAvatar({ player: p.name, team: p.team, espnPlayerId: espnId, nbaStats: { nbaPlayerId: p.id } }, 'cks-avatar-sm', 'props-top50')}
                        <span>${esc(p.name)}</span>
                      </div>
                    </td>
                    <td>${esc(p.team)}</td>
                    <td>${p.GP}</td>
                    <td><b>${p.total}</b></td>
                    <td>${p.average.toFixed(1)}</td>
                    <td>${liveProp ? `<span class="${liveProp.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${liveProp.side === 'under' ? 'Under' : 'Over'} ${liveProp.line}</span> · ${isBeginner ? 'Matchup' : 'Score'} ${liveProp.score.toFixed(1)}` : '<span class="cks-neu">No active target posted</span>'}</td>
                  </tr>
                `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // Presentation only: keep full qualification wording accessible; never alter the passed checks.
  // Presentation only: keep full qualification wording accessible; never alter the passed checks.
  function renderCompactCardChecks(checks) {
    return checks.map(c => {
      const short = c === 'Green Matchup' ? 'Matchup' : c === 'Green Shot Zones' ? 'Zones' : c === 'Green Pace' ? 'Pace' : c.replace(/^(L5 \d+%) \(\d+\/\d+\)$/, '$1');
      return `<span class="cks-check-pill" data-check-kind="${c === 'Score over 60' ? 'threshold' : 'reason'}" title="${esc(c)}" aria-label="${esc(c)}">${esc(short)}</span>`;
    }).join('');
  }

  // Two or three plain points about the player, on the Beginner card and in Player Details.
  function renderThingsToKnow(r, onCard = false) {
    const points = buildBeginnerConsiderations(r).slice(0, 3);
    return points.length || onCard ? `
      <div class="cks-know${onCard ? ' cks-card-know' : ''}" data-testid="ck-things-to-know">
        <div class="cks-bcard-consider-title">Things to know</div>
        <ul class="cks-bcard-consider">${points.map(c => `<li><span class="cks-dot is-${c.tone}" aria-hidden="true"></span><span>${esc(c.text)}</span></li>`).join('')}</ul>
      </div>` : '';
  }

  // Season average, last 7 average and playing time: on the phone card, and in Player Details on desktop.
  function renderBeginnerStatTiles(r) {
    const ns = r.nbaStats;
    const hasSeasonAvg = Boolean(ns && typeof ns.seasonMarketAvg === 'number');
    const seasonAvgText = hasSeasonAvg ? ns.seasonMarketAvg.toFixed(1) : 'Unavailable';

    const logs7 = Array.isArray(r.logs)
      ? r.logs.slice(0, 7).filter(g => typeof g?.stat === 'number' && Number.isFinite(g.stat))
      : [];
    const hasLast7Avg = logs7.length > 0 || (typeof r.recentStatAvg === 'number' && r.sampleSize > 0);
    const last7AvgText =
      logs7.length > 0
        ? (logs7.reduce((sum, g) => sum + g.stat, 0) / logs7.length).toFixed(1)
        : typeof r.recentStatAvg === 'number' && r.sampleSize > 0
          ? r.recentStatAvg.toFixed(1)
          : 'Unavailable';

    const hasMpg = Boolean(ns && typeof ns.seasonMpg === 'number');
    const mpgValText = hasMpg ? String(ns.seasonMpgDisplay) : 'Unavailable';
    return `
      <div class="cks-bcard-stats" data-testid="ck-bcard-three-stats">
        <div class="cks-bcard-stat-box" data-testid="ck-bcard-stat-season">
          <strong class="cks-bcard-stat-val ${hasSeasonAvg ? '' : 'is-unavail'}">${esc(seasonAvgText)}</strong>
          <span class="cks-bcard-stat-lbl">
            <span class="cks-lbl-wide">Season Average</span>
            <span class="cks-lbl-narrow">Season avg</span>
          </span>
          ${ns?.gp ? `<small class="cks-bcard-stat-sub" data-testid="ck-bcard-gp">${ns.gp} games</small>` : ''}
        </div>
        <div class="cks-bcard-stat-box" data-testid="ck-bcard-stat-last7">
          <strong class="cks-bcard-stat-val ${hasLast7Avg ? '' : 'is-unavail'}">${esc(last7AvgText)}</strong>
          <span class="cks-bcard-stat-lbl">
            <span class="cks-lbl-wide">Last 7 Average</span>
            <span class="cks-lbl-narrow">Last 7 avg</span>
          </span>
        </div>
        <div class="cks-bcard-stat-box" data-testid="ck-bcard-stat-mpg">
          <strong class="cks-bcard-stat-val ${hasMpg ? '' : 'is-unavail'}">${esc(mpgValText)}${hasMpg ? '<span class="cks-val-unit"> min</span>' : ''}</strong>
          <span class="cks-bcard-stat-lbl">
            <span class="cks-lbl-wide">Playing Time</span>
            <span class="cks-lbl-narrow">Min/game</span>
          </span>
        </div>
      </div>
    `;
  }

  function renderCardScore(score) {
    const { value, label, tone } = breakdownScorePresentation(score);
    return `<div class="cks-card-score is-${tone}">
      <span class="cks-sr-only">Score</span>
      <div class="cks-card-score-track"${value == null ? ' aria-hidden="true"' : ` role="meter" aria-label="Court Kings Score" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"`}>
        <span style="width:${value ?? 0}%"></span>
      </div>
      <strong>${label}</strong>
    </div>`;
  }

  function renderCardZonesButton(r) {
    return hasShotZoneData(r) ? `<button type="button" class="cks-btn cks-btn-touch cks-zones-action" data-act="open-mobile-breakdown" data-id="${esc(r.id)}">Zones</button>` : '';
  }

  // Beginner cards share one layout at every width.
  function renderBeginnerCard(r, selected, locallyQualifiedKing) {
    const b = r.breakdown;
    const ns = r.nbaStats;
    const inList = slipCtrl.has(r);
    const starred = state.watchlist.has(r.id);
    const price = formatCardDecimalOdds(r);
    const l5 = exactLineHitRate(sourceLogsOf(r), r.line, r.side, 5);
    // Colour only. Last 5: 70% and over green, 50% to under 70% orange, under 50% red.
    const heat = v => (!Number.isFinite(v) ? 'unknown' : v >= 70 ? 'green' : v >= 50 ? 'orange' : 'red');
    const scoreTone = breakdownScorePresentation(r.score).tone;
    const zones = r.isScoringMarket;
    const zoneOk = b.zonesAvailable && !b.zonesSkipped;
    const rankOk = state.includePace && b.paceAvailable && Number.isInteger(r.rankDelta);
    const tile = (label, value, tone, title) =>
      `<div class="is-${tone}" title="${esc(title)}"><strong>${value}</strong><span>${label}</span></div>`;
    return `
      <article class="cks-bcard cks-b3 ${r.isKingSignal ? 'is-king-signal' : ''}" data-testid="ck-beginner-card" data-act="view-details" data-id="${esc(r.id)}" style="--card-team:${esc(NBA_TEAM_COLORS[String(r.team || '').toUpperCase()] || '#7c3aed')};">
        <div class="cks-b3-top" data-testid="ck-card-teamhead">
          <span class="cks-b3-score is-${scoreTone}"><span class="cks-sr-only">Rank </span>${rankArt(r.displayRank, { green: 'good', red: 'bad' }[scoreTone] || 'mid')} </span>
          ${memberActions() ? `<button type="button" class="cks-star ${starred ? 'is-on' : ''}" data-act="star" data-id="${esc(r.id)}" aria-label="Bookmark ${esc(r.player)}">${starred ? '★' : '☆'}</button>` : ''}
        </div>
        <div class="cks-bcard-head">
          <div class="cks-player-cell">
            ${withQualifiedKingPortrait(renderPlayerAvatar(r, 'cks-avatar-lg', 'beginner-card'), locallyQualifiedKing && r.isKingSignal === true ? CK_QUALIFIED_KING_MURAL : '')}
            <div>
              <div class="cks-player-name">
                <span><button type="button" class="cks-b3-name cks-prop-player-label" data-act="view-details" data-id="${esc(r.id)}" aria-label="View details for ${esc(r.player)}">${esc(r.player)}</button></span>
                ${r.questionable ? '<span class="cks-q-badge" title="Questionable on the injury report">Questionable</span>' : ''}
              </div>
              <div class="cks-b3-team">${esc(teamCityName(r.team))}</div>
              <div class="cks-bcard-meta">${r.opp ? `vs ${esc(teamCityName(r.opp))} · ` : ''}${esc(fmtFullGameTime(r.tipISO))}</div>
            </div>
          </div>
        </div>
        <div class="cks-b3-line">
          <span><span class="${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${r.side === 'under' ? 'Under' : 'Over'} ${r.line}</span> ${esc(beginnerMarketLabel(r.market, r.marketLabel))}</span>
          ${price ? `<b>${esc(price)}</b>` : ''}
        </div>
        ${rowAltLine(r)}
        <div class="cks-b3-tiles">
          ${tile('Matchup', dvpMark(r.dvpRank), propIndicatorTone(b.defenseAvailable, b.defensePts), 'How this opponent defends similar players')}
          ${zones
            ? tile('Shot zones', zoneOk ? fmtSigned(b.zonePts) : '—', propIndicatorTone(zoneOk, b.zonePts, 0.05), 'Where the player shoots against this opponent')
            : tile('Rank', rankOk ? fmtRankDelta(r.rankDelta) : '—', propIndicatorTone(rankOk, r.rankDelta), 'Places gained or lost once game speed is counted')}
          ${tile('Last 5', l5.pct === null ? '—' : l5.pct + '%', heat(l5.pct === null ? NaN : l5.pct), l5.pct === null ? 'Not enough decided games' : `${l5.hits} of ${l5.decided} decided games`)}
        </div>
        ${state.ps.threePaMode && ns?.fg3aPerGame != null ? `<div class="cks-sub">3-point shots: <b>${ns.fg3aPerGame.toFixed(1)}</b> tried · <b>${ns.fg3mPerGame?.toFixed(1) ?? '—'}</b> made</div>` : ''}
        ${renderCardScore(r.score)}
        ${renderThingsToKnow(r, true)}
        <div class="cks-card-actions">
          ${renderCardZonesButton(r)}
          ${memberActions() ? `<button type="button" class="cks-btn cks-btn-touch cks-compact-slip ${inList ? 'cks-btn-green' : 'cks-btn-gold'}" data-act="toggle-list" data-id="${esc(r.id)}" data-testid="ck-beginner-add-slip">
            ${inList ? '✓ In Slip' : '<span class="cks-plus">+</span> Add to Slip'}
          </button>` : ''}
        </div>
      </article>
    `;
  }

  function renderBreakdownPanel(selected, isBeginner, inline = false) {
    if (!selected) {
      return `
        <div class="cks-card-box">
          <p class="cks-neu" style="margin:0;font-size:0.84rem;">
            ${isBeginner ? 'Tap any player card to explore their target line, last 10 games, playing time, opponent defence, and shot locations.' : 'Select any prop row to inspect its target line, last 10 appearances, 0–100 score math, half-court shot zones, pace impact, and official NBA season context.'}
          </p>
        </div>
      `;
    }
    const b = selected.breakdown;
    const heat = breakdownScorePresentation(selected.score);
    const defenseTone = propIndicatorTone(b.defenseAvailable, b.defensePts);
    const paceTone = propIndicatorTone(state.includePace && b.paceAvailable, b.pacePts, 0.05);
    const thirdAvailable = selected.isScoringMarket ? b.zonesAvailable && !b.zonesSkipped : state.includePace && b.paceAvailable;
    const thirdValue = selected.isScoringMarket ? b.zonePts : b.pacePts;
    const thirdTone = propIndicatorTone(thirdAvailable, thirdValue, 0.05);
    const ns = selected.nbaStats;
    const showZones = hasShotZoneData(selected);
    const low = genuineQueenAlt(selected) ? selected.queenAltLine : null;
    const medium = low && canSeePremium() && !state.slate?.stale ? mediumFor(selected) : null;
    const savedChartMode = state.chartLineModeByProp[selected.id];
    const mediumChanged = savedChartMode === 'medium' && (!medium ||
      state.mediumOfferByProp[selected.id] !== mediumId(selected.id, medium));
    const tier = medium && !mediumChanged && savedChartMode === 'medium' ? 'medium' :
      low && savedChartMode === 'alt' ? 'alt' : 'main';
    const altObj = tier === 'medium' ? medium : low;
    const activeLineMode = tier === 'main' ? 'main' : 'alt';
    const mainLine = Number.isFinite(selected.line) ? selected.line : null;
    const activeLine = activeLineMode === 'alt' && altObj ? altObj.line : mainLine;
    const altOddsText = altObj
      ? altObj.americanOdds
        ? `${altObj.americanOdds}${Number.isFinite(altObj.decimalOdds) ? ' (' + altObj.decimalOdds.toFixed(2) + ')' : ''}`
        : Number.isFinite(altObj.decimalOdds)
          ? altObj.decimalOdds.toFixed(2)
          : 'Listed'
      : '';
    const oddsText = selected.americanOdds
      ? `${selected.americanOdds}${Number.isFinite(selected.decimalOdds) ? ' (' + selected.decimalOdds.toFixed(2) + ')' : ''}`
      : selected.decimalOdds
        ? selected.decimalOdds.toFixed(2)
        : 'No listed price';
    // The Last Ten chart shows decimal prices.
    const chartOdds = (dec, other) => Number(dec) > 1 ? `$${Number(dec).toFixed(2)}` : other;
    const mainShortPrice = chartOdds(selected.decimalOdds, selected.americanOdds || '');
    const altShortPrice = low ? chartOdds(low.decimalOdds, low.americanOdds || '') : '';
    const activeOddsText = activeLineMode === 'alt' && altObj ? altOddsText : oddsText;
    const activeBookmaker = activeLineMode === 'alt' && altObj ? (altObj.bookmaker || selected.bookmaker) : selected.bookmaker;
    const activeSlipTarget = tier === 'main' ? selected : asAltSelection(selected,tier);
    const inList = slipCtrl.has(activeSlipTarget);
    const mainInList = slipCtrl.has(selected);
    const altInList = Boolean(altObj) && slipCtrl.has(asAltSelection(selected,tier));
    const tierName = tier === 'medium' ? 'Medium' : medium ? 'Low' : 'Alt';
    const lineChoices = medium ? `<div class="cks-tier-options" role="group" aria-label="Choose a line" data-testid="ck-line-tiers">${[
        ['alt','Low',low],['medium','Medium',medium],['main','Regular',selected]
      ].map(([mode,label,q]) => `<button type="button" class="cks-tier-choice" data-act="pick-chart-line" data-mode="${mode}" data-id="${esc(selected.id)}"
        aria-pressed="${tier===mode && !mediumChanged}" aria-label="${label} Over ${esc(q.line)}, ${esc(chartOdds(q.decimalOdds,q.americanOdds))} at ${esc(q.bookmaker || selected.bookmaker)}">
        <small>${label}</small><strong>${esc(q.line)}</strong><span>${esc(chartOdds(q.decimalOdds,q.americanOdds))}</span><span>${esc(q.bookmaker || selected.bookmaker)}</span>
      </button>`).join('')}</div>` : '';
    const isStarred = state.watchlist.has(selected.id);
    const statPlain = beginnerMarketLabel(selected.market, selected.marketLabel);
    const targetExplain = explainTargetLine({ side: selected.side, line: activeLine, marketId: selected.market });
    const paceHelps = b.paceAvailable && b.pacePts > 0.05;
    const paceHurts = b.paceAvailable && b.pacePts < -0.05;
    const beginnerPace = state.mode === 'beginner';
    const paceMeter = beginnerPace ? paceMeterView(b) : null;
    const paceTitle = beginnerPace
      ? 'Game pace'
      : !b.paceAvailable
        ? 'Pace awaiting team window'
        : paceHelps
          ? `Pace helps this ${selected.side}`
          : paceHurts
            ? `Pace hurts this ${selected.side}`
            : 'Neutral game pace';

    // The score normalizer strips explicit void markers; preserve only those
    // markers for the chart from the same visible slate prop, not for scoring.
    const sourceLogRows = (state.slate.props || []).filter(row => row.id === selected.id);
    const sourceChartLogs = sourceLogRows.length === 1 ? sourceLogRows[0].logs : null;
    const logs = Array.isArray(selected.logs) ? selected.logs.slice(0, 10).map((g, idx) => {
      const raw = Array.isArray(sourceChartLogs) ? sourceChartLogs[idx] : null;
      return raw && raw.date === g.date && raw.stat === g.stat &&
        (raw.void === true || raw.didNotPlay === true || String(raw.outcome || '').toLowerCase() === 'void')
        ? { ...g, void: true } : g;
    }).reverse() : [];
    const evalLogOutcome = g => {
      if (g?.void === true || g?.didNotPlay === true || String(g?.outcome || '').toLowerCase() === 'void') {
        return 'void';
      }
      if (typeof g?.stat === 'number' && Number.isFinite(g.stat) && Number.isFinite(activeLine)) {
        if (g.stat === activeLine) return 'push';
        return (selected.side === 'under' ? g.stat < activeLine : g.stat > activeLine) ? 'hit' : 'miss';
      }
      if (activeLineMode === 'alt') return '';
      const raw = String(g?.outcome || '').toLowerCase();
      return raw === 'hit' || raw === 'miss' || raw === 'push' || raw === 'void' ? raw : '';
    };
    const evaluatedLogs = logs.map(g => ({ ...g, activeOutcome: evalLogOutcome(g) }));
    const pickedIdx = evaluatedLogs.length ? Math.min(state.pickedLogIndex, evaluatedLogs.length - 1) : -1;
    const pickedLog = pickedIdx >= 0 ? evaluatedLogs[pickedIdx] : null;
    const maxLogVal = Math.max(
      mainLine ? mainLine * 1.15 : 0,
      altObj ? altObj.line * 1.15 : 0,
      ...evaluatedLogs.map(g => (typeof g.stat === 'number' && Number.isFinite(g.stat) ? g.stat : 0)),
      1
    );
    const mainLineBottomPct = mainLine == null ? null : Math.max(0, Math.min(100, (mainLine / maxLogVal) * 100));
    const altLineBottomPct = low == null ? null : Math.max(0, Math.min(100, (low.line / maxLogVal) * 100));
    const mediumBottom = medium ? (medium.line/maxLogVal)*100 : null;
    const logHits = evaluatedLogs.filter(g => g.activeOutcome === 'hit').length;
    const logMisses = evaluatedLogs.filter(g => g.activeOutcome === 'miss').length;
    const logDecisions = logHits + logMisses;

    let topZoneNote = '';
    if (selected.isScoringMarket && selected.zones) {
      let bestZone = null;
      let totalAtt = 0;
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
        topZoneNote = `<p class="cks-sub cks-graffiti-topnote">${share}% of ${esc(selected.player)}’s tracked shots come from ${esc(bestZone.label.toLowerCase())}${bestZone.rank ? ` (${esc(selected.opp || 'opponent')} defence ranks ${rankArt(bestZone.rank, oppRankTone(bestZone.rank, selected.side))} of 30)` : ''}.</p>`;
      }
    }

    const understanding = buildUnderstandingThisPlayer(selected);
    // Desktop Beginner cards are compact, so their three stats live here instead (and are not repeated in the summary below).
    const tilesInDetails = isBeginner && window.innerWidth > 760;

    // 1. Propline Box — MOVED TO FIRST BOX (TOP) IMMEDIATELY AFTER PLAYER HEADER (Tiffany Requirement #63)
    const propLineFirstBoxHtml = `
      <div class="cks-card-box cks-breakdown-line-plaque" data-testid="ck-breakdown-line-first">
        <div class="cks-breakdown-quote">
          <strong><span class="${selected.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${selected.side === 'under' ? 'Under' : 'Over'} ${esc(activeLine ?? '—')}</span> ${esc(isBeginner ? statPlain : selected.marketLabel)}${activeLineMode === 'alt' && altObj ? ` <small class="cks-queen-alt-pill">${medium ? tierName : '~30% Alt'}</small>` : ''}</strong>
          <strong style="white-space:nowrap;">${esc(activeOddsText)}</strong>
        </div>
        <div class="cks-sub">${activeBookmaker ? `Listed at ${esc(activeBookmaker)}` : esc(selected.source || 'Court Kingz Research')}${activeLineMode === 'alt' && altObj ? ` · Opening Over ${esc(mainLine)} (${esc(altObj.reductionPct)}% reduction)` : ''}${selected.coinEligible && activeLineMode === 'main' ? ' · <span class="cks-coin-tag">Coins Ready</span>' : ''}</div>
        <div class="cks-bcard-target-plain" data-testid="ck-detail-target-rule" style="margin-top:6px;">${esc(targetExplain.short || targetExplain.body)}</div>
        ${tilesInDetails ? renderBeginnerStatTiles(selected) : ''}
        ${isBeginner ? renderThingsToKnow(selected) : ''}
        ${renderInfoDropdown(
          'drawer-understand',
          'Understanding this player',
          `<p>${esc(understanding.join(' '))}</p>`,
          state.openDrops
        )}
      </div>
    `;

    // The short stat name for the line picked on the chart: Points, Assists, Rebounds…
    const pickedStat = CK_MARKETS.find(m => m.id === selected.market)?.label || selected.marketLabel;
    // 2. Last 10 Appearances Box (Strictly 2 Straight Selectable Horizontal Lines Inside Chart: Regular BLUE & ~30% Alt GREEN)
    const last10BoxHtml = `
      <div class="cks-card-box cks-breakdown-last10" data-testid="ck-breakdown-last10-first">
        <div class="cks-card-head">
          <span>Last Ten</span>
          <span data-testid="ck-l10-active-hitrate">${
            logDecisions
              ? `${logHits}/${logDecisions} hit (${Math.round((100 * logHits) / logDecisions)}%)`
              : evaluatedLogs.length
                ? '0/0 decided'
                : activeLineMode === 'alt'
                  ? 'Awaiting game logs'
                  : isBeginner
                    ? esc(describeRecentTargetHistory(selected))
                    : selected.hitPct != null
                      ? `${selected.hitPct}% hit`
                      : 'Awaiting game logs'
          }</span>
        </div>
        ${lineChoices}
        ${mediumChanged ? '<p role="status" class="cks-sub">Medium changed. Pick an available line again.</p>' : ''}
        <p class="cks-sub cks-breakdown-alt-note">${medium ? 'Choose a line, then press Add.' : altObj ? 'Tap a line on the chart, then press Add.' : 'No alternate line for this prop.'}</p>
        ${evaluatedLogs.length ? `
          <div class="cks-l10-chart" style="--ck-log-count:${evaluatedLogs.length}" data-active-line-mode="${tier}">
            ${mainLineBottomPct == null ? '' : `<button type="button" class="cks-l10-line is-main ${activeLineMode === 'main' ? 'is-selected' : ''}" style="bottom:${mainLineBottomPct}%" data-act="pick-chart-line" data-id="${esc(selected.id)}" data-mode="main" aria-pressed="${activeLineMode === 'main'}" title="Regular line ${selected.side === 'under' ? 'Under' : 'Over'} ${esc(mainLine)} (${esc(chartOdds(selected.decimalOdds, oddsText))})" aria-label="Select regular blue line ${selected.side === 'under' ? 'Under' : 'Over'} ${esc(mainLine)} (${esc(chartOdds(selected.decimalOdds, oddsText))})"><span class="cks-l10-line-tag">Reg ${esc(mainLine)}${mainShortPrice ? ' · ' + esc(mainShortPrice) : ''}</span></button>`}
            ${altLineBottomPct == null ? '' : `<button type="button" class="cks-l10-line is-alt ${tier === 'alt' ? 'is-selected' : ''}" style="bottom:${altLineBottomPct}%" data-act="pick-chart-line" data-id="${esc(selected.id)}" data-mode="alt" aria-pressed="${tier === 'alt'}" title="Alternate ~${esc(low.reductionPct)}% reduced line Over ${esc(low.line)} (${esc(altShortPrice)})" aria-label="Select alternate green line Over ${esc(low.line)} (${esc(altShortPrice)})"><span class="cks-l10-line-tag">${medium ? 'Low' : 'Alt'} ${esc(low.line)}${altShortPrice ? ' · ' + esc(altShortPrice) : ''}</span></button>`}
            ${medium ? `<button type="button" class="cks-l10-line is-medium ${tier==='medium' ? 'is-selected' : ''}" style="bottom:${mediumBottom}%" data-act="pick-chart-line" data-id="${esc(selected.id)}" data-mode="medium" aria-pressed="${tier==='medium'}" aria-label="Select Medium Over ${esc(medium.line)} at ${esc(medium.bookmaker)}, ${esc(medium.decimalOdds.toFixed(2))}"><span class="cks-l10-line-tag">Med ${esc(medium.line)}</span></button>` : ''}
            ${evaluatedLogs
              .map((g, idx) => {
                const hasStat = typeof g.stat === 'number' && Number.isFinite(g.stat);
                const barPct = hasStat ? Math.min(100, Math.max(0, (g.stat * 100) / maxLogVal)) : 0;
                const cls = g.activeOutcome === 'hit' ? 'is-hit' : g.activeOutcome === 'miss' ? 'is-miss' : g.activeOutcome === 'push' ? 'is-push' : '';
                return `<button type="button" class="cks-l10-bar ${cls} ${idx === pickedIdx ? 'is-picked' : ''}" data-act="pick-log" data-idx="${idx}" aria-pressed="${idx === pickedIdx}" aria-label="${esc(g.date)} ${esc(hasStat ? g.stat : 'unavailable')} ${esc(selected.marketLabel)}${g.activeOutcome ? ' · ' + esc(g.activeOutcome) : ''}"><span style="height:${barPct}%"></span></button>`;
              })
              .join('')}
          </div>
          <div class="cks-breakdown-log-labels" style="--ck-log-count:${evaluatedLogs.length}" aria-hidden="true">
            ${evaluatedLogs.map(g => `<span>${esc(/^\d{4}-\d{2}-\d{2}$/.test(g.date || '') ? g.date.slice(5).replace('-', '/') : (g.date || '—'))}${g.opp ? '<small>' + esc(g.opp) + '</small>' : ''}</span>`).join('')}
          </div>
          ${pickedLog ? `<div class="cks-sub">${esc(pickedLog.date || 'Game')}${pickedLog.opp ? ` vs ${esc(pickedLog.opp)}` : ''}${pickedLog.minutes != null ? ` · ${pickedLog.minutes} min` : ''} · <b>${typeof pickedLog.stat === 'number' && Number.isFinite(pickedLog.stat) ? pickedLog.stat : '—'} ${esc(isBeginner ? statPlain.toLowerCase() : selected.marketLabel)}</b> (${pickedLog.activeOutcome === 'hit' ? 'HIT' : pickedLog.activeOutcome === 'miss' ? 'MISS' : pickedLog.activeOutcome === 'push' ? 'PUSH' : pickedLog.activeOutcome === 'void' ? 'VOID' : 'UNAVAILABLE'} vs ${esc(activeLine)})</div>` : ''}
        ` : `<div class="cks-sub">Recent game bars appear automatically when verified appearances load.</div>`}
        <div class="cks-breakdown-chart-slip-row">
          <p class="cks-slip-pick" data-testid="ck-chart-picked-line" aria-live="polite">${activeLineMode === 'alt' && altObj ? tierName : selected.side === 'under' ? 'Under' : 'Over'} ${esc(activeLine ?? '—')} ${esc(pickedStat)}</p>
          ${memberActions() ? `<button type="button" class="cks-btn cks-slip-3d ${inList ? 'cks-btn-green' : ''}" data-act="toggle-list" data-id="${esc(selected.id)}" data-line-mode="${tier}" ${mediumChanged ? 'disabled' : ''} data-testid="ck-chart-add-slip" aria-label="${inList ? 'Remove from slip:' : 'Add to slip:'} ${activeLineMode === 'alt' && altObj ? 'alternate ' : ''}${selected.side === 'under' ? 'Under' : 'Over'} ${esc(activeLine ?? '—')} ${esc(pickedStat)}, ${esc(activeOddsText)}${activeBookmaker ? ' at ' + esc(activeBookmaker) : ''}">${inList ? '✓ Added' : 'Add'}</button>` : ''}
        </div>
      </div>
    `;

    if (inline) return propLineFirstBoxHtml + last10BoxHtml;

    const heroTeamColor = NBA_TEAM_COLORS[String(selected.team || '').toUpperCase()] || '#7c3aed';
    return `
      <div class="cks-drawer-topbar">
        <strong style="font-size:0.95rem;">${isBeginner ? 'Player details' : 'Players cards'}</strong>
        <div style="display:flex;gap:6px;align-items:center;">
          ${memberActions() ? `<button type="button" aria-pressed="${isStarred}" class="cks-star ${isStarred ? 'is-on' : ''}" data-act="star" data-id="${esc(selected.id)}" aria-label="Save to Watchlist">${isStarred ? '★' : '☆'}</button>` : ''}
          <button type="button" class="cks-btn cks-btn-sm cks-drawer-close-desktop" data-act="close-drawer" aria-label="Close prop breakdown"><span aria-hidden="true">×</span></button>
        </div>
      </div>

      <div class="cks-drawer-hero" style="--hero-team:${esc(heroTeamColor)};--bd-score:${heat.fill}%;" data-score-tone="${heat.tone}" data-testid="ck-breakdown-player-header">
        <div class="cks-drawer-hero-top">
          ${selected.isKingSignal ? CK_KING_SIGNAL_BADGE : ''}
          ${state.queenSignal ? `<span class="cks-breakdown-queen">${QUEEN_CROWN} Queen Alt Lines</span>` : ''}
        </div>
        <div class="cks-drawer-hero-main">
          <div class="cks-player-cell">
            ${renderPlayerAvatar(selected, 'cks-avatar-lg', 'props-drawer')}
            <div>
              <div class="cks-player-name"><span>${esc(selected.player)}</span>${selected.questionable ? ' <span class="cks-q-badge" title="Questionable on the injury report">Questionable</span>' : ''}</div>
              <div class="cks-prop-line">${esc([teamCityName(selected.team), selected.verifiedPosition || selected.position, selected.opp ? `vs ${teamCityName(selected.opp)}` : selected.game].filter(Boolean).join(' · '))}</div>
            </div>
          </div>
        </div>
        <div class="cks-breakdown-heat"${heat.value == null ? ' aria-label="Score unavailable"' : ` role="meter" aria-label="Court Kings Score" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${heat.value}"`}>
          <span class="cks-breakdown-heat-fill" aria-hidden="true"></span>
          <span class="cks-breakdown-heat-badge" aria-hidden="true">${heat.label}</span>
        </div>
        <div class="cks-breakdown-slip-row">
          ${memberActions() ? `<button type="button" class="cks-btn cks-btn-sm ${mainInList ? 'cks-btn-green' : 'cks-btn-gold'}" data-act="toggle-list" data-id="${esc(selected.id)}" data-line-mode="main">
            ${mainInList ? '<span class="cks-gfx-word">✓ In Slip</span>' : isBeginner ? '<span class="cks-gfx-word">Save Player</span>' : '<span class="cks-gfx-word">+ Add to Slip</span>'}
          </button>` : ''}
          ${memberActions() && altObj && selected.side === 'over' ? `<button type="button" class="cks-btn cks-btn-sm ${altInList ? 'cks-btn-green' : 'cks-btn-gold'}" data-act="toggle-list" data-id="${esc(selected.id)}" data-line-mode="${tier==='medium' ? 'medium' : 'alt'}" aria-label="${altInList ? 'Remove from slip:' : 'Add to slip:'} alternate Over ${esc(altObj.line)}, ${esc(altOddsText)}">
            <span class="cks-gfx-word">${altInList ? '✓ ' + tierName + ' in Slip' : '+ Add ' + tierName}</span>
          </button>` : ''}
        </div>
        <div class="cks-drawer-hero-pills" aria-label="Quick matchup highlights">
          <div class="cks-hero-pill cks-breakdown-score-tile">
            <strong>${heat.label}</strong>
            <span>Score</span>
          </div>
          <div class="cks-hero-pill is-${defenseTone}">
            <strong>${dvpMark(selected.dvpRank)}</strong>
            <span>Matchup</span>
          </div>
          <div class="cks-hero-pill is-${thirdTone}">
            <strong>${thirdAvailable ? fmtSigned(thirdValue) : '—'}</strong>
            <span>${selected.isScoringMarket ? 'Shot Zones' : 'Game Pace'}</span>
          </div>
        </div>
      </div>

      ${propLineFirstBoxHtml}

      ${last10BoxHtml}

      ${showZones ? `
        <div class="cks-card-box cks-graffiti-shotzones" tabindex="-1" data-testid="ck-breakdown-shotzones-under-last10">
          <div class="cks-graffiti-sz-head">
            <span class="cks-sr-only">${isBeginner ? 'Where this player takes their shots' : 'Shot zones'}</span>
            <img class="cks-graffiti-sz-banner" src="/court-kings/court-art/Shot-Zones-Header.webp" alt="Shot Zones · Court-Kingz.com" width="851" height="382">
            <span class="cks-graffiti-sz-pts ${b.zonePts > 0.05 ? 'cks-pos' : b.zonePts < -0.05 ? 'cks-neg' : 'cks-neu'}${b.zonesAvailable && !b.zonesSkipped ? '' : ' cks-sz-context'}">${b.zonesAvailable && !b.zonesSkipped ? `${fmtSigned(b.zonePts)} pts` : 'Context only'}</span>
          </div>
          ${renderInteractiveCourtStage(selected, state.pickedZoneId, isBeginner)}
          ${topZoneNote}
          ${selected.zones ? `
            <button type="button" class="cks-btn cks-btn-sm" style="width:100%;margin-top:8px;" data-act="toggle-zones-table">
              ${state.zonesTableOpen ? 'Hide shot-location table' : `View all shot locations (${b.zoneAttempts} shots)`}
            </button>
            ${state.zonesTableOpen ? `
              <div class="cks-graffiti-zones-table-wrap">
                <table class="cks-table cks-graffiti-zones-table" style="font-size:0.76rem;">
                  <thead><tr><th>Zone</th><th>${isBeginner ? 'Shots' : 'FGA'}</th><th>Opp FG%</th><th>Rank</th></tr></thead>
                  <tbody>
                    ${CK_ZONES.filter(z => selected.zoneMode !== 'three' || z.isThree)
                      .map(z => {
                        const zd = selected.zones?.[z.id];
                        return `<tr><td>${esc(z.label)}</td><td>${zd?.fga ?? 0}</td><td><b>${zd?.oppFgPct != null ? `${zd.oppFgPct}%` : '—'}</b></td><td><b>${zd?.oppRank ? rankArt(zd.oppRank, oppRankTone(zd.oppRank, selected.side)) : '—'}</b></td></tr>`;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>
            ` : ''}
          ` : '<p class="cks-sub" style="margin:6px 0 0;">Shot-location breakdown unavailable; treated as neutral (0.0).</p>'}
        </div>
      ` : ''}

      <div class="cks-card-box" data-testid="ck-breakdown-pace-box">
        <div class="cks-card-head">
          <span>${esc(paceTitle)}</span>
          <span data-ck-indicator="${paceTone}">${beginnerPace ? '' : state.includePace && b.paceAvailable ? `${fmtSigned(b.pacePts)} score pts` : 'Unavailable'}</span>
        </div>
        ${paceMeter ? `
          <div class="cks-beginner-pace" data-testid="ck-beginner-pace-meter">
            <strong>${paceMeter.headline}</strong>
            <div class="cks-beginner-pace-track" aria-hidden="true"><i style="left:${paceMeter.marker}%"></i></div>
            <div class="cks-beginner-pace-labels" aria-hidden="true"><span>Slower</span><span>Normal</span><span>Faster</span></div>
            <p><b>Pace means how fast the game is.</b> A faster game gives each team more turns with the ball. More turns means more chances to shoot, score and pass.</p>
            <p>${paceMeter.trips}</p>
            ${Number.isFinite(b.teamPace) && Number.isFinite(b.gamePace) ? `<p class="cks-pace-example"><b>Example:</b> ${esc(selected.team || 'this team')} normally gets about ${b.teamPace.toFixed(1)} turns with the ball in a game. In this game we expect about ${b.gamePace.toFixed(1)}.</p>` : ''}
            ${Number.isFinite(b.projectedStatDelta) ? `<p><b>What it could mean for ${esc(selected.player)}:</b> ${Math.abs(b.projectedStatDelta) < 0.05 ? `almost no change to ${esc(statPlain.toLowerCase())}.` : `about <b>${Math.abs(b.projectedStatDelta).toFixed(1)} ${b.projectedStatDelta > 0 ? 'more' : 'fewer'} ${esc(statPlain.toLowerCase())}</b> than normal.${Math.abs(b.projectedStatDelta) < 0.5 ? ' That is less than half of one, so it is only a small change.' : ''}`} This is a guess from the numbers, not a promise.</p>` : ''}
            ${renderInfoDropdown('drawer-pace-note', 'How this changes the score and rank',
              `<p>We looked at how fast ${esc(selected.team || 'the team')} played in the last ${state.paceWindow} games.</p>` +
              `<p>${!state.includePace ? 'Pace is switched off, so it does not change the COURT KINGZ score.' : Math.abs(b.pacePts) < 0.05 ? 'The speed of this game does not change the COURT KINGZ score.' : `Because of the speed of this game, we ${b.pacePts > 0 ? 'added' : 'took off'} <b>${Math.abs(b.pacePts).toFixed(1)}</b> ${b.pacePts > 0 ? 'to' : 'from'} this prop’s COURT KINGZ score out of 100. Think of it like ${b.pacePts > 0 ? 'bonus marks' : 'losing marks'} on a test. These are not points in the real game.`}</p>` +
              (Number.isInteger(selected.noPaceRank) && Number.isInteger(selected.withPaceRank) ? `<p class="cks-beginner-pace-ranks">Think of our list like a race, where #1 is first. If we ignore speed, this prop is ${rankArt(selected.noPaceRank)}. When we count speed, it ${selected.withPaceRank < selected.noPaceRank ? 'moves up to' : selected.withPaceRank > selected.noPaceRank ? 'drops to' : 'stays at'} ${rankArt(selected.withPaceRank, selected.withPaceRank < selected.noPaceRank ? 'good' : selected.withPaceRank > selected.noPaceRank ? 'bad' : 'mid')}.</p>` : ''), state.openDrops)}
          </div>
        ` : !beginnerPace && b.paceAvailable ? `
          <div class="cks-pace-trio">
            <div><small>${esc(selected.team || 'Team')}</small><strong>${b.teamPace?.toFixed(1)}</strong></div>
            <div><small>${isBeginner ? 'Expected speed' : 'Matchup'}</small><strong>${b.gamePace?.toFixed(1)}</strong></div>
            <div><small>${esc(selected.opp || 'Opponent')}</small><strong>${b.oppPace?.toFixed(1)}</strong></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:0.76rem;margin-top:6px;padding-top:6px;border-top:1px solid var(--cks-border);">
            <span>${isBeginner ? 'Without speed' : 'No pace'} <b>${rankArt(selected.noPaceRank)}</b></span>
            <span>${isBeginner ? 'With speed' : 'With pace'} <b>${rankArt(selected.withPaceRank, selected.withPaceRank < selected.noPaceRank ? 'good' : selected.withPaceRank > selected.noPaceRank ? 'bad' : 'mid')}</b></span>
            <span>${fmtRankDelta(selected.rankDelta)}</span>
          </div>
          ${renderInfoDropdown(
            'drawer-pace-note',
            isBeginner ? 'What does game speed mean?' : 'Pace delta details',
            `<p>${fmtSigned(b.paceChange, 2)} possessions per 48 minutes compared with ${esc(selected.team || 'team')}’s last ${state.paceWindow} games.${b.projectedStatDelta !== null ? ` At the same rate, that shifts expected ${esc(statPlain.toLowerCase())} by ${fmtSigned(b.projectedStatDelta, 2)}.` : ''}</p>`,
            state.openDrops
          )}
        ` : `<p class="cks-sub" style="margin:0;">${beginnerPace ? 'Game speed is unavailable until both teams have pace data.' : 'Game speed stays neutral (0.0) until verified team pace windows load.'}</p>`}
      </div>

      <div class="cks-card-box" data-testid="ck-breakdown-defense-box">
        <div class="cks-card-head">
          <span>${isBeginner ? 'How this opponent defends similar players' : `Defense vs ${selected.verifiedPosition || selected.position || 'Position'}`}</span>
          <span data-ck-indicator="${defenseTone}">${selected.dvpRank ? `${rankArt(selected.dvpRank, oppRankTone(selected.dvpRank, selected.side))} of 30` : 'Unavailable'}</span>
        </div>
        <div class="cks-sub">
          ${selected.dvpRank ? 'Opponent allowance: A+ allows the most; F− allows the least. This is not a hit rate.' : ''}
          ${
            isBeginner
              ? esc(describeOpponentDefensePlain(selected) || 'We don’t have enough verified opponent defence data yet.')
              : selected.dvpRank
                ? `${selected.dvpAllowed != null ? `${selected.dvpAllowed} allowed per game · ` : ''}Rank #1 allows the fewest, #30 allows the most.`
                : 'Opponent position defense rank unavailable; scored neutrally (0.0).'
          }
        </div>
      </div>

      <div class="cks-card-box" data-testid="ck-breakdown-math-box">
        <div class="cks-card-head">
          <span>${isBeginner ? 'Matchup indicator breakdown' : 'Matchup score math'}</span>
          <strong>Rank ${rankArt(selected.displayRank, selected.score > 60 ? 'good' : selected.score >= 50 ? 'mid' : 'bad')} · ${heat.label} / 100</strong>
        </div>
        <ul class="cks-waterfall">
          <li><span>${isBeginner ? 'Neutral starting point' : 'Starting baseline'}</span><span>50.0</span></li>
          <li><span>${isBeginner ? 'Opponent defence (±20)' : 'Defense vs position (±20)'}</span><span class="${b.defensePts > 0 ? 'cks-pos' : b.defensePts < 0 ? 'cks-neg' : 'cks-neu'}">${b.defenseAvailable ? fmtSigned(b.defensePts) : 'Unavailable (0.0)'}</span></li>
          <li><span>${isBeginner ? 'Shot locations (±8)' : 'Shot zones (±8)'}</span><span class="${b.zonePts > 0 ? 'cks-pos' : b.zonePts < 0 ? 'cks-neg' : 'cks-neu'}">${b.zonesSkipped ? 'Skipped' : b.zonesAvailable ? fmtSigned(b.zonePts) : 'Unavailable (0.0)'}</span></li>
          <li><span>${isBeginner ? 'Last 10 games history (±16)' : 'Recent form (±16)'}</span><span class="${b.formPts > 0 ? 'cks-pos' : b.formPts < 0 ? 'cks-neg' : 'cks-neu'}">${b.formAvailable ? fmtSigned(b.formPts) : 'Unavailable (0.0)'}</span></li>
          <li><span>${isBeginner ? 'Game speed (±6)' : 'Pace adjustment (±6)'}</span><span class="${!state.includePace ? 'cks-neu' : b.pacePts > 0 ? 'cks-pos' : b.pacePts < 0 ? 'cks-neg' : 'cks-neu'}">${!state.includePace ? 'Off' : b.paceAvailable ? fmtSigned(b.pacePts) : 'Unavailable (0.0)'}</span></li>
          <li class="cks-wf-total"><span>Court Kings Score</span><span>${heat.label} / 100</span></li>
        </ul>
        ${renderInfoDropdown(
          'drawer-score-note',
          isBeginner ? 'What does this 0–100 score mean?' : 'Score methodology note',
          `<p>The Court Kings Score is a research indicator combining opponent defence, shot locations, recent 10-game performance, and game speed. It is NOT a percentage chance of winning and never uses bookmaker prices.</p>`,
          state.openDrops
        )}
      </div>

      <div class="cks-card-box">
        <div class="cks-card-head">
          <span>${isBeginner ? 'Season & playing-time summary' : `NBA Season Context (${formatSeasonDisplay(state.statsData?.season || regularSeason())})`}</span>
          <span style="color:var(--cks-gold);">${ns ? `${ns.gp} ${isBeginner ? 'games' : 'GP'}` : 'Unavailable'}</span>
        </div>
        ${ns ? `
          <ul class="cks-waterfall" style="margin:6px 0 0;">
            ${tilesInDetails && !ns.smallSample ? '' : `<li><span>${isBeginner ? 'Average minutes per game' : 'Season MPG'}</span><b>${esc(ns.seasonMpgDisplay)} ${isBeginner ? 'min' : 'MPG'}${ns.smallSample ? ` · <span class="cks-warn-tag cks-warn-sample">${isBeginner ? 'Limited history' : 'Small Sample'}</span>` : ''}</b></li>`}
            <li><span>${isBeginner ? 'Last 5 games playing time' : 'Recent appearances MPG'}</span><b>${ns.isFullLast5 ? `${ns.recentMpg.toFixed(1)} ${isBeginner ? 'min (last 5 games)' : 'MPG (Last 5)'}` : ns.isPartialRecent ? `${ns.recentMpg.toFixed(1)} min (${ns.recentGames} games — partial)` : 'We don’t have enough verified games (<3)'}</b></li>
            <li><span>${isBeginner ? 'Recent playing-time change' : 'Minutes difference'}</span><b>${ns.deltaMpg !== null ? `${minutesDeltaHtml(ns.deltaMpg)} min` : 'Unavailable'} ${renderRoleWarningBadge(ns, isBeginner)}</b></li>
            <li><span>${esc(isBeginner ? `${statPlain} season total${tilesInDetails ? '' : ' / average'}` : `${selected.marketLabel} season total / avg`)}</span><b>${ns.seasonMarketTotal !== null ? `${ns.seasonMarketTotal}${tilesInDetails ? '' : ` (${ns.seasonMarketAvg.toFixed(1)} per game)`}` : 'Unavailable'}</b></li>
            <li><span>${isBeginner ? 'Player league rank (#1 = highest total)' : 'Player production rank (#1 = highest)'}</span><b>${ns.productionRank ? `${rankArt(ns.productionRank, oppRankTone(31 - Math.ceil((ns.productionRank / ns.productionTotalPlayers) * 30), selected.side))} of ${ns.productionTotalPlayers}` : 'Unavailable'}</b></li>
            <li><span>${isBeginner ? 'Opponent defence rank (#1 = toughest)' : 'Opponent defense rank (#1 = fewest allowed)'}</span><b>${selected.dvpVerified?.teamsRanked === 30 ? `${rankArt(selected.dvpVerified.unscaledRank, oppRankTone(selected.dvpVerified.unscaledRank, selected.side))} of 30 (${selected.dvpVerified.oppGames}G)` : selected.dvpRank ? rankArt(selected.dvpRank, oppRankTone(selected.dvpRank, selected.side)) : 'Unavailable'}</b></li>
            <li><span>${isBeginner ? 'Three-point shots attempted' : '3-point volume (FG3A)'}</span><b>${ns.fg3aPerGame !== null ? `${ns.fg3aPerGame.toFixed(1)} attempts · ${ns.fg3mPerGame?.toFixed(1) ?? '—'} made (${ns.fg3Pct !== null ? `${ns.fg3Pct.toFixed(1)}%` : '—'})` : 'Unavailable'}</b></li>
            ${selected.market === 'ra' ? `<li><span>${isBeginner ? 'Last 10 games rebounds + assists' : 'Last 10 RA/G'}</span><b>${ns.l10Ra?.available ? `${ns.l10Ra.last10Ra.toFixed(1)} per game (${fmtSigned(ns.l10Ra.deltaRa, 1)} vs season)` : 'Unavailable (<10G)'}</b></li>` : ''}
          </ul>
          ${renderInfoDropdown(
            'drawer-ranks-note',
            isBeginner ? 'What do these rankings mean?' : 'How player vs opponent ranks work',
            `<p>Opponent Defensive Rank (#1 allows fewest) is distinct from Player Production Rank (#1 highest player total). Missed games are never counted as zero minutes.</p>`,
            state.openDrops
          )}
        ` : `<p class="cks-sub" style="margin:0;">We don’t have enough verified NBA season totals for this player yet; their matchup score stays neutral.</p>`}
      </div>
    `;
  }

  function renderUniversalDock(isBeginner) {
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
      <aside class="cks-dock" aria-label="Saved players, Multi Builder, Kelly Calculator and TV Sync">
        <div class="cks-dock-bar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong style="color:var(--cks-gold);">♛ ${isBeginner ? `Saved Players (${items.length})` : `Universal Prop List (${items.length})`}</strong>
            <span class="cks-sub">
              ${combinedOdds ? `${effectiveLegs.length}-Leg Combined: <b style="color:var(--cks-text)">${combinedOdds.toFixed(2)}x</b>` : isBeginner ? 'Save players to compare targets, plan slips, or watch live in TV Mode' : 'Add props to build Multis, size Kelly stakes, place Coins slips & watch in TV Mode'}
            </span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.76rem;color:var(--cks-muted);cursor:pointer;">
              <input type="checkbox" data-act="toggle-autotv" ${state.autoTvSync ? 'checked' : ''}> Auto-sync TV Mode
            </label>
            <button type="button" class="cks-btn cks-btn-sm" data-act="go-page" data-page="tv">Watch TV Mode ↗</button>
            ${memberActions() ? `<button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="toggle-dock">
              ${state.dockOpen ? 'Hide Saved Tray' : isBeginner ? `Open Saved Tray (${items.length})` : `Open Multi & Kelly (${items.length})`}
            </button>` : ''}
          </div>
        </div>

        ${state.actionFeedback ? `<div style="padding:0 14px 8px;font-size:0.78rem;color:var(--cks-green);" role="status">${esc(state.actionFeedback)}</div>` : ''}

        ${state.dockOpen ? `
          <div class="cks-dock-body">
            <div class="cks-dock-grid">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong style="font-size:0.84rem;">${isBeginner ? 'Saved Player Targets (tick 2+ to combine)' : 'Saved Props (tick 2+ for Multi Builder)'}</strong>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="cks-btn cks-btn-sm" data-act="sync-all-tv">Sync ticked to TV Mode</button>
                    ${items.length ? `<button type="button" class="cks-btn cks-btn-sm" data-act="clear-list">Clear</button>` : ''}
                  </div>
                </div>
                ${items.length ? `
                  <ul class="cks-tray-list">
                    ${items
                      .map(item => {
                        const curOdds = state.oddsOverrides[item.id] ?? (item.decimalOdds ? item.decimalOdds.toFixed(2) : '');
                        return `
                        <li class="cks-tray-item">
                          <label style="display:flex;align-items:center;gap:8px;min-width:0;cursor:pointer;">
                            <input type="checkbox" data-act="tick-leg" data-id="${esc(item.id)}" ${state.tickedIds.has(item.id) ? 'checked' : ''}>
                            ${renderPlayerAvatar(item, 'cks-avatar-sm', 'props-drawer')}
                            <span>
                              <b>${esc(item.player)}</b> · <span class="${item.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${item.side === 'under' ? 'Under' : 'Over'} ${item.line}</span> ${esc(isBeginner ? beginnerMarketLabel(item.market, item.marketLabel) : item.marketLabel)}
                              <small class="cks-neu">(${esc(item.game)}${item.score != null ? ` · Score ${item.score}` : ''})</small>
                              ${item.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
                            </span>
                          </label>
                          <div style="display:flex;align-items:center;gap:6px;">
                            <input type="number" step="0.01" min="1.01" max="1000" placeholder="Dec odds" value="${esc(curOdds)}" data-act="leg-odds" data-id="${esc(item.id)}" aria-label="Decimal odds for ${esc(item.player)}" style="width:78px;min-height:36px;padding:0 7px;border-radius:8px;border:1px solid var(--cks-border);background:var(--cks-bg);color:var(--cks-text);font-size:0.78rem;">
                            <button type="button" class="cks-btn cks-btn-sm" data-act="tv-one" data-id="${esc(item.id)}" title="Push to TV Mode">TV</button>
                            <button type="button" class="cks-btn cks-btn-sm" data-act="remove-item" data-id="${esc(item.id)}" aria-label="Remove ${esc(item.player)}">✕</button>
                          </div>
                        </li>
                      `;
                      })
                      .join('')}
                  </ul>
                ` : `<p class="cks-sub">Select <b>${isBeginner ? 'Save Player' : '+ Add'}</b> on any player above to save them here.</p>`}
              </div>

              <div style="display:flex;flex-direction:column;gap:10px;">
                <div class="cks-card-box" style="margin-top:0;">
                  <div class="cks-card-head">
                    <span>Fractional Kelly Stakes Calculator</span>
                    <span class="cks-neu">Bankroll: ${state.currency === 'AUD' ? 'A$' : '$'}${state.bankroll.toFixed(2)}</span>
                  </div>
                  <div class="cks-seg" role="group" aria-label="Kelly fraction">
                    ${[[0.25, '¼ Kelly'], [0.5, '½ Kelly'], [1, 'Full Kelly']]
                      .map(
                        ([val, lbl]) => `
                      <button type="button" class="${state.kellyFraction === val ? 'is-active' : ''}" data-act="kelly-frac" data-val="${val}">${lbl}</button>
                    `
                      )
                      .join('')}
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
                  ${renderInfoDropdown(
                    'dock-kelly-note',
                    'How Kelly sizing works',
                    `<p>${esc(kelly.warning || kelly.tip)}</p>`,
                    state.openDrops
                  )}
                </div>

                <div class="cks-card-box" style="margin-top:0;">
                  <div class="cks-card-head">
                    <span>Multi Builder (2+ Legs) &amp; Ladder Challenge</span>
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
                    ${memberActions() ? `<button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="open-coins">Open Free Coins Wallet</button>` : ''}
                  ` : `
                    <div class="cks-field-row">
                      <label class="cks-field">
                        <span>Coins Stake</span>
                        <input type="number" step="1" min="1" value="${esc(state.coinsStake)}" data-act="coins-stake">
                      </label>
                      ${memberActions() ? `<button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="stake-coins-single" ${!coinReadyLegs.length || state.busyAction ? 'disabled' : ''}>
                        Stake Single (${coinReadyLegs.length})
                      </button>` : ''}
                      ${memberActions() ? `<button type="button" class="cks-btn cks-btn-sm" data-act="stake-coins-multi" ${coinReadyLegs.length < 2 || state.busyAction ? 'disabled' : ''}>
                        Stake Coins Multi
                      </button>` : ''}
                      <button type="button" class="cks-btn cks-btn-sm" data-act="go-page" data-page="slip">Bet Slip ↗</button>
                    </div>
                    ${renderInfoDropdown(
                      'dock-coins-note',
                      'About Virtual Coins',
                      `<p>Virtual Coins only (no cash value). Targets tagged Coins from Today’s Props, AI Watching, and Tiffany_AI can be entered directly.</p>`,
                      state.openDrops
                    )}
                  `}
                </div>
              </div>
            </div>
          </div>
        ` : ''}
      </aside>
    `;
  }

  function collectConflictExplanations(diagnostics, rankedCount, ds, isBeginner) {
    const notes = [];
    if (state.ps.underSignals && state.side === 'Over' && state.view !== 'watchlist' && state.view !== 'mylist') {
      const underMatchCount = countPreviewMatches(ds, { side: 'Under' }, {});
      notes.push({
        text: isBeginner
          ? 'You selected Over targets, while "Plays fewer than 28 minutes (Under targets)" only looks at Under targets.'
          : 'Prop Side is currently set to Over, while Under 28 MPG · Under Signals only includes Under props.',
        act: 'fix-side-under',
        btn: `Switch to Under (${underMatchCount})`,
      });
    }
    if (state.ps.leaderboard) {
      const lbMeta = LEADERBOARD_BY_CODE.get(state.ps.leaderboard);
      if (lbMeta && state.market !== 'all' && state.market !== lbMeta.ckMarket) {
        const mLabel = isBeginner
          ? beginnerMarketLabel(state.market, state.market)
          : CK_MARKETS.find(m => m.id === state.market)?.label || state.market;
        const lbTitle = seasonRankLabel(lbMeta.code);
        notes.push({
          text: `Selected category (${mLabel}) doesn’t match ${lbTitle}.`,
          act: 'fix-market-all',
          btn: 'Show all categories',
        });
      }
    }
    const raMin = String(state.ps.l10RaMin || '').trim();
    if (raMin !== '' && Number(raMin) > 0 && state.market !== 'all' && state.market !== 'ra') {
      notes.push({
        text: 'The Rebounds + assists recent average filter only applies to Rebounds + assists targets.',
        act: 'fix-market-ra',
        btn: 'Switch to Rebounds + assists',
      });
    }
    if (state.ps.threePaMode === 'custom') {
      const minV = String(state.ps.threePaMin || '').trim();
      const maxV = String(state.ps.threePaMax || '').trim();
      if (minV !== '' && maxV !== '' && Number(minV) > Number(maxV)) {
        notes.push({
          text: `Minimum three-point attempts (${minV}) is higher than the maximum (${maxV}).`,
          act: 'reset-sec',
          sec: 's07',
          btn: 'Reset range',
        });
      }
    }
    if (diagnostics.nbaUnavailable) {
      notes.push({
        text: isBeginner
          ? 'We don’t have enough verified NBA season totals right now, so season-level filters cannot match players yet.'
          : 'Official NBA.com 2026–27 Regular Season player statistics are currently UNAVAILABLE. NBA season filters fail closed rather than substituting zeros.',
        act: '',
        btn: '',
      });
    }
    if (state.ps.toughMatchup && diagnostics.toughUnavailableCount > 0 && rankedCount === 0) {
      notes.push({
        text: `Verified 30-team opponent defence coverage is unavailable for ${diagnostics.toughUnavailableCount} candidate(s): ${[...diagnostics.toughMissing].slice(0, 3).join('; ')}.`,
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
            <span>${esc(title)}</span>
            <span class="cks-neu" style="margin-left:auto;font-size:0.75rem;">${isOpen ? '▾' : '▸'}</span>
          </button>
          ${hasActive && resetKey ? `<button type="button" class="cks-fsec-reset" data-act="reset-sec" data-sec="${resetKey}">Reset</button>` : ''}
        </div>
        ${isOpen ? `<div class="cks-fsec-body">${innerHtml}</div>` : ''}
      </div>
    `;
  }

  const CATEGORY_SHORT_LABELS = Object.freeze({
    all: { pro: 'All', beginner: 'All Stats' },
    pts: { pro: 'PTS', beginner: 'Points' },
    reb: { pro: 'REB', beginner: 'Rebounds' },
    ast: { pro: 'AST', beginner: 'Assists' },
    fg3m: { pro: '3PM', beginner: '3-Pointers' },
    fgm: { pro: 'FGM', beginner: 'FG Made' },
    pra: { pro: 'PRA', beginner: 'PTS+REB+AST' },
    pr: { pro: 'PR', beginner: 'PTS+REB' },
    pa: { pro: 'PA', beginner: 'PTS+AST' },
    ra: { pro: 'RA', beginner: 'REB+AST' },
    stl: { pro: 'STL', beginner: 'Steals' },
    blk: { pro: 'BLK', beginner: 'Blocks' },
  });

  const CATEGORY_TO_LB_CODE = Object.freeze({
    pts: 'PTS',
    reb: 'REB',
    ast: 'AST',
    fg3m: '3PM',
    fgm: 'PTS',
    pra: 'PRA',
    pr: 'PR',
    pa: 'PA',
    ra: 'RA',
    stl: 'STL',
    blk: 'BLK',
  });

  function renderCategory3dSection(ds, isBeginner) {
    const ps = state.ps;
    const activeMarket = state.market || 'all';
    const pairedLbCode = CATEGORY_TO_LB_CODE[activeMarket] || '';
    const isThreeCat = activeMarket === 'fg3m';
    const isRaCat = activeMarket === 'ra';
    const isScoringCat = ['pts', 'fg3m', 'fgm', 'pra', 'pr', 'pa'].includes(activeMarket);
    const show3paCompanion = isThreeCat || activeMarket === 'pts' || activeMarket === 'pra';

    let companionHtml = '';
    if (activeMarket !== 'all') {
      const catMeta = CATEGORY_SHORT_LABELS[activeMarket] || { pro: activeMarket.toUpperCase(), beginner: activeMarket.toUpperCase() };
      const catTitle = isBeginner ? catMeta.beginner : catMeta.pro;
      const lbActive = Boolean(pairedLbCode && ps.leaderboard === pairedLbCode);
      const lbCnt = pairedLbCode ? countPreviewMatches(ds, {}, { leaderboard: pairedLbCode }) : 0;
      const lbLabel = pairedLbCode
        ? seasonRankLabel(pairedLbCode)
        : '';

      const zonesCnt = countPreviewMatches(ds, { zones: true }, {});
      const matchCnt = countPreviewMatches(ds, { match: true }, {});
      const alignedCnt = countPreviewMatches(ds, { aligned: true, hurts: false }, {});
      const helpsCnt = countPreviewMatches(ds, { helps: true, hurts: false }, {});
      const formCnt = countPreviewMatches(ds, { form: true }, {});

      const tpaChips = isThreeCat
        ? [
            ['6.0+', '6.0+ 3PA'],
            ['6.5+', '6.5+ 3PA'],
            ['under3.5', '< 3.5 3PA'],
            ['custom', 'Custom 3PA'],
          ]
        : [['6.0+', '6.0+ 3PA/G']];

      companionHtml = `
        <div class="cks-cat-companion" data-testid="ck-category-companion" data-category="${esc(activeMarket)}">
          <div class="cks-cat-companion-head">
            <span>${esc(isBeginner ? `Best paired filters · ${catTitle}` : `${catTitle} paired filters`)}</span>
          </div>

          ${pairedLbCode ? `
            <button
              type="button"
              class="cks-preset-btn cks-cat-lb-btn ${lbActive ? 'is-active' : ''}"
              data-act="ps-leaderboard"
              data-code="${pairedLbCode}"
              aria-pressed="${lbActive}"
            >
              <span>♛ ${esc(lbLabel)}</span>
              <span class="cks-badge">${ds.psContext.statsAvailable ? lbCnt : '—'}</span>
            </button>
            ${lbActive ? `
              <label class="cks-check-item ${ps.inspectTop50 ? 'is-checked' : ''}" style="margin-top:5px;">
                <span style="display:inline-flex;align-items:center;gap:8px;">
                  <input type="checkbox" data-act="ps-inspect-top50" ${ps.inspectTop50 ? 'checked' : ''}>
                  <span>Show full list</span>
                </span>
              </label>
            ` : ''}
          ` : ''}

          ${show3paCompanion ? `
            <div class="cks-cat-subblock">
              <div class="cks-cat-sublabel">${isBeginner ? 'Three-point shot volume (3PA / game)' : '3PA volume (GP ≥ 10)'}</div>
              <div class="cks-cat-companion-chips">
                ${tpaChips
                  .map(([val, lbl]) => {
                    const on = ps.threePaMode === val;
                    const cnt = countPreviewMatches(ds, {}, { threePaMode: val });
                    return `
                      <button
                        type="button"
                        class="cks-cat-chip-3d ${on ? 'is-active' : ''}"
                        data-act="ps-3pa"
                        data-mode="${val}"
                        aria-pressed="${on}"
                      >
                        <span>${esc(lbl)}</span>
                        <span class="cks-badge">${ds.psContext.statsAvailable ? cnt : '—'}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
              ${isThreeCat && ps.threePaMode === 'custom' ? `
                <div class="cks-field-row" style="margin-top:6px;">
                  <label class="cks-field">
                    <span>Min 3PA</span>
                    <input type="number" step="0.1" min="0" max="25" placeholder="5.5" value="${esc(ps.threePaMin)}" data-act="ps-3pa-min" aria-label="Custom minimum 3PA per game">
                  </label>
                  <label class="cks-field">
                    <span>Max 3PA</span>
                    <input type="number" step="0.1" min="0" max="25" placeholder="9.0" value="${esc(ps.threePaMax)}" data-act="ps-3pa-max" aria-label="Custom maximum 3PA per game">
                  </label>
                </div>
              ` : ''}
            </div>
          ` : ''}

          ${isRaCat ? `
            <div class="cks-cat-subblock">
              <div class="cks-cat-sublabel">${isBeginner ? 'Last 10 games Reb + Ast average' : 'Min Last 10 RA / game'}</div>
              <div class="cks-cat-companion-chips">
                ${[['', 'All'], ['6', '6.0+'], ['8', '8.0+'], ['10', '10.0+']]
                  .map(([val, lbl]) => {
                    const on = String(ps.l10RaMin || '') === val;
                    return `<button type="button" class="cks-cat-chip-3d ${on ? 'is-active' : ''}" data-act="ps-ra-chip" data-val="${val}" aria-pressed="${on}">${esc(lbl)}</button>`;
                  })
                  .join('')}
              </div>
            </div>
          ` : ''}

          <div class="cks-cat-subblock">
            <div class="cks-cat-sublabel">${isScoringCat ? (isBeginner ? 'Top scoring signals' : 'Scoring edge signals') : (isBeginner ? 'Top matchup signals' : 'Matchup edge signals')}</div>
            <div class="cks-cat-companion-chips">
              <button type="button" class="cks-cat-chip-3d ${state.match ? 'is-active' : ''}" data-act="quick-filter" data-filter="match" aria-pressed="${state.match}">
                <span>${isBeginner ? 'Good defence matchup' : 'Green DvP'}</span>
                <span class="cks-badge">${matchCnt}</span>
              </button>
              ${isScoringCat ? `
                <button type="button" class="cks-cat-chip-3d ${state.zones ? 'is-active' : ''}" data-act="quick-filter" data-filter="zones" aria-pressed="${state.zones}">
                  <span>${isBeginner ? 'Good shot zones' : 'Green Zones'}</span>
                  <span class="cks-badge">${zonesCnt}</span>
                </button>
                <button type="button" class="cks-cat-chip-3d ${state.aligned ? 'is-active' : ''}" data-act="quick-filter" data-filter="aligned" aria-pressed="${state.aligned}">
                  <span>${isBeginner ? 'Matchup + speed' : 'Matchup + Pace'}</span>
                  <span class="cks-badge">${alignedCnt}</span>
                </button>
              ` : `
                <button type="button" class="cks-cat-chip-3d ${state.helps ? 'is-active' : ''}" data-act="quick-filter" data-filter="helps" aria-pressed="${state.helps}">
                  <span>${isBeginner ? 'Fast game helps' : 'Pace helps'}</span>
                  <span class="cks-badge">${helpsCnt}</span>
                </button>
                <button type="button" class="cks-cat-chip-3d ${state.form ? 'is-active' : ''}" data-act="quick-filter" data-filter="form" aria-pressed="${state.form}">
                  <span>${isBeginner ? '60%+ L10 hits' : 'L10 ≥ 60%'}</span>
                  <span class="cks-badge">${formCnt}</span>
                </button>
              `}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="cks-cat-3d-grid" role="tablist" aria-label="Category" data-testid="ck-sidebar-category-buttons">
        ${CK_MARKETS.map(m => {
          const active = activeMarket === m.id;
          const shortMeta = CATEGORY_SHORT_LABELS[m.id];
          const lbl = shortMeta ? (isBeginner ? shortMeta.beginner : shortMeta.pro) : (isBeginner ? beginnerMarketLabel(m.id, m.label) : m.label);
          const cnt = countPreviewMatches(ds, { market: m.id }, {});
          return `
            <button
              type="button"
              role="tab"
              aria-selected="${active}"
              class="cks-cat-3d-tab ${active ? 'is-active' : ''}"
              data-act="pick-market"
              data-market="${esc(m.id)}"
            >
              <span class="cks-cat-3d-lbl">${esc(lbl)}</span>
              <span class="cks-badge">${cnt}</span>
            </button>
          `;
        }).join('')}
      </div>
      ${companionHtml}
    `;
  }

  // BEGINNER MODE FILTERS: 3D Category Tabs + Smart Paired Related Groups + Plain Everyday English
  function weeklyCheckoutOpen() {
    return document.documentElement.dataset.ckCheckout === 'true';
  }

  function renderKingMembershipCard() {
    const isGuest = guestVisitor();
    const ready = weeklyCheckoutOpen();
    const primaryCta = ready
      ? `<a class="cks-king-join-btn is-primary" href="/membership/checkout/weekly" data-testid="ck-king-join-checkout">Start 7-Day Free Trial →</a>`
      : `<a class="cks-king-join-btn is-primary" href="/signup#join-and-faq" data-testid="ck-king-join-plans">${isGuest ? 'See Weekly Plan &amp; Join Free →' : 'View Weekly Plan &amp; Terms →'}</a>`;
    const secondaryCta = isGuest
      ? `<a class="cks-king-join-btn is-secondary" href="/join" data-testid="ck-king-join-free">Start Free Basic (No Card)</a><a class="cks-king-join-btn is-ghost" href="/sign-in" data-testid="ck-king-join-signin">Member Sign In</a>`
      : `${ready ? `<a class="cks-king-join-btn is-secondary" href="/signup#join-and-faq" data-testid="ck-king-join-plans">Plan &amp; Billing Terms</a>` : ''}<button type="button" class="cks-king-join-btn is-secondary" data-act="open-scorecard" data-testid="ck-king-join-results">View Settled Results</button>`;
    return `
      <article class="cks-king-join-card" data-testid="ck-king-membership-card" aria-labelledby="cks-king-join-title">
        <header class="cks-king-join-head">
          <span class="cks-king-join-kicker">${CK_KING_CROWN_SVG} WEEKLY PREMIUM · KING PROPS + QUEEN ALT LINES</span>
          <h2 id="cks-king-join-title" class="cks-king-join-title">Unlock Pre-Tip King Props &amp; Queen Alt Lines</h2>
          <p class="cks-king-join-sub">Owner-researched pre-tip King Props and reduced Queen Alt Lines on the live Props board. Permanent Free Basic stays separate with NBA stats, shot charts, regular Queen Signals, and settled Results.</p>
        </header>
        <div class="cks-king-join-tiers" role="list" aria-label="Approved US weekly pricing">
          <div class="cks-king-join-tier is-free" role="listitem">
            <span class="cks-king-join-step">FIRST 7 DAYS</span>
            <strong class="cks-king-join-amount">FREE</strong>
            <span class="cks-king-join-note">Days 1–7 free trial</span>
          </div>
          <div class="cks-king-join-tier is-intro" role="listitem">
            <span class="cks-king-join-step">DAY 7</span>
            <strong class="cks-king-join-amount">US$4.99</strong>
            <span class="cks-king-join-note">Intro week (days 8–14)</span>
          </div>
          <div class="cks-king-join-tier is-regular" role="listitem">
            <span class="cks-king-join-step">DAY 14 ONWARD</span>
            <strong class="cks-king-join-amount">US$9.99</strong>
            <span class="cks-king-join-note">Every 7 days until cancelled</span>
          </div>
        </div>
        <ul class="cks-king-join-perks">
          <li>Pre-tip qualifying <strong>King Props</strong> (Top-30 PPG scorers, 28+ MPG, green matchup, shot zones &amp; pace)</li>
          <li>Pre-tip <strong>Queen Alt Lines</strong> (~30% reduced alternate overs + verified Medium offers)</li>
          <li>Pending selections reveal on Results 5 minutes after each game’s confirmed opening tip-off</li>
        </ul>
        <footer class="cks-king-join-foot">
          <div class="cks-king-join-actions">
            ${primaryCta}
            ${secondaryCta}
            <button type="button" class="cks-king-join-btn is-ghost" data-act="quick-filter" data-filter="kingSignal" data-testid="ck-king-join-back">← All Free Props</button>
          </div>
          <p class="cks-king-join-fine">Billed in USD via Whop · Cancel anytime before renewal · Use the same email as your COURT KINGZ account · No fixed pick quota or win guarantee · Play Coins have no cash value · 18+</p>
        </footer>
      </article>`;
  }

  function renderKingQueenFilters() {
    return `<div class="cks-side-pace">
        <button type="button" class="cks-btn cks-btn-sm cks-king-filter" data-act="quick-filter" data-filter="kingSignal"
          aria-pressed="${state.kingSignal}" title="King Props">
          ${CK_KING_CROWN_SVG} King Props${state.kingSignal ? ' ✓' : ''}
        </button>
        <button type="button" class="cks-btn cks-btn-sm cks-queen-filter" data-act="quick-filter" data-filter="queenSignal"
          aria-pressed="${state.queenSignal}" title="${canSeePremium() ? 'Queen Alt Lines' : 'Queen Signals'}">
          ${QUEEN_CROWN} ${canSeePremium() ? 'Queen Alt Lines' : 'Queen Signals'}${state.queenSignal ? ' ✓' : ''}
        </button>
      </div>`;
  }

  function renderSideAndPaceSection(ranked, isBeginner) {
    const uniquePlayers = new Set(ranked.map(r => r.playerKey || r.player)).size;
    const html = `
      <div class="cks-side-pace">
        <div class="cks-seg" role="group" aria-label="Prop side">
          ${['Over', 'Under', 'Both']
            .map(sd => `<button type="button" class="${state.side === sd ? 'is-active' : ''}" data-act="pick-side" data-side="${sd}">${sd}</button>`)
            .join('')}
        </div>
        <span class="cks-count-line" data-testid="ck-result-count">${ranked.length} ${isBeginner ? 'results' : 'props'} · ${uniquePlayers} players</span>
        ${!isBeginner ? `
          <div class="cks-side-pace-row">
            <button type="button" class="cks-btn cks-btn-sm ${state.includePace ? 'is-active' : ''}" data-act="toggle-pace" aria-pressed="${state.includePace}">
              ⚡ ${state.includePace ? 'Pace on' : 'Pace off'}
            </button>
            <select class="cks-select" aria-label="Pace sample window" data-act="pace-window">
              <option value="10" ${state.paceWindow === 10 ? 'selected' : ''}>L10 Pace</option>
              <option value="5" ${state.paceWindow === 5 ? 'selected' : ''}>L5 Pace</option>
            </select>
          </div>
        ` : `
          <div class="cks-side-pace-row">${renderWhatButton('score', 'What does Matchup Score mean?')}</div>
        `}
      </div>
    `;
    return renderCollapsibleSection('s00', '00', 'Over / Under & pace', state.queenSignal || state.reboundSignal || state.blockSignal || state.stealSignal || state.kingSignal || state.threePmSignal || state.arSignal || state.side !== 'Both' || !state.includePace || state.paceWindow !== 10, '', html);
  }

  function renderBeginnerFiltersHtml(ds, ranked, diagnostics) {
    const ps = state.ps;
    const conflicts = collectConflictExplanations(diagnostics, ranked.length, ds, true);

    const g1Html = renderCategory3dSection(ds, true);

    // 02 — Playing time & recent changes (grouped together!)
    const min27Cnt = countPreviewMatches(ds, {}, { minutesMin: 27 });
    const min30Cnt = countPreviewMatches(ds, {}, { minutesMin: 30 });
    const roleOpts = [
      ['rising', 'More min (+3)'],
      ['falling', 'Less min (-3)'],
      ['stable', 'Same min'],
      ['l5_28', 'Last 5: +28 min'],
    ];
    const g2Html = `
      <div class="cks-check-list">
        <label class="cks-check-item ${ps.minutesMin === 27 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-minutes" data-min="27" ${ps.minutesMin === 27 ? 'checked' : ''}>
            <span>+27 min</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min27Cnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.minutesMin === 30 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-minutes" data-min="30" ${ps.minutesMin === 30 ? 'checked' : ''}>
            <span>+30 min</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min30Cnt : '—'}</span>
        </label>
        ${roleOpts
          .map(([val, lbl]) => {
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
          })
          .join('')}
      </div>
      ${renderInfoDropdown(
        'f-mpg-info',
        'What does min mean?',
        `<p>min = minutes per game (excluding missed games). More/Less min compares the player’s last 5 games played against their season average.</p>`,
        state.openDrops
      )}
    `;

    // 03 — Under targets & tough defence (grouped together!)
    const underCnt = countPreviewMatches(ds, {}, { underSignals: true });
    const underIfSideUnderCnt = state.side === 'Over' ? countPreviewMatches(ds, { side: 'Under' }, { underSignals: true }) : underCnt;
    const hideRiseCnt = countPreviewMatches(ds, {}, { hideRisingFromUnder: true });
    const min10Cnt = countPreviewMatches(ds, {}, { underMinGp10: true });
    const toughCnt = countPreviewMatches(ds, {}, { toughMatchup: true });
    const lowP36Cnt = countPreviewMatches(ds, {}, { lowPer36: true });
    const g3Html = `
      <div class="cks-check-list">
        <label class="cks-check-item ${ps.underSignals ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="underSignals" ${ps.underSignals ? 'checked' : ''}>
            <span>-28 min (Under)</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? underCnt : '—'}</span>
        </label>
        ${state.side === 'Over' ? `
          <div class="cks-sub" style="padding:7px 10px;border-radius:9px;background:rgba(245,196,81,0.1);color:var(--cks-gold);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;">
            <span>Switch to Under (${underIfSideUnderCnt} matches)</span>
            <button type="button" class="cks-btn cks-btn-sm" data-act="fix-side-under">Show Under</button>
          </div>
        ` : ''}
        <label class="cks-check-item ${ps.hideRisingFromUnder ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="hideRisingFromUnder" ${ps.hideRisingFromUnder ? 'checked' : ''}>
            <span>Hide rising min</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? hideRiseCnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.toughMatchup ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="toughMatchup" ${ps.toughMatchup ? 'checked' : ''}>
            <span>Tough defence</span>
          </span>
          <span class="cks-badge">${toughCnt}</span>
        </label>
        ${ps.toughMatchup ? `
          <label class="cks-field" style="margin:2px 0 4px;">
            <span>Defence level</span>
            <select class="cks-select" data-act="ps-tough-mode" aria-label="Opponent defence strictness">
              <option value="standard" ${ps.toughMode === 'standard' ? 'selected' : ''}>Top 8 defence (#1–#8)</option>
              <option value="expanded10" ${ps.toughMode === 'expanded10' ? 'selected' : ''}>Top 10 defence (#1–#10)</option>
              <option value="strict" ${ps.toughMode === 'strict' ? 'selected' : ''}>Strictest (Top 10 + pace + zones)</option>
            </select>
          </label>
        ` : ''}
        <label class="cks-check-item ${ps.underMinGp10 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="underMinGp10" ${ps.underMinGp10 ? 'checked' : ''}>
            <span>10+ games played</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min10Cnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.lowPer36 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="lowPer36" ${ps.lowPer36 ? 'checked' : ''}>
            <span>Low rate (Bottom 25%)</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? lowP36Cnt : '—'}</span>
        </label>
      </div>
      ${renderInfoDropdown(
        'f-opp-ranks-info',
        'Opponent rank vs player rank',
        `<p>Opponent Defensive Rank (#1 allows fewest, #30 allows most) is distinct from Player Production Rank (#1 highest player total). Raw low season totals are never auto-required so playing time is never double-counted.</p>`,
        state.openDrops
      )}
    `;

    // 04 — Matchup, shot zones & recent form (grouped together!)
    const formCnt = countPreviewMatches(ds, { form: true }, {});
    const fullCnt = countPreviewMatches(ds, { full: true }, {});
    const onlyCnt = countPreviewMatches(ds, { only: true }, {});
    const matchupFlags = [
      ['match', 'Good defence matchup'],
      ['zones', 'Good shot zones'],
      ['helps', 'Fast game helps'],
      ['aligned', 'Matchup + speed help'],
      ['hurts', 'Slow game hurts'],
    ];
    const g4Html = `
      <div class="cks-check-list">
        ${matchupFlags
          .map(([key, label]) => {
            const previewOverrides = { [key]: true };
            if (key === 'helps' || key === 'aligned') previewOverrides.hurts = false;
            if (key === 'hurts') {
              previewOverrides.helps = false;
              previewOverrides.aligned = false;
            }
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
          })
          .join('')}
        <label class="cks-check-item ${state.form ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="toggle-filter" data-filter="form" ${state.form ? 'checked' : ''}>
            <span>60%+ hit (Last 10)</span>
          </span>
          <span class="cks-badge">${formCnt}</span>
        </label>
        <label class="cks-check-item ${state.full ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="toggle-filter" data-filter="full" ${state.full ? 'checked' : ''}>
            <span>Full 10 games</span>
          </span>
          <span class="cks-badge">${fullCnt}</span>
        </label>
        <label class="cks-check-item ${state.only ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="toggle-filter" data-filter="only" ${state.only ? 'checked' : ''}>
            <span>Healthy only</span>
          </span>
          <span class="cks-badge">${onlyCnt}</span>
        </label>
      </div>
    `;

    // 05 — Three-point volume (3PA) & Rebounds + Assists form
    const g5Opts = [
      ['6.0+', '+6.0 3PA'],
      ['6.5+', '+6.5 3PA'],
      ['under3.5', '-3.5 3PA'],
      ['custom', 'Custom 3PA'],
    ];
    const g5Html = `
      <div class="cks-check-list">
        ${g5Opts
          .map(([val, lbl]) => {
            const active = ps.threePaMode === val;
            const cnt = countPreviewMatches(ds, {}, { threePaMode: val });
            return `
            <label class="cks-check-item ${active ? 'is-checked' : ''}">
              <span style="display:inline-flex;align-items:center;gap:10px;">
                <input type="checkbox" data-act="ps-3pa" data-mode="${val}" ${active ? 'checked' : ''}>
                <span>${esc(lbl)}</span>
              </span>
              <span class="cks-badge">${ds.psContext.statsAvailable ? cnt : '—'}</span>
            </label>
          `;
          })
          .join('')}
      </div>
      ${ps.threePaMode === 'custom' ? `
        <div class="cks-field-row" style="margin-top:6px;">
          <label class="cks-field">
            <span>Min 3PA</span>
            <input type="number" step="0.1" min="0" max="25" placeholder="e.g. 5.5" value="${esc(ps.threePaMin)}" data-act="ps-3pa-min" aria-label="Custom minimum 3PA per game">
          </label>
          <label class="cks-field">
            <span>Max 3PA</span>
            <input type="number" step="0.1" min="0" max="25" placeholder="e.g. 9.0" value="${esc(ps.threePaMax)}" data-act="ps-3pa-max" aria-label="Custom maximum 3PA per game">
          </label>
        </div>
      ` : ''}
      <label class="cks-field" style="margin-top:8px;">
        <span>Min Last 10 Reb + Ast</span>
        <input type="number" step="0.5" min="0" max="35" placeholder="e.g. 8.5" value="${esc(ps.l10RaMin)}" data-act="ps-l10-ra" aria-label="Minimum Last 10 RA per game">
      </label>
      ${renderInfoDropdown(
        'f-3pa-info',
        '3PA vs 3PM',
        `<p>3PA = three-point shots attempted per game (10+ games). Shows volume separately from shooting %.</p>`,
        state.openDrops
      )}
    `;

    // 06 — Season top players
    const g6Html = `
      <div class="cks-preset-grid" role="group" aria-label="Season top players">
        ${SEASON_RANK_PRESETS.map(m => {
          const active = ps.leaderboard === m.code;
          const cnt = countPreviewMatches(ds, {}, { leaderboard: m.code });
          return `
            <button type="button" class="cks-preset-btn ${active ? 'is-active' : ''}" data-act="ps-leaderboard" data-code="${m.code}" aria-pressed="${active}">
              <span>${esc(m.label)}</span>
              <span class="cks-badge">${ds.psContext.statsAvailable ? cnt : '—'}</span>
            </button>
          `;
        }).join('')}
      </div>
      ${ps.leaderboard ? `
        <label class="cks-check-item ${ps.inspectTop50 ? 'is-checked' : ''}" style="margin-top:7px;">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-inspect-top50" ${ps.inspectTop50 ? 'checked' : ''}>
            <span>Show full list</span>
          </span>
        </label>
      ` : ''}
    `;

    // 07 — Sort results
    const g7Html = `
      <label class="cks-field">
        <span>Sort by</span>
        <select class="cks-select" data-act="sort-select" aria-label="Sort players by">
          ${[
            ['score:desc', 'Best score first'],
            ['score:asc', 'Lowest score first'],
            ['l10:desc', 'Most hits (Last 10)'],
            ['l10:asc', 'Fewest hits (Last 10)'],
            ['matchup:desc', 'Best matchup first'],
            ['matchup:asc', 'Toughest matchup first'],
            ['zones:desc', 'Best shot zones first'],
            ['pace:desc', 'Fastest pace first'],
            ['move:desc', 'Biggest pace boost'],
          ].map(([v, l]) => `<option value="${v}" ${`${state.sort}:${state.dir}` === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </label>
    `;

    return `
      ${renderDataQualityAlert(true)}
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

      ${renderSideAndPaceSection(ranked, true)}
      ${renderCollapsibleSection('s02', '07', 'Sort by', `${state.sort}:${state.dir}` !== 'score:desc', 's02', g7Html)}
      ${renderCollapsibleSection('s01', '01', 'Category', state.market !== 'all', 's01', g1Html)}
      ${renderCollapsibleSection('s04', '02', 'Playing time', Boolean(ps.minutesMin > 0 || ps.roleMode), 's04', g2Html)}
      ${renderCollapsibleSection('s05', '03', 'Under & tough D', Boolean(ps.underSignals || ps.hideRisingFromUnder || ps.toughMatchup || ps.underMinGp10 || ps.lowPer36), 's05', g3Html)}
      ${renderCollapsibleSection('s08', '04', 'Matchup & form', Boolean(state.match || state.zones || state.helps || state.aligned || state.hurts || state.form || state.full || state.only), 's08', g4Html)}
      ${renderCollapsibleSection('s07', '05', '3PA & Reb + Ast', Boolean(ps.threePaMode || String(ps.l10RaMin || '').trim()), 's07', g5Html)}
      ${renderCollapsibleSection('s03', '06', 'Season top players', Boolean(ps.leaderboard), 's03', g6Html)}
    `;
  }

  // PRO MODE FILTERS: 3D Category Tabs + Smart Paired Companion Filters + Crisp Simple English Labels
  function renderProFiltersHtml(ds, ranked, diagnostics) {
    const ps = state.ps;
    const conflicts = collectConflictExplanations(diagnostics, ranked.length, ds, false);

    // 01 — Category (3D Tabs + Paired Specialist Filters)
    const s01Html = renderCategory3dSection(ds, false);

    // 02 — Playing time & role changes (unified minutes + L5 delta group)
    const min27Cnt = countPreviewMatches(ds, {}, { minutesMin: 27 });
    const min30Cnt = countPreviewMatches(ds, {}, { minutesMin: 30 });
    const roleOpts = [
      ['rising', 'More min (+3)'],
      ['falling', 'Less min (-3)'],
      ['stable', 'Same min'],
      ['l5_28', 'Last 5: +28 min'],
    ];
    const s04Html = `
      <div class="cks-check-list">
        <label class="cks-check-item ${ps.minutesMin === 27 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-minutes" data-min="27" ${ps.minutesMin === 27 ? 'checked' : ''}>
            <span>+27 min</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min27Cnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.minutesMin === 30 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-minutes" data-min="30" ${ps.minutesMin === 30 ? 'checked' : ''}>
            <span>+30 min</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min30Cnt : '—'}</span>
        </label>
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
      </div>
      ${renderInfoDropdown(
        'pro-s04-info',
        'min = minutes per game',
        `<p>Uses exact unrounded season minutes per game (Total MIN ÷ GP). Last 5 uses each player’s 5 most recent verified appearances (DNPs excluded).</p>`,
        state.openDrops
      )}
    `;

    // 03 — Under Signals, Rising-Minute Guard & Tough Matchup (unified Under-hunting group)
    const underCnt = countPreviewMatches(ds, {}, { underSignals: true });
    const underIfSideUnderCnt = state.side === 'Over' ? countPreviewMatches(ds, { side: 'Under' }, { underSignals: true }) : underCnt;
    const hideRiseCnt = countPreviewMatches(ds, {}, { hideRisingFromUnder: true });
    const min10Cnt = countPreviewMatches(ds, {}, { underMinGp10: true });
    const toughCnt = countPreviewMatches(ds, {}, { toughMatchup: true });
    const lowP36Cnt = countPreviewMatches(ds, {}, { lowPer36: true });

    const s05Html = `
      <div class="cks-check-list">
        <label class="cks-check-item ${ps.underSignals ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="underSignals" ${ps.underSignals ? 'checked' : ''}>
            <span>-28 min (Under)</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? underCnt : '—'}</span>
        </label>
        ${state.side === 'Over' ? `
          <div class="cks-sub" style="padding:6px 9px;border-radius:8px;background:rgba(245,196,81,0.1);color:var(--cks-gold);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;">
            <span>Side is Over (${underIfSideUnderCnt} Under matches)</span>
            <button type="button" class="cks-btn cks-btn-sm" data-act="fix-side-under">Show Under</button>
          </div>
        ` : ''}
        <label class="cks-check-item ${ps.hideRisingFromUnder ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="hideRisingFromUnder" ${ps.hideRisingFromUnder ? 'checked' : ''}>
            <span>Hide rising min</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? hideRiseCnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.toughMatchup ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="toughMatchup" ${ps.toughMatchup ? 'checked' : ''}>
            <span>Tough defence</span>
          </span>
          <span class="cks-badge">${toughCnt}</span>
        </label>
        ${ps.toughMatchup ? `
          <label class="cks-field" style="margin:2px 0 4px;">
            <span>Defence tier (#1 = toughest)</span>
            <select class="cks-select" data-act="ps-tough-mode" aria-label="Tough Matchup tier">
              <option value="standard" ${ps.toughMode === 'standard' ? 'selected' : ''}>Top 8 defence (#1–#8)</option>
              <option value="expanded10" ${ps.toughMode === 'expanded10' ? 'selected' : ''}>Top 10 defence (#1–#10)</option>
              <option value="strict" ${ps.toughMode === 'strict' ? 'selected' : ''}>Strict (#1–#10 + pace + zones)</option>
            </select>
          </label>
        ` : ''}
        <label class="cks-check-item ${ps.underMinGp10 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="underMinGp10" ${ps.underMinGp10 ? 'checked' : ''}>
            <span>10+ games</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? min10Cnt : '—'}</span>
        </label>
        <label class="cks-check-item ${ps.lowPer36 ? 'is-checked' : ''}">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-toggle" data-key="lowPer36" ${ps.lowPer36 ? 'checked' : ''}>
            <span>Low per-36 (Bottom 25%)</span>
          </span>
          <span class="cks-badge">${ds.psContext.statsAvailable ? lowP36Cnt : '—'}</span>
        </label>
      </div>
      ${renderInfoDropdown(
        'pro-s05-info',
        'Opponent rank vs player production rank',
        `<p>Research view only: strictly Under props with unrounded season MPG &lt; 28.0 (players at 27.0–27.999 MPG can appear in both +27 min and -28 min).</p><p>Opponent Defensive Rank (#1 allows fewest) is distinct from Player Production Rank (#1 highest player total). Raw low totals are never auto-required to avoid double-counting playing time.</p>`,
        state.openDrops
      )}
    `;

    // 04 — Matchup, shot zones, pace & L10 form
    const s08Html = `
      <div class="cks-check-list">
        ${[
          ['aligned', 'Matchup + pace'],
          ['match', 'Good defence (DvP)'],
          ['zones', 'Good shot zones'],
          ['helps', 'Pace helps'],
          ['hurts', 'Pace hurts'],
          ['form', '60%+ hit (Last 10)'],
          ['full', 'Full 10 games'],
          ['only', 'Healthy only'],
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
    `;

    // 05 — Shooting volume (3PA/G) & Last 10 RA/G
    const tpaOpts = [
      ['6.0+', '+6.0 3PA'],
      ['6.5+', '+6.5 3PA'],
      ['under3.5', '-3.5 3PA'],
      ['custom', 'Custom 3PA'],
    ];
    const s07Html = `
      <div class="cks-check-list">
        ${tpaOpts.map(([val, lbl]) => {
          const active = ps.threePaMode === val;
          const cnt = countPreviewMatches(ds, {}, { threePaMode: val });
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
            <span>Min 3PA</span>
            <input type="number" step="0.1" min="0" max="25" placeholder="e.g. 5.5" value="${esc(ps.threePaMin)}" data-act="ps-3pa-min" aria-label="Custom minimum 3PA per game">
          </label>
          <label class="cks-field">
            <span>Max 3PA</span>
            <input type="number" step="0.1" min="0" max="25" placeholder="e.g. 9.0" value="${esc(ps.threePaMax)}" data-act="ps-3pa-max" aria-label="Custom maximum 3PA per game">
          </label>
        </div>
      ` : ''}
      <label class="cks-field" style="margin-top:8px;">
        <span>Min Last 10 RA/G</span>
        <input type="number" step="0.5" min="0" max="35" placeholder="e.g. 8.5" value="${esc(ps.l10RaMin)}" data-act="ps-l10-ra" aria-label="Minimum Last 10 RA per game">
      </label>
      ${renderInfoDropdown(
        'pro-s07-info',
        '3PA volume details',
        `<p>Uses official NBA.com three-point attempts (Total FG3A ÷ GP), independent of FG3M shooting percentage.</p>`,
        state.openDrops
      )}
    `;

    // 06 — Season top players (10 presets)
    const s03Html = `
      <div class="cks-preset-grid" role="group" aria-label="Season top players">
        ${SEASON_RANK_PRESETS.map(m => {
          const active = ps.leaderboard === m.code;
          const cnt = countPreviewMatches(ds, {}, { leaderboard: m.code });
          return `
            <button type="button" class="cks-preset-btn ${active ? 'is-active' : ''}" data-act="ps-leaderboard" data-code="${m.code}" aria-pressed="${active}">
              <span>${esc(m.label)}</span>
              <span class="cks-badge">${ds.psContext.statsAvailable ? cnt : '—'}</span>
            </button>
          `;
        }).join('')}
      </div>
      ${ps.leaderboard ? `
        <label class="cks-check-item ${ps.inspectTop50 ? 'is-checked' : ''}" style="margin-top:7px;">
          <span style="display:inline-flex;align-items:center;gap:10px;">
            <input type="checkbox" data-act="ps-inspect-top50" ${ps.inspectTop50 ? 'checked' : ''}>
            <span>Show full list</span>
          </span>
        </label>
      ` : ''}
    `;

    // 07 — Sort by
    const s02Html = `
      <label class="cks-field">
        <span>Sort by</span>
        <select class="cks-select" data-act="sort-select" aria-label="Sort props by">
          ${[
            ['score:desc', 'Best score first'],
            ['score:asc', 'Lowest score first'],
            ['move:desc', 'Biggest pace boost'],
            ['move:asc', 'Biggest pace drop'],
            ['l10:desc', 'Most hits (Last 10)'],
            ['l10:asc', 'Fewest hits (Last 10)'],
            ['matchup:desc', 'Best matchup first'],
            ['matchup:asc', 'Toughest matchup first'],
            ['zones:desc', 'Best shot zones first'],
            ['zones:asc', 'Worst shot zones first'],
            ['pace:desc', 'Fastest pace first'],
            ['pace:asc', 'Slowest pace first'],
          ].map(([v, l]) => `<option value="${v}" ${`${state.sort}:${state.dir}` === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </label>
    `;

    return `
      ${renderDataQualityAlert(false)}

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

      ${renderSideAndPaceSection(ranked, false)}
      ${renderCollapsibleSection('s02', '07', 'Sort by', `${state.sort}:${state.dir}` !== 'score:desc', 's02', s02Html)}
      ${renderCollapsibleSection('s01', '01', 'Category', state.market !== 'all', 's01', s01Html)}
      ${renderCollapsibleSection('s04', '02', 'Playing time', Boolean(ps.minutesMin > 0 || ps.roleMode), 's04', s04Html)}
      ${renderCollapsibleSection('s05', '03', 'Under Signals & tough matchups', Boolean(ps.underSignals || ps.hideRisingFromUnder || ps.toughMatchup || ps.underMinGp10 || ps.lowPer36), 's05', s05Html)}
      ${renderCollapsibleSection('s08', '04', 'Matchup & form', Boolean(state.aligned || state.helps || state.hurts || state.match || state.zones || state.only || state.form || state.full), 's08', s08Html)}
      ${renderCollapsibleSection('s07', '05', '3PA & Reb + Ast', Boolean(ps.threePaMode || String(ps.l10RaMin || '').trim()), 's07', s07Html)}
      ${renderCollapsibleSection('s03', '06', 'Season top players', Boolean(ps.leaderboard), 's03', s03Html)}
    `;
  }

  function renderViewsShortcutsSection(isBeginner) {
    const html = `
          <div class="cks-nav-list" role="tablist" aria-label="Board views">
            <button type="button" class="cks-nav-btn ${state.view === 'rankings' ? 'is-active' : ''}" data-act="set-view" data-view="rankings">
              <span>${isBeginner ? 'All Players' : 'Rankings'}</span><span class="cks-badge">${state.slate.props.length}</span>
            </button>
            <button type="button" class="cks-nav-btn ${state.view === 'movers' ? 'is-active' : ''}" data-act="set-view" data-view="movers">
              <span>${isBeginner ? 'Fast-Game Boosts' : 'Pace movers'}</span><span class="cks-badge">Δ</span>
            </button>
            <button type="button" class="cks-nav-btn ${state.view === 'mylist' ? 'is-active' : ''}" data-act="set-view" data-view="mylist">
              <span>${isBeginner ? 'Saved Players' : 'My Universal List'}</span><span class="cks-badge">${state.universalList.length}</span>
            </button>
            <button type="button" class="cks-nav-btn ${state.view === 'watchlist' ? 'is-active' : ''}" data-act="set-view" data-view="watchlist">
              <span>Watchlist ★</span><span class="cks-badge">${state.watchlist.size}</span>
            </button>
          </div>
      ${renderQuickStartBar(isBeginner)}
    `;
    return renderCollapsibleSection('s09', '', 'Views & shortcuts', state.view !== 'rankings', '', html);
  }

  function renderFiltersSectionsHtml(ds, ranked, diagnostics, isBeginner) {
    if (guestVisitor() && !guestPreview()) return '';
    const sections = renderKingQueenFilters() + renderViewsShortcutsSection(isBeginner) + (isBeginner
      ? renderBeginnerFiltersHtml(ds, ranked, diagnostics)
      : renderProFiltersHtml(ds, ranked, diagnostics));
    if (!guestPreview()) return sections;
    // Public filters mirror the free layout. Private actions remain unavailable.
    const preview = document.createElement('template');
    preview.innerHTML = sections;
    for (const field of preview.content.querySelectorAll('button,input,select,textarea')) {
      if (field.dataset.filter === 'kingSignal') continue;
      field.disabled = true;
      field.title = 'Sign in to use member filters';
    }
    return preview.innerHTML;
  }

  function renderInlineRailFilters(ds, ranked, diagnostics, totalActiveFilters, isBeginner) {
    if (state.filtersModalOpen && typeof window !== 'undefined' && window.innerWidth <= 1160) return '';
    return `
      <div class="cks-rail-filters" aria-label="Filters">
        <div class="cks-rail-head">
          <span>Filters${totalActiveFilters ? ` (${totalActiveFilters})` : ''}</span>
          ${totalActiveFilters || state.q || state.market !== 'all' ? `<button type="button" class="cks-th-btn" style="color:var(--cks-gold);" data-act="reset-filters">${isBeginner ? 'Clear filters' : 'Reset all'}</button>` : ''}
        </div>
        ${altSwitchOrCount(ranked.length, isBeginner)}
        <div class="cks-rail-filters-body">
          ${renderFiltersSectionsHtml(ds, ranked, diagnostics, isBeginner)}
        </div>
        <div class="cks-rail-footer">
          <button type="button" class="cks-btn cks-btn-sm" style="flex:1;" data-act="reset-filters">${isBeginner ? 'Clear filters' : 'Reset all'}</button>
          <button type="button" class="cks-btn cks-btn-sm cks-btn-gold" style="flex:1.25;" data-act="scroll-results">${isBeginner ? `Show ${ranked.length} results` : `Show ${ranked.length} props`}</button>
        </div>
      </div>
    `;
  }

  function renderFiltersModal(ds, ranked, diagnostics, totalActiveFilters, isBeginner) {
    if (!state.filtersModalOpen) return '';
    return `
      <div class="cks-modal-backdrop cks-filters-backdrop" data-act="backdrop-close" data-testid="ck-filters-backdrop">
        <div class="cks-modal cks-filters-dialog" role="dialog" aria-modal="true" aria-label="Filters" data-testid="ck-filters-dialog">
          <div class="cks-filters-dialog-head">
            <div>
              <strong>Filters${totalActiveFilters ? ` (${totalActiveFilters} active)` : ''}</strong>
              ${altSwitchOrCount(ranked.length, isBeginner)}
            </div>
            <button type="button" class="cks-btn cks-btn-sm" data-act="close-modals" data-testid="ck-filters-close">Close</button>
          </div>

          <div class="cks-filters-dialog-body" data-testid="ck-filters-dialog-body">
            ${renderFiltersSectionsHtml(ds, ranked, diagnostics, isBeginner)}
          </div>

          <div class="cks-filters-dialog-foot">
            <button type="button" class="cks-btn" data-act="reset-filters" data-testid="ck-filters-reset">${isBeginner ? 'Clear filters' : 'Reset all'}</button>
            <button type="button" class="cks-btn cks-btn-gold" data-act="close-modals" data-testid="ck-filters-show-results">${isBeginner ? `Show results (${ranked.length})` : `Show ${ranked.length} props`}</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildActiveFilterChips(now, isBeginner) {
    const chips = [];
    const ps = state.ps;
    if (state.game) {
      const gObj = state.slate.games.find(x => x.gameKey === state.game);
      chips.push({ kind: 'game', label: gObj?.label || state.game });
    }
    if (ps.todayOnly) chips.push({ kind: 'ps:todayOnly', label: 'Today’s slate' });
    if (state.market !== 'all') {
      const mObj = CK_MARKETS.find(m => m.id === state.market);
      chips.push({
        kind: 'market',
        label: isBeginner ? beginnerMarketLabel(state.market, mObj?.label) : mObj?.label || state.market,
      });
    }
    if (state.q.trim()) chips.push({ kind: 'q', label: `Search: "${state.q.trim()}"` });
    if (ps.leaderboard) {
      chips.push({
        kind: 'ps:leaderboard',
        label: seasonRankLabel(ps.leaderboard),
      });
    }
    if (ps.minutesMin === 27 || ps.minutesMin === 30) {
      chips.push({
        kind: 'ps:minutesMin',
        label: isBeginner ? `Plays ${ps.minutesMin}+ min/game` : `${ps.minutesMin}+ MPG`,
      });
    }
    if (ps.underSignals) {
      chips.push({
        kind: 'ps:underSignals',
        label: isBeginner ? 'Under 28 min/game (Under)' : 'Under 28 MPG · Under Signals',
      });
    }
    if (ps.underMinGp10) chips.push({ kind: 'ps:underMinGp10', label: isBeginner ? '10+ games played' : '10+ Season GP' });
    if (ps.toughMatchup) {
      const tier = ps.toughMode === 'strict' ? 'Strict #1–#10' : ps.toughMode === 'expanded10' ? '#1–#10' : '#1–#8';
      chips.push({
        kind: 'ps:toughMatchup',
        label: isBeginner ? `Strong opponent defence (${tier})` : `Tough Matchup (${tier})`,
      });
    }
    if (ps.lowPer36) chips.push({ kind: 'ps:lowPer36', label: isBeginner ? 'Lower per-minute rate' : 'Low Per-36 (Bottom 25%)' });
    if (ps.roleMode) {
      const roleLabels = isBeginner
        ? {
            rising: 'Playing more minutes recently',
            falling: 'Playing fewer minutes recently',
            stable: 'Steady playing time',
            l5_28: 'Last 5 games ≥ 28 min',
          }
        : {
            rising: 'Role Rising (+3.0+ MPG)',
            falling: 'Role Falling (−3.0− MPG)',
            stable: 'Stable Minutes (±3.0 MPG)',
            l5_28: 'Last 5 MPG ≥ 28',
          };
      chips.push({ kind: 'ps:roleMode', label: roleLabels[ps.roleMode] || ps.roleMode });
    }
    if (ps.hideRisingFromUnder) chips.push({ kind: 'ps:hideRisingFromUnder', label: isBeginner ? 'Hide rising-minute players' : 'Hide Rising Minutes' });
    if (ps.threePaMode) {
      const tpaLabel =
        ps.threePaMode === 'custom'
          ? `${isBeginner ? '3-pt attempts' : '3PA/G'}: ${ps.threePaMin || '0'}–${ps.threePaMax || '∞'}`
          : `${isBeginner ? '3-pt attempts' : '3PA/G'}: ${ps.threePaMode === 'under3.5' ? '< 3.5' : ps.threePaMode}`;
      chips.push({ kind: 'ps:threePaMode', label: tpaLabel });
    }
    if (String(ps.l10RaMin || '').trim() !== '' && Number(ps.l10RaMin) > 0) {
      chips.push({ kind: 'ps:l10RaMin', label: isBeginner ? `Last 10 Reb+Ast ≥ ${ps.l10RaMin}` : `L10 RA ≥ ${ps.l10RaMin}/G` });
    }
    if (state.queenSignal) chips.push({ kind: 'flag:queenSignal', label: canSeePremium() ? 'Queen Alt Lines' : 'Queen Signals' });
    if (state.reboundSignal) chips.push({ kind: 'flag:reboundSignal', label: 'Rebound Signal' });
    if (state.blockSignal) chips.push({ kind: 'flag:blockSignal', label: 'Block Signal' });
    if (state.stealSignal) chips.push({ kind: 'flag:stealSignal', label: 'Steal Signal' });
    if (state.kingSignal) chips.push({ kind: 'flag:kingSignal', label: 'King Props' });
    if (state.threePmSignal) chips.push({ kind: 'flag:threePmSignal', label: '🏀 3PM Signal' });
    if (state.arSignal) chips.push({ kind: 'flag:arSignal', label: 'A+R Signal' });
    const flagLabels = isBeginner
      ? [
          ['aligned', 'Defence + game speed help'],
          ['helps', 'Game speed helps'],
          ['hurts', 'Game speed hurts'],
          ['match', 'Opponent defence helps'],
          ['zones', 'Shot locations help'],
          ['only', 'Healthy players only'],
          ['form', '60%+ recent target hits'],
          ['full', '10-game history'],
        ]
      : [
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

  function gamePickPanel() { return ''; }
  function formatCardDecimalOdds(row) {
    const raw = row?.decimalOdds;
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 1) return '';
    return `$${raw.toFixed(2)}`;
  }
  function renderProTableRow(r, selected, locallyQualifiedKing) {
    const b = r.breakdown;
    const inList = slipCtrl.has(r);
    const starred = state.watchlist.has(r.id);
    const dvpTone = !r.dvpRank ? 'cks-neu' : b.defensePts > 0 ? 'cks-pos' : b.defensePts < 0 ? 'cks-neg' : 'cks-neu';
    const zoneTone = b.zonesSkipped || !b.zonesAvailable ? 'cks-neu' : b.zonePts > 0.05 ? 'cks-pos' : b.zonePts < -0.05 ? 'cks-neg' : 'cks-neu';
    const paceTone = !b.paceAvailable ? 'cks-neu' : b.pacePts > 0.05 ? 'cks-pos' : b.pacePts < -0.05 ? 'cks-neg' : 'cks-neu';
    const priceLabel = formatCardDecimalOdds(r);
    const rowContextHtml = renderNbaRowContext(r, state.ps);
    return `
      <tr class="cks-row ${r.isKingSignal ? 'is-king-signal' : ''} ${selected?.id === r.id ? 'is-selected' : ''}" data-act="select-row" data-id="${esc(r.id)}">
        <td style="white-space:nowrap;">
          <span class="cks-neu">${r.displayRank}</span>
          ${memberActions() ? `<button type="button" class="cks-star ${starred ? 'is-on' : ''}" data-act="star" data-id="${esc(r.id)}" aria-label="Star ${esc(r.player)}">${starred ? '★' : '☆'}</button>` : ''}
        </td>
        <td>
          <div class="cks-player-cell">
            ${withQualifiedKingPortrait(renderPlayerAvatar(r, '', 'pro-desktop-row'), locallyQualifiedKing && r.isKingSignal === true ? CK_QUALIFIED_KING_MURAL : '')}
            <div>
              <div class="cks-player-name">
                <span>${`<button type="button" class="cks-pro-name-link cks-prop-player-label" data-act="view-details" data-id="${esc(r.id)}" aria-label="View details for ${esc(r.player)}">${esc(r.player)}</button>`}</span>
                <small class="cks-neu">${esc(teamCityName(r.team))}</small>
                ${r.questionable ? '<span class="cks-q-badge" title="Questionable on the injury report">Questionable</span>' : ''}
                ${r.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
              </div>
              <div class="cks-prop-line">
                <span class="${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${r.side === 'under' ? 'U' : 'O'}</span>
                ${r.line} ${esc(r.marketLabel)}
                ${priceLabel ? ` · <b>${proOddsHtml(r, priceLabel)}</b>` : ''}
              </div>
              ${rowAltLine(r)}
              ${rowContextHtml}
            </div>
          </div>
        </td>
        <td><span class="${dvpTone}" data-ck-indicator="${propIndicatorTone(b.defenseAvailable, b.defensePts)}">${r.opp ? `${esc(r.opp)} ` : ''}${dvpMark(r.dvpRank)}</span></td>
        <td><span class="${zoneTone}">${b.zonesSkipped ? '<span aria-hidden="true">N/A</span><span class="cks-sr-only">Shot zones not applicable to this market</span>' : !b.zonesAvailable ? 'Unavailable' : fmtSigned(b.zonePts)}</span></td>
        <td><span class="${paceTone}" data-ck-indicator="${propIndicatorTone(state.includePace && b.paceAvailable, b.pacePts, 0.05)}">${!b.paceAvailable ? '—' : fmtSigned(b.pacePts)}</span></td>
        <td>${fmtRankDelta(r.rankDelta)}</td>
        <td style="text-align:right;">
          ${renderCardScore(r.score)}
        </td>
        <td class="cks-table-card-actions">
          <div class="cks-card-actions">
            ${renderCardZonesButton(r)}
            ${memberActions() ? `<button type="button" class="cks-btn cks-btn-sm cks-compact-slip ${inList ? 'cks-btn-green' : ''}" data-act="toggle-list" data-id="${esc(r.id)}">
              ${inList ? '✓ In Slip' : '+ Add'}
            </button>` : ''}
          </div>
        </td>
      </tr>
    `;
  }

  function renderProMobileCard(r, selected, locallyQualifiedKing) {
    const b = r.breakdown;
    const inList = slipCtrl.has(r);
    const priceLabel = formatCardDecimalOdds(r) || 'No price';
    const rowContextHtml = renderNbaRowContext(r, state.ps, true);
    const cardTeamColor = NBA_TEAM_COLORS[String(r.team || '').toUpperCase()] || '#7c3aed';
    const heatPct = Number.isFinite(r.score) ? Math.max(0, Math.min(100, r.score)) : null;
    const heatTone = heatPct == null ? 'unknown' : heatPct > 60 ? 'green' : heatPct >= 50 ? 'amber' : 'red';
    return `
      <article class="cks-mcard ${r.isKingSignal ? 'is-king-signal' : ''} ${selected?.id === r.id ? 'is-selected' : ''}" data-act="view-details" data-id="${esc(r.id)}" style="--card-team:${esc(cardTeamColor)};">
        <div class="cks-card-teamhead" data-testid="ck-card-teamhead">
          <strong>${esc(teamCityName(r.team))}</strong>
          <span class="cks-rank-pill">${rankArt(r.displayRank, heatTone === 'green' ? 'good' : heatTone === 'red' ? 'bad' : 'mid')}</span>
        </div>
        ${r.isPinnedTopGroup ? `
          <div class="cks-pinned-strip">
            <span class="cks-pinned-checks">${renderCompactCardChecks(r.topGroup?.passedChecks || [])}</span>
          </div>
        ` : ''}
        <div class="cks-mcard-top">
          <div class="cks-player-cell">
            ${withQualifiedKingPortrait(renderPlayerAvatar(r, '', 'pro-mobile-card'), locallyQualifiedKing && r.isKingSignal === true ? CK_QUALIFIED_KING_MURAL : '')}
            <div>
              <div class="cks-player-name">
                <span class="cks-prop-player-label">${esc(r.player)}</span>
                ${r.questionable ? '<span class="cks-q-badge" title="Questionable on the injury report">Questionable</span>' : ''}
                ${r.coinEligible ? '<span class="cks-coin-tag">Coins</span>' : ''}
              </div>
              <div class="cks-prop-line">
                <span class="${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${r.side === 'under' ? 'Under' : 'Over'} ${r.line}</span>
                ${esc(r.marketLabel)} · <b>${proOddsHtml(r, priceLabel)}</b>
                ${rowAltLine(r)}
              </div>
              ${rowContextHtml}
            </div>
          </div>
        </div>
        <div class="cks-mcard-metrics">
          <span>DvP: <b data-ck-indicator="${propIndicatorTone(b.defenseAvailable, b.defensePts)}">${dvpMark(r.dvpRank)}</b></span>
          <span>Zones: <b class="${!b.zonesSkipped && b.zonesAvailable && b.zonePts > 0.05 ? 'cks-pos' : b.zonePts < -0.05 ? 'cks-neg' : 'cks-neu'}">${b.zonesSkipped ? '<span aria-hidden="true">N/A</span><span class="cks-sr-only">Shot zones not applicable to this market</span>' : !b.zonesAvailable ? 'Unavailable' : fmtSigned(b.zonePts)}</b></span>
          <span>Pace: <b data-ck-indicator="${propIndicatorTone(state.includePace && b.paceAvailable, b.pacePts, 0.05)}">${b.paceAvailable ? fmtSigned(b.pacePts) : '—'}</b></span>
        </div>
        ${renderCardScore(r.score)}
        ${renderThingsToKnow(r, true)}
        <div class="cks-mcard-actions cks-card-actions">
          ${renderCardZonesButton(r)}
          ${memberActions() ? `<button type="button" class="cks-btn cks-btn-touch cks-compact-slip ${inList ? 'cks-btn-green' : 'cks-btn-gold'}" data-act="toggle-list" data-id="${esc(r.id)}">
            ${inList ? '✓ In Slip' : '<span class="cks-plus">+</span> Add to Slip'}
          </button>` : ''}
        </div>
      </article>
    `;
  }

  function render() {
    if (disposed) return;
    syncWelcomePopup();

    clampGuestBoardState();
    captureOpenDrops();
    state.mode = getExperienceMode();
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 760;
    const showBeginnerCards = state.mode === 'beginner';
    const isBeginner = showBeginnerCards && !isMobileViewport;

    // Separate Postgame Prop Scorecard sub-page (reachable from Court Kings without adding a main nav tab)
    if (state.subPage === 'scorecard') {
      if (state.mobileDrawerOpen) closeMobileDrawer({ restoreHistory: false, renderAfterClose: false });
      welcomeEl.innerHTML = '';
      headerEl.hidden = true;
      filtersPortalEl.innerHTML = '';
      stablePortal.reset();
      stableBody.reset();
      const html = renderPropScorecardHtml({
        scorecardData: state.scorecardData,
        loading: state.scorecardLoading,
        error: state.scorecardError,
        tab: state.scorecardTab,
        gradeFilter: state.scorecardGrade,
        selectedWeek: state.resultsWeek,
        selectedDate: state.scorecardDate,
        selectedSignal: state.scorecardSignal,
        isBeginner,
        week: guestVisitor() ? null : state.scorecardWeek,
      });
      if (html !== lastScorecardHtml) {
        lastScorecardHtml = html;
        bodyEl.innerHTML = html;
      }
      return;
    }
    lastScorecardHtml = '';
    headerEl.hidden = false;

    const targetScrollY =
      state.filtersScrollY !== null
        ? state.filtersScrollY
        : typeof window !== 'undefined'
          ? window.scrollY
          : 0;
    const prevBodyHeight = bodyEl.offsetHeight;
    if (prevBodyHeight > 0) bodyEl.style.minHeight = `${prevBodyHeight}px`;

    // Preserve active numeric filter input focus & cursor position
    const activeEl = document.activeElement;
    const preserveInputAct =
      activeEl &&
      (bodyEl.contains(activeEl) || filtersPortalEl.contains(activeEl)) &&
      ['ps-3pa-min', 'ps-3pa-max', 'ps-l10-ra'].includes(activeEl.dataset?.act)
        ? { act: activeEl.dataset.act, start: activeEl.selectionStart }
        : null;
    const modalScrollEl =
      filtersPortalEl.querySelector('.cks-filters-dialog-body') ||
      filtersPortalEl.querySelector('.cks-modal') ||
      bodyEl.querySelector('.cks-filters-dialog-body') ||
      bodyEl.querySelector('.cks-modal');
    const prevModalScroll = modalScrollEl ? modalScrollEl.scrollTop : 0;
    const priorBreakdown = filtersPortalEl.querySelector('.cks-breakdown-royal.is-mobile-open') || bodyEl.querySelector('.cks-grid > .cks-breakdown-royal');
    const priorBreakdownId = priorBreakdown?.dataset?.prop;
    const priorBreakdownScroll = priorBreakdown?.scrollTop || 0;
    const priorControl = priorBreakdown?.contains(activeEl) ? activeEl : null;
    const priorAction = priorControl?.dataset?.act;
    const restoreBreakdownControl = ({
      'pick-log': 'idx', 'pick-court-zone': 'zone', 'star': 'id', 'toggle-list': 'id',
      'close-drawer': 'act'
    })[priorAction];

    renderWelcomeBanner();

    const ds = prepareBoardDataset();
    const { ranked, diagnostics } = activeRankedRows(ds);
    const pinByDefault = (state.view === 'rankings' && state.sort === 'score' && state.dir === 'desc') || state.kingSignal;
    const partitioned = partitionPregameTopGroup(ranked, {
      includePace: state.includePace,
      slateStale: Boolean(state.slate?.stale),
      pinByDefault,
    });
    const orderedRows = pinByDefault
      ? [...pinKingSignal(partitioned.pinned, ds.kingIds), ...pinKingSignal(partitioned.remaining, ds.kingIds)]
      : partitioned.ordered;
    const visible = orderedRows.slice(0, state.visibleLimit);
    const uniquePlayers = new Set(orderedRows.map(r => r.playerKey || r.player)).size;

    const explicitSelection = orderedRows.find(r => r.id === state.explicitSelectedId);
    if (!explicitSelection) state.explicitSelectedId = null;
    const selected = explicitSelection || (isMobileViewport
      ? orderedRows.find(r => r.id === state.selectedId) || orderedRows[0] || null
      : resolveDefaultProp(visible, ds.kingIds));
    if (state.selectedId !== selected?.id) {
      state.selectedId = selected?.id ?? null;
      state.pickedLogIndex = 0;
      state.pickedZoneId = null;
    }
    if (!selected && state.mobileDrawerOpen) closeMobileDrawer({ renderAfterClose: false });

    const baseFilterCount = [
      state.queenSignal, state.reboundSignal, state.blockSignal, state.stealSignal, state.kingSignal, state.aligned, state.helps, state.hurts, state.match,
      state.zones, state.only, state.form, state.cushion, state.full, Boolean(state.game),
    ].filter(Boolean).length;
    const psFilterCount = countActivePlayerStatsFilters(state.ps);
    const activeFilterCount = baseFilterCount + psFilterCount;

    // Sync Top Bar controls
    for (const b of headerEl.querySelectorAll('[data-act="set-mode"]')) {
      const on = b.dataset.mode === state.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const topFiltersBtn = headerEl.querySelector('[data-role="top-filters-btn"]');
    if (topFiltersBtn) {
      topFiltersBtn.textContent = activeFilterCount ? `Filters (${activeFilterCount})` : 'Filters';
      topFiltersBtn.classList.toggle('is-active', activeFilterCount > 0 || state.filtersModalOpen);
    }
    const topLeadersBtn = headerEl.querySelector('[data-role="top-leaders-btn"]');
    if (topLeadersBtn) {
      topLeadersBtn.classList.toggle('is-active', state.ps.leaderboard === 'PTS');
      topLeadersBtn.setAttribute('aria-pressed', String(state.ps.leaderboard === 'PTS'));
    }
    const searchInput = headerEl.querySelector('[data-act="search"]');
    if (searchInput) {
      searchInput.placeholder = 'Search Players';
      if (document.activeElement !== searchInput && searchInput.value !== state.q) {
        searchInput.value = state.q;
      }
    }

    // Centered 3D Game Cards with NBA Team Colors, Crown-Basketball Emblem & Neon Green Hoop 3D Art (#61 & #62)
    const topGamesEl = headerEl.querySelector('[data-role="top-games-list"]');
    if (topGamesEl) {
      topGamesEl.innerHTML = state.slate.games.length
        ? state.slate.games
            .map(g => {
              const p = state.paceWindow === 5 ? g.paceL5 : g.paceL10;
              const pCount = typeof g.propCount === 'number' ? `${g.propCount} ${isBeginner ? 'targets' : 'props'}` : `L${state.paceWindow}`;
              const awayColor = NBA_TEAM_COLORS[String(g.away || '').toUpperCase()] || '#5A2D81';
              const homeColor = NBA_TEAM_COLORS[String(g.home || '').toUpperCase()] || '#007AC1';
              return `
                <button
                  type="button"
                  class="cks-game-card ${state.game === g.gameKey ? 'is-active' : ''}"
                  style="--cks-away-color:${awayColor};--cks-home-color:${homeColor};"
                  data-act="pick-game"
                  data-game="${esc(g.gameKey)}"
                  data-testid="ck-3d-game-card"
                >
                  ${renderNeonHoop3dArt()}
                  <div class="cks-game-head-centered">
                    ${renderCrownBasketballIcon('cks-game-crown-icon')}
                    <span>${esc(fmtTipTime(g.tipISO))}</span>
                  </div>
                  <div class="cks-game-matchup-centered">
                    <span class="cks-team-badge is-away">${esc(g.away)}</span>
                    <small class="cks-vs-tag">VS</small>
                    <span class="cks-team-badge is-home">${esc(g.home)}</span>
                  </div>
                  <div class="cks-game-pace-centered">
                    <span>${isBeginner ? 'Speed' : 'Pace'} <b>${p?.game != null ? p.game.toFixed(1) : '—'}</b></span>
                    <span class="cks-game-pcount">${esc(pCount)}</span>
                  </div>
                </button>
              `;
            })
            .join('')
        : `<div class="cks-sub" style="padding:4px 0;text-align:center;width:100%;">Upcoming NBA games appear here automatically as schedules post.</div>`;
    }

    const unavailable = !state.loading && !state.error && !visible.length && (state.kingSignal || state.queenSignal);
    const savedKing = state.kingSignal && !guestVisitor() && canSeePremium() && !state.loading && !state.error
      ? renderSavedKingPending(state.scorecardWeek?.kingHistory, formatEtSlateDate(ds.now.getTime()), orderedRows, unavailable)
      : '';
    const activeChips = unavailable ? [] : buildActiveFilterChips(ds.now, isBeginner);
    const conflicts = collectConflictExplanations(diagnostics, orderedRows.length, ds, isBeginner);

    stableBody.render(`
      <div class="cks-grid ${showBeginnerCards ? 'is-beginner' : ''}">
        <!-- Left Navigation & Zero-Scrollbar Simple-English / Pro Filters Rail -->
        <aside class="cks-rail" aria-label="Court Kings views and filters">
          ${PUBLIC_PAGE ? '' : renderInlineRailFilters(ds, orderedRows, diagnostics, activeFilterCount, isBeginner)}
        </aside>

        <!-- Center Scored Prop Board -->
        <section class="cks-main" aria-label="NBA player research results">
          ${gamePickPanel(orderedRows)}
          ${state.market === 'ra' ? `
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;font-size:0.77rem;">
              <span class="cks-neu">${isBeginner ? 'Last 10 games Rebounds + assists:' : 'Reb + Ast optional filter:'}</span>
              ${[['', 'All'], ['6', '6.0+ per game'], ['8', '8.0+ per game'], ['10', '10.0+ per game']]
                .map(
                  ([val, lbl]) => `
                <button type="button" class="cks-btn cks-btn-sm ${String(state.ps.l10RaMin || '') === val ? 'is-active' : ''}" data-act="ps-ra-chip" data-val="${val}">${lbl}</button>
              `
                )
                .join('')}
            </div>
          ` : ''}

          ${renderDataQualityAlert(isBeginner)}

          ${state.ps.leaderboard ? `
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;">
              <button type="button" class="cks-btn cks-btn-sm ${state.ps.inspectTop50 ? 'is-active' : ''}" data-act="toggle-inspect-top50">
                ${state.ps.inspectTop50 ? 'Hide list' : `Show list: ${esc(seasonRankLabel(state.ps.leaderboard))}`}
              </button>
            </div>
          ` : ''}

          ${activeChips.length ? `
            <div class="cks-active-chips" aria-label="Active filters">
              ${activeChips.map(c => `<button type="button" class="cks-active-chip" data-act="remove-chip" data-chip="${esc(c.kind)}"><span>${c.kind === 'flag:kingSignal' ? CK_KING_CROWN_SVG + ' ' : ''}${esc(c.label)}</span><span aria-hidden="true">✕</span></button>`).join('')}
              <button type="button" class="cks-active-chip is-reset" data-act="reset-filters">${isBeginner ? 'Clear filters' : 'Clear all'}</button>
            </div>
          ` : ''}

          ${renderInlineTop50Panel(ds, isBeginner)}

          ${savedKing}

          ${!state.includePace ? `<p class="cks-sub" style="margin:0 0 10px;color:var(--cks-gold);">Scores currently exclude game speed.</p>` : ''}

          ${state.loading ? `
            <div class="cks-card-box"><p role="status" style="margin:0;">Loading Court Kings player statistics…</p></div>
          ` : state.error ? `
            <div class="cks-card-box"><p role="alert" style="margin:0;color:var(--cks-red);">${esc(state.error)}</p></div>
          ` : unavailable && state.kingSignal && !canSeePremium() ? `
            ${renderKingMembershipCard()}
          ` : unavailable ? `
            <div role="status" data-testid="ck-props-unavailable" style="display:grid;place-items:center;padding:12px 0;">
              <img src="/court-kings/scorecard-art/${state.kingSignal ? 'King' : 'Queen'}-Unavailable.webp"
                alt="${state.kingSignal ? 'Court-Kingz Props unavailable' : canSeePremium() ? 'Queen Alt Lines unavailable' : 'Queen Signals unavailable'}"
                style="display:block;width:min(100%,680px);height:auto;max-height:clamp(220px,40vh,410px);object-fit:contain;">
            </div>
          ` : !visible.length ? `
            <div class="cks-card-box">
              <p style="margin:0 0 8px;font-weight:600;">${isBeginner ? 'No players match your selected filters right now.' : 'No props match your active filters right now.'}</p>
              ${conflicts.length ? conflicts.map(c => `
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin:0 0 8px;font-size:0.81rem;color:var(--cks-gold);">
                  <span>${esc(c.text)}</span>
                  ${c.act ? `<button type="button" class="cks-btn cks-btn-sm" data-act="${esc(c.act)}" ${c.sec ? `data-sec="${esc(c.sec)}"` : ''}>${esc(c.btn)}</button>` : ''}
                </div>
              `).join('') : `<p class="cks-sub" style="margin:0 0 10px;">${state.slate.props.length === 0 ? 'No active pre-game NBA targets are posted yet for this window. Court Kings refreshes automatically every 15 minutes as the next NBA schedule opens.' : 'Clear filters or switch Over / Under / Both to see all available players.'}</p>`}
              ${activeFilterCount || state.q || state.market !== 'all' || state.view !== 'rankings' ? `<button type="button" class="cks-btn cks-btn-sm" data-act="reset-filters">${isBeginner ? 'Clear filters' : 'Reset filters'}</button>` : ''}
            </div>
          ` : showBeginnerCards ? `
            <!-- BEGINNER MODE: Clean 3D Guided Player Cards -->
            <div data-testid="ck-beginner-results">
              <div class="cks-bcard-grid">
                  ${visible.map(r => renderBeginnerCard(r, selected, ds.kingIds.has(r.id))).join('')}
                </div>
            </div>

            ${orderedRows.length > state.visibleLimit ? `
              <div style="margin-top:12px;text-align:center;">
                <button type="button" class="cks-btn cks-btn-touch" data-act="show-more">Show more players (${orderedRows.length - state.visibleLimit} remaining)</button>
              </div>
            ` : ''}
          ` : `
            <!-- PRO MODE: Desktop Dense Statistical Table -->
            <div class="cks-table-wrap" data-testid="ck-pro-table">
              <table class="cks-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player &amp; Line</th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="matchup">Matchup ${state.sort === 'matchup' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="zones">Zones ${state.sort === 'zones' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="pace">Pace ${state.sort === 'pace' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th><button type="button" class="cks-th-btn" data-act="sort-col" data-col="move">Rank Δ ${state.sort === 'move' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th style="text-align:right;"><button type="button" class="cks-th-btn" data-act="sort-col" data-col="score">Score ${state.sort === 'score' ? (state.dir === 'asc' ? '↑' : '↓') : ''}</button></th>
                    <th class="cks-table-card-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${visible.map(r => renderProTableRow(r, selected, ds.kingIds.has(r.id))).join('')}
                </tbody>
              </table>
            </div>

            <!-- PRO MODE: Mobile App Touch Card Stack -->
            <div class="cks-mobile-cards">
              ${visible.map(r => renderProMobileCard(r, selected, ds.kingIds.has(r.id))).join('')}
            </div>

            ${orderedRows.length > state.visibleLimit ? `
              <div style="margin-top:12px;text-align:center;">
                <button type="button" class="cks-btn cks-btn-touch" data-act="show-more">Show more props (${orderedRows.length - state.visibleLimit} remaining)</button>
              </div>
            ` : ''}
          `}
        </section>

        <!-- Right Prop Breakdown Drawer (Pro desktop). Beginner opens the same panel as a popup. -->
        ${isBeginner ? '' : `<aside class="cks-drawer cks-breakdown-royal" aria-label="Prop breakdown" data-prop="${esc(selected?.id)}">
          ${renderBreakdownPanel(selected, isBeginner)}
        </aside>`}
      </div>
    `, { keep: isBeginner || priorBreakdownId === String(selected?.id ?? '') });

    const hostApp = container.closest?.('[data-ck-appearance]')?.getAttribute('data-ck-appearance');
    if (hostApp) filtersPortalEl.setAttribute('data-ck-appearance', hostApp);
    else filtersPortalEl.removeAttribute('data-ck-appearance');

    stablePortal.render(`
      ${renderFiltersModal(ds, orderedRows, diagnostics, activeFilterCount, isBeginner)}

      ${state.mobileDrawerOpen && selected ? `
        <div class="cks-breakdown-backdrop" data-act="close-drawer" aria-hidden="true"></div>
        <aside class="cks-drawer is-mobile-open cks-breakdown-royal" data-prop="${esc(selected.id)}" data-mobile-swipe-drawer="1" aria-label="Prop breakdown" role="dialog" aria-modal="true">
          ${renderBreakdownPanel(selected, isBeginner)}
        </aside>
      ` : ''}

      ${state.guideModalOpen ? `
        <div class="cks-modal-backdrop" data-act="backdrop-close">
          <div class="cks-modal" role="dialog" aria-modal="true" aria-label="Court Kings scoring guide">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong>${isBeginner ? 'How Court Kingz Works (Simple Guide)' : 'How Court Kings 0–100 Scoring Works'}</strong>
              <button type="button" class="cks-btn cks-btn-sm" data-act="close-modals">Close</button>
            </div>
            <p class="cks-sub" style="line-height:1.55;">
              ${isBeginner
                ? 'Every player target starts at a neutral <b>50.0</b> and adjusts up or down using four verified NBA factors. <b>It is a research indicator—never a percentage chance of winning</b>—and bookmaker odds never change the score.'
                : 'Every prop starts at <b>50.0</b> (neutral) and adds four verified NBA matchup factors. <b>Betting odds never affect the score</b>—use the score to spot theoretical matchup + pace edges, then check prices separately.'}
            </p>
            <ul class="cks-waterfall" style="margin:12px 0;">
              <li><span>1. ${isBeginner ? 'How the opponent defends similar players' : 'Defense vs Position (DvP)'}</span><b>Up to ±20 pts</b></li>
              <li><span>2. ${isBeginner ? 'Where the player takes their shots' : 'Attempt-Weighted Shot Zones'}</span><b>Up to ±8 pts</b></li>
              <li><span>3. ${isBeginner ? 'Last 10 games performance' : 'Recent L10 Form (shrunk for small n)'}</span><b>Up to ±16 pts</b></li>
              <li><span>4. ${isBeginner ? 'How fast both teams play' : 'Matchup Pace Delta (L10 or L5)'}</span><b>Up to ±6 pts</b></li>
            </ul>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;">
              <button type="button" class="ckx-what-btn" data-ckx-open-glossary>Open full Basketball Glossary</button>
              <button type="button" class="cks-btn cks-btn-sm cks-btn-gold" data-act="close-modals">Got it</button>
            </div>
          </div>
        </div>
      ` : ''}
    `);

    const nextModalEl =
      filtersPortalEl.querySelector('.cks-filters-dialog-body') ||
      filtersPortalEl.querySelector('.cks-modal') ||
      bodyEl.querySelector('.cks-filters-dialog-body') ||
      bodyEl.querySelector('.cks-modal');
    if (nextModalEl && prevModalScroll > 0) nextModalEl.scrollTop = prevModalScroll;
    const nextBreakdown = filtersPortalEl.querySelector('.cks-breakdown-royal.is-mobile-open') || bodyEl.querySelector('.cks-grid > .cks-breakdown-royal');
    if (priorBreakdownId && nextBreakdown?.dataset.prop === priorBreakdownId) {
      nextBreakdown.scrollTop = priorBreakdownScroll;
      if (restoreBreakdownControl) {
        const key = restoreBreakdownControl;
        [...nextBreakdown.querySelectorAll('[data-act]')].find(el =>
          el.dataset.act === priorAction && el.dataset[key] === priorControl.dataset[key]
        )?.focus({ preventScroll: true });
      }
    }
    if (preserveInputAct) {
      const targetInput =
        filtersPortalEl.querySelector(`.cks-filters-dialog [data-act="${preserveInputAct.act}"]`) ||
        filtersPortalEl.querySelector(`[data-act="${preserveInputAct.act}"]`) ||
        bodyEl.querySelector(`.cks-filters-dialog [data-act="${preserveInputAct.act}"]`) ||
        bodyEl.querySelector(`[data-act="${preserveInputAct.act}"]`);
      if (targetInput) {
        targetInput.focus({ preventScroll: true });
        if (typeof preserveInputAct.start === 'number' && targetInput.setSelectionRange) {
          try {
            targetInput.setSelectionRange(preserveInputAct.start, preserveInputAct.start);
          } catch {}
        }
      }
    }
    if (typeof window !== 'undefined' && Math.abs(window.scrollY - targetScrollY) > 1) {
      window.scrollTo(0, targetScrollY);
    }
    bodyEl.style.minHeight = '';
  }

  const SLATE_SESSION_KEY = 'ck.board.slateCache.v1';
  const STATS_SESSION_KEY = 'ck.board.statsCache.v1';

  function hydrateSessionCache() {
    try {
      // A previous account's slate must never appear before server authorization.
      sessionStorage.removeItem(SLATE_SESSION_KEY);
      const rawStats = sessionStorage.getItem(STATS_SESSION_KEY);
      if (rawStats) {
        const parsed = JSON.parse(rawStats);
        if (parsed?.data?.players?.length && Date.now() - (parsed.at || 0) < 60 * 60_000) {
          state.statsData = parsed.data;
        }
      }
    } catch {}
  }

  hydrateSessionCache();

  // Nothing new came in. The cards are drawn again only when the clock changes them: a card goes when its game starts. Every five minutes to be sure.
  let drawnFor = '', drawnAt = 0;
  function drawNow() {
    drawnFor = moment(state.slate, formatEtSlateDate);
    drawnAt = Date.now();
    render();
  }
  function stillTheSame() {
    if (moment(state.slate, formatEtSlateDate) !== drawnFor || Date.now() - drawnAt > 5 * 60_000) drawNow();
  }

  let slateRequest = 0, homeSizing = null;
  function loadAllData() {
    const attempt=++slateRequest;
    // Progressive independent fetches so slow NBA.com stats never block rendering the prop board
    readList(state.slate)
      .then(slateRes => {
        if (disposed || attempt!==slateRequest) return;
        if (slateRes === state.slate) return stillTheSame();
        if (slateRes && typeof slateRes === 'object') {
          state.slate = slateRes;
          slipCtrl.reconcileSlate(slateRes);
          state.error = '';
        }
        state.loading = false;
        drawNow();
      })
      .catch(err => {
        if (disposed) return;
        if (!state.slate?.props?.length) state.error = err?.message || 'Could not load Court Kings slate.';
        state.loading = false;
        render();
      });

    fetchSharedPlayerStats()
      .then(statsRes => {
        if (disposed || statsRes === state.statsData) return;
        if (statsRes && typeof statsRes === 'object') {
          state.statsData = statsRes;
          try { sessionStorage.setItem(STATS_SESSION_KEY, JSON.stringify({ at: Date.now(), data: statsRes })); } catch {}
        } else if (!state.statsData?.players?.length) {
          state.statsData = {
            season: regularSeason(),
            seasonType: 'Regular Season',
            source: 'NBA.com Traditional',
            status: 'unavailable',
            updated: null,
            players: [],
          };
        }
        render();
      })
      .catch(() => {
        if (disposed) return;
        if (!state.statsData?.players?.length) {
          state.statsData = {
            season: regularSeason(),
            seasonType: 'Regular Season',
            source: 'NBA.com Traditional',
            status: 'unavailable',
            updated: null,
            players: [],
          };
          render();
        }
      });

    apiJson('court-kings/list')
      .then(listRes => {
        if (disposed) return;
        if (Array.isArray(listRes?.items) && listRes.items.length && !alike(listRes.items, state.universalList)) {
          state.universalList = listRes.items;
          for (const item of state.universalList.slice(0, 4)) state.tickedIds.add(item.id);
          broadcastUniversalList();
          render();
        }
      })
      .catch(() => {});

    apiJson('home')
      .then(homeRes => {
        if (disposed || !homeRes?.sizing || alike(homeRes.sizing, homeSizing)) return;
        homeSizing = homeRes.sizing;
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
        try {
          localStorage.setItem('ck.unit.value.v1', JSON.stringify({ unit: state.unitStake, currency: state.currency || 'USD' }));
        } catch {}
        render();
      })
      .catch(() => {});

    apiJson('blt')
      .then(bltRes => {
        if (disposed || !bltRes || typeof bltRes !== 'object') return;
        if (alike([Boolean(bltRes.enabled), bltRes.account || null], [state.coinsEnabled, state.coinsAccount])) return;
        state.coinsEnabled = Boolean(bltRes.enabled);
        state.coinsAccount = bltRes.account || null;
        render();
      })
      .catch(() => {});
  }

  async function handleSaveMulti() {
    const picked = state.universalList.filter(i => state.tickedIds.has(i.id));
    const legsSource = picked.length >= 2 ? picked : state.universalList;
    if (legsSource.length < 2) {
      state.actionFeedback = 'Select at least 2 saved players in your tray to save a Multi.';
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
      state.actionFeedback = 'Save a player target to your list first.';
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
      state.actionFeedback = `Logged ${res.entry?.trackId || 'bet'} to My Bets (eligible for Ladder Challenge verification once settled HIT)!`;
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
      state.market = 'all';
    } else if (sec === 'b01') {
      state.game = '';
      state.market = 'all';
    } else if (sec === 's02') {
      state.sort = 'score';
      state.dir = 'desc';
    } else if (sec === 's03') {
      state.ps.leaderboard = '';
      state.ps.inspectTop50 = false;
    } else if (sec === 's04') {
      state.ps.minutesMin = 0;
      state.ps.roleMode = '';
    } else if (sec === 'b03') {
      state.ps.minutesMin = 0;
      state.ps.underSignals = false;
      state.ps.underMinGp10 = false;
    } else if (sec === 's05') {
      state.ps.underSignals = false;
      state.ps.hideRisingFromUnder = false;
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
      state.ps.l10RaMin = '';
    } else if (sec === 'b05') {
      state.form = false;
      state.full = false;
      state.ps.l10RaMin = '';
    } else if (sec === 'b06') {
      state.ps.toughMatchup = false;
      state.ps.toughMode = 'standard';
      Object.assign(state, { aligned: false, helps: false, hurts: false, match: false, zones: false });
    } else if (sec === 'b08') {
      state.sort = 'score';
      state.dir = 'desc';
      state.only = false;
      state.ps.lowPer36 = false;
    } else if (sec === 's08') {
      Object.assign(state, {
        aligned: false, helps: false, hurts: false, match: false,
        zones: false, only: false, form: false, cushion: false, full: false,
      });
    }
    state.visibleLimit = 64;
  }

  function applyQuickStart(qs) {
    if (qs === 'today') {
      Object.assign(state, {
        aligned: false, helps: false, hurts: false, match: false,
        zones: false, only: false, form: false, cushion: false, full: false,
        queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false, threePmSignal: false, arSignal: false, game: '', market: 'all', view: 'rankings',
        ps: { ...DEFAULT_PLAYER_STATS_FILTERS },
      });
    } else if (qs === 'leaders') {
      state.view = 'rankings';
      state.ps.leaderboard = state.ps.leaderboard === 'PTS' ? '' : 'PTS';
      if (state.ps.leaderboard && state.market !== 'all' && state.market !== 'pts') state.market = 'all';
    } else if (qs === 'minutes_up') {
      state.view = 'rankings';
      state.ps.roleMode = state.ps.roleMode === 'rising' ? '' : 'rising';
    } else if (qs === 'threes') {
      state.view = 'rankings';
      state.ps.threePaMode = state.ps.threePaMode === '6.0+' ? '' : '6.0+';
    } else if (qs === 'cushion') {
      state.view = 'rankings';
      setFilterFlag('cushion', !state.cushion);
    } else if (qs === 'form') {
      state.view = 'rankings';
      setFilterFlag('form', !state.form);
    } else if (qs === 'defense') {
      state.view = 'rankings';
      setFilterFlag('aligned', !state.aligned);
    } else if (qs === 'saved') {
      if (state.view === 'mylist' || state.view === 'watchlist') {
        state.view = 'rankings';
      } else {
        state.view = state.universalList.length > 0 || state.watchlist.size === 0 ? 'mylist' : 'watchlist';
      }
    }
    state.visibleLimit = 64;
    render();
  }

  const onClick = ev => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (guestVisitor() && GUEST_BLOCKED_ACTS.has(act) && !(guestPreview() && (act === 'open-filters' || (act === 'reset-filters' && state.kingSignal)))) {
      ev.preventDefault();
      return;
    }

    if (act === 'set-mode') {
      setExperienceMode(el.dataset.mode);
      return;
    }
    if (act === 'onboarding-pick') {
      state.welcomeAfterBanner = true;
      state.onboardingDone = true;
      completeOnboarding(el.dataset.mode);
      render();
      return;
    }
    if (act === 'onboarding-skip') {
      state.welcomeAfterBanner = true;
      state.onboardingDone = true;
      completeOnboarding(null);
      render();
      return;
    }
    if (act === 'quick-start') {
      if (guestVisitor() && GUEST_BLOCKED_QS.has(el.dataset.qs)) return;
      applyQuickStart(el.dataset.qs);
      return;
    }
    if (act === 'scroll-results') {
      bodyEl.querySelector('.cks-main')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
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
      if (row) {
        const mode = el.dataset.lineMode;
        const alt = mode === 'alt' || mode === 'medium';
        if (alt && !genuineQueenAlt(row)) return;
        if (mode === 'medium' && (!canSeePremium() || state.slate?.stale || !mediumFor(row) ||
            state.mediumOfferByProp[row.id] !== mediumId(row.id, row.queenAltMedium))) return;
        const target = alt ? asAltSelection(row,mode) : row;
        if (!target) return;
        void toggleUniversalProp(target);
      }
      return;
    }
    if (act === 'select-row' || act === 'view-details' || act === 'open-mobile-breakdown') {
      state.selectedId = el.dataset.id;
      state.explicitSelectedId = el.dataset.id;
      state.pickedLogIndex = 0;
      state.pickedZoneId = null;
      // Neutral table cells still only select when the inline preview is visible.
      // Explicit details buttons always open the dialog, even on wide layouts.
      if (act === 'select-row') {
        const inline = bodyEl.querySelector('.cks-grid > .cks-drawer');
        const hadCompactSheet = !!el.closest('.cks-table') && !inline?.getClientRects().length;
        if (!hadCompactSheet) {
          render();
          return;
        }
      }
      if (!state.mobileDrawerOpen) {
        state.breakdownTrigger = { id: el.dataset.id, act };
        state.savedScrollBeforeDrawer = window.scrollY;
        state.mobileDrawerOpen = true;
        lockBreakdownBackground();
        armMobileDrawerHistory();
      }
      render();
      filtersPortalEl.querySelector('.cks-drawer [data-act="close-drawer"]')?.focus({ preventScroll: true });
      if (act === 'open-mobile-breakdown') {
        const zonesPanel = filtersPortalEl.querySelector('[data-testid="ck-breakdown-shotzones-under-last10"]');
        zonesPanel?.focus({ preventScroll: true });
        zonesPanel?.scrollIntoView({ block: 'start' });
      }
      return;
    }
    if (act === 'close-drawer') {
      closeMobileDrawer();
      return;
    }
    if (act === 'set-view') {
      if (guestVisitor() && GUEST_BLOCKED_VIEWS.has(el.dataset.view)) return;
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
      const nextMkt = el.dataset.market;
      state.market = nextMkt;
      if (state.reboundSignal && nextMkt !== 'reb') state.reboundSignal = false;
      if (state.blockSignal && nextMkt !== 'blk') state.blockSignal = false;
      if (state.stealSignal && nextMkt !== 'stl') state.stealSignal = false;
      if (state.threePmSignal && nextMkt !== 'fg3m') state.threePmSignal = false;
      if (state.arSignal && nextMkt !== 'ra') state.arSignal = false;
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
      state.reboundSignal = false;
      state.blockSignal = false;
      state.stealSignal = false;
      state.threePmSignal = false;
      state.arSignal = false;
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'fix-market-ra') {
      state.market = 'ra';
      state.reboundSignal = false;
      state.blockSignal = false;
      state.stealSignal = false;
      state.threePmSignal = false;
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'toggle-pro-alt') {
      state.proAltLines = !state.proAltLines;
      writeJsonStorage(PRO_ALT_LINES_KEY, state.proAltLines);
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
    if (act === 'ps-3pa' && el.tagName === 'BUTTON') {
      const mode = el.dataset.mode || '';
      state.ps.threePaMode = state.ps.threePaMode === mode ? '' : mode;
      state.visibleLimit = 64;
      render();
      return;
    }
    if (act === 'remove-chip') {
      const chip = String(el.dataset.chip || '');
      if (chip === 'game') state.game = '';
      else if (chip === 'market') {
        state.market = 'all';
        state.reboundSignal = false;
        state.blockSignal = false;
        state.stealSignal = false;
        state.threePmSignal = false;
        state.arSignal = false;
      } else if (chip === 'q') {
        state.q = '';
        const sIn = headerEl.querySelector('[data-act="search"]');
        if (sIn) sIn.value = '';
      } else if (chip.startsWith('flag:')) {
        const k = chip.slice(5);
        setFilterFlag(k, false);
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
    if (act === 'open-scorecard') {
      state.savedBoardScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
      state.subPage = 'scorecard';
      setScorecardHash(true);
      state.scorecardData = null;
      if (typeof window !== 'undefined') window.scrollTo(0, 0);
      weekResultsAt = 0;
      void loadScorecardData(state.scorecardPinned ? state.scorecardDate : '');
      return;
    }
    if (act === 'close-scorecard') {
      state.subPage = 'board';
      setScorecardHash(false);
      render();
      loadAllData();
      if (typeof window !== 'undefined') {
        window.scrollTo(0, state.savedBoardScrollY || 0);
      }
      return;
    }
    if (act === 'refresh-scorecard') {
      weekResultsAt = 0;
      void loadScorecardData(state.scorecardPinned ? state.scorecardDate : '');
      return;
    }
    if (act === 'results-week') { state.resultsWeek = el.dataset.weekStart; render(); return; }
    if (act === 'scorecard-step-date') {
      const date = String(el.dataset.date || '');
      if (date !== 'all' && !state.scorecardData?.availableDates?.includes(date)) return;
      state.scorecardDate = date;
      state.scorecardPinned = Boolean(date);
      void loadScorecardData(date);
      return;
    }
    if (act === 'scorecard-tab') {
      state.scorecardTab = el.dataset.tab === 'all' ? 'all' : 'hits';
      if (state.scorecardTab === 'all') { state.scorecardSignal = ''; state.scorecardGrade = 'all'; }
      render();
      return;
    }
    if (act === 'scorecard-grade') {
      state.scorecardGrade = el.dataset.grade || 'all';
      render();
      return;
    }
    if (act === 'scorecard-signal') {
      const sig = String(el.dataset.signal || '');
      if (state.scorecardData?.guest && sig && sig !== 'King' && sig !== 'Queen') return;
      if (sig === 'King') { state.scorecardTab = 'all'; state.scorecardGrade = 'all'; }
      state.scorecardSignal = !sig || state.scorecardSignal === sig ? '' : sig;
      render();
      return;
    }
    if (act === 'toggle-slip') {
      slipCtrl.toggleOpen();
      return;
    }
    if (act === 'open-filters') {
      state.filtersScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
      state.filtersModalOpen = true;
      render();
      return;
    }
    if (act === 'open-guide') { state.guideModalOpen = true; render(); return; }
    if (act === 'close-modals') {
      const restoreY = state.filtersScrollY;
      state.filtersModalOpen = false;
      state.guideModalOpen = false;
      state.filtersScrollY = null;
      render();
      if (restoreY !== null && typeof window !== 'undefined') {
        window.scrollTo(0, restoreY);
      }
      return;
    }
    if (act === 'backdrop-close') {
      if (ev.target === el) {
        const restoreY = state.filtersScrollY;
        state.filtersModalOpen = false;
        state.guideModalOpen = false;
        state.filtersScrollY = null;
        render();
        if (restoreY !== null && typeof window !== 'undefined') {
          window.scrollTo(0, restoreY);
        }
      }
      return;
    }
    if (act === 'reset-filters') {
      const keepFiltersScroll = state.filtersScrollY;
      Object.assign(state, {
        aligned: false, helps: false, hurts: false, match: false,
        zones: false, only: false, form: false, cushion: false, full: false,
        queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false, threePmSignal: false, arSignal: false, game: '', q: '', market: 'all', side: 'Over', view: 'rankings', sort: 'score', dir: 'desc',
        ps: { ...DEFAULT_PLAYER_STATS_FILTERS },
        visibleLimit: 64,
        filtersScrollY: keepFiltersScroll,
      });
      const sIn = headerEl.querySelector('[data-act="search"]');
      if (sIn) sIn.value = '';
      render();
      return;
    }
    if (act === 'show-more') { state.visibleLimit += 64; render(); return; }
    if (act === 'toggle-zones-table') { state.zonesTableOpen = !state.zonesTableOpen; render(); return; }
    if (act === 'pick-court-zone') { state.pickedZoneId = el.dataset.zone || null; render(); return; }
    if (act === 'pick-log') { state.pickedLogIndex = Number(el.dataset.idx) || 0; render(); return; }
    if (act === 'pick-chart-line') {
      const pid = el.dataset.id || state.selectedId;
      const mode = ['alt','medium'].includes(el.dataset.mode) ? el.dataset.mode : 'main';
      if (mode === 'medium') {
        const prop = state.slate.props.find(p => p.id === pid);
        const q = mediumFor(prop);
        if (!q || !canSeePremium() || state.slate.stale) return;
        state.mediumOfferByProp[pid] = mediumId(pid,q);
      }
      if (pid) state.chartLineModeByProp[pid] = mode;
      render();
      return;
    }
    if (act === 'export-csv') { exportCsv(activeRankedRows().ranked); return; }
    if (act === 'toggle-dock') { state.dockOpen = !state.dockOpen; render(); return; }
    if (act === 'remove-item') {
      const id = el.dataset.id;
      state.universalList = state.universalList.filter(x => x.id !== id);
      state.tickedIds.delete(id);
      slipCtrl.remove(id);
      broadcastUniversalList();
      render();
      apiJson('court-kings/list', 'DELETE', { id }).catch(() => {});
      return;
    }
    if (act === 'clear-list') {
      state.universalList = [];
      state.tickedIds.clear();
      slipCtrl.clear();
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
          ? `Synced ${count} player(s) to My Tracker & TV Mode!`
          : 'Saved to your list (ESPN live IDs bind as game lineups post).';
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
    if (act === 'go-page') {
      if (el.dataset.page === 'ladder' && typeof window !== 'undefined') {
        window.location.assign('/challenge-center');
        return;
      }
      navigate(el.dataset.page);
    }
  };

  // Protect Space key inside search input so typing multi-word player names never triggers parent shortcuts (#43)
  const onKeyDown = ev => {
    if (ev.key === ' ' && ev.target?.dataset?.act === 'search') {
      ev.stopPropagation();
    }
    if (ev.key === 'Tab' && state.mobileDrawerOpen) {
      const dialog = filtersPortalEl.querySelector('.cks-drawer[role="dialog"]');
      const stops = dialog ? Array.from(dialog.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')).filter(node => node.getClientRects().length) : [];
      if (stops.length && (!dialog.contains(document.activeElement) ||
          (ev.shiftKey && document.activeElement === stops[0]) ||
          (!ev.shiftKey && document.activeElement === stops.at(-1)))) {
        ev.preventDefault();
        (ev.shiftKey ? stops.at(-1) : stops[0]).focus();
      }
    }
    if (ev.key === 'Escape' && (state.filtersModalOpen || state.guideModalOpen || state.mobileDrawerOpen)) {
      ev.preventDefault();
      const restoreY = state.filtersScrollY;
      const closingDrawer = state.mobileDrawerOpen;
      state.filtersModalOpen = false;
      state.guideModalOpen = false;
      state.filtersScrollY = null;
      if (closingDrawer) {
        closeMobileDrawer();
      } else {
        render();
        if (restoreY !== null && typeof window !== 'undefined') {
          window.scrollTo(0, restoreY);
        }
      }
    }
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
    if (act === 'results-week-picker') { state.resultsWeek = el.value; render(); return; }
    if (act === 'scorecard-date') {
      state.scorecardDate = String(el.value || '');
      state.scorecardPinned = Boolean(state.scorecardDate);
      void loadScorecardData(state.scorecardDate);
    } else if (act === 'pace-window') {
      state.paceWindow = Number(el.value) === 5 ? 5 : 10;
      render();
    } else if (act === 'market-select') {
      state.market = String(el.value || 'all');
      state.visibleLimit = 64;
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

  const onGlobalModeChange = () => {
    const prevScroll = window.scrollY;
    state.mode = getExperienceMode();
    state.onboardingDone = isOnboardingCompleted();
    render();
    window.scrollTo({ top: prevScroll, behavior: 'instant' in window ? 'instant' : 'auto' });
  };

  const onOnboardingChange = () => {
    state.onboardingDone = isOnboardingCompleted();
    render();
  };

  const onHashChange = () => {
    clampGuestBoardState();
    const nextSub = readHashSubPage();
    if (nextSub !== state.subPage) {
      state.subPage = nextSub;
      if (nextSub === 'scorecard') {
        state.scorecardData = null;
        void loadScorecardData(state.scorecardDate);
      } else {
        render();
        loadAllData();
      }
    }
  };

  let drawerHistoryArmed = false;
  let breakdownBoardStyle = null;
  function lockBreakdownBackground() {
    if (breakdownBoardStyle) return;
    const { style } = document.body;
    breakdownBoardStyle = { overflow: style.overflow, paddingRight: style.paddingRight };
    const gutter = window.innerWidth - document.documentElement.clientWidth;
    if (gutter > 0) {
      style.paddingRight = `${(parseFloat(getComputedStyle(document.body).paddingRight) || 0) + gutter}px`;
    }
    style.overflow = 'hidden';
    root.inert = true;
  }
  function unlockBreakdownBackground() {
    if (!breakdownBoardStyle) return;
    Object.assign(document.body.style, breakdownBoardStyle);
    breakdownBoardStyle = null;
    root.inert = false;
  }
  function armMobileDrawerHistory() {
    if (drawerHistoryArmed || typeof history === 'undefined') return;
    history.pushState({ ...(history.state && typeof history.state === 'object' ? history.state : {}), ckMobileDrawer: true }, '');
    drawerHistoryArmed = true;
  }
  function closeMobileDrawer({ restoreHistory = true, renderAfterClose = true } = {}) {
    const wasOpen = state.mobileDrawerOpen;
    state.mobileDrawerOpen = false;
    unlockBreakdownBackground();
    if (wasOpen && renderAfterClose) render();
    if (wasOpen && state.breakdownTrigger) {
      const { id, act } = state.breakdownTrigger;
      const preferred = act === 'open-mobile-breakdown' ? 'open-mobile-breakdown' : 'view-details';
      const buttons = Array.from(bodyEl.querySelectorAll('button[data-id]')).filter(button =>
        button.dataset.id === id && button.getClientRects().length
      );
      (buttons.find(button => button.dataset.act === preferred) ||
        buttons.find(button => ['open-mobile-breakdown', 'view-details', 'toggle-list'].includes(button.dataset.act)))?.focus({ preventScroll: true });
      state.breakdownTrigger = null;
    }
    if (wasOpen && typeof state.savedScrollBeforeDrawer === 'number') {
      window.scrollTo(0, state.savedScrollBeforeDrawer);
    }
    if (restoreHistory && drawerHistoryArmed && typeof history !== 'undefined') {
      drawerHistoryArmed = false;
      history.back();
      return;
    }
    drawerHistoryArmed = false;
  }
  const onDrawerPopState = () => {
    if (!state.mobileDrawerOpen) {
      drawerHistoryArmed = false;
      return;
    }
    closeMobileDrawer({ restoreHistory: false });
  };

  const unsubSlip = slipCtrl.subscribe(() => {
    if (!disposed) {
      const prevY = typeof window !== 'undefined' ? window.scrollY : 0;
      render();
      if (typeof window !== 'undefined' && Math.abs(window.scrollY - prevY) > 1) {
        window.scrollTo(0, prevY);
      }
    }
  });

  // Horizontal flick/swipe across the screen to dismiss the mobile Full Details sheet
  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeStartTime = 0;
  let swipeActive = false;
  let swipeLockedVertical = false;
  let swipeDrawerEl = null;

  const onPortalTouchStart = ev => {
    const drawer = ev.target.closest?.('[data-mobile-swipe-drawer="1"]');
    if (window.innerWidth > 760 || !drawer || ev.touches.length !== 1) return;
    swipeDrawerEl = drawer;
    swipeStartX = ev.touches[0].clientX;
    swipeStartY = ev.touches[0].clientY;
    swipeStartTime = Date.now();
    swipeActive = false;
    swipeLockedVertical = false;
    drawer.style.transition = 'none';
  };

  const onPortalTouchMove = ev => {
    if (!swipeDrawerEl || swipeLockedVertical || ev.touches.length !== 1) return;
    const dx = ev.touches[0].clientX - swipeStartX;
    const dy = ev.touches[0].clientY - swipeStartY;
    if (!swipeActive) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        swipeLockedVertical = true;
        return;
      }
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        swipeActive = true;
      }
    }
    if (swipeActive) {
      swipeDrawerEl.style.transform = `translateX(${dx}px)`;
      swipeDrawerEl.style.opacity = String(Math.max(0.32, 1 - Math.abs(dx) / 340));
    }
  };

  const onPortalTouchEnd = ev => {
    if (!swipeDrawerEl) return;
    const drawer = swipeDrawerEl;
    swipeDrawerEl = null;
    if (!swipeActive) {
      drawer.style.transition = '';
      return;
    }
    const touch = ev.changedTouches?.[0];
    const dx = touch ? touch.clientX - swipeStartX : 0;
    const elapsed = Date.now() - swipeStartTime;
    const shouldClose = Math.abs(dx) >= 72 || (Math.abs(dx) >= 38 && elapsed < 260);
    if (shouldClose) {
      drawer.style.transition = 'transform 0.16s ease-out, opacity 0.16s ease-out';
      drawer.style.transform = `translateX(${dx >= 0 ? '100%' : '-100%'})`;
      drawer.style.opacity = '0';
      window.setTimeout(() => {
        if (disposed) return;
        closeMobileDrawer();
      }, 155);
    } else {
      drawer.style.transition = 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease';
      drawer.style.transform = 'translateX(0)';
      drawer.style.opacity = '1';
    }
  };

  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  root.addEventListener('error', onImgError, true);
  filtersPortalEl.addEventListener('click', onClick);
  filtersPortalEl.addEventListener('keydown', onKeyDown);
  filtersPortalEl.addEventListener('input', onInput);
  filtersPortalEl.addEventListener('change', onChange);
  filtersPortalEl.addEventListener('error', onImgError, true);
  filtersPortalEl.addEventListener('touchstart', onPortalTouchStart, { passive: true });
  filtersPortalEl.addEventListener('touchmove', onPortalTouchMove, { passive: true });
  filtersPortalEl.addEventListener('touchend', onPortalTouchEnd, { passive: true });
  filtersPortalEl.addEventListener('touchcancel', onPortalTouchEnd, { passive: true });
  window.addEventListener('ck:experience-mode', onGlobalModeChange);
  window.addEventListener('ck:onboarding-change', onOnboardingChange);
  window.CKCourtKingsBusy = () => Boolean(state.filtersModalOpen || state.guideModalOpen || state.mobileDrawerOpen);
  function onLiveRefresh() {
    if (disposed || document.hidden) return;
    if (state.filtersModalOpen || state.guideModalOpen || state.mobileDrawerOpen) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && active.type !== 'checkbox' && active.type !== 'radio' && active.type !== 'button') return;
    // render() keeps the scroll position itself; never move the page again after the data arrives.
    if (state.subPage === 'scorecard') void loadScorecardData(state.scorecardPinned ? state.scorecardDate : '');
    else {
      loadAllData();
      if (state.kingSignal) void refreshPendingKingProps();
    }
  }
  // A final may arrive without a dashboard event. Follow the latest slate
  // unless the viewer explicitly selected a past date. Guests never load the member feed.
  function refreshPublicResults() {
    if (disposed || guestPreview() !== publicBoard || document.hidden || state.subPage !== 'scorecard' ||
        Date.now() - lastResultRequestAt < 55000) return;
    weekResultsAt = 0;
    void loadScorecardData(state.scorecardPinned ? state.scorecardDate : '');
  }
  const resultTimer = window.setInterval(refreshPublicResults, 60000);
  document.addEventListener('visibilitychange', refreshPublicResults);
  window.addEventListener('ck:live-refresh', onLiveRefresh);
  window.addEventListener('hashchange', onHashChange);
  window.addEventListener('popstate', onDrawerPopState);
  window.addEventListener('keydown', onKeyDown);
  let lastMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 760;
  function onViewportResize() {
    const nowMobile = window.innerWidth <= 760;
    if (nowMobile !== lastMobileViewport) {
      lastMobileViewport = nowMobile;
      render();
    }
  }
  window.addEventListener('resize', onViewportResize, { passive: true });

  // Automatic 15-minute slate poll; filter & mode changes never trigger NBA.com or paid AI requests
  const pollTimer = window.setInterval(() => {
    if (!document.hidden && !disposed && state.subPage !== 'scorecard') {
      const attempt=++slateRequest;
      readList(state.slate)
        .then(slate => {
          if (!disposed && attempt===slateRequest && slate === state.slate) return stillTheSame();
          if (!disposed && attempt===slateRequest && slate?.props) {
            state.slate = slate;
            slipCtrl.reconcileSlate(slate);
            drawNow();
          }
        })
        .catch(() => {});
    }
  }, 15 * 60 * 1000);

  if (state.subPage === 'scorecard') {
    void loadScorecardData(state.scorecardDate);
  } else {
    render();
    loadAllData();
  }

  return () => {
    disposed = true;
    welcomePopupEl.remove();
    unlockBreakdownBackground();
    unsubSlip();
    window.clearInterval(pollTimer);
    if (resultTimer !== null) window.clearInterval(resultTimer);
    document.removeEventListener('visibilitychange', refreshPublicResults);
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('input', onInput);
    root.removeEventListener('change', onChange);
    root.removeEventListener('error', onImgError, true);
    filtersPortalEl.removeEventListener('click', onClick);
    filtersPortalEl.removeEventListener('keydown', onKeyDown);
    filtersPortalEl.removeEventListener('input', onInput);
    filtersPortalEl.removeEventListener('change', onChange);
    filtersPortalEl.removeEventListener('error', onImgError, true);
    filtersPortalEl.removeEventListener('touchstart', onPortalTouchStart);
    filtersPortalEl.removeEventListener('touchmove', onPortalTouchMove);
    filtersPortalEl.removeEventListener('touchend', onPortalTouchEnd);
    filtersPortalEl.removeEventListener('touchcancel', onPortalTouchEnd);
    filtersPortalEl.remove();
    window.removeEventListener('ck:experience-mode', onGlobalModeChange);
    window.removeEventListener('ck:onboarding-change', onOnboardingChange);
    window.removeEventListener('ck:live-refresh', onLiveRefresh);
    if (window.CKCourtKingsBusy) window.CKCourtKingsBusy = null;
    window.removeEventListener('hashchange', onHashChange);
    window.removeEventListener('popstate', onDrawerPopState);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onViewportResize);
  };
}
