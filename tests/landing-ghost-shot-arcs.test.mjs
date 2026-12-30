import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("landing page uses interactive Ghost Basketball Shot Arcs with cursor deflection and capped retina height", () => {
  const html = read("site/install.html");
  const css = read("site/install.css");
  const js = read("site/install.js");

  assert.match(html, /id="ck-wave-canvas"/);
  assert.match(html, /\/install\.css\?v=two-plans-records-1/);
  assert.match(html, /\/install\.js\?v=ghost-arcs-1/);
  // Preserves PR #749 interactive phone alongside research tools
  assert.match(html, /id="research-tools"[\s\S]*data-testid="approved-app-preview"/);

  assert.match(css, /\.ck-wave-canvas\s*\{[\s\S]*height:\s*min\(100%,\s*1080px\)/);
  assert.match(css, /height:\s*min\(100%,\s*920px\)/);

  assert.match(js, /function drawGhostBasketball\(/);
  assert.match(js, /function deflectBall\(/);
  assert.match(js, /window\.addEventListener\("pointermove", onPointer/);
  assert.match(js, /b\.state === "deflected"/);
  assert.match(js, /b\.state = "swish"/);
  assert.match(js, /Math\.min\(Math\.floor\(rect\.height\), narrow \? 920 : 1080\)/);
});

test("challenge center 3D lobby mounts interactive Ghost Basketball Shot Arcs that pause in Full Screen", () => {
  const css = read("site/gemini/challenge-lobby-3d.css");
  const js = read("site/gemini/challenge-lobby-3d.js");

  assert.match(css, /\.ck-lobby-ghost-canvas\s*\{[\s\S]*pointer-events:\s*none/);
  assert.match(js, /function setupLobbyGhostArcs\(/);
  assert.match(js, /function drawGhostBasketball\(/);
  assert.match(js, /function deflectBall\(/);
  assert.match(js, /qs\("\.sa-arena\.is-full"\)/);
});
