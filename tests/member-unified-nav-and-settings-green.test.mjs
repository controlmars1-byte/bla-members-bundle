import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("unified single desktop top nav, widened layout, translucent deep-green Settings, and mobile scorecard fit", () => {
  const pubCss = read("site/public-shell.css");
  assert.match(pubCss, /html\.ck-member-nav\s+\.mb-side/);
  assert.match(pubCss, /html\.ck-member-nav\s+\.mb-layout/);
  assert.match(pubCss, /\.mb-main/);

  const navJs = read("site/gemini/ck-nav.js");
  assert.match(navJs, /data-ck-results-tab/);
  assert.match(navJs, /All Results/);
  assert.match(navJs, /data-ck-member-settings-tab/);
  assert.match(navJs, /syncSettingsTabs/);
  assert.match(navJs, /mountMemberBrandSpin3d/);
  assert.match(navJs, /data-ck-brand-spin3d/);

  const uiCss = read("site/gemini/ck-ui-theme.css");
  assert.match(uiCss, /Sample 4 — Compact Segmented Command Dock/);
  assert.match(uiCss, /#070d0b/);
  assert.match(uiCss, /#0c1713/);
  assert.match(uiCss, /inset 0 -2px 0 #34f5a1/);
  assert.match(uiCss, /a\[data-ck-results-tab\]/);
  assert.match(uiCss, /settings-hub/);
  assert.match(uiCss, /rgba\(3,9,6,\.30\)/);
  assert.match(uiCss, /\.ck-brand-spin3d/);
  assert.match(uiCss, /@media \(min-width:1000px\) \{[^}]*\.ck-brand-spin3d \{\s*width:69px!important;\s*height:72px!important/, "desktop spinning logo is 1.5x (owner, 29 Dec 2026)");
  assert.match(uiCss, /overflow-x:\s*clip/);
  assert.match(uiCss, /\.cks-rail\s*\{\s*border-image:\s*none!important/);
  assert.match(uiCss, /\[data-filter="kingSignal"\]/);
  assert.match(uiCss, /\[data-filter="queenSignal"\]/);
  assert.match(uiCss, /\.cks-cat-3d-tab/);
  assert.doesNotMatch(uiCss, /\.cks-bcard|\.cks-mcard|\.cks-drawer/);

  const server = read("server.mjs");
  assert.match(server, /max-age=0, s-maxage=300, stale-while-revalidate=86400/);
  assert.match(server, /stale-while-revalidate=86400/);
  assert.match(server, /hasVersion/);

  const prism = read("site/theme/ck-prism.css");
  assert.match(prism, /section\[data-testid="settings-hub"\]|data-ck-settings-route/);
  assert.match(prism, /#34f5a1/i);
  assert.match(prism, /\.mb-tabbar/);
  assert.doesNotMatch(prism, /html\[data-mb-style="f\|c\|n"\]\s*\.ckx-set-card/);
  assert.match(prism, /\/\* Phone bottom nav \(\.mb-tabbar\):/);

  const stamps = read("site/court-kings/scorecard-stamps.css");
  assert.match(stamps, /clamp\(/);
  assert.match(stamps, /white-space:\s*nowrap/);
  const guestMarker = stamps.indexOf("/* Non-member guest Top Prop Results:");
  const kpi2x2 = stamps.indexOf("grid-template-columns: repeat(2, minmax(0, 1fr))");
  assert.ok(guestMarker > 0 && kpi2x2 > 0 && kpi2x2 < guestMarker, "2x2 mobile scorecard grid applies to both members and guests before guest marker");
});

test("all 5 /guide/* single-screen pages exist with required guidance and zero restricted words", () => {
  const server = read("server.mjs");
  const slugs = [
    "follow-the-kings-props",
    "do-your-own-research",
    "short-on-time",
    "copy-other-members",
    "ladder-challenge",
  ];
  for (const slug of slugs) {
    assert.ok(existsSync(join(ROOT, `site/guide/${slug}.html`)), slug);
    assert.ok(server.includes(slug), `server.mjs whitelist includes ${slug}`);
    const html = read(`site/guide/${slug}.html`);
    assert.doesNotMatch(html, /\bfilters?\b/i, `${slug} must not mention filters`);
    assert.doesNotMatch(html, /king[’']s signals/i, `${slug} must use King's Props`);
    assert.match(html, /Play Coins only/i, `${slug} must include Play Coins notice`);
    assert.match(html, /never places bets or holds betting money/i, `${slug} must include safety notice`);
  }

  const shortOnTime = read("site/guide/short-on-time.html");
  assert.match(shortOnTime, /This is the prompt/i);
  assert.match(shortOnTime, /Chrome Extension/i);
  assert.match(shortOnTime, /Built-In AI Browser|own built-in browser/i);
  assert.match(shortOnTime, /ChatGPT/);
  assert.match(shortOnTime, /Claude/);

  const copyPage = read("site/guide/copy-other-members.html");
  assert.match(copyPage, /Grok Alerts/i);
  assert.match(copyPage, /Safety Guidelines/i);
  assert.match(copyPage, /Pro Bettor/);
  assert.match(copyPage, /Ladder/);
  assert.match(copyPage, /Both/);

  const ladderPage = read("site/guide/ladder-challenge.html");
  assert.match(ladderPage, /Token-Only System/i);
  assert.match(ladderPage, /Grok Integration/i);
  assert.match(ladderPage, /Compounding/i);
  assert.match(ladderPage, /VIP Browser-Extension Prompt/i);
  assert.match(ladderPage, /\$1\.35/);
});
