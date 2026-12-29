import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("profile.html applies the obsidian-emerald ghost arc theme while keeping member-card intact", () => {
  const html = read("site/profile.html");
  assert.match(html, /class="ck-site-shell ck-profile-ghost-theme"/);
  assert.match(html, /\/gemini\/profile-ghost-theme\.css\?v=ghost-\d+/);
  assert.match(html, /\/gemini\/profile-ghost-theme\.js\?v=ghost-\d+/);
  assert.match(html, /\/gemini\/member-card\.css\?v=3d-5/);
  assert.match(html, /\/gemini\/member-card\.js\?v=3d-5/);
});

test("profile-ghost-theme.css styles /profile in obsidian black & neon emerald and layers per-card ghost canvases behind card content", () => {
  const css = read("site/gemini/profile-ghost-theme.css");
  assert.match(css, /body\.ck-profile-ghost-theme/);
  assert.match(css, /#00ff88/);
  assert.match(css, /\.ck-profile-ghost-bg\s*\{[\s\S]*pointer-events:\s*none/);
  assert.match(css, /\.ck-card-ghost-canvas\s*\{[\s\S]*pointer-events:\s*none/);
  assert.match(css, /\.ckmc-face > canvas\.ck-card-ghost-canvas\s*\{[\s\S]*position:\s*absolute !important/);
  assert.match(css, /\.ck-profile-edit-card > canvas\.ck-card-ghost-canvas\s*\{[\s\S]*position:\s*absolute !important/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("profile-ghost-theme.js mounts interactive Ghost Basketball Shot Arcs on page background and every member/profile card", () => {
  const js = read("site/gemini/profile-ghost-theme.js");
  assert.match(js, /CARD_SELECTOR = "\.ckmc-face, \.ck-profile-edit-card"/);
  assert.match(js, /function drawGhostBasketball\(/);
  assert.match(js, /function deflectBall\(/);
  assert.match(js, /b\.state = "swish"/);
  assert.match(js, /b\.state = "deflected"/);
  assert.match(js, /MutationObserver/);
  assert.match(js, /IntersectionObserver/);
});
