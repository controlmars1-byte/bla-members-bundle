// Props board NBA headshots are 2×; player name/stats type is ~2.5×; member avatars stay put.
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

test("Props player names and middle-bar stats scale to about 2.5× without widening the bar", () => {
  const css = read("site/court-kings/board.css");
  const js = read("site/court-kings/board.js");
  assert.match(css, /\.cks-player-name,[\s\S]*font-size: 2\.5rem;/);
  assert.match(css, /\.cks-bcard-stat-val,[\s\S]*font-size: 2\.625rem;/);
  assert.match(css, /\.cks-bcard-stat-lbl,[\s\S]*font-size: 1\.8rem;/);
  assert.match(css, /\.cks-bcard-stats,[\s\S]*width: 100%;[\s\S]*max-width: 100%;/);
  assert.match(css, /@media \(max-width: 760px\) \{[\s\S]*\.cks-player-name,[\s\S]*font-size: 1\.5rem;/);
  assert.match(css, /@media \(max-width: 420px\) \{[\s\S]*\.cks-bcard-stat-val,[\s\S]*font-size: 1\.25rem;/);
  assert.doesNotMatch(js, /font-size:1rem;">\$\{esc\(r\.player\)\}/);
  assert.match(css, /html \.cks-table td:nth-child\(2\) \{[\s\S]*min-width: 16\.5rem;/);
  assert.match(css, /\.cks-player-cell > div,[\s\S]*min-width: 0;/);
  assert.match(read("site/index.html"), /board\.css\?v=player-dp-2x-type-25-3/);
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
