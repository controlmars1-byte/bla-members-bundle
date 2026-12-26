import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
const sandbox = { dispatchEvent() {}, CustomEvent: class {} };
sandbox.window = sandbox;
vm.runInNewContext(await readFile(new URL("../site/gemini/ck-ai-mode.js", import.meta.url), "utf8"), sandbox);
const mode = sandbox.CKAiMode;
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test("mode defaults to manual, switches to autopilot, and keeps other saved AI fields", () => {
  const s = mem();
  assert.equal(mode.getMode(s), "manual");
  s.setItem(mode.KEY, JSON.stringify({ unitPct: 3, betFormat: "alt" }));
  assert.equal(mode.setMode(s, "autopilot"), "autopilot");
  const j = JSON.parse(s.getItem(mode.KEY));
  assert.equal(j.mode, "autopilot");
  assert.equal(j.unitPct, 3);
  assert.equal(mode.setMode(s, "manual"), "manual");
});

test("autopilot stays off when the read-only Both format is chosen", () => {
  const s = mem();
  s.setItem(mode.KEY, JSON.stringify({ betFormat: "both", mode: "manual" }));
  assert.equal(mode.setMode(s, "autopilot"), "manual");
});

test("Settings and Profile both carry the switch, and Settings uses one AI Mode button", async () => {
  for (const f of ["settings.html", "profile.html"]) {
    const html = await readFile(new URL("../site/" + f, import.meta.url), "utf8");
    assert.match(html, /data-ck-ai-mode/);
    assert.match(html, /\/gemini\/ck-ai-mode\.js/);
  }
  const settings = await readFile(new URL("../site/settings.html", import.meta.url), "utf8");
  const js = await readFile(new URL("../site/gemini/ck-ai-mode.js", import.meta.url), "utf8");
  assert.match(settings, /AI Autopilot/);
  assert.doesNotMatch(settings, /Manual Research or AI Autopilot/);
  assert.match(js, /ai-mode-toggle/);
  assert.match(js, /tiffany-picks/);
  assert.match(js, /so your AI can prep the slip\. Play Coins only, never a real bet\./);
  assert.match(js, /\.ck-ai-mode-note\{[^}]*color:#fff!important/, "the note is white (owner, 26 Dec 2026)");
  assert.doesNotMatch(js, /ai-mode-manual|Manual Research/);
});
