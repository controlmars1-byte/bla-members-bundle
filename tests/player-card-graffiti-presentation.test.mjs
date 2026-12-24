import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import('playwright').catch(() => ({ chromium: null }));

const css = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');
const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');

test('player-card presentation is CSS-only except independently approved score and reason labels and King placement, scoped away from breakdown and pace/DvP', () => {
  // This task edits presentation only: the render function itself must be byte-identical.
  // Independently approved King placement: reverse only the exact isolated markup move.
  // Preserve the original full-board checksum and reject all other changes.
  // Approved #492/#495/#499: normalize only each exact tested hunk before the original checksum.
  let approvedBoard = boardJs;
  // Props: 199 more hoodie portraits by exact ID
  for (const [next, prior] of [
    ["import { hoodiePropsPortraitFor } from './hoodie-props-portraits.mjs';\n", ""],
    ["    ? austinPropsPortraitFor(row, propsSurface) ?? curryPropsPortraitFor(row, propsSurface) ?? jokicPropsPortraitFor(row, propsSurface) ?? hoodiePropsPortraitFor(row, propsSurface)\n", "    ? austinPropsPortraitFor(row, propsSurface) ?? curryPropsPortraitFor(row, propsSurface) ?? jokicPropsPortraitFor(row, propsSurface)\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'hoodie portraits: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Results: scorecard cache version
  for (const [next, prior] of [
    ["import { renderPropScorecardHtml } from './scorecard.js?v=signal-results-2-queen-elite-2';\n", "import { renderPropScorecardHtml } from './scorecard.js?v=signal-results-2-queen-elite-1';\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'ghosted analytics: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Desktop Beginner cards three across; Elite two greens over 60; one Add button under the chart (25 Dec 2026).
  for (const [next, prior] of [
    ["import { queenPicks, queenResearchLabel, genuineQueenAlt, exactLineHitRate, proAltRowHtml, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-8';\n", "import { queenPicks, queenResearchLabel, genuineQueenAlt, proAltRowHtml, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-7';\n"],
    ["import { formatEtSlateDate, partitionPregameTopGroup, selectKingSignal, pinKingSignal } from './top-group.mjs?v=two-greens-1';\n", "import { formatEtSlateDate, partitionPregameTopGroup, selectKingSignal, pinKingSignal } from './top-group.mjs?v=king-signal-2';\n"],
    ["      const short = c === 'Green Matchup' ? 'Matchup' : c === 'Green Shot Zones' ? 'Zones' : c === 'Green Pace' ? 'Pace' : c.replace(/^(L5 \\d+%) \\(\\d+\\/\\d+\\)$/, '$1');\n      return `<span class=\"cks-check-pill\" data-check-kind=\"${c === 'Score over 60' ? 'threshold' : 'reason'}\" title=\"${esc(c)}\" aria-label=\"${esc(c)}\">${esc(short)}</span>`;\n", "      const short = c === 'Green Matchup' ? 'Matchup' : c === 'Green Shot Zones' ? 'Zones' : c.replace(/^(L5 \\d+%) \\(\\d+\\/\\d+\\)$/, '$1');\n      return `<span class=\"cks-check-pill\" data-check-kind=\"${c === 'Score 60+' ? 'threshold' : 'reason'}\" title=\"${esc(c)}\" aria-label=\"${esc(c)}\">${esc(short)}</span>`;\n"],
    ["  // Desktop Beginner card, three across. Everything else about the player opens in Player Details.\n  function renderBeginnerCard(r, selected, locallyQualifiedKing) {\n    const b = r.breakdown;\n    const ns = r.nbaStats;\n    const inList = slipCtrl.has(r);\n    const starred = state.watchlist.has(r.id);\n    const price = formatCardDecimalOdds(r);\n    const l5 = exactLineHitRate(sourceLogsOf(r), r.line, r.side, 5);\n    // Colour only. Last 5: 70% and over green, 50% to under 70% orange, under 50% red.\n    const heat = v => (!Number.isFinite(v) ? 'unknown' : v >= 70 ? 'green' : v >= 50 ? 'orange' : 'red');\n    const scoreTone = breakdownScorePresentation(r.score).tone;\n    const zones = r.isScoringMarket;\n    const zoneOk = b.zonesAvailable && !b.zonesSkipped;\n    const rankOk = state.includePace && b.paceAvailable && Number.isInteger(r.rankDelta);\n    const tile = (label, value, tone, title) =>\n      `<div class=\"is-${tone}\" title=\"${esc(title)}\"><strong>${value}</strong><span>${label}</span></div>`;\n    return `\n      <article class=\"cks-bcard cks-b3 ${r.isKingSignal ? 'is-king-signal' : ''} ${r.isPinnedTopGroup ? 'is-pinned-top' : ''}\" data-testid=\"ck-beginner-card\" data-act=\"view-details\" data-pinned=\"${r.isPinnedTopGroup ? 'true' : 'false'}\" data-id=\"${esc(r.id)}\" style=\"--card-team:${esc(NBA_TEAM_COLORS[String(r.team || '').toUpperCase()] || '#7c3aed')};\">\n        <div class=\"cks-b3-top\" data-testid=\"ck-card-teamhead\">\n          <span class=\"cks-b3-score is-${scoreTone}\"><span class=\"cks-sr-only\">Rank </span>#${r.displayRank} <b><span class=\"cks-sr-only\">Score </span>${r.score.toFixed(1)}</b></span>\n          ${r.isPinnedTopGroup ? `<span class=\"cks-elite-stamp\" role=\"img\" aria-label=\"Elite Props\" title=\"Elite Props: ${esc((r.topGroup?.passedChecks || []).join(' + '))}\" data-testid=\"ck-pinned-badge\"></span>` : ''}\n          <button type=\"button\" class=\"cks-star ${starred ? 'is-on' : ''}\" data-act=\"star\" data-id=\"${esc(r.id)}\" aria-label=\"Bookmark ${esc(r.player)}\">${starred ? '★' : '☆'}</button>\n        </div>\n", "  function renderBeginnerCard(r, selected, locallyQualifiedKing) {\n    const ns = r.nbaStats;\n    const inList = slipCtrl.has(r);\n    const starred = state.watchlist.has(r.id);\n    const statPlain = beginnerMarketLabel(r.market, r.marketLabel);\n    const targetExplain = explainTargetLine({ side: r.side, line: r.line, marketId: r.market });\n    const hitSentence = describeRecentTargetHistory(r);\n    const gameMatchup = teamMatchupLabel(r.team, r.opp, r.game || 'Upcoming matchup');\n    const timeStr = fmtFullGameTime(r.tipISO);\n    const teamHeader = `${esc(teamCityName(r.team))}${r.isPinnedTopGroup ? ` <span class=\"cks-card-crown\" title=\"Elite Props\" aria-label=\"Elite Props\">${CK_CROWN_SVG}</span>` : ''}`;\n\n    const cardTeamColor = NBA_TEAM_COLORS[String(r.team || '').toUpperCase()] || '#7c3aed';\n    const heatPct = Math.max(8, Math.min(100, Math.round(r.score)));\n\n    return `\n      <article class=\"cks-bcard ${r.isKingSignal ? 'is-king-signal' : ''} ${selected?.id === r.id ? 'is-selected' : ''} ${r.isPinnedTopGroup ? 'is-pinned-top' : ''}\" data-testid=\"ck-beginner-card\" data-act=\"view-details\" data-pinned=\"${r.isPinnedTopGroup ? 'true' : 'false'}\" data-id=\"${esc(r.id)}\" style=\"--card-team:${esc(cardTeamColor)};\">\n        <div class=\"cks-card-teamhead\" data-testid=\"ck-card-teamhead\">\n          <strong>${teamHeader}</strong>\n          <span class=\"cks-rank-pill\" title=\"Matchup score ${r.score.toFixed(1)}\">#${r.displayRank} · ${r.score.toFixed(1)}</span>\n          <button type=\"button\" class=\"cks-star ${starred ? 'is-on' : ''}\" data-act=\"star\" data-id=\"${esc(r.id)}\" aria-label=\"Bookmark ${esc(r.player)}\">${starred ? '★' : '☆'}</button>\n        </div>\n        ${r.isPinnedTopGroup ? `\n          <div class=\"cks-pinned-strip\" data-testid=\"ck-pinned-badge\">\n            <span class=\"cks-pinned-checks\">${renderCompactCardChecks(r.topGroup?.passedChecks || [])}</span>\n            <strong>Score ${r.score.toFixed(1)}</strong>\n          </div>\n        ` : ''}\n        <!-- 1–3. Headshot, Name, Team vs Opponent, Game Date & Local Time -->\n"],
    ["                <span><button type=\"button\" class=\"cks-b3-name\" data-act=\"view-details\" data-id=\"${esc(r.id)}\" aria-label=\"View details for ${esc(r.player)}\">${esc(r.player)}</button></span>\n                ${r.questionable ? '<span class=\"cks-q-badge\" title=\"Questionable on injury report\">Questionable</span>' : ''}\n              </div>\n              <div class=\"cks-b3-team\">${esc(teamCityName(r.team))}</div>\n              <div class=\"cks-bcard-meta\">${r.opp ? `vs ${esc(teamCityName(r.opp))} · ` : ''}${esc(fmtFullGameTime(r.tipISO))}</div>\n            </div>\n          </div>\n        </div>\n        <div class=\"cks-b3-line\">\n          <span><span class=\"${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}\">${r.side === 'under' ? 'Under' : 'Over'} ${r.line}</span> ${esc(beginnerMarketLabel(r.market, r.marketLabel))}</span>\n          ${price ? `<b>${esc(price)}</b>` : ''}\n        </div>\n        ${rowAltLine(r)}\n        <div class=\"cks-b3-tiles\">\n          ${tile('Matchup', dvpMark(r.dvpRank), propIndicatorTone(b.defenseAvailable, b.defensePts), 'How this opponent defends similar players')}\n          ${zones\n            ? tile('Shot zones', zoneOk ? fmtSigned(b.zonePts) : '—', propIndicatorTone(zoneOk, b.zonePts, 0.05), 'Where the player shoots against this opponent')\n            : tile('Rank', rankOk ? fmtRankDelta(r.rankDelta) : '—', propIndicatorTone(rankOk, r.rankDelta), 'Places gained or lost once game speed is counted')}\n          ${tile('Last 5', l5.pct === null ? '—' : l5.pct + '%', heat(l5.pct === null ? NaN : l5.pct), l5.pct === null ? 'Not enough decided games' : `${l5.hits} of ${l5.decided} decided games`)}\n        </div>\n        ${state.ps.threePaMode && ns?.fg3aPerGame != null ? `<div class=\"cks-sub\">3-point shots: <b>${ns.fg3aPerGame.toFixed(1)}</b> tried · <b>${ns.fg3mPerGame?.toFixed(1) ?? '—'}</b> made</div>` : ''}\n        <button type=\"button\" class=\"cks-btn cks-btn-touch cks-compact-slip ${inList ? 'cks-btn-green' : 'cks-btn-gold'}\" data-act=\"toggle-list\" data-id=\"${esc(r.id)}\" data-testid=\"ck-beginner-add-slip\">\n          ${inList ? '✓ In Slip' : 'Add to Slip'}\n        </button>\n", "                <span>${esc(r.player)}</span>\n                ${r.questionable ? '<span class=\"cks-q-badge\" title=\"Questionable on injury report\">Questionable</span>' : ''}\n              </div>\n              <div class=\"cks-bcard-meta\"><strong>${esc(gameMatchup)}</strong> · ${esc(timeStr)}</div>\n            </div>\n          </div>\n        </div>\n\n        <!-- 4–5. Statistic Researched & Current Statistical Target (Help buttons moved to Settings → Info) -->\n        <div class=\"cks-bcard-target\">\n          <div>\n            <div class=\"cks-bcard-stat-label\">${esc(statPlain)}</div>\n            <div class=\"cks-bcard-target-val\">\n              Target: <span class=\"${r.side === 'under' ? 'cks-side-u' : 'cks-side-o'}\">${r.side === 'under' ? 'Under' : 'Over'} ${r.line}</span>\n            </div>\n          </div>\n          <div class=\"cks-bcard-target-plain\" data-testid=\"ck-bcard-target-rule\">${esc(targetExplain.short || targetExplain.body)}</div>\n        </div>\n\n        ${rowAltLine(r)}\n        <!-- 6–8. Phones only. On desktop these are in Player Details. -->\n        ${renderBeginnerStatTiles(r)}\n\n        <!-- Mobile HoopsLive Heat Meter & Tap Cue -->\n        <div class=\"cks-mobile-heat\" aria-hidden=\"true\">\n          <div class=\"cks-mobile-heat-row\">\n            <span>Matchup Score</span>\n            <b>${r.score.toFixed(1)}</b>\n          </div>\n          <div class=\"cks-mobile-heat-bar\"><i style=\"width:${heatPct}%\"></i></div>\n        </div>\n\n        ${state.ps.threePaMode && ns?.fg3aPerGame != null ? `\n          <div class=\"cks-sub\" style=\"padding:7px 10px;border-radius:9px;background:rgba(245,196,81,0.08);border:1px solid rgba(245,196,81,0.24);color:var(--cks-text);\">\n            Three-point shooting: <b>${ns.fg3aPerGame.toFixed(1)} attempts</b> per game · <b>${ns.fg3mPerGame?.toFixed(1) ?? '—'} made</b> (${ns.fg3Pct !== null ? `${ns.fg3Pct.toFixed(1)}%` : '—'})\n          </div>\n        ` : ''}\n\n        <!-- 10. Add to Slip (tapping the card itself opens the breakdown) -->\n        <div class=\"cks-bcard-actions\">\n          <button type=\"button\" class=\"cks-btn cks-btn-touch cks-compact-slip ${inList ? 'cks-btn-green' : 'cks-btn-gold'}\" data-act=\"toggle-list\" data-id=\"${esc(r.id)}\" data-testid=\"ck-beginner-add-slip\">\n            ${inList ? '✓ In Slip' : 'Add to Slip'}\n          </button>\n        </div>\n"],
    ["    // The short stat name for the line picked on the chart: Points, Assists, Rebounds…\n    const pickedStat = CK_MARKETS.find(m => m.id === selected.market)?.label || selected.marketLabel;\n", ""],
    ["        <p class=\"cks-sub cks-breakdown-alt-note\">${altObj ? 'Tap a line on the chart, then press Add.' : 'No alternate line for this prop.'}</p>\n", "        <p class=\"cks-sub cks-breakdown-alt-note\">${\n          altObj\n            ? activeLineMode === 'alt'\n              ? `Green ~${esc(altObj.reductionPct)}% alt line selected (Over ${esc(altObj.line)} · ${esc(altOddsText)}${altObj.bookmaker ? ' · ' + esc(altObj.bookmaker) : ''}). Select the blue regular line inside the chart to switch back.`\n              : `Blue regular line selected (${selected.side === 'under' ? 'Under' : 'Over'} ${esc(mainLine)} · ${esc(oddsText)}). Select the green ~${esc(altObj.reductionPct)}% alt line inside the chart for Over ${esc(altObj.line)} (${esc(altOddsText)}).`\n            : 'Verified ~30% alternate line unavailable for this prop.'\n        }</p>\n"],
    ["          <p class=\"cks-slip-pick\" data-testid=\"ck-chart-picked-line\" aria-live=\"polite\">${activeLineMode === 'alt' && altObj ? 'Alt' : selected.side === 'under' ? 'Under' : 'Over'} ${esc(activeLine ?? '—')} ${esc(pickedStat)}</p>\n          <button type=\"button\" class=\"cks-btn cks-slip-3d ${inList ? 'cks-btn-green' : ''}\" data-act=\"toggle-list\" data-id=\"${esc(selected.id)}\" data-line-mode=\"${activeLineMode}\" data-testid=\"ck-chart-add-slip\" aria-label=\"${inList ? 'Remove from slip:' : 'Add to slip:'} ${activeLineMode === 'alt' && altObj ? 'alternate ' : ''}${selected.side === 'under' ? 'Under' : 'Over'} ${esc(activeLine ?? '—')} ${esc(pickedStat)}, ${esc(activeOddsText)}${activeBookmaker ? ' at ' + esc(activeBookmaker) : ''}\">${inList ? '✓ Added' : 'Add'}</button>\n", "          <button type=\"button\" class=\"cks-btn cks-btn-sm ${inList ? 'cks-btn-green' : 'cks-btn-gold'}\" data-act=\"toggle-list\" data-id=\"${esc(selected.id)}\" data-line-mode=\"${activeLineMode}\" data-testid=\"ck-chart-add-slip\">\n            ${inList ? (activeLineMode === 'alt' && altObj ? `<span class=\"cks-gfx-word\">✓ Alt Over</span> ${altObj.line} <span class=\"cks-gfx-word\">in Slip</span>` : '<span class=\"cks-gfx-word\">✓ In Slip</span>') : activeLineMode === 'alt' && altObj ? `<span class=\"cks-gfx-word\">+ Add Alt Over</span> ${altObj.line} (${altOddsText}) <span class=\"cks-gfx-word\">to Slip</span>` : `<span class=\"cks-gfx-word\">+ Add Opening Over</span> ${mainLine ?? '—'} (${oddsText}) <span class=\"cks-gfx-word\">to Slip</span>`}\n          </button>\n"],
    ["                    <span>Multi Builder (2+ Legs) &amp; Ladder Challenge</span>\n", "                    <span>Multi Builder (2+ Legs) &amp; Rocket Ladder</span>\n"],
    ["            <span class=\"cks-score-bar ${r.score > 60 ? 'is-hi' : r.score >= 50 ? 'is-low' : 'is-bad'}\"><span style=\"width:${Math.round(r.score)}%\"></span></span>\n", "            <span class=\"cks-score-bar ${r.score >= 65 ? 'is-hi' : r.score >= 50 ? 'is-low' : 'is-bad'}\"><span style=\"width:${Math.round(r.score)}%\"></span></span>\n"],
    ["    const heatTone = heatPct == null ? 'unknown' : heatPct > 60 ? 'green' : heatPct >= 50 ? 'amber' : 'red';\n", "    const heatTone = heatPct == null ? 'unknown' : heatPct >= 65 ? 'green' : heatPct >= 50 ? 'amber' : 'red';\n"],
    ["            <span class=\"cks-heat-tick\" style=\"--tick:60%\" aria-hidden=\"true\">60</span>\n", "            <span class=\"cks-heat-tick\" style=\"--tick:65%\" aria-hidden=\"true\">65</span>\n"],
    ["      <div class=\"cks-grid ${isBeginner ? 'is-beginner' : ''}\">\n", "      <div class=\"cks-grid\">\n"],
    ["        <!-- Right Prop Breakdown Drawer (Pro desktop). Beginner opens the same panel as a popup. -->\n        ${isBeginner ? '' : `<aside class=\"cks-drawer cks-breakdown-royal\" aria-label=\"Prop breakdown\" data-prop=\"${esc(selected?.id)}\">\n          ${renderBreakdownPanel(selected, isBeginner)}\n        </aside>`}\n      </div>\n    `, { keep: isBeginner || priorBreakdownId === String(selected?.id ?? '') });\n", "        <!-- Right Prop Breakdown Drawer (Desktop) -->\n        <aside class=\"cks-drawer cks-breakdown-royal\" aria-label=\"Prop breakdown\" data-prop=\"${esc(selected?.id)}\">\n          ${renderBreakdownPanel(selected, isBeginner)}\n        </aside>\n      </div>\n    `, { keep: priorBreakdownId === String(selected?.id ?? '') });\n"],
    ["      state.actionFeedback = `Logged ${res.entry?.trackId || 'bet'} to My Bets (eligible for Ladder Challenge verification once settled HIT)!`;\n", "      state.actionFeedback = `Logged ${res.entry?.trackId || 'bet'} to My Bets (eligible for Rocket Ladder verification once settled HIT)!`;\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved card, Elite and chart edit must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Pro rows: alternate price, L5 and L10, Elite Props stamp; Queen has no rank check (25 Dec 2026).
  for (const [next, prior] of [
    ["import { queenPicks, queenResearchLabel, genuineQueenAlt, proAltRowHtml, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-7';\n", "import { queenPicks, queenResearchLabel, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-4';\n"],
    ["    if (state.mode === 'pro') return state.queenSignal || proAltLinesOn() ? proAltRowHtml(r, sourceLogsOf(r), state.queenSignal ? 'Queen Alt Line' : 'Alt Line') : '';\n    return state.queenSignal ? queenResearchLabel(r) : '';\n  }\n  // The slate's own game logs keep the void markers that scoring removes.\n  function sourceLogsOf(r) {\n    return (state.slate.props || []).find(p => p.id === r.id)?.logs || r.logs;\n  }\n  // Pro: the alternate price sits beside the regular one, as \"regular – alternate\". Same posted prices, nothing calculated.\n  function proOddsHtml(r, regular) {\n    const alt = !guestVisitor() && (state.queenSignal || proAltLinesOn()) && genuineQueenAlt(r) ? formatCardDecimalOdds(r.queenAltLine) : '';\n    if (!alt) return esc(regular);\n    return `<span class=\"cks-sr-only\">Regular line price </span>${esc(regular)} – <span class=\"cks-sr-only\">alternate Over ${esc(r.queenAltLine.line)} price </span>${esc(alt)}`;\n", "    if (state.queenSignal) return queenResearchLabel(r);\n    return proAltLinesOn() ? queenResearchLabel(r, 'Alt Line') : '';\n"],
    ["      const picks = queenPicks(visibleRanked, { postedRows: state.slate.props, includePace: state.includePace,\n", "      const picks = queenPicks(visibleRanked, { stats: state.statsData, postedRows: state.slate.props, includePace: state.includePace,\n"],
    ["                ${r.isPinnedTopGroup ? `<span class=\"cks-top-pin-tag cks-elite-stamp\" role=\"img\" aria-label=\"Elite Props\" title=\"Elite Props: ${esc((r.topGroup?.passedChecks || []).join(' + '))}\"></span>` : ''}\n                <small class=\"cks-neu\">${esc(teamCityName(r.team))}</small>\n", "                <small class=\"cks-neu\">${esc(teamCityName(r.team))}</small>\n                ${r.isPinnedTopGroup ? `<span class=\"cks-top-pin-tag\" title=\"${esc((r.topGroup?.passedChecks || []).join(' + '))}\">${CK_CROWN_SVG} Elite Props</span>` : ''}\n"],
    ["                ${priceLabel ? ` · <b>${proOddsHtml(r, priceLabel)}</b>` : ''}\n", "                ${priceLabel ? ` · <b>${esc(priceLabel)}</b>` : ''}\n"],
    ["                ${esc(r.marketLabel)} · <b>${proOddsHtml(r, priceLabel)}</b>\n", "                ${esc(r.marketLabel)} · <b>${esc(priceLabel)}</b>\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved Pro row edit must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Season presets; desktop Beginner card stats moved into Player Details (25 Dec 2026).
  for (const [next, prior] of [
    ["import { queenPicks, queenResearchLabel, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-4';\n", "import { queenPicks, queenResearchLabel, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-3';\n"],
    ["  SEASON_RANK_PRESETS,\n  buildPlayerStatsFilterContext,\n", "  LEADERBOARD_MARKETS,\n  buildPlayerStatsFilterContext,\n  computeSeasonLeaders,\n"],
    ["  normalizeNbaTeam,\n  normalizePlayerName,\n  regularSeason,\n  seasonRankLabel,\n} from './player-stats.mjs';\nimport {\n  beginnerMarketLabel,\n", "  labelYear,\n  normalizeNbaTeam,\n  normalizePlayerName,\n  regularSeason,\n  top50PresetLabel,\n} from './player-stats.mjs';\nimport {\n  beginnerLeaderboardLabel,\n  beginnerMarketLabel,\n  buildBeginnerConsiderations,\n"],
    ["import { selectStatLeaderSignal } from './scorecard-signals.mjs?v=signal-results-4';\n", "import { selectStatLeaderSignal } from './scorecard-signals.mjs?v=signal-results-3';\n"],
    ["    const title = seasonRankLabel(code);\n", "    const year = labelYear(ds.now);\n    const title = isBeginner ? beginnerLeaderboardLabel(code, year) : top50PresetLabel(code, ds.now);\n"],
    ["            <strong>${esc(title)}</strong>\n          </div>\n          <button type=\"button\" class=\"cks-btn cks-btn-sm\" data-act=\"toggle-inspect-top50\">Hide list</button>\n", "            <strong>${esc(title)} · Complete Top 50 (${visibleLeaders.length})</strong>\n            <div class=\"cks-sub\">Ranked by verified ${esc(formatSeasonDisplay(state.statsData.season))} Regular Season totals</div>\n          </div>\n          <button type=\"button\" class=\"cks-btn cks-btn-sm\" data-act=\"toggle-inspect-top50\">Hide Top 50</button>\n"],
    ["  // Season average, last 7 average and playing time: on the phone card, and in Player Details on desktop.\n  function renderBeginnerStatTiles(r) {\n    const ns = r.nbaStats;\n", "  function renderBeginnerCard(r, selected, locallyQualifiedKing) {\n    const ns = r.nbaStats;\n    const inList = slipCtrl.has(r);\n    const starred = state.watchlist.has(r.id);\n    const statPlain = beginnerMarketLabel(r.market, r.marketLabel);\n    const targetExplain = explainTargetLine({ side: r.side, line: r.line, marketId: r.market });\n    const hitSentence = describeRecentTargetHistory(r);\n    const considerations = buildBeginnerConsiderations(r);\n    const understanding = buildUnderstandingThisPlayer(r);\n    const gameMatchup = teamMatchupLabel(r.team, r.opp, r.game || 'Upcoming matchup');\n    const timeStr = fmtFullGameTime(r.tipISO);\n    const teamHeader = `${esc(teamCityName(r.team))}${r.isPinnedTopGroup ? ` <span class=\"cks-card-crown\" title=\"Elite Props\" aria-label=\"Elite Props\">${CK_CROWN_SVG}</span>` : ''}`;\n\n"],
    ["    return `\n      <div class=\"cks-bcard-stats\" data-testid=\"ck-bcard-three-stats\">\n        <div class=\"cks-bcard-stat-box\" data-testid=\"ck-bcard-stat-season\">\n          <strong class=\"cks-bcard-stat-val ${hasSeasonAvg ? '' : 'is-unavail'}\">${esc(seasonAvgText)}</strong>\n          <span class=\"cks-bcard-stat-lbl\">\n            <span class=\"cks-lbl-wide\">Season Average</span>\n            <span class=\"cks-lbl-narrow\">Season avg</span>\n          </span>\n          ${ns?.gp ? `<small class=\"cks-bcard-stat-sub\" data-testid=\"ck-bcard-gp\">${ns.gp} games</small>` : ''}\n        </div>\n        <div class=\"cks-bcard-stat-box\" data-testid=\"ck-bcard-stat-last7\">\n          <strong class=\"cks-bcard-stat-val ${hasLast7Avg ? '' : 'is-unavail'}\">${esc(last7AvgText)}</strong>\n          <span class=\"cks-bcard-stat-lbl\">\n            <span class=\"cks-lbl-wide\">Last 7 Average</span>\n            <span class=\"cks-lbl-narrow\">Last 7 avg</span>\n          </span>\n        </div>\n        <div class=\"cks-bcard-stat-box\" data-testid=\"ck-bcard-stat-mpg\">\n          <strong class=\"cks-bcard-stat-val ${hasMpg ? '' : 'is-unavail'}\">${esc(mpgValText)}${hasMpg ? '<span class=\"cks-val-unit\"> min</span>' : ''}</strong>\n          <span class=\"cks-bcard-stat-lbl\">\n            <span class=\"cks-lbl-wide\">Playing Time</span>\n            <span class=\"cks-lbl-narrow\">Min/game</span>\n          </span>\n        </div>\n      </div>\n    `;\n  }\n\n  function renderBeginnerCard(r, selected, locallyQualifiedKing) {\n    const ns = r.nbaStats;\n    const inList = slipCtrl.has(r);\n    const starred = state.watchlist.has(r.id);\n    const statPlain = beginnerMarketLabel(r.market, r.marketLabel);\n    const targetExplain = explainTargetLine({ side: r.side, line: r.line, marketId: r.market });\n    const hitSentence = describeRecentTargetHistory(r);\n    const gameMatchup = teamMatchupLabel(r.team, r.opp, r.game || 'Upcoming matchup');\n    const timeStr = fmtFullGameTime(r.tipISO);\n    const teamHeader = `${esc(teamCityName(r.team))}${r.isPinnedTopGroup ? ` <span class=\"cks-card-crown\" title=\"Elite Props\" aria-label=\"Elite Props\">${CK_CROWN_SVG}</span>` : ''}`;\n\n", ""],
    ["        <!-- 6–8. Phones only. On desktop these are in Player Details. -->\n        ${renderBeginnerStatTiles(r)}\n", "        <!-- 6–8. Three Equal-Width Columns: Value Prominent on Top, Label Below + Season Games Count -->\n        <div class=\"cks-bcard-stats\" data-testid=\"ck-bcard-three-stats\">\n          <div class=\"cks-bcard-stat-box\" data-testid=\"ck-bcard-stat-season\">\n            <strong class=\"cks-bcard-stat-val ${hasSeasonAvg ? '' : 'is-unavail'}\">${esc(seasonAvgText)}</strong>\n            <span class=\"cks-bcard-stat-lbl\">\n              <span class=\"cks-lbl-wide\">Season Average</span>\n              <span class=\"cks-lbl-narrow\">Season avg</span>\n            </span>\n            ${ns?.gp ? `<small class=\"cks-bcard-stat-sub\" data-testid=\"ck-bcard-gp\">${ns.gp} games</small>` : ''}\n          </div>\n          <div class=\"cks-bcard-stat-box\" data-testid=\"ck-bcard-stat-last7\">\n            <strong class=\"cks-bcard-stat-val ${hasLast7Avg ? '' : 'is-unavail'}\">${esc(last7AvgText)}</strong>\n            <span class=\"cks-bcard-stat-lbl\">\n              <span class=\"cks-lbl-wide\">Last 7 Average</span>\n              <span class=\"cks-lbl-narrow\">Last 7 avg</span>\n            </span>\n          </div>\n          <div class=\"cks-bcard-stat-box\" data-testid=\"ck-bcard-stat-mpg\">\n            <strong class=\"cks-bcard-stat-val ${hasMpg ? '' : 'is-unavail'}\">${esc(mpgValText)}${hasMpg ? '<span class=\"cks-val-unit\"> min</span>' : ''}</strong>\n            <span class=\"cks-bcard-stat-lbl\">\n              <span class=\"cks-lbl-wide\">Playing Time</span>\n              <span class=\"cks-lbl-narrow\">Min/game</span>\n            </span>\n          </div>\n        </div>\n"],
    ["          </div>\n        ` : ''}\n\n        <!-- 10. Add to Slip (tapping the card itself opens the breakdown) -->\n", "          </div>\n        ` : ''}\n\n        <!-- 9. Things to consider & Understanding (inline on desktop; inside Full Details on mobile) -->\n        <div class=\"cks-bcard-desktop-extra\">\n          ${considerations.length ? `\n            <div>\n              <div class=\"cks-bcard-consider-title\">Things to consider</div>\n              <ul class=\"cks-bcard-consider\">\n                ${considerations\n                  .map(\n                    c => `\n                    <li>\n                      <span class=\"cks-dot ${c.tone === 'green' ? 'is-green' : c.tone === 'amber' ? 'is-amber' : ''}\" aria-hidden=\"true\"></span>\n                      <span>${esc(c.text)}</span>\n                    </li>\n                  `\n                  )\n                  .join('')}\n              </ul>\n            </div>\n          ` : ''}\n\n          <!-- Section 14: Expandable \"Understanding this player\" dropdown -->\n          ${renderInfoDropdown(\n            `understand-${r.id}`,\n            'Understanding this player',\n            `<p>${esc(understanding.join(' '))}</p>`,\n            state.openDrops\n          )}\n        </div>\n\n        <!-- 10. Add to Slip (tapping the card itself opens the breakdown) -->\n"],
    ["    // Desktop Beginner cards are compact, so their three stats live here instead (and are not repeated in the summary below).\n    const tilesInDetails = isBeginner && window.innerWidth > 760;\n", ""],
    ["        ${tilesInDetails ? renderBeginnerStatTiles(selected) : ''}\n", ""],
    ["            ${tilesInDetails && !ns.smallSample ? '' : `<li><span>${isBeginner ? 'Average minutes per game' : 'Season MPG'}</span><b>${esc(ns.seasonMpgDisplay)} ${isBeginner ? 'min' : 'MPG'}${ns.smallSample ? ` · <span class=\"cks-warn-tag cks-warn-sample\">${isBeginner ? 'Limited history' : 'Small Sample'}</span>` : ''}</b></li>`}\n            <li><span>${isBeginner ? 'Last 5 games playing time' : 'Recent appearances MPG'}</span><b>${ns.isFullLast5 ? `${ns.recentMpg.toFixed(1)} ${isBeginner ? 'min (last 5 games)' : 'MPG (Last 5)'}` : ns.isPartialRecent ? `${ns.recentMpg.toFixed(1)} min (${ns.recentGames} games — partial)` : 'We don’t have enough verified games (<3)'}</b></li>\n            <li><span>${isBeginner ? 'Recent playing-time change' : 'Minutes difference'}</span><b>${ns.deltaMpg !== null ? `${minutesDeltaHtml(ns.deltaMpg)} min` : 'Unavailable'} ${renderRoleWarningBadge(ns, isBeginner)}</b></li>\n            <li><span>${esc(isBeginner ? `${statPlain} season total${tilesInDetails ? '' : ' / average'}` : `${selected.marketLabel} season total / avg`)}</span><b>${ns.seasonMarketTotal !== null ? `${ns.seasonMarketTotal}${tilesInDetails ? '' : ` (${ns.seasonMarketAvg.toFixed(1)} per game)`}` : 'Unavailable'}</b></li>\n", "            <li><span>${isBeginner ? 'Average minutes per game' : 'Season MPG'}</span><b>${esc(ns.seasonMpgDisplay)} ${isBeginner ? 'min' : 'MPG'}${ns.smallSample ? ` · <span class=\"cks-warn-tag cks-warn-sample\">${isBeginner ? 'Limited history' : 'Small Sample'}</span>` : ''}</b></li>\n            <li><span>${isBeginner ? 'Last 5 games playing time' : 'Recent appearances MPG'}</span><b>${ns.isFullLast5 ? `${ns.recentMpg.toFixed(1)} ${isBeginner ? 'min (last 5 games)' : 'MPG (Last 5)'}` : ns.isPartialRecent ? `${ns.recentMpg.toFixed(1)} min (${ns.recentGames} games — partial)` : 'We don’t have enough verified games (<3)'}</b></li>\n            <li><span>${isBeginner ? 'Recent playing-time change' : 'Minutes difference'}</span><b>${ns.deltaMpg !== null ? `${minutesDeltaHtml(ns.deltaMpg)} min` : 'Unavailable'} ${renderRoleWarningBadge(ns, isBeginner)}</b></li>\n            <li><span>${esc(isBeginner ? `${statPlain} season total / average` : `${selected.marketLabel} season total / avg`)}</span><b>${ns.seasonMarketTotal !== null ? `${ns.seasonMarketTotal} (${ns.seasonMarketAvg.toFixed(1)} per game)` : 'Unavailable'}</b></li>\n"],
    ["        const lbTitle = seasonRankLabel(lbMeta.code);\n", "        const lbTitle = isBeginner\n          ? beginnerLeaderboardLabel(lbMeta.code, labelYear(ds.now))\n          : top50PresetLabel(lbMeta.code, ds.now);\n"],
    ["    const ps = state.ps;\n    const activeMarket = state.market || 'all';\n", "    const ps = state.ps;\n    const year = labelYear(ds.now);\n    const activeMarket = state.market || 'all';\n"],
    ["        ? seasonRankLabel(pairedLbCode)\n", "        ? isBeginner\n          ? beginnerLeaderboardLabel(pairedLbCode, year)\n          : top50PresetLabel(pairedLbCode, ds.now)\n"],
    ["                  <span>Show full list</span>\n", "                  <span>${isBeginner ? 'Show complete Top 50 list' : 'Inspect complete Top 50 inline'}</span>\n"],
    ["    const ps = state.ps;\n    const conflicts = collectConflictExplanations(diagnostics, ranked.length, ds, true);\n", "    const ps = state.ps;\n    const year = labelYear(ds.now);\n    const conflicts = collectConflictExplanations(diagnostics, ranked.length, ds, true);\n"],
    ["    // 06 — Season top players\n    const g6Html = `\n      <div class=\"cks-preset-grid\" role=\"group\" aria-label=\"Season top players\">\n        ${SEASON_RANK_PRESETS.map(m => {\n", "    // 06 — All Top 50 Season Leaders\n    const g6Html = `\n      <div class=\"cks-preset-grid\" role=\"group\" aria-label=\"All Top 50 season leaders\">\n        ${LEADERBOARD_MARKETS.map(m => {\n"],
    ["        ${LEADERBOARD_MARKETS.map(m => {\n          const active = ps.leaderboard === m.code;\n          const cnt = countPreviewMatches(ds, {}, { leaderboard: m.code });\n          return `\n            <button type=\"button\" class=\"cks-preset-btn ${active ? 'is-active' : ''}\" data-act=\"ps-leaderboard\" data-code=\"${m.code}\" aria-pressed=\"${active}\">\n              <span>${esc(m.label)}</span>\n              <span class=\"cks-badge\">${ds.psContext.statsAvailable ? cnt : '—'}</span>\n            </button>\n          `;\n        }).join('')}\n      </div>\n", "        ${LEADERBOARD_MARKETS.map(m => {\n          const active = ps.leaderboard === m.code;\n          const cnt = countPreviewMatches(ds, {}, { leaderboard: m.code });\n          return `\n            <button type=\"button\" class=\"cks-preset-btn ${active ? 'is-active' : ''}\" data-act=\"ps-leaderboard\" data-code=\"${m.code}\" aria-pressed=\"${active}\">\n              <span>${esc(beginnerLeaderboardLabel(m.code, year))}</span>\n              <span class=\"cks-badge\">${ds.psContext.statsAvailable ? cnt : '—'}</span>\n            </button>\n          `;\n        }).join('')}\n      </div>\n"],
    ["        <label class=\"cks-check-item ${ps.inspectTop50 ? 'is-checked' : ''}\" style=\"margin-top:7px;\">\n          <span style=\"display:inline-flex;align-items:center;gap:10px;\">\n            <input type=\"checkbox\" data-act=\"ps-inspect-top50\" ${ps.inspectTop50 ? 'checked' : ''}>\n            <span>Show full list</span>\n          </span>\n        </label>\n      ` : ''}\n    `;\n\n    // 07 — Sort results\n", "        <label class=\"cks-check-item ${ps.inspectTop50 ? 'is-checked' : ''}\" style=\"margin-top:7px;\">\n          <span style=\"display:inline-flex;align-items:center;gap:10px;\">\n            <input type=\"checkbox\" data-act=\"ps-inspect-top50\" ${ps.inspectTop50 ? 'checked' : ''}>\n            <span>Show full Top 50 list</span>\n          </span>\n        </label>\n      ` : ''}\n      ${renderInfoDropdown(\n        'f-leaders-info',\n        'How Top 50 works',\n        `<p>Top 50 NBA players by total ${esc(formatSeasonDisplay(state.statsData?.season || regularSeason()))} regular-season stats.</p>`,\n        state.openDrops\n      )}\n    `;\n\n    // 07 — Sort results\n"],
    ["      ${renderCollapsibleSection('s03', '06', 'Season top players', Boolean(ps.leaderboard), 's03', g6Html)}\n", "      ${renderCollapsibleSection('s03', '06', 'All Top 50 leaders', Boolean(ps.leaderboard), 's03', g6Html)}\n"],
    ["    // 06 — Season top players (10 presets)\n    const s03Html = `\n      <div class=\"cks-preset-grid\" role=\"group\" aria-label=\"Season top players\">\n        ${SEASON_RANK_PRESETS.map(m => {\n", "    // 06 — All Top 50 Season Leaderboards (10 presets)\n    const updatedInfo = state.statsData?.updated ? ` · Updated ${formatMelbourneUpdated(state.statsData.updated)} (Melbourne)` : '';\n    const s03Html = `\n      <div class=\"cks-preset-grid\" role=\"group\" aria-label=\"Season Top 50 leaderboards\">\n        ${LEADERBOARD_MARKETS.map(m => {\n"],
    ["              <span>${esc(m.label)}</span>\n", "              <span>${esc(top50PresetLabel(m.code, ds.now))}</span>\n"],
    ["            <span>Show full list</span>\n          </span>\n        </label>\n      ` : ''}\n", "            <span>Show full Top 50 list</span>\n          </span>\n        </label>\n      ` : ''}\n      ${renderInfoDropdown(\n        'pro-s03-info',\n        'How Top 50 works',\n        `<p>League-wide Top 50 by official NBA.com ${esc(formatSeasonDisplay(state.statsData?.season || regularSeason()))} Regular Season TOTALS (combo components summed before ranking; competition tie ranks 1, 2, 2, 4)${esc(updatedInfo)}.</p>`,\n        state.openDrops\n      )}\n"],
    ["      ${renderCollapsibleSection('s03', '06', 'Season top players', Boolean(ps.leaderboard), 's03', s03Html)}\n", "      ${renderCollapsibleSection('s03', '06', 'All Top 50 leaderboards', Boolean(ps.leaderboard), 's03', s03Html)}\n"],
    ["    const ps = state.ps;\n    if (state.game) {\n", "    const ps = state.ps;\n    const year = labelYear(now);\n    if (state.game) {\n"],
    ["        label: seasonRankLabel(ps.leaderboard),\n", "        label: isBeginner ? beginnerLeaderboardLabel(ps.leaderboard, year) : top50PresetLabel(ps.leaderboard, now),\n"],
    ["                ${state.ps.inspectTop50 ? 'Hide list' : `Show list: ${esc(seasonRankLabel(state.ps.leaderboard))}`}\n", "                ${state.ps.inspectTop50 ? 'Hide complete Top 50' : `Inspect complete ${isBeginner ? beginnerLeaderboardLabel(state.ps.leaderboard, labelYear(ds.now)) : top50PresetLabel(state.ps.leaderboard, ds.now)}`}\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved preset/details edit must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Live refresh no longer moves the page (25 Dec 2026).
  for (const [next, prior] of [
    ["    // render() keeps the scroll position itself; never move the page again after the data arrives.\n    void loadAllData();\n    if (state.subPage === 'scorecard') void loadScorecardData(state.scorecardDate);\n", "    const y = window.scrollY;\n    void loadAllData();\n    if (state.subPage === 'scorecard') void loadScorecardData(state.scorecardDate);\n    else window.requestAnimationFrame(() => {\n      if (!disposed && state.subPage === 'board') window.scrollTo(0, y);\n    });\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved scroll fix must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Signal buttons: the visible explanation under each one is removed (25 Dec 2026).
  for (const [next, prior] of [
    ["import { queenPicks, queenResearchLabel, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-3';\n", "import { queenPicks, queenResearchLabel, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-2';\n"],
    ["import { selectStatLeaderSignal } from './scorecard-signals.mjs?v=signal-results-3';\n", "import { selectStatLeaderSignal } from './scorecard-signals.mjs?v=signal-results-2';\n"],
    ["          aria-pressed=\"${state.reboundSignal}\" title=\"Rebound Signal\"\n", "          aria-pressed=\"${state.reboundSignal}\" title=\"Rebounds only · Elite Props · Top 50 rebounders · 28+ MPG · Green matchup &amp; rank · Highest score per player per day\"\n"],
    ["        <button type=\"button\" class=\"cks-btn cks-btn-sm\" data-act=\"quick-filter\" data-filter=\"blockSignal\"\n          aria-pressed=\"${state.blockSignal}\" title=\"Block Signal\"\n", "        ${state.reboundSignal ? '<span class=\"cks-sub\">Rebounds only · Elite Props · Top 50 rebounders · 28+ MPG · Best score per player per day</span>' : ''}\n        <button type=\"button\" class=\"cks-btn cks-btn-sm\" data-act=\"quick-filter\" data-filter=\"blockSignal\"\n          aria-pressed=\"${state.blockSignal}\" title=\"Blocks only · Elite Props · Top 50 shot blockers · 28+ MPG · Green matchup &amp; rank · Highest score per player per day\"\n"],
    ["        <button type=\"button\" class=\"cks-btn cks-btn-sm\" data-act=\"quick-filter\" data-filter=\"stealSignal\"\n          aria-pressed=\"${state.stealSignal}\" title=\"Steal Signal\"\n", "        ${state.blockSignal ? '<span class=\"cks-sub\">Blocks only · Elite Props · Top 50 shot blockers · 28+ MPG · Best score per player per day</span>' : ''}\n        <button type=\"button\" class=\"cks-btn cks-btn-sm\" data-act=\"quick-filter\" data-filter=\"stealSignal\"\n          aria-pressed=\"${state.stealSignal}\" title=\"Steals only · Elite Props · Top 50 players by steals · 28+ MPG · Green matchup &amp; rank · Highest score per player per day\"\n"],
    ["        <button type=\"button\" class=\"cks-btn cks-btn-sm cks-king-filter\" data-act=\"quick-filter\" data-filter=\"kingSignal\"\n          aria-pressed=\"${state.kingSignal}\" title=\"King Signal\">\n          ${CK_KING_CROWN_SVG} King Signal${state.kingSignal ? ' ✓' : ''}\n        </button>\n", "        ${state.stealSignal ? '<span class=\"cks-sub\">Steals only · Elite Props · Top 50 players by steals · 28+ MPG · Best score per player per day</span>' : ''}\n        <button type=\"button\" class=\"cks-btn cks-btn-sm cks-king-filter\" data-act=\"quick-filter\" data-filter=\"kingSignal\"\n          aria-pressed=\"${state.kingSignal}\" title=\"Elite points · Top 30 by PPG · 28+ MPG · Green matchup, shot zones and pace · One line per player per slate\">\n          ${CK_KING_CROWN_SVG} King Signal${state.kingSignal ? ' ✓' : ''}\n        </button>\n        ${state.kingSignal ? '<span class=\"cks-sub\">Best qualifying Elite Points line per player per slate · Top 30 by PPG · 28+ MPG · Green matchup, pace and shot zones</span>' : ''}\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved signal explainer removal must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Slip button words use the approved graffiti font; numbers and odds stay plain (25 Dec 2026).
  for (const [next, prior] of [
    ["            ${inList ? (activeLineMode === 'alt' && altObj ? `<span class=\"cks-gfx-word\">✓ Alt Over</span> ${altObj.line} <span class=\"cks-gfx-word\">in Slip</span>` : '<span class=\"cks-gfx-word\">✓ In Slip</span>') : activeLineMode === 'alt' && altObj ? `<span class=\"cks-gfx-word\">+ Add Alt Over</span> ${altObj.line} (${altOddsText}) <span class=\"cks-gfx-word\">to Slip</span>` : `<span class=\"cks-gfx-word\">+ Add Opening Over</span> ${mainLine ?? '—'} (${oddsText}) <span class=\"cks-gfx-word\">to Slip</span>`}\n", "            ${inList ? (activeLineMode === 'alt' && altObj ? `✓ Alt Over ${altObj.line} in Slip` : '✓ In Slip') : activeLineMode === 'alt' && altObj ? `+ Add Alt Over ${altObj.line} (${altOddsText}) to Slip` : `+ Add Opening Over ${mainLine ?? '—'} (${oddsText}) to Slip`}\n"],
    ["            ${inList ? (activeLineMode === 'alt' && altObj ? `<span class=\"cks-gfx-word\">✓ Alt Over</span> ${altObj.line} <span class=\"cks-gfx-word\">in Slip</span>` : '<span class=\"cks-gfx-word\">✓ In Slip</span>') : activeLineMode === 'alt' && altObj ? `<span class=\"cks-gfx-word\">+ Add Alt Over</span> ${altObj.line} (${altOddsText}) <span class=\"cks-gfx-word\">to Slip</span>` : isBeginner ? '<span class=\"cks-gfx-word\">Save Player</span>' : '<span class=\"cks-gfx-word\">+ Add to Slip</span>'}\n", "            ${inList ? (activeLineMode === 'alt' && altObj ? `✓ Alt Over ${altObj.line} in Slip` : '✓ In Slip') : activeLineMode === 'alt' && altObj ? `+ Add Alt Over ${altObj.line} (${altOddsText}) to Slip` : isBeginner ? 'Save Player' : '+ Add to Slip'}\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved slip label edit must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Queen Alt Lines = Elite Overs with a real posted alt quote; Pro-only Alt Lines switch (25 Dec 2026).
  // Reverse only these exact approved edits; every other byte stays pinned.
  for (const [next, prior] of [
    ["import { queenPicks, queenResearchLabel, QUEEN_CROWN } from './queen-signal.mjs?v=queen-elite-2';\n", "import { queenPicks, queenResearchLabel, QUEEN_CROWN } from './queen-signal.mjs?v=queen-alt-1';\n"],
    ["import { renderPropScorecardHtml } from './scorecard.js?v=signal-results-2-queen-elite-1';\n", "import { renderPropScorecardHtml } from './scorecard.js?v=signal-results-2';\n"],
    ["const PRO_ALT_LINES_KEY = 'ck.pro.altlines.v1';\n", ""],
    ["    state.aligned = false;\n    if (state.ps.leaderboard === 'PTS') state.ps.leaderboard = '';\n", "    state.aligned = false;\n    state.removeAltLines = true;\n    if (state.ps.leaderboard === 'PTS') state.ps.leaderboard = '';\n"],
    ["    proAltLines: readJsonStorage(PRO_ALT_LINES_KEY, true) !== false,\n", "    removeAltLines: true,\n"],
    ["  // Pro only: Alt Lines switch. On by default; the member's choice is kept on this device and never reaches Beginner.\n  function proAltLinesOn() {\n    return state.mode === 'pro' && !guestVisitor() && state.proAltLines;\n  }\n  // Top of the filters: Pro gets the one Remove Alt Lines switch here. Beginner, Queen and guests keep the count.\n  function altSwitchOrCount(count, isBeginner) {\n    if (state.mode !== 'pro' || guestVisitor() || state.queenSignal) {\n      return `<div class=\"cks-sub\" style=\"margin:0 0 8px;\">${count} matching ${isBeginner ? 'results' : 'props'}</div>`;\n    }\n    const removed = !state.proAltLines;\n    return `<button type=\"button\" class=\"cks-btn cks-btn-sm ${removed ? 'is-active' : ''}\" style=\"margin:0 0 8px;min-height:40px;\" data-act=\"toggle-pro-alt\" data-testid=\"ck-remove-alt-lines-toggle\" aria-pressed=\"${removed}\">Remove Alt Lines: ${removed ? 'ON' : 'OFF'}</button>`;\n  }\n  // Queen shows the genuine alternate quote in both modes. Otherwise only Pro with Alt Lines on does.\n  function rowAltLine(r) {\n    if (guestVisitor()) return '';\n    if (state.queenSignal) return queenResearchLabel(r);\n    return proAltLinesOn() ? queenResearchLabel(r, 'Alt Line') : '';\n  }\n\n", ""],
    ["    if (val && key === 'queenSignal' && state.side === 'Under') state.side = 'Over';\n", ""],
    ["    const isAltListRow = r => Boolean(r?.isQueenAltLine === true || r?.isAltLine === true || r?.selectionKind === 'alt');\n    const visibleRanked = proAltLinesOn() && !state.queenSignal ? ranked : ranked.filter(r => !isAltListRow(r));\n\n    if (state.queenSignal) {\n      const picks = queenPicks(visibleRanked, { stats: state.statsData, postedRows: state.slate.props, includePace: state.includePace,\n        slateStale: Boolean(state.slate?.stale), nowMs: ds.now.getTime() });\n", "    const canShowAltLinesInList = () => state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false;\n    const isAltListRow = r => Boolean(r?.isQueenAltLine === true || r?.isAltLine === true || r?.selectionKind === 'alt');\n    const visibleRanked = canShowAltLinesInList() ? ranked : ranked.filter(r => !isAltListRow(r));\n\n    if (state.queenSignal) {\n      const hasAltLines = ds.preScored.some(r => r?.queenAltLine && Number.isFinite(r.queenAltLine.line));\n      const picks = queenPicks(visibleRanked, { stats: state.statsData, postedRows: state.slate.props, includePace: state.includePace,\n        slateStale: Boolean(state.slate?.stale), nowMs: ds.now.getTime(), requireAltLine: hasAltLines });\n"],
    ["\n        ${rowAltLine(r)}\n        <!-- 6–8. Three Equal-Width Columns: Value Prominent on Top, Label Below + Season Games Count -->\n", "\n        ${state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false && state.queenSignal ? queenResearchLabel(r) : ''}\n        <!-- 6–8. Three Equal-Width Columns: Value Prominent on Top, Label Below + Season Games Count -->\n"],
    ["          aria-pressed=\"${state.queenSignal}\" title=\"Queen Alt Lines\">\n          ${QUEEN_CROWN} Queen Alt Lines${state.queenSignal ? ' ✓' : ''}\n        </button>\n", "          aria-pressed=\"${state.queenSignal}\" title=\"Elite Overs · ~30% Reduced Alt Lines · Top 50 in exact stat per game · 30+ season MPG · Green Pace\">\n          ${QUEEN_CROWN} Queen Alt Lines${state.queenSignal ? ' ✓' : ''}\n        </button>\n        ${state.queenSignal ? '<span class=\"cks-sub\">Elite Overs · Closest ~30% reduced posted Alt Line + odds · Top 50 per game in exact stat (20+ games) · 30+ MPG · Green Pace.</span>' : ''}\n        ${state.mode === 'pro' && !guestVisitor() ? `\n          <button type=\"button\" class=\"cks-btn cks-btn-sm cks-remove-alt-toggle ${state.removeAltLines ? 'is-active' : ''}\" data-act=\"quick-filter\" data-filter=\"removeAltLines\"\n            data-testid=\"ck-remove-alt-lines-toggle\" aria-pressed=\"${state.removeAltLines}\"\n            title=\"Default ON keeps main Props list regular-only. Turn OFF to show verified alternate rows alongside regular lines. Opened Prop Breakdown chart always keeps both lines.\">\n            ${state.removeAltLines ? 'Remove Alt Lines: ON ✓' : 'Remove Alt Lines: OFF'}\n          </button>\n        ` : ''}\n"],
    ["        </div>\n        ${altSwitchOrCount(ranked.length, isBeginner)}\n        <div class=\"cks-rail-filters-body\">\n", "        </div>\n        <div class=\"cks-sub\" style=\"margin:0 0 8px;\">${ranked.length} matching ${isBeginner ? 'results' : 'props'}</div>\n        <div class=\"cks-rail-filters-body\">\n"],
    ["              ${altSwitchOrCount(ranked.length, isBeginner)}\n", "              <div class=\"cks-sub\">${ranked.length} matching ${isBeginner ? 'results' : 'props'}</div>\n"],
    ["    if (state.queenSignal) chips.push({ kind: 'flag:queenSignal', label: 'Queen Alt Lines' });\n    if (state.reboundSignal) chips.push({ kind: 'flag:reboundSignal', label: 'Rebound Signal' });\n", "    if (state.queenSignal) chips.push({ kind: 'flag:queenSignal', label: 'Queen Alt Lines' });\n    if (state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false) {\n      chips.push({ kind: 'flag:removeAltLines', label: 'Alt Lines Shown' });\n    }\n    if (state.reboundSignal) chips.push({ kind: 'flag:reboundSignal', label: 'Rebound Signal' });\n"],
    ["                ${priceLabel ? ` · <b>${esc(priceLabel)}</b>` : ''}\n              </div>\n              ${rowAltLine(r)}\n              ${rowContextHtml}\n            </div>\n", "                ${priceLabel ? ` · <b>${esc(priceLabel)}</b>` : ''}\n              </div>\n              ${state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false && state.queenSignal ? queenResearchLabel(r) : ''}\n              ${rowContextHtml}\n            </div>\n"],
    ["                ${esc(r.marketLabel)} · <b>${esc(priceLabel)}</b>\n              </div>\n              ${rowAltLine(r)}\n              ${rowContextHtml}\n            </div>\n", "                ${esc(r.marketLabel)} · <b>${esc(priceLabel)}</b>\n              </div>\n              ${state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false && state.queenSignal ? queenResearchLabel(r) : ''}\n              ${rowContextHtml}\n            </div>\n"],
    ["    if (act === 'toggle-pro-alt') {\n      state.proAltLines = !state.proAltLines;\n      writeJsonStorage(PRO_ALT_LINES_KEY, state.proAltLines);\n      render();\n      return;\n    }\n", ""],
    ["        setFilterFlag(k, false);\n", "        setFilterFlag(k, k === 'removeAltLines');\n"],
    ["        queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false, game: '', q: '', market: 'all', side: 'Over', view: 'rankings', sort: 'score', dir: 'desc',\n", "        queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false, removeAltLines: true, game: '', q: '', market: 'all', side: 'Over', view: 'rankings', sort: 'score', dir: 'desc',\n"],
    ["    state.mode = getExperienceMode();\n    state.onboardingDone = isOnboardingCompleted();\n", "    state.mode = getExperienceMode();\n    if (state.mode !== 'pro') {\n      state.removeAltLines = true;\n    }\n    state.onboardingDone = isOnboardingCompleted();\n"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved Queen edit must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Owner-approved Jokić portrait-only resolver: reverse these four exact scoped hunks.
  for (const [next, prior] of [
    [
      "import { curryPropsPortraitFor } from './curry-props-portrait.mjs';\nimport { jokicPropsPortraitFor } from './jokic-props-portrait.mjs';\n",
      "import { curryPropsPortraitFor } from './curry-props-portrait.mjs';\n"
    ],
    [
      "austinPropsPortraitFor(row, propsSurface) ?? curryPropsPortraitFor(row, propsSurface) ?? jokicPropsPortraitFor(row, propsSurface)\n",
      "austinPropsPortraitFor(row, propsSurface) ?? curryPropsPortraitFor(row, propsSurface)\n"
    ],
    [
      "renderPlayerAvatar({ player: p.name, team: p.team, espnPlayerId: espnId, nbaStats: { nbaPlayerId: p.id } }, 'cks-avatar-sm', 'props-top50')",
      "renderPlayerAvatar({ player: p.name, team: p.team, espnPlayerId: espnId, nbaStats: { nbaPlayerId: p.id } }, 'cks-avatar-sm')"
    ],
    [
      "renderPlayerAvatar(selected, 'cks-avatar-lg', 'props-drawer')",
      "renderPlayerAvatar(selected, 'cks-avatar-lg')"
    ]
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved Jokić portrait hunk must occur once: ' + next);
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Draft Remove Alt Lines visibility toggle: reverse only these exact hunks before original checksum.
  for (const [next, prior] of [
    ["    state.aligned = false;\n    state.removeAltLines = true;\n", "    state.aligned = false;\n"],
    ["    queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false,\n    removeAltLines: true,\n", "    queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false,\n"],
    ["    const canShowAltLinesInList = () => state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false;\n    const isAltListRow = r => Boolean(r?.isQueenAltLine === true || r?.isAltLine === true || r?.selectionKind === 'alt');\n    const visibleRanked = canShowAltLinesInList() ? ranked : ranked.filter(r => !isAltListRow(r));\n\n    if (state.queenSignal) {\n      const hasAltLines = ds.preScored.some(r => r?.queenAltLine && Number.isFinite(r.queenAltLine.line));\n      const picks = queenPicks(visibleRanked, { stats: state.statsData, postedRows: state.slate.props, includePace: state.includePace,\n        slateStale: Boolean(state.slate?.stale), nowMs: ds.now.getTime(), requireAltLine: hasAltLines });\n      ds.signalIds = new Set(picks.map(r => r.id));\n      return { ranked: picks, diagnostics, ds };\n    }\n    if (state.kingSignal) {\n      const picks = visibleRanked.filter(r => ds.kingIds.has(r.id));\n      ds.signalIds = ds.kingIds;\n      return { ranked: picks, diagnostics, ds };\n    }\n    if (state.reboundSignal || state.blockSignal || state.stealSignal) {\n      const preById = new Map(ds.preScored.map(r => [r.id, r]));\n      const fullSlateRanked = rankCourtKingsBoard(state.slate.props, {\n        includePace: state.includePace,\n        paceWindow: state.paceWindow,\n        side: state.view === 'watchlist' || state.view === 'mylist' ? 'Both' : state.side,\n        market: 'all',\n      }).map(r => {\n        const rich = preById.get(r.id);\n        return rich ? { ...r, nbaStats: rich.nbaStats, toughEval: rich.toughEval, queenAltLine: r.queenAltLine || rich.queenAltLine || null } : r;\n      });\n      const sigMatches = signalPicks(fullSlateRanked, ds.psContext.statsAvailable ? state.statsData.players : [], {\n        includePace: state.includePace, slateStale: Boolean(state.slate?.stale),\n      }, state.stealSignal ? 'STL' : state.blockSignal ? 'BLK' : 'REB');\n      const sigSet = new Set(sigMatches.map(r => r.id));\n      const picks = visibleRanked.filter(r => sigSet.has(r.id));\n      ds.signalIds = sigSet;\n      return { ranked: picks, diagnostics, ds };\n    }\n    return { ranked: visibleRanked, diagnostics, ds };", "    if (state.queenSignal) {\n      const hasAltLines = ds.preScored.some(r => r?.queenAltLine && Number.isFinite(r.queenAltLine.line));\n      const picks = queenPicks(ranked, { stats: state.statsData, postedRows: state.slate.props, includePace: state.includePace,\n        slateStale: Boolean(state.slate?.stale), nowMs: ds.now.getTime(), requireAltLine: hasAltLines });\n      ds.signalIds = new Set(picks.map(r => r.id));\n      return { ranked: picks, diagnostics, ds };\n    }\n    if (state.kingSignal) {\n      const picks = ranked.filter(r => ds.kingIds.has(r.id));\n      ds.signalIds = ds.kingIds;\n      return { ranked: picks, diagnostics, ds };\n    }\n    if (state.reboundSignal || state.blockSignal || state.stealSignal) {\n      const preById = new Map(ds.preScored.map(r => [r.id, r]));\n      const fullSlateRanked = rankCourtKingsBoard(state.slate.props, {\n        includePace: state.includePace,\n        paceWindow: state.paceWindow,\n        side: state.view === 'watchlist' || state.view === 'mylist' ? 'Both' : state.side,\n        market: 'all',\n      }).map(r => {\n        const rich = preById.get(r.id);\n        return rich ? { ...r, nbaStats: rich.nbaStats, toughEval: rich.toughEval, queenAltLine: r.queenAltLine || rich.queenAltLine || null } : r;\n      });\n      const sigMatches = signalPicks(fullSlateRanked, ds.psContext.statsAvailable ? state.statsData.players : [], {\n        includePace: state.includePace, slateStale: Boolean(state.slate?.stale),\n      }, state.stealSignal ? 'STL' : state.blockSignal ? 'BLK' : 'REB');\n      const sigSet = new Set(sigMatches.map(r => r.id));\n      const picks = ranked.filter(r => sigSet.has(r.id));\n      ds.signalIds = sigSet;\n      return { ranked: picks, diagnostics, ds };\n    }\n    return { ranked, diagnostics, ds };"],
    ["        ${state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false && state.queenSignal ? queenResearchLabel(r) : ''}\n        <!-- 6–8.", "        ${state.queenSignal ? queenResearchLabel(r) : ''}\n        <!-- 6–8."],
    ["        ${state.mode === 'pro' && !guestVisitor() ? `\n          <button type=\"button\" class=\"cks-btn cks-btn-sm cks-remove-alt-toggle ${state.removeAltLines ? 'is-active' : ''}\" data-act=\"quick-filter\" data-filter=\"removeAltLines\"\n            data-testid=\"ck-remove-alt-lines-toggle\" aria-pressed=\"${state.removeAltLines}\"\n            title=\"Default ON keeps main Props list regular-only. Turn OFF to show verified alternate rows alongside regular lines. Opened Prop Breakdown chart always keeps both lines.\">\n            ${state.removeAltLines ? 'Remove Alt Lines: ON ✓' : 'Remove Alt Lines: OFF'}\n          </button>\n        ` : ''}\n", ""],
    ["    if (state.queenSignal) chips.push({ kind: 'flag:queenSignal', label: 'Queen Alt Lines' });\n    if (state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false) {\n      chips.push({ kind: 'flag:removeAltLines', label: 'Alt Lines Shown' });\n    }\n", "    if (state.queenSignal) chips.push({ kind: 'flag:queenSignal', label: 'Queen Alt Lines' });\n"],
    ["              ${state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false && state.queenSignal ? queenResearchLabel(r) : ''}\n              ${rowContextHtml}\n            </div>\n          </div>\n        </td>\n        <td><span class=\"${dvpTone}\"", "              ${state.queenSignal ? queenResearchLabel(r) : ''}\n              ${rowContextHtml}\n            </div>\n          </div>\n        </td>\n        <td><span class=\"${dvpTone}\""],
    ["              ${state.mode === 'pro' && !guestVisitor() && state.removeAltLines === false && state.queenSignal ? queenResearchLabel(r) : ''}\n              ${rowContextHtml}\n            </div>\n          </div>\n        </div>\n        <div class=\"cks-mcard-metrics\">", "              ${state.queenSignal ? queenResearchLabel(r) : ''}\n              ${rowContextHtml}\n            </div>\n          </div>\n        </div>\n        <div class=\"cks-mcard-metrics\">"],
    ["        setFilterFlag(k, k === 'removeAltLines');\n", "        setFilterFlag(k, false);\n"],
    ["        queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false, removeAltLines: true, game: '',", "        queenSignal: false, reboundSignal: false, blockSignal: false, stealSignal: false, kingSignal: false, game: '',"],
    ["    state.mode = getExperienceMode();\n    if (state.mode !== 'pro') {\n      state.removeAltLines = true;\n    }\n    state.onboardingDone = isOnboardingCompleted();", "    state.mode = getExperienceMode();\n    state.onboardingDone = isOnboardingCompleted();"],
  ]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved removeAltLines edit must occur once: ' + next.slice(0, 60));
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  // Approved #516 toolbar (24 Dec 2026): reverse only these exact edits. No player-card code is involved.
  for (const [next, prior] of [
  [
    "        <div class=\"cks-search-filter-row\">\n          <div class=\"cks-search-wrap\">\n",
    "        <div class=\"cks-search-filter-row\">\n          <button\n            type=\"button\"\n            class=\"cks-btn cks-top-filters-btn\"\n            data-act=\"open-filters\"\n            data-role=\"top-filters-btn\"\n            data-testid=\"ck-top-filters-btn\"\n          >Filters</button>\n          <div class=\"cks-search-wrap\">\n"
  ],
  [
    "          >Top Prop Results</button>\n",
    "          >top-prop results</button>\n"
  ],
  [
    "          >Top 50 Scorers</button>\n",
    "          >Top 50 scorers</button>\n"
  ],
  [
    "            class=\"cks-btn cks-top-filters-btn\"\n            data-act=\"open-filters\"\n            data-role=\"top-filters-btn\"\n            data-testid=\"ck-top-filters-btn\"\n          >Filters</button>\n        </div>\n        <div class=\"cks-top-mode-tools\">\n",
    "            class=\"cks-btn cks-btn-sm\"\n            data-act=\"toggle-slip\"\n            data-role=\"top-slip-btn\"\n            data-testid=\"ck-board-slip-btn\"\n          >Bet Slip (0)</button>\n"
  ],
  [
    "    }\n    const searchInput = headerEl.querySelector('[data-act=\"search\"]');\n",
    "    }\n    const topSlipBtn = headerEl.querySelector('[data-role=\"top-slip-btn\"]');\n    if (topSlipBtn) {\n      const slipState = slipCtrl.getState();\n      topSlipBtn.textContent = `Bet Slip (${slipState.items.length})`;\n      topSlipBtn.classList.toggle('is-active', Boolean(slipState.open));\n    }\n    const searchInput = headerEl.querySelector('[data-act=\"search\"]');\n"
  ],
  [
    "      searchInput.placeholder = 'Search Players';\n",
    "      searchInput.placeholder = isBeginner ? 'Search any player or NBA team…' : 'Search players or teams…';\n"
  ]
]) {
    assert.equal(approvedBoard.split(next).length, 2, 'approved toolbar edit must occur once: ' + next);
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  for (const [next, prior] of [
    ["    // The score normalizer strips explicit void markers; preserve only those\n    // markers for the chart from the same visible slate prop, not for scoring.\n    const sourceLogRows = (state.slate.props || []).filter(row => row.id === selected.id);\n    const sourceChartLogs = sourceLogRows.length === 1 ? sourceLogRows[0].logs : null;\n    const logs = Array.isArray(selected.logs) ? selected.logs.slice(0, 10).map((g, idx) => {\n      const raw = Array.isArray(sourceChartLogs) ? sourceChartLogs[idx] : null;\n      return raw && raw.date === g.date && raw.stat === g.stat &&\n        (raw.void === true || raw.didNotPlay === true || String(raw.outcome || '').toLowerCase() === 'void')\n        ? { ...g, void: true } : g;\n    }).reverse() : [];", "    const logs = Array.isArray(selected.logs) ? selected.logs.slice(0, 10).reverse() : [];"],
    ["              : evaluatedLogs.length\n                ? '0/0 decided'\n                : activeLineMode === 'alt'\n                  ? 'Awaiting game logs'\n                  : isBeginner\n                    ? esc(describeRecentTargetHistory(selected))\n                    : selected.hitPct != null\n                      ? `${selected.hitPct}% hit`\n                      : 'Awaiting game logs'", "              : evaluatedLogs.length\n                ? '0/0 decided'\n                : isBeginner\n                  ? esc(describeRecentTargetHistory(selected))\n                  : selected.hitPct != null\n                    ? `${selected.hitPct}% hit`\n                    : 'Awaiting game logs'"],
  [
    "          <span>Zones: <b class=\"${!b.zonesSkipped && b.zonesAvailable && b.zonePts > 0.05 ? 'cks-pos' : b.zonePts < -0.05 ? 'cks-neg' : 'cks-neu'}\">${b.zonesSkipped ? '<span aria-hidden=\"true\">N/A</span><span class=\"cks-sr-only\">Shot zones not applicable to this market</span>' : !b.zonesAvailable ? 'Unavailable' : fmtSigned(b.zonePts)}</b></span>\n",
    "          <span>Zones: <b class=\"${!b.zonesSkipped && b.zonesAvailable && b.zonePts > 0.05 ? 'cks-pos' : b.zonePts < -0.05 ? 'cks-neg' : 'cks-neu'}\">${b.zonesSkipped || !b.zonesAvailable ? '—' : fmtSigned(b.zonePts)}</b></span>\n"
  ],
  [
    "        <td><span class=\"${zoneTone}\">${b.zonesSkipped ? '<span aria-hidden=\"true\">N/A</span><span class=\"cks-sr-only\">Shot zones not applicable to this market</span>' : !b.zonesAvailable ? 'Unavailable' : fmtSigned(b.zonePts)}</span></td>\n",
    "        <td><span class=\"${zoneTone}\">${b.zonesSkipped || !b.zonesAvailable ? '—' : fmtSigned(b.zonePts)}</span></td>\n"
  ],
  [
    "      state.selectedId = el.dataset.id;\n      state.explicitSelectedId = el.dataset.id;\n",
    "      state.selectedId = el.dataset.id;\n"
  ],
  [
    "    const explicitSelection = orderedRows.find(r => r.id === state.explicitSelectedId);\n    if (!explicitSelection) state.explicitSelectedId = null;\n    const selected = explicitSelection || (isMobileViewport\n      ? orderedRows.find(r => r.id === state.selectedId) || orderedRows[0] || null\n      : resolveDefaultProp(visible, ds.kingIds));\n    if (state.selectedId !== selected?.id) {\n      state.selectedId = selected?.id ?? null;\n      state.pickedLogIndex = 0;\n      state.pickedZoneId = null;\n    }\n",
    "    let selected = orderedRows.find(r => r.id === state.selectedId) || orderedRows[0] || null;\n    if (selected && state.selectedId !== selected.id) state.selectedId = selected.id;\n"
  ],
  [
    "    selectedId: null,\n    explicitSelectedId: null,\n",
    "    selectedId: null,\n"
  ],
  [
    "import { resolveDefaultProp } from './default-prop-preview.mjs';\nimport { paceMeterView } from './pace-meter.mjs';\n",
    "import { paceMeterView } from './pace-meter.mjs';\n"
  ],
  [
    "          cacheSessionSlate(() => sessionStorage, SLATE_SESSION_KEY, slateRes);\n",
    "          try { sessionStorage.setItem(SLATE_SESSION_KEY, JSON.stringify({ at: Date.now(), data: slateRes })); } catch {}\n"
  ],
  // Concept 1 graffiti font: signed minutes change without brackets, season average only in Player Details.
  ["// The signed change only; the averages around it stay plain. Zero or unknown gets no colour.\nfunction minutesDeltaHtml(delta) {\n  const text = fmtSigned(delta, 1), n = parseFloat(String(text).replace('−', '-'));\n  return `<span class=\"cks-min-delta${n > 0 ? ' is-up' : n < 0 ? ' is-down' : ''}\">${esc(text)}</span>`;\n}\n\n", ""],
  ["    return `LAST 5 ${ns.recentMpg.toFixed(1)} MPG ${minutesDeltaHtml(ns.deltaMpg)}`;", "    return `L5: ${ns.recentMpg.toFixed(1)} MPG (${fmtSigned(ns.deltaMpg, 1)})`;"],
  ["  if (!ns) return 'LAST 5 Unavailable';", "  if (!ns) return 'L5: Unavailable';"],
  ["  return 'LAST 5 Unavailable';\n}", "  return 'L5: Unavailable';\n}"],
  ["    bits.push(renderRecentMpgText(ns)); // the season average lives in Player Details only", "    bits.push(`${esc(ns.seasonMpgDisplay)} MPG (${ns.gp} GP) · ${esc(renderRecentMpgText(ns))}`);"],
  ["`${minutesDeltaHtml(ns.deltaMpg)} min`", "`${fmtSigned(ns.deltaMpg, 1)} min`"],
  // Prop Breakdown flicker fix: the same HTML, applied without rebuilding the open panel.
  ["import { createStableRenderer } from './stable-render.mjs';\n", ""],
  ["  // Same prop: change only what differs. New prop, page or list: a normal fresh render.\n  const stablePortal = createStableRenderer(filtersPortalEl);\n  const stableBody = createStableRenderer(bodyEl);\n", ""],
  ["      stablePortal.reset();\n      stableBody.reset();\n", ""],
  ["    stableBody.render(`\n", "    bodyEl.innerHTML = `\n"],
  ["    `, { keep: priorBreakdownId === String(selected?.id ?? '') });\n", "    `;\n"],
  ["    stablePortal.render(`\n", "    filtersPortalEl.innerHTML = `\n"],
  ["    `);\n\n    const nextModalEl", "    `;\n\n    const nextModalEl"],
  [
    "import { cacheSessionSlate } from './slate-session-cache.mjs';\nimport { paceMeterView } from './pace-meter.mjs';\n",
    "import { paceMeterView } from './pace-meter.mjs';\n"
  ]
]) {
    assert.equal(approvedBoard.split(next).length, 2, 'exact approved Props hunk must occur once: ' + next);
    approvedBoard = approvedBoard.replace(next, () => prior);
  }
  const kingWrapper = "function withQualifiedKingPortrait(avatar, mural) {\n  return mural ? `<span class=\"cks-avatar-with-king\">${avatar}${mural}</span>` : avatar;\n}\n";
  assert.equal(approvedBoard.split(kingWrapper).length, 2, 'exact approved King wrapper must occur once');
  let beforeKingPlacement = approvedBoard.replace(kingWrapper, '');
  // Owner-approved starting-Coin limit in the welcome popup (24 Dec 2026): reverse only these exact edits.
  for (const [next, prior] of [
    ['  let welcomeMax = 10000;\n', ''],
    ["error, max: welcomeMax });", 'error });'],
    ['    loadWelcomeLimit();\n', ''],
    ['coinsPerUnit(coins, pct, welcomeMax);', 'coinsPerUnit(coins, pct);'],
    ["`Enter a whole number from 100 to ${welcomeMax.toLocaleString('en-US')} play Coins.`", "'Enter a whole number from 100 to 10,000 play Coins.'"],
    ['coinsPerUnit(coins, pct, welcomeMax) == null', 'coinsPerUnit(coins, pct) == null'],
  ]) {
    assert.equal(beforeKingPlacement.split(next).length, 2, 'approved Coin-limit edit must occur once: ' + next);
    beforeKingPlacement = beforeKingPlacement.replace(next, prior);
  }
  beforeKingPlacement = beforeKingPlacement.replace(/  \/\/ Yearly members can start higher\.[^\n]*\n  function loadWelcomeLimit\(\) \{\n[\s\S]*?\n  \}\n/, '');
  for (const surface of ['beginner-card','pro-desktop-row','pro-mobile-card']) {
    const cls = surface === 'beginner-card' ? 'cks-avatar-lg' : '';
    const baseCall = "renderPlayerAvatar(r, '" + cls + "', state.view === 'rankings' ? '" + surface + "' : '')";
    const gate = "locallyQualifiedKing && r.isKingSignal === true ? CK_QUALIFIED_KING_MURAL : ''";
    const next = '${withQualifiedKingPortrait(' + baseCall + ', ' + gate + ')}\n            <div>\n              <div class="cks-player-name">';
    const prior = '${' + baseCall + '}\n            <div>\n              <div class="cks-player-name">\n                ${' + gate + '}';
    assert.equal(beforeKingPlacement.split(next).length, 2, 'exact approved King placement must occur once in ' + surface);
    beforeKingPlacement = beforeKingPlacement.replace(next, prior);
  }
  const displayOnly = beforeKingPlacement.replace(/  \/\/ Presentation only: keep full qualification wording accessible; never alter the passed checks\.\n[\s\S]*?\n(?=  function renderBeginnerCard)/, '').replaceAll('renderCompactCardChecks(r.topGroup?.passedChecks || [])', `(r.topGroup?.passedChecks || []).map(c => \`<span class="cks-check-pill">\${esc(c)}</span>\`).join('')`)
    .replace(/  function formatCardDecimalOdds\(row\) \{\n[\s\S]*?\n  \}\n/, '')
    .replace('    const priceLabel = formatCardDecimalOdds(r);\n', `    const priceLabel = r.americanOdds || (r.decimalOdds ? r.decimalOdds.toFixed(2) : '');\n`)
    .replace(`    const priceLabel = formatCardDecimalOdds(r) || 'No price';\n`, `    const priceLabel = r.americanOdds || (r.decimalOdds ? r.decimalOdds.toFixed(2) : 'No price');\n`);
  // Full reviewed integration baseline, after its two separately approved score-suffix edits.
  // Hash is checked even on shallow CI checkouts; the original test skipped when origin/main was missing.
  // Admin approved only this exact chart heading replacement in PR #474.
  // Restore the exact prior source for the whole-file hash; all other bytes remain pinned.
  assert.equal((displayOnly.match(/<span>Last Ten<\/span>/g) || []).length, 1);
  const headingRestored = displayOnly.replace('<span>Last Ten</span>', "<span>${isBeginner ? 'Last 10 games played' : 'Last 10 appearances'}</span>");
  assert.equal(createHash('sha256').update(headingRestored).digest('hex'), '349bb8a778adaea553855256f829be200f74d53f789aef0937a089c0108f11e7', 'board.js must match exact integrated baseline except approved score suffixes, compact reason text, King placement and single Last Ten heading');

  assert.match(css, /\.cks-bcard \.cks-player-name,\s*\n\.cks-mcard \.cks-player-name,\s*\n\.cks-bcard \.cks-player-name > span,\s*\n\.cks-mcard \.cks-player-name > span \{\s*\n\s*font-size: 1\.656rem !important; \/\* 1\.38rem \* 1\.2 \*\//);
  assert.match(css, /\.cks-bcard \.cks-card-teamhead strong,\s*\n\.cks-mcard \.cks-card-teamhead strong \{\s*\n\s*font-size: 1\.344rem; \/\* 1\.12rem \* 1\.2 \*\//);
  assert.match(css, /\.cks-bcard \.cks-rank-pill,\s*\n\.cks-mcard \.cks-rank-pill \{\s*\n\s*font-size: 0\.864rem; \/\* 0\.72rem \* 1\.2 \*\//);
  assert.match(css, /font-size: 1\.536rem !important; \/\* 1\.28rem \* 1\.2 \*\//);
  assert.match(css, /font-size: 1\.464rem !important; \/\* 1\.22rem \* 1\.2 \*\//);
  assert.match(css, /font-size: 1\.296rem; \/\* 1\.08rem \* 1\.2 \*\//);

  // Every new rule scaling text must say ".cks-bcard"/".cks-mcard" and nowhere say "drawer-hero"
  // (the expanded breakdown panel) or touch the pace/DvP boxes, which belong to Astra's area.
  const patchStart = css.indexOf('/* Player card presentation:');
  assert.ok(patchStart > -1, 'expected the player-card presentation patch comment');
  const patchEnd = css.indexOf('/* Anchor the original King graphic',patchStart);
  assert.ok(patchEnd > patchStart);
  const patch = css.slice(patchStart,patchEnd);
  const patchSelectorsOnly = patch.replace(/\/\*[\s\S]*?\*\//g, ''); // strip comments before scanning selectors
  assert.ok(!patchSelectorsOnly.includes('drawer-hero'), 'patch must not touch the expanded breakdown drawer');
  assert.ok(!patchSelectorsOnly.includes('cks-breakdown-pace-box'), 'patch must not touch the pace box (Astra\'s area)');
  assert.ok(!patchSelectorsOnly.includes('cks-breakdown-defense-box'), 'patch must not touch the defense/DvP box (Astra\'s area)');
  assert.ok(!patchSelectorsOnly.includes('cks-avatar-img'), 'patch must not touch the avatar image element, only its frame border');
  assert.match(patch, /border-color: var\(--cks-gold\)/);
  assert.match(patch, /var\(--cks-green\)/);
});

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp' };
function serveSiteRoot() {
  return new Promise(resolvePromise => {
    const server = createServer((req, res) => {
      const reqPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const filePath = join(ROOT, 'site', reqPath);
      if (!filePath.startsWith(join(ROOT, 'site'))) { res.writeHead(403); return res.end(); }
      if (!existsSync(filePath)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolvePromise(server));
  });
}

test(
  'player card: name/team-role/rank measure ~1.20x their own pre-patch size under the real board.css cascade; avatar frame gets a graffiti-colored border only',
  { skip: !chromium && 'Playwright required for browser geometry checks' },
  async () => {
    const fixturePath = join(ROOT, 'site', '__ci_test_player_card_fixture.html');
    // Mirrors the real renderBeginnerCard markup structure/classes as of this commit (board.js
    // is not exported for isolated import, so this fixture is hand-built to match it exactly;
    // the static test above pins board.js byte-identical to origin/main so this stays faithful).
    writeFileSync(
      fixturePath,
      `<!DOCTYPE html><html><head>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/court-kings/board.css">
        </head><body><div class="cks-root"><div class="cks-bcard-list">
        <article class="cks-bcard" data-testid="ck-beginner-card">
          <div class="cks-card-teamhead" data-testid="ck-card-teamhead">
            <strong>Los Angeles Lakers <span class="cks-card-crown" title="Elite Props"><svg viewBox="0 0 64 44"><path d="M0 0h64v44H0z"/></svg></span></strong>
            <span class="cks-rank-pill">#1 · 92.4</span>
          </div>
          <div class="cks-bcard-head">
            <div class="cks-player-cell">
              <span class="cks-avatar cks-avatar-lg"><span class="cks-avatar-fallback">LJ</span><img class="cks-avatar-img" src="/court-kings/heads/1630559-lakers-hoodie.5f24bf217e9c86e3.webp" alt=""></span>
              <div class="cks-player-name"><span>LeBron James</span></div>
            </div>
          </div>
        </article>
        </div></div>
        </body></html>`,
      'utf8'
    );
    const server = await serveSiteRoot();
    const { port } = server.address();
    const browser = await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(`http://127.0.0.1:${port}/__ci_test_player_card_fixture.html`);
      await page.locator('.cks-avatar-img').waitFor();

      const measured = await page.evaluate(() => {
        const px = el => parseFloat(getComputedStyle(el).fontSize);
        const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const name = document.querySelector('.cks-player-name');
        const teamhead = document.querySelector('.cks-card-teamhead strong');
        const rank = document.querySelector('.cks-rank-pill');
        const avatar = document.querySelector('.cks-avatar-lg');
        const img = document.querySelector('.cks-avatar-img');

        // The patched rules use !important, so an inline style can't toggle them back to the
        // pre-patch value for an on-element before/after comparison; compare the live computed
        // size directly against rootPx * the known pre-patch rem value * 1.2 instead.
        return {
          nameRatio: px(name) / (rootPx * 1.38),
          teamheadRatio: px(teamhead) / (rootPx * 1.12),
          rankRatio: px(rank) / (rootPx * 0.72),
          avatarBoxShadow: getComputedStyle(avatar).boxShadow,
          imgSrc: img.getAttribute('src'),
        };
      });

      assert.ok(Math.abs(measured.nameRatio - 1.2) < 0.01, `name should be ~1.20x its pre-patch size, got ${measured.nameRatio}`);
      assert.ok(Math.abs(measured.teamheadRatio - 1.2) < 0.01, `team/role heading should be ~1.20x its pre-patch size, got ${measured.teamheadRatio}`);
      assert.ok(Math.abs(measured.rankRatio - 1.2) < 0.01, `rank pill should be ~1.20x its pre-patch size, got ${measured.rankRatio}`);
      assert.equal(measured.imgSrc, '/court-kings/heads/1630559-lakers-hoodie.5f24bf217e9c86e3.webp', 'avatar image itself must be unchanged');
      // Graffiti border uses the existing brand gold/green, not a new generated image.
      assert.match(measured.avatarBoxShadow, /\d+, \d+, \d+/);

      await page.close();
    } finally {
      await browser.close().catch(() => {});
      await new Promise(r => server.close(r));
      rmSync(fixturePath, { force: true });
    }
  }
);
