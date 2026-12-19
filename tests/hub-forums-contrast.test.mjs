// Hub Forums and My Props Picks keep crisp white copy on dark cards.
// Run: node --test tests/hub-forums-contrast.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("Hub Forums topic pills, copy, filters, posts, and modal inputs are white on dark styles", () => {
  const prism = read("site/theme/ck-prism.css");
  const glass = read("site/theme/ck-emerald-glass.css");
  const html = read("site/index.html");
  const stylesheetHrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map((m) => m[1]);

  assert.equal(stylesheetHrefs.at(-1).split("?")[0], "/theme/ck-prism.css");
  assert.match(prism, /html:is\(\[data-mb-style="g"\], \[data-mb-style="c"\], \[data-mb-style="f"\], \[data-mb-style="n"\], \[data-mb-style="d"\]\) \.fm-navb,/);
  assert.match(prism, /\.fm-lead,/);
  assert.match(prism, /\.fm-switch span,/);
  assert.match(prism, /\.fm-chip,/);
  assert.match(prism, /\.fm-title,/);
  assert.match(prism, /\.fm-body,/);
  assert.match(prism, /\.fm-empty,/);
  assert.match(prism, /\.fm-compose textarea,/);
  assert.match(prism, /color: #ffffff !important;/);
  assert.match(prism, /\.fm-small,/);
  assert.match(prism, /color: #cbd5e1 !important;/);
  assert.match(prism, /\.fm \[data-testid="forum-new"\] \{[\s\S]*color: #042414 !important;/);
  assert.match(prism, /\.fm \.bt-in,[\s\S]*color: #ffffff !important;/);
  assert.match(glass, /html\[data-mb-style="g"\] \.fm-navb,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.fm-lead,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.fm-chip,/);
});

test("My Props Picks heading, body copy, and rows stay white on the dark card", () => {
  const prism = read("site/theme/ck-prism.css");
  const picks = read("site/gemini/props-picks.js");
  assert.match(picks, /My Props Picks/);
  assert.match(picks, /ck-picks-title/);
  assert.match(picks, /color:#ffffff/);
  assert.match(picks, /ck-picks-lead/);
  assert.match(picks, /No props picks yet/);
  assert.match(prism, /\.ck-picks-panel strong,/);
  assert.match(prism, /\.ck-picks-panel \.ck-picks-title,/);
  assert.match(prism, /\.ck-picks-panel \.ck-picks-row span \{[\s\S]*color: #ffffff !important;/);
  assert.match(prism, /\.ck-picks-panel \.ck-picks-lead,/);
  assert.match(prism, /color: #cbd5e1 !important;/);
  assert.match(prism, /html #ck-props-picks,[\s\S]*z-index: 1;/);
  assert.match(picks, /position:relative;z-index:1/);
});

test("public header BELL control is removed from Court Kingz nav markup", () => {
  const shell = read("site/public-shell.js");
  const landing = read("site/landing.html");
  const css = read("site/public-shell.css");
  const prism = read("site/theme/ck-prism.css");
  assert.doesNotMatch(shell, />BELL</);
  assert.doesNotMatch(shell, /data-public-notify-toggle/);
  assert.doesNotMatch(landing, /data-notify|bell-btn|>BELL</);
  assert.match(css, /html \.ck-public-bell,/);
  assert.match(prism, /html \.ck-public-bell,/);
  assert.match(css, /display: none !important/);
});
