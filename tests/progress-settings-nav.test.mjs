import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bundle = readFileSync(new URL("../site/assets/index-e710ec1d32.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/court-kings/board.css", import.meta.url), "utf8");
const prism = readFileSync(new URL("../site/theme/ck-prism.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");

test("Bot and AI Watching open from Settings, not the Forums or Court Kings tab groups", () => {
  assert.match(bundle, /const BLA_SET=\[[^\]]*?"bot","bot-setup","live-alerts","daily-props","ai-watching"/);
  assert.match(bundle, /const BLA_FORUMS_GROUP=\["forums"\]/);
  assert.match(bundle, /data-testid":"settings-bot-ai"/);
  assert.match(bundle, /data-testid":"settings-bot-ai-tabs"/);
  assert.doesNotMatch(bundle, /data-testid":"forums-nested-tabs"/);
  assert.match(bundle, /if\(cur==="forums"\)return null/);
  assert.match(bundle, /if\(id==="progress"\)\{id="court-kings"/);
  assert.match(bundle, /forums:"Hub",settings:"Settings"/);
  assert.match(bundle, /title:"Hub",hidden:!1,synthetic:!0/);
  assert.doesNotMatch(bundle, /forums:"Forums"/);
  assert.match(html, /index-e710ec1d32\.js\?v=aw-green-zone-plus-6-tv-tracker-3-ladder-clean-1/);
});

test("since-start cards match the compact progress tiles in glass and on the purple dock", () => {
  assert.match(css, /\.ck-prog3d-drawer \.mb-kpi span \{[\s\S]*?color: rgba\(226, 232, 240, 0\.92\)/);
  assert.match(css, /\.ck-prog3d-drawer \.mb-kpi b \{[\s\S]*?color: #ffffff/);
  assert.match(css, /\[data-mb-style="d"\]\) \.ck-prog3d-drawer \.mb-kpi \{[\s\S]*?background: rgba\(255, 255, 255, 0\.82\)/);
  assert.match(css, /\[data-mb-style="d"\]\) \.ck-prog3d-drawer \.mb-kpi span \{[\s\S]*?color: #475569/);
  assert.match(css, /\[data-mb-style="d"\]\) \.ck-prog3d-drawer \.mb-kpi b \{[\s\S]*?color: #0f172a/);
  assert.match(css, /\[data-mb-style="d"\]\) \.ck-prog3d-drawer \.mb-chart-ax \{[\s\S]*?fill: #334155/);
});

test("violet page paints performance fields and the progress dock in purple glass", () => {
  assert.match(prism, /& \.ckai-kpi \{[\s\S]*?background: linear-gradient\(165deg, #3a2d68 0%, #1c1238 100%\) !important/);
  assert.match(prism, /& \.ckai-kpi strong \{[\s\S]*?background: transparent !important;[\s\S]*?color: #ffffff !important/);
  assert.match(prism, /& \.ckai-kpi small \{[\s\S]*?color: rgba\(214, 206, 255, 0\.88\) !important/);
  assert.match(prism, /& \.ck-prog3d \{[\s\S]*?rgba\(14, 8, 36, 0\.96\)\) !important/);
  assert.match(prism, /& \.ck-prog3d-drawer \.mb-kpi \{[\s\S]*?rgba\(18, 10, 42, 0\.55\)\) !important/);
  assert.match(prism, /& \.ck-prog3d-drawer \.mb-kpi b \{[\s\S]*?color: #ffffff !important/);
  assert.match(prism, /& :is\(\.ckai-card, \.ckai-hero, \.ckai-challenge-strip, \.ckai-grok-box\) \{[\s\S]*?#3a2d68 0%, #1c1238 100%\) !important/);
  assert.match(prism, /& :is\(\.ckai-ch-box, \.ckai-step, \.ckai-list-item\) \{[\s\S]*?#2a204e 0%, #140c2c 100%\) !important/);
  assert.match(prism, /& \.bla-group-tabs \{[\s\S]*?#2c2254 0%, #18102e 100%\) !important/);
  assert.match(prism, /& \.bla-gtab:not\(\.is-on\) \{[\s\S]*?color: rgba\(232, 228, 255, 0\.88\) !important/);
  assert.match(html, /\/theme\/ck-prism\.css\?v=purple-fields-2/);
});
