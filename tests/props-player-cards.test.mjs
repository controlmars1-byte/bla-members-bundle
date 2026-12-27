// Props player cards show full team headers and unclipped player names.
// Run: node --test tests/props-player-cards.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("Props cards render full team city headers and player names under the photo", () => {
  const js = read("site/court-kings/board.js");
  const css = read("site/court-kings/board.css");
  assert.match(js, /CLE: 'Cleveland'/);
  assert.match(js, /function teamCityName\(code\)/);
  assert.match(js, /data-testid="ck-card-teamhead"/);
  assert.match(js, /esc\(teamCityName\(r\.team\)\)\}\$\{r\.isPinnedTopGroup \? ` <span class="cks-card-crown"/);
  assert.doesNotMatch(js, /· Top Prop/);
  assert.match(js, /vs \$\{esc\(teamCityName\(r\.opp\)\)\}/);
  assert.match(js, /<span>\$\{esc\(r\.player\)\}<\/span>/);
  assert.match(css, /\.cks-card-teamhead strong \{[\s\S]*font-size: 1\.12rem;/);
  assert.match(css, /\.cks-bcard \.cks-player-cell,[\s\S]*flex-direction: column;/);
  assert.match(css, /\.cks-bcard \.cks-avatar-lg,[\s\S]*height: 156px;/);
  assert.match(css, /object-fit: cover;[\s\S]*object-position: top center;/);
  assert.match(css, /\.cks-bcard \.cks-player-name,[\s\S]*font-size: 1\.38rem !important;/);
  assert.match(css, /\.cks-bcard-stat-lbl,[\s\S]*font-size: 0\.98rem !important;/);
  assert.match(css, /\.cks-bcard-stat-lbl,[\s\S]*color: #f1f5f9 !important;/);
  assert.doesNotMatch(js, /<small class="cks-neu">\$\{esc\(r\.team \|\| ''\)\}<\/small>/);
});
