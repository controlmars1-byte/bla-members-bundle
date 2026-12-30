import { unsettledLadderView } from './helpers/unsettled-day6.mjs';
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { ckOfficialLadderView } from "../site/ladder-official.mjs";

const code = readFileSync(new URL("../site/gemini/challenge-ladder.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../site/challenge-center.html", import.meta.url), "utf8");
const immutable = obj => {
  if (obj && typeof obj === "object") { for (const v of Object.values(obj)) immutable(v); Object.freeze(obj); }
  return obj;
};
function render(payload, signed = true) {
  const days = { innerHTML: "" };
  const nodes = new Map([["tiffany-last-three", days]]);
  nodes.set("hud-mult-detail", { after(el) { el.remove = () => nodes.delete(el.id); nodes.set(el.id, el); } });
  const requests = [];
  const window = {};
  const follow = immutable({ following: true, target: "tiffany_ai", entryPaid: true, startCoins: 100, coins: 100, wins: 0, canCashOut: false, currentLevel: 6 });
  const data = new Map([["/api/ladder/official", payload], ["/api/public/leaderboards", {}],
    ["/api/session", {}], ["/api/ladder/follow", follow], ["/api/ladder/personal", { bankroll: 500 }]]);
  const json = (body, ok) => ({ ok, status: ok ? 200 : 401, json: async () => body });
  const document = {
    getElementById: id => nodes.get(id) || null, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({}), dispatchEvent() {}, body: { addEventListener() {} },
  };
  const get = (url, options) => {
    requests.push([url, options?.method ?? "GET"]);
    return Promise.resolve(json(data.get(url) || {}, data.has(url) && (signed || !["/api/ladder/follow", "/api/ladder/personal", "/api/session"].includes(url))));
  };
  vm.runInNewContext(readFileSync(new URL("../site/gemini/day7-reference.js", import.meta.url), "utf8"), { window });
  vm.runInNewContext(code, { document, window, fetch: get, Event, localStorage: { getItem: () => "" } });
  return { window, days, nodes, requests, follow, signed, data };
}
test("Challenge Center shows only an exact verified Day 6 box-score HIT and a separately labeled Level 7", async () => {
  const official = immutable(unsettledLadderView());
  assert.match(html, /src="\/gemini\/challenge-ladder\.js(?:\?v=arena-coins-\d+)?"/);
  assert.match(html, /id="hud-mult-detail"/);
  const r = render(official);
  await r.window.CKChallengeLadder.refresh();
  // One card per recorded day, latest first: Day 7, then Day 6.
  const [day7, day6] = r.days.innerHTML.split(/(?=<details(?: hidden)? class="lp-card)/).slice(1);
  assert.match(day7, /data-ladder-day="7"/); assert.match(day6, /data-ladder-day="6"/);
  assert.match(day6, /data-outcome="HIT"/);
  assert.match(day6, /Over 29\.5/);
  assert.match(day6, /1\.90/);
  assert.match(day6, /scored 31 points/);
  assert.match(day6, /Official box score only. No Coins settled./);
  assert.match(day6, /20261222_DETOKC_book\.pdf/);
  assert.doesNotMatch(day6, /data-outcome="PENDING"|<button|data-slip/);
  assert.match(day7, /<details class="lp-more"/);
  assert.match(day7, /Day 7 · Reference · 2-leg parlay — More info/);
  assert.doesNotMatch(day7, /<details class="lp-more"[^>]*\sopen/);
  assert.match(day7, /data-outcome="REFERENCE"/);
  assert.match(day7, /Luka Dončić · Over 24\.5 \(25\+\) · Points/);
  assert.match(day7, /Austin Reaves · Over 17\.5 \(18\+\) · Points/);
  assert.match(day7, /DEN @ LAL · 1\.15 · DraftKings/);
  assert.match(day7, /DEN @ LAL · 1\.24 · DraftKings/);
  assert.match(day7, /Combined SGM quote unavailable from public feed/);
  assert.match(day7, /no cash value/);
  assert.doesNotMatch(day7, /Shai|<button|data-slip/);
  assert.match(r.nodes.get("tiffany-verified-box-score").textContent, /Level 7 · 6\/10 complete.*no Coins settled/);
  assert.ok(r.requests.every(([, method]) => method === "GET"));
  assert.deepEqual(r.follow, { following: true, target: "tiffany_ai", entryPaid: true, startCoins: 100, coins: 100, wins: 0, canCashOut: false, currentLevel: 6 });
  assert.equal(official.level, 6);
  assert.equal(official.done, 5);
  assert.equal(official.compound.multiplier, 4.11);
  assert.equal(official.days[5].statResult, null);
  assert.equal(official.days[5].result, null);
  assert.equal(official.days[5].priorAttempts[0].result, "VOID");
  assert.match(official.days[5].priorAttempts[0].declaredNote, /Owner-declared void/);
  assert.equal(official.pendingSlot.outcome, "PENDING", "settlement feed is not reclassified");
});
test("different pick, no exact event match, or guest visibility never claims the verified Level 7", async () => {
  const base = unsettledLadderView();
  for (const change of [
    row => { row.legs[0].line = "Over 30.5"; },
    row => { row.note = row.note.replace("0022600421", "0022600499"); },
    row => { row.legs[0].player = "Different Player"; },
    row => { row.result = "VOID"; },
  ]) {
    const modified = structuredClone(base); change(modified.days[5]);
    const r = render(immutable(modified));
    await r.window.CKChallengeLadder.refresh();
    assert.doesNotMatch(r.days.innerHTML, /data-verified-box-score/);
    assert.equal(r.nodes.has("tiffany-verified-box-score"), false);
  }
  const guest = { ...base, locked: true, days: [], betHistory: [], resultedBets: [], lastThreeProps: [], pendingPicks: [] };
  const r = render(immutable(guest), false);
  await r.window.CKChallengeLadder.refresh();
  assert.doesNotMatch(r.days.innerHTML, /Shai|data-verified-box-score/);
  assert.equal(r.nodes.has("tiffany-verified-box-score"), false);
});

test("a look-alike box-score marker in API data cannot override the result or supply a link", async () => {
  const official = unsettledLadderView();
  const row = official.days[5];
  row.legs[0].player = "Different Player";
  row.verifiedBoxScore = { gameId: "0022600421", text: "Unverified imported label", source: "https://example.invalid/unverified" };
  const r = render(immutable(official));
  await r.window.CKChallengeLadder.refresh();
  const day6 = r.days.innerHTML.split('data-ladder-day="6"')[1].split('data-ladder-day="7"')[0];
  assert.match(day6, /data-outcome="PENDING"/);
  assert.doesNotMatch(day6, /data-verified-box-score|Unverified imported label|example\.invalid/);
  assert.equal(r.nodes.has("tiffany-verified-box-score"), false);
});

test("once Level 6 is settled it shows a real HIT, and the published Level 7 reference shows its box score", async () => {
  const official = immutable(ckOfficialLadderView());
  assert.equal(official.level, 7);
  const r = render(official);
  await r.window.CKChallengeLadder.refresh();
  // Latest first: Day 7, then Day 6, then Day 5.
  const day7 = r.days.innerHTML.split('data-ladder-day="7"')[1].split('data-ladder-day="6"')[0];
  const day6 = r.days.innerHTML.split('data-ladder-day="6"')[1].split('data-ladder-day="5"')[0];
  assert.match(day6, /data-outcome="HIT"/);
  assert.doesNotMatch(r.days.innerHTML, /No Coins settled/);
  assert.equal(r.nodes.has("tiffany-verified-box-score"), false);
  assert.match(day7, /data-outcome="REFERENCE"/);
  assert.match(day7, /Luka Dončić/);
  const recorded = structuredClone(ckOfficialLadderView());
  recorded.days.push({ day: 7, date: "2026-12-24", outcome: "PENDING", publishToMembers: true, legs: [{ player: "Someone Else", market: "Points", line: "8+" }] });
  const later = render(immutable(recorded));
  await later.window.CKChallengeLadder.refresh();
  assert.doesNotMatch(later.days.innerHTML, /Luka Dončić/);
});
