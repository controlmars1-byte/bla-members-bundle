// Scorecard live-refresh must not flash the frozen-pregame loading placeholder.
// Run: node --test tests/scorecard-refresh.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderPropScorecardHtml } from "../site/court-kings/scorecard.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("scorecard loading placeholder is reserved for the first paint", () => {
  const boardJs = readFileSync(join(ROOT, "site/court-kings/board.js"), "utf8");
  const appJs = readFileSync(join(ROOT, "site/foundations/app.js"), "utf8");
  const scorecardJs = readFileSync(join(ROOT, "site/court-kings/scorecard.js"), "utf8");

  assert.match(scorecardJs, /Loading frozen pregame snapshots &amp; official finals/);
  assert.match(boardJs, /const initialLoad = !state\.scorecardData;/);
  assert.match(boardJs, /if \(initialLoad\) \{\s*state\.scorecardLoading = true;/);
  assert.doesNotMatch(
    boardJs,
    /if \(dateParam && dateParam !== state\.scorecardData\?\.slateDate\) state\.scorecardData = null;\s*state\.scorecardLoading = true;\s*state\.scorecardError = '';\s*render\(\);/,
  );
  assert.match(boardJs, /if \(html !== lastScorecardHtml\)/);
  assert.match(boardJs, /if \(state\.subPage === 'scorecard'\) void loadScorecardData\(state\.scorecardDate\);/);
  assert.match(boardJs, /window\.addEventListener\('ck:live-refresh', onLiveRefresh\);/);
  assert.match(boardJs, /window\.removeEventListener\('ck:live-refresh', onLiveRefresh\);/);
  assert.match(appJs, /board\.js\?v=player-dp-2x-type-118-nowrap-5-live-refresh-1-scorecard-stable-1-search-filter-compact-1/);
});

test("rendered scorecard keeps results visible unless loading is explicitly requested", () => {
  const scorecardData = {
    slateDate: "2026-12-19",
    availableDates: ["2026-12-19"],
    hits: [],
    allResults: [
      {
        snapshotKey: "tatum-pts",
        player: "Jayson Tatum",
        team: "BOS",
        game: "BOS @ NYK",
        market: "points",
        marketLabel: "Points",
        side: "over",
        line: 26.5,
        originalScore: 81.2,
        grade: "pending",
        passedChecks: ["Matchup"],
      },
    ],
    missingSnapshotGames: [],
    summary: { total: 1, hits: 0, misses: 0, pushes: 0, voids: 0, pending: 1, decided: 0, hitRatePct: null },
  };

  const loaded = renderPropScorecardHtml({
    scorecardData,
    loading: false,
    tab: "all",
    gradeFilter: "all",
    selectedDate: "2026-12-19",
  });
  assert.match(loaded, /Actual Hit Rate \(Hits \/ Decided\)/);
  assert.match(loaded, /Frozen Pre-Tip/);
  assert.match(loaded, /All \(1\)/);
  assert.match(loaded, /Jayson Tatum/);
  assert.doesNotMatch(loaded, /Loading frozen pregame snapshots/);

  const refreshing = renderPropScorecardHtml({
    scorecardData,
    loading: false,
    tab: "all",
    gradeFilter: "all",
    selectedDate: "2026-12-19",
  });
  assert.equal(refreshing, loaded);

  const firstPaint = renderPropScorecardHtml({
    scorecardData: null,
    loading: true,
    tab: "hits",
  });
  assert.match(firstPaint, /Loading frozen pregame snapshots &amp; official finals/);
});
