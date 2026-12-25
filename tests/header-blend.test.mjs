// Top menu bar stays sticky with a frosted backdrop so scrolled content does not bleed through.
// Run: node --test tests/header-blend.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("shared top nav is sticky with a frosted backdrop and stacking above page cards", () => {
  const emerald = read("site/gemini/ck-emerald.css");
  const ground = read("site/theme/ck-ground.css");
  const shell = read("site/public-shell.css");
  const glass = read("site/theme/ck-emerald-glass.css");
  const landing = read("site/landing.html");
  const leaderboard = read("site/leaderboard.html");

  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*position: sticky;/);
  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*top: 0;/);
  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*z-index: 520;/);
  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*background: rgba\(7, 14, 11, 0\.88\);/);
  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*backdrop-filter: blur\(14px\);/);
  assert.match(emerald, /#ck-public-nav\.ck-site-nav,[\s\S]*background: rgba\(7, 14, 11, 0\.88\) !important;/);
  assert.match(emerald, /html \{\s*overflow-x: clip;\s*\}/);
  assert.match(emerald, /body \{\s*overflow-x: visible;\s*\}/);

  assert.match(ground, /\.ck-site-nav \{[\s\S]*position: sticky;/);
  assert.match(ground, /\.ck-site-nav \{[\s\S]*background: rgba\(7, 14, 11, 0\.88\);/);

  assert.match(shell, /\.ck-public-nav \{[\s\S]*position: sticky;/);
  assert.match(shell, /\.ck-public-nav \{[\s\S]*z-index: 520;/);
  assert.match(shell, /\.ck-public-nav \{[\s\S]*background: rgba\(7, 14, 11, 0\.88\);/);

  assert.match(glass, /html \.ck-public-nav,\s*html \.ck-main-nav,\s*html #ck-public-nav \{[\s\S]*z-index: 520;/);
  assert.match(glass, /html \{ overflow-x: clip; \}/);
  assert.match(glass, /body \{ overflow-x: visible; \}/);
  assert.doesNotMatch(glass, /html, body \{ overflow-x: hidden; \}/);

  assert.match(landing, /<header class="ck-main-nav sticky top-0">/);
  assert.match(landing, /header\.ck-main-nav \{[\s\S]*position: sticky !important;/);
  assert.doesNotMatch(landing, /ck-main-nav relative/);
  assert.doesNotMatch(landing, /position: relative !important;/);

  assert.match(leaderboard, /header\.ck-page-nav \{[\s\S]*position: sticky !important;/);
  assert.doesNotMatch(leaderboard, /position: relative !important;/);
});

test("member pages keep the shared emerald nav stylesheet", () => {
  for (const page of [
    "site/landing.html",
    "site/bot.html",
    "site/challenge-center.html",
    "site/leaderboard.html",
    "site/profile.html",
    "site/settings.html",
    "site/info.html",
    "site/index.html",
  ]) {
    assert.match(read(page), /\/gemini\/ck-emerald\.css/, page);
  }
});
