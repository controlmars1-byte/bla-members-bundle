// Props board NBA headshots stay 2×; player type is ~1.15×–1.20× original; HD cartoon DPs; member avatars stay put.
// Run: node --test tests/props-headshot-type-scale.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("NBA player headshots double in size and keep top-center cover framing", () => {
  const css = read("site/court-kings/board.css");
  assert.match(css, /\.cks-avatar \{[\s\S]*width: 76px;[\s\S]*height: 76px;/);
  assert.match(css, /\.cks-avatar-lg \{[\s\S]*width: 96px;[\s\S]*height: 96px;/);
  assert.match(css, /\.cks-avatar-sm \{[\s\S]*width: 56px;[\s\S]*height: 56px;/);
  assert.match(css, /\.cks-avatar-img \{[\s\S]*object-fit: cover;[\s\S]*object-position: top center;/);
  assert.match(css, /\.cks-drawer\.is-mobile-open \.cks-drawer-hero-main \.cks-avatar-lg \{[\s\S]*width: 152px;[\s\S]*height: 152px;/);
});

test("member and user profile avatars keep their original 32px size", () => {
  const emerald = read("site/gemini/ck-emerald.css");
  assert.match(emerald, /\.ck-profile-dp,\s*\.ck-avatar \{[\s\S]*width: 32px;[\s\S]*height: 32px;/);
  const leaderboard = read("site/gemini/leaderboard.js");
  assert.match(leaderboard, /w-8 h-8 rounded-full/);
  const profile = read("site/profile.html");
  assert.match(profile, /class="ck-avatar" data-hub-dp style="width:72px;height:72px/);
});

test("Props player names and middle-bar stats sit at about 1.15×–1.20× original without widening the bar", () => {
  const css = read("site/court-kings/board.css");
  const js = read("site/court-kings/board.js");
  assert.match(css, /\.cks-player-name,[\s\S]*font-size: 1\.15rem;/);
  assert.match(css, /\.cks-bcard-stat-val,[\s\S]*font-size: 1\.22rem;/);
  assert.match(css, /\.cks-bcard-stat-lbl,[\s\S]*font-size: 0\.92rem;/);
  assert.match(css, /\.cks-bcard-stat-sub \{[\s\S]*font-size: 0\.82rem !important;/);
  assert.match(css, /\.cks-drawer\.is-mobile-open \.cks-drawer-hero-main \.cks-player-name \{[\s\S]*font-size: 1\.45rem;/);
  assert.match(css, /\.cks-bcard-stats,[\s\S]*width: 100%;[\s\S]*max-width: 100%;/);
  assert.match(css, /@media \(max-width: 760px\) \{[\s\S]*\.cks-player-name,[\s\S]*font-size: 1\.05rem;/);
  assert.match(css, /@media \(max-width: 760px\) \{[\s\S]*\.cks-bcard-stat-val,[\s\S]*font-size: 1\.10rem;/);
  assert.match(css, /@media \(max-width: 420px\) \{[\s\S]*\.cks-player-name,[\s\S]*font-size: 0\.98rem;/);
  assert.match(css, /@media \(max-width: 420px\) \{[\s\S]*\.cks-bcard-stat-val,[\s\S]*font-size: 1\.02rem;/);
  assert.doesNotMatch(css, /font-size: 2\.5rem;/);
  assert.doesNotMatch(css, /font-size: 2\.625rem;/);
  assert.doesNotMatch(css, /font-size: 1\.52rem;/);
  assert.doesNotMatch(js, /font-size:1rem;">\$\{esc\(r\.player\)\}/);
  assert.match(css, /html \.cks-table td:nth-child\(2\) \{[\s\S]*min-width: 16\.5rem;/);
  assert.match(css, /\.cks-player-cell > div,[\s\S]*min-width: 0;/);
  assert.match(read("site/index.html"), /board\.css\?v=player-dp-2x-type-118-nowrap-5-search-filter-compact-1/);
});

test("Props player names and the bottom MPG stats footer stay on one line", () => {
  const css = read("site/court-kings/board.css");
  assert.match(css, /\.cks-player-name \{[\s\S]*flex-wrap: nowrap;/);
  assert.match(css, /\.cks-player-name > span:not\(\.cks-q-badge\)[\s\S]*white-space: nowrap !important;/);
  assert.match(css, /\.cks-player-name > span:not\(\.cks-q-badge\)[\s\S]*text-overflow: ellipsis !important;/);
  assert.match(css, /\.cks-bcard-stat-val,[\s\S]*white-space: nowrap;/);
  assert.match(css, /\.cks-bcard-stats,[\s\S]*flex-wrap: nowrap !important;/);
  assert.match(css, /\.cks-nba-subline \{[\s\S]*flex-wrap: nowrap;/);
  assert.match(css, /\.cks-mcard-metrics \{[\s\S]*flex-wrap: nowrap;/);
  assert.match(css, /Props player cards: photo on top, full name underneath/);
  assert.match(css, /\.cks-bcard \.cks-player-name > span:not\(\.cks-q-badge\)[\s\S]*white-space: normal !important;/);
  assert.match(css, /\.cks-bcard \.cks-player-name > span:not\(\.cks-q-badge\)[\s\S]*overflow: visible !important;/);
});

test("NBA player DPs load HD ESPN sources and use a cartoon portrait treatment", () => {
  const server = read("server.mjs");
  const css = read("site/court-kings/board.css");
  const js = read("site/court-kings/board.js");
  assert.match(server, /https:\/\/a\.espncdn\.com\/i\/headshots\/nba\/players\/full\/\$\{id\}\.png/);
  assert.match(server, /w=512&h=372/);
  assert.match(server, /w=192&h=140/);
  assert.match(css, /url\(#cks-player-cartoon\)/);
  assert.match(css, /\.cks-avatar \{[\s\S]*border: 2\.5px solid #0b0d12;/);
  assert.match(js, /ensurePlayerCartoonFilter/);
  assert.match(js, /id="cks-player-cartoon"/);
  assert.match(js, /tableValues="0\.04 0\.16 0\.28 0\.40 0\.52 0\.64 0\.76 0\.88 1"/);
  assert.match(js, /feConvolveMatrix/);
  assert.match(js, /feMorphology/);
  assert.match(css, /\.cks-avatar:has\(\.cks-avatar-img\) \.cks-avatar-fallback/);
  assert.match(js, /\/api\/court-kings\/headshot\?id=/);
});

test("user-facing WON and Won status labels display HIT while backend keys stay WON", () => {
  const bundle = read("site/assets/index-e710ec1d32.js");
  const picks = read("site/gemini/props-picks.js");
  const bot = read("site/gemini/bot.js");
  const ladder = read("site/gemini/challenge-ladder.js");
  assert.match(bundle, /won:"HIT"/);
  assert.match(bundle, /WON:"HIT"/);
  assert.match(bundle, /\["WON","HIT"\]/);
  assert.match(bundle, /"DAY "\+last\.day\+" HIT"/);
  assert.doesNotMatch(bundle, /won:"Won"/);
  assert.doesNotMatch(bundle, /WON:"Won"/);
  assert.doesNotMatch(bundle, /children:"Won"/);
  assert.match(bundle, /result:"WON"/);
  assert.match(picks, /p\.result === "WON" \? "HIT" : p\.result/);
  assert.match(picks, /data-result="WON"/);
  assert.match(bot, /value === "HIT" \|\| value === "WON" \|\| value === "WIN"/);
  assert.match(ladder, /value === "HIT" \|\| value === "WON" \|\| value === "WIN"/);
  assert.match(bot, /return "HIT"/);
  assert.match(ladder, /return "HIT"/);
});

test("Pro desktop and mobile prop rows show American and decimal odds together", () => {
  const js = read("site/court-kings/board.js");
  assert.match(js, /const formatOddsPair = row =>/);
  assert.match(js, /if \(american && Number\.isFinite\(decimal\) && decimal > 1\) return `\$\{american\} – \$\{decimal\.toFixed\(2\)\}`;/);
  assert.match(js, /const priceLabel = formatOddsPair\(r\);/);
  assert.match(js, /const priceLabel = formatOddsPair\(r\) \|\| 'No price';/);
});

test("player names use the Court Kingz gold token across Prop views", () => {
  const css = read("site/court-kings/board.css");
  assert.match(css, /--cks-gold: #f5c451;/);
  assert.match(css, /Player names use the Court Kingz logo gold token on every Prop view/);
  assert.match(css, /\.cks-root \.cks-player-name > span:first-child,[\s\S]*color: var\(--cks-gold\) !important;/);
  assert.match(css, /\.cks-root \.cks-mcard \.cks-player-name > span:not\(\.cks-q-badge\)[\s\S]*color: var\(--cks-gold\) !important;/);
});
