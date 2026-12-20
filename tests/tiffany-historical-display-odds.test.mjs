import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { ckOfficialLadderView } from "../site/ladder-official.mjs";

const read = (relative) => readFileSync(new URL("../" + relative, import.meta.url), "utf8");
const view = ckOfficialLadderView();
const baseline = structuredClone(view);
const exact = {
  3: [["Victor Wembanyama", "Odds 1.22"], ["Stephon Castle", "Odds 1.20"]],
  4: [["Walker Kessler", "Odds 1.60"], ["Victor Wembanyama", "Odds 1.20"]],
};
const getCard = (day) => view.resultedBets.find((card) => card.day === day);
const context = { window: {} };
runInNewContext(read("site/gemini/tiffany-leg-display-odds.js"), context);
const display = context.window.CKTiffanyLegDisplayOdds;

test("only the exact settled official Day 3 and Day 4 legs receive individual display prices", () => {
  for (const day of [3, 4]) {
    const card = getCard(day);
    assert.equal(card.result, "HIT");
    assert.equal(card.odds, null);
    assert(card.legs.every((leg) => leg.odds === null));
    assert.deepEqual(card.legs.map((leg) => [leg.player, display.forLeg(card, leg)]), exact[day]);
    assert.equal(display.forLeg({ ...card, source: "different-member" }, card.legs[0]), null);
    assert.equal(display.forLeg({ ...card, outcome: "PENDING" }, card.legs[0]), null);
    assert.equal(display.forLeg({ ...card, date: "2026-12-12" }, card.legs[0]), null);
    assert.equal(display.forLeg({ ...card, legs: [card.legs[0], { ...card.legs[1], market: "Rebounds" }] }, card.legs[0]), null);
    assert.equal(display.forLeg(card, { ...card.legs[0], odds: 1.37 }), null);
  }
  for (const card of [getCard(1), getCard(2), view.pendingSlot]) {
    assert(card.legs.every((leg) => display.forLeg(card, leg) === null));
  }
  assert.deepEqual(view, baseline);
  assert.deepEqual(ckOfficialLadderView(), baseline);
});

function between(source, from, to) {
  const first = source.indexOf(from);
  const end = source.indexOf(to, first + 1);
  assert(first >= 0 && end > first, from);
  return source.slice(first, end);
}

for (const [page, renderer, before, last] of [
  ["challenge-center", "challenge-ladder", "  function outcomeOf(", "  function renderCards("],
  ["bot", "bot", "  function outcomeOf(", "  async function api("],
]) test(`${page} renders exact price beside each leg, without a combined price or a new outcome`, () => {
  const html = read(`site/${page}.html`);
  assert(html.indexOf("/gemini/tiffany-leg-display-odds.js") >= 0);
  assert(html.indexOf("/gemini/tiffany-leg-display-odds.js") < html.indexOf(`/gemini/${renderer}.js`));
  const source = read(`site/gemini/${renderer}.js`);
  const pre = between(source, before, "  function normalizePendingCard(");
  const fmt = renderer === "bot"
    ? between(source, "  function outcomeClass(", "  function pendingSlotHtml(") + between(source, "  function fmtDate(", "  function cardHtml(")
    : between(source, "  function fmtDate(", "  const CANONICAL_PENDING");
  const cards = between(source, "  function cardHtml(", last);
  const escape = between(source, "  function esc(", renderer === "bot" ? "  const CANONICAL_PENDING" : "  function fmtDate(");
  const render = runInNewContext(escape + pre + fmt + cards + "\ncardHtml;", context);
  for (const day of [3, 4]) {
    const fragment = render(getCard(day));
    const blocks = [...fragment.matchAll(/data-parlay-leg="\d+"[\s\S]*?(?=data-parlay-leg="\d+"|$)/g)].map((m) => m[0]);
    assert.equal(blocks.length, 2);
    assert.match(fragment, new RegExp(`data-ladder-day="${day}" data-outcome="HIT"`));
    for (let i = 0; i < 2; i++) {
      assert(blocks[i].includes(exact[day][i][0]));
      assert(blocks[i].includes(exact[day][i][1]));
    }
    assert.doesNotMatch(fragment.slice(0, fragment.indexOf('data-parlay-leg')), /Odds\s+\d|Stake A\$|Return A\$/);
  }
});
