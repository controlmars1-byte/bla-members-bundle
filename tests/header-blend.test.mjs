// Top menu bar blends into the green site canvas with no black strip or hairline.
// Run: node --test tests/header-blend.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("shared top nav is transparent with no black fill, hairline, or bar shadow", () => {
  const emerald = read("site/gemini/ck-emerald.css");
  const ground = read("site/theme/ck-ground.css");
  const shell = read("site/public-shell.css");
  const landing = read("site/landing.html");

  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*background: transparent;/);
  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*border-bottom: 0;/);
  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*box-shadow: none;/);
  assert.match(emerald, /\.ck-page-nav,\s*\.ck-main-nav,\s*#ck-public-nav \{[\s\S]*backdrop-filter: none;/);
  assert.doesNotMatch(emerald, /background: rgba\(7, 14, 11, 0\.86\)/);
  assert.doesNotMatch(emerald, /border-bottom: 1px solid rgba\(52, 211, 153, 0\.15\)/);

  assert.match(emerald, /#ck-public-nav\.ck-site-nav,[\s\S]*background: transparent !important;/);
  assert.match(emerald, /#ck-public-nav\.ck-site-nav,[\s\S]*border: 0 !important;/);

  assert.match(ground, /\.ck-site-nav \{[\s\S]*background: transparent;/);
  assert.match(ground, /\.ck-site-nav \{[\s\S]*border: 0;/);
  assert.doesNotMatch(ground, /background: rgba\(11, 12, 16, 0\.88\)/);

  assert.match(shell, /\.ck-public-nav \{[\s\S]*background: transparent;/);
  assert.match(shell, /\.ck-public-nav \{[\s\S]*border: 0;/);

  assert.match(landing, /<header class="ck-main-nav relative z-50 bg-transparent">/);
  assert.match(landing, /header\.ck-main-nav \{[\s\S]*position: relative !important;/);
  assert.doesNotMatch(landing, /ck-main-nav sticky top-0/);
  assert.doesNotMatch(landing, /ck-main-nav[^"]*bg-\[#070e0b\]/);
  assert.doesNotMatch(landing, /ck-main-nav[^"]*border-b/);
  assert.doesNotMatch(landing, /ck-main-nav[^"]*backdrop-blur/);
});

test("member pages keep the shared emerald nav stylesheet", () => {
  for (const page of [
    "site/landing.html",
    "site/bot.html",
    "site/challenge-center.html",
    "site/leaderboard.html",
    "site/profile.html",
    "site/settings.html",
    "site/index.html",
  ]) {
    assert.match(read(page), /\/gemini\/ck-emerald\.css/, page);
  }
});
