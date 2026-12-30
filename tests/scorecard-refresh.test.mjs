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

  assert.match(scorecardJs, /Loading King and Queen results/);
  assert.match(boardJs, /const initialLoad = !state\.scorecardData;/);
  assert.match(boardJs, /if \(initialLoad\) \{\s*state\.scorecardLoading = true;/);
  assert.doesNotMatch(
    boardJs,
    /if \(dateParam && dateParam !== state\.scorecardData\?\.slateDate\) state\.scorecardData = null;\s*state\.scorecardLoading = true;\s*state\.scorecardError = '';\s*render\(\);/,
  );
  assert.match(boardJs, /if \(html !== lastScorecardHtml\)/);
  assert.match(boardJs, /if \(state\.subPage === 'scorecard'\) void loadScorecardData\(state\.scorecardPinned \? state\.scorecardDate : ''\);/);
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
  assert.doesNotMatch(loaded, /Loading King and Queen results/);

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
  assert.match(firstPaint, /Loading King and Queen results/);
  assert.doesNotMatch(firstPaint, /No results yet|No saved breakdown|Hits \(0\)|ck-sc-count-total/);
  const failed = renderPropScorecardHtml({scorecardData:null, error:"Unavailable"});
  assert.match(failed, /role="alert"/);
  assert.match(failed, /refresh-scorecard/);
  assert.doesNotMatch(failed, /No results yet|ck-sc-count-total/);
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

test('parallel scorecard requests commit history and totals together, even on a date switch',async()=>{
  const src=readFileSync(join(ROOT,'site/court-kings/board.js'),'utf8');
  const requests=[], paints=[],state={scorecardDate:''};
  const load=vm.runInNewContext(src.slice(src.indexOf('  let scorecardRequest ='),src.indexOf('  function setScorecardHash'))+'\nloadScorecardData',{
    state,disposed:false,guestVisitor:()=>false,guestPreview:()=>false,
    render:()=>paints.push([state.scorecardData?.slateDate,state.scorecardWeek?.ok]),
    apiJson:url=>new Promise(resolve=>requests.push({url,resolve}))
  });
  const a=load('2026-12-26'),b=load('2026-12-27');
  assert.equal(requests.filter(x=>x.url.endsWith('week-results')).length,1);
  requests[2].resolve({slateDate:'2026-12-27'});
  await Promise.resolve();
  assert.equal(state.scorecardData,undefined);
  requests[0].resolve({ok:true});
  await b;
  requests[1].resolve({slateDate:'2026-12-26'});
  await a;
  assert.deepEqual(paints.filter(p=>p[0]),[['2026-12-27',true]]);
});
