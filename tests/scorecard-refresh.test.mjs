// Scorecard live-refresh must not flash the frozen-pregame loading placeholder.
// Run: node --test tests/scorecard-refresh.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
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
        tipISO: "2026-12-19T22:00:00.000Z",
        frozenSignalEvidence: {
          source: "pre-tip-snapshot", version: "fixture-v1", capturedAt: "2026-12-19T20:00:00.000Z",
          membership: { king: true, queen: false }
        },
        passedChecks: ["Matchup"],
      },
    ],
    missingSnapshotGames: [],
    summary: { total: 1, hits: 0, misses: 0, pushes: 0, voids: 0, pending: 1, decided: 0, hitRatePct: null },
  };

  const loaded = renderPropScorecardHtml({
    scorecardData,
    loading: false,
    signalFilter: "king",
    selectedDate: "2026-12-19",
  });
  assert.match(loaded, /Actual Hit Rate \(Hits \/ Decided\)/);
  assert.match(loaded, /Frozen Pre-Tip/);
  assert.match(loaded, /1 saved/);
  assert.match(loaded, /Jayson Tatum/);
  assert.doesNotMatch(loaded, /Loading frozen pregame snapshots/);

  const refreshing = renderPropScorecardHtml({
    scorecardData,
    loading: false,
    signalFilter: "king",
    selectedDate: "2026-12-19",
  });
  assert.equal(refreshing, loaded);

  const missing = renderPropScorecardHtml({ scorecardData, signalFilter: "rebound" });
  assert.match(missing, /No pre-tip signal membership is available/);
  assert.doesNotMatch(missing, /Jayson Tatum/);
  const queen = renderPropScorecardHtml({ scorecardData, signalFilter: "queen" });
  assert.doesNotMatch(queen, /22 of 24 graded lines hit/);
  assert.match(readFileSync(join(ROOT, "site/foundations/settings.js"), "utf8"), /22 of 24 lines \(91.7%\)/);
  assert.match(queen, /No verified matches for this signal/);
  assert.doesNotMatch(queen, /Jayson Tatum/);
  const late = renderPropScorecardHtml({
    scorecardData: { ...scorecardData, allResults: scorecardData.allResults.map(row => ({
      ...row, frozenSignalEvidence: { ...row.frozenSignalEvidence, capturedAt: row.tipISO }
    })) }, signalFilter: "king"
  });
  assert.match(late, /No pre-tip signal membership is available/);
  assert.doesNotMatch(late, /Jayson Tatum/);

  const unfiltered = renderPropScorecardHtml({ scorecardData });
  assert.match(unfiltered, /Jayson Tatum/);
  assert.doesNotMatch(unfiltered, /aria-pressed="true"/);
  const firstPaint = renderPropScorecardHtml({
    scorecardData: null,
    loading: true,
    signalFilter: "rebound",
  });
  assert.match(firstPaint, /Loading frozen pregame snapshots &amp; official finals/);
});


test("legacy results remain archived and missing signal evidence is unavailable, not an outcome", () => {
  // A historical Results payload stores official outcomes and green indicators, not signal membership.
  const row = (key, grade, finalStat) => ({
    snapshotKey: key, id: key, player: `Archive Fixture ${key}`, team: "A", game: "A at B",
    market: "reb", marketLabel: "Rebounds", line: 7.5, side: "over", originalScore: 69.4,
    tipISO: "2026-12-19T22:00:00.000Z", greenIndicators: {paceGreen: true, matchupGreen: true},
    grade, finalStat
  });
  const scorecardData = {
    slateDate: "2026-12-19",
    availableDates: ["2026-12-19"],
    allResults: [row("alpha", "hit", 9), row("beta", "miss", 7), row("gamma", "pending", null)]
  };

  const archive = renderPropScorecardHtml({ scorecardData });
  assert.equal((archive.match(/data-testid="ck-scorecard-row"/g) || []).length, 3);
  for (const grade of ["hit", "miss", "pending"]) assert.ok(archive.includes(`data-grade="${grade}"`));
  assert.match(archive, /50\.0% \(1 Hit \/ 2 Decided\)/);
  assert.equal((archive.match(/<small>Unavailable<\/small>/g) || []).length, 5);
  for (const signalFilter of ["rebound", "steal", "block", "king", "queen"]) {
    const filtered = renderPropScorecardHtml({ scorecardData, signalFilter });
    assert.match(filtered, /No pre-tip signal membership is available for this slate/);
    assert.doesNotMatch(filtered, /data-testid="ck-scorecard-row"|0 saved|0 verified/);
  }
});

test("a pending refresh does not restore stale scroll or navigation involving the scorecard", async () => {
  const src = readFileSync(join(ROOT, "site/gemini/ck-live-refresh.js"), "utf8");
  const board = "#/?member=court-kings";
  const scorecard = board + "&view=scorecard";
  const legacy = "#/?member=prop-scorecard";
  for (const [start, next, userScroll] of [
    [scorecard, scorecard, 1420],
    [scorecard, board, 180],
    [board, scorecard, 920],
    [legacy, scorecard, 920],
  ]) {
    const historyRestores = [];
    const location = { hash: start, pathname: "/dashboard", search: "" };
    const document = {
      activeElement: null,
      visibilityState: "visible",
      readyState: "complete",
      addEventListener() {},
      querySelectorAll() { return []; },
    };
    const window = {
      scrollX: 0,
      scrollY: 0,
      scrollTo(_x, y) { this.scrollY = y; },
      addEventListener() {},
    };
    vm.runInNewContext(src, {
      window, document, location, URLSearchParams,
      history: { replaceState(...args) { historyRestores.push(args); } },
      fetch: async () => ({ ok: false, status: 304 }),
      setInterval: () => 1,
      clearInterval() {},
    });
    let resumed;
    let started = false;
    const network = new Promise(resolve => { resumed = resolve; });
    window.CKLiveRefresh.register(async () => {
      started = true;
      await network;
    });
    const refresh = window.CKLiveRefresh.refresh();
    assert.equal(started, true);
    window.scrollY = userScroll;
    location.hash = next;
    resumed();
    await refresh;
    assert.equal(window.scrollY, userScroll, start + " → " + next);
    assert.deepEqual(historyRestores, [], "a committed route change must not be undone");
    window.CKLiveRefresh.stop();
  }
});
