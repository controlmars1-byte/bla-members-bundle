import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("challenge-center.html mounts the green-black 3D Challenge Lobby shell, rail, HUD, milestones, game cards, and chat dock", () => {
  const html = read("site/challenge-center.html");
  assert.match(html, /setAttribute\("data-ck-ui-theme","green-black"\)/);
  assert.doesNotMatch(html, /setAttribute\("data-ck-ui-theme","red-black"\)/);
  assert.match(html, /\/gemini\/challenge-lobby-3d\.css\?v=status-chat-2/);
  assert.match(html, /\/gemini\/challenge-lobby-3d\.js\?v=status-chat-2/);
  assert.match(html, /data-ck-lobby-3d/);
  assert.match(html, /data-lobby-rail/);
  assert.match(html, /data-lobby-hud/);
  assert.match(html, /data-lobby-milestones/);
  assert.match(html, /data-lobby-games/);
  assert.match(html, /data-lobby-chat-dock/);
  assert.match(html, /class="lp-title-plaque"/);
  assert.doesNotMatch(html, /title-red\.webp/);
  // Zero fabricated friend lists or fake online counts in static markup
  assert.doesNotMatch(html, /Wingwon|Jacob Clark|Cyber pilot|Future Saruman|Woodworm|Moowin/i);
});

test("challenge-lobby-3d.css implements the 3-column desktop lobby grid, hides lobby extras in Full Screen, and supports reduced motion", () => {
  const css = read("site/gemini/challenge-lobby-3d.css");
  assert.match(css, /@media \(min-width: 1180px\)/);
  assert.match(css, /grid-template-columns:\s*232px minmax\(0, 1fr\) 326px/);
  assert.match(css, /\.sa-arena\.is-full > \.ck-lobby-milestones/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /#00ff88/);
});

test("challenge-lobby-3d.js wires live telemetry, real game controls, and full-screen safe chat docking", () => {
  const js = read("site/gemini/challenge-lobby-3d.js");
  assert.match(js, /ck\.hoop\.v1/);
  assert.match(js, /\[data-hoop="games"\]/);
  assert.match(js, /\[data-hoop="sound"\]/);
  assert.match(js, /\.sa-arena \.sa-full/);
  assert.match(js, /syncChatDock/);
  assert.match(js, /placeLadderStatus/);
  assert.match(read("site/gemini/challenge-red.css"), /html \.lb-combined \.lb-live/);
  assert.match(js, /is-full/);
});

test("lobby card says only Challenge Lobby, and the Chest and LOL NBA tiles have no corner tags (owner, 29 Dec 2026)", async () => {
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(new URL("../site/challenge-center.html", import.meta.url), "utf8");
  const card = html.slice(html.indexOf('class="ck-lobby-brand"'), html.indexOf('class="ck-lobby-nav"'));
  assert.match(card, /<span>Challenge Lobby<\/span>/);
  assert.doesNotMatch(card, /<strong>COURT KINGZ|3D Challenge Lobby|ck-lobby-tile-tag/);
});
