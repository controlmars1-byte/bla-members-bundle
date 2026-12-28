// Guest vs member gating for Props Dashboard preset pills and board view tabs.
// Run: node --test tests/dashboard-member-strips.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("guest CSS hides the preset pills strip and board view tabs until signed in", () => {
  const shell = read("site/public-shell.css");
  const prism = read("site/theme/ck-prism.css");
  for (const css of [shell, prism]) {
    assert.match(css, /html:not\(\.ck-auth-on\) \.cks-quickstart/);
    assert.match(css, /html:not\(\.ck-auth-on\) \.cks-nav-list/);
    assert.match(css, /html\.ck-guest \.cks-quickstart/);
    assert.match(css, /html\.ck-guest \.cks-nav-list/);
    assert.match(css, /display: none !important/);
  }
  assert.match(shell, /@media \(max-width: 1160px\) \{[\s\S]*html:not\(\.ck-auth-on\) \.cks-rail/);
  assert.match(prism, /@media \(max-width: 1160px\) \{[\s\S]*html\.ck-guest \.cks-rail/);
});

test("public shell scrubs guest strips and blocks member-only views and presets", () => {
  const shell = read("site/public-shell.js");
  assert.match(shell, /classList.add\("ck-guest"\)/);
  assert.match(shell, /classList.add\("ck-auth-on"\)/);
  assert.match(shell, /\/api\/session/);
  assert.match(shell, /\.cks-quickstart, \.cks-nav-list/);
  assert.match(shell, /act === "set-view" && view && view !== "rankings"/);
  assert.match(shell, /act === "quick-start" && qs && qs !== "today"/);
  assert.match(shell, /params.delete\("view"\)/);
  assert.match(shell, /params.delete\("qs"\)/);
  assert.match(shell, /keepGuestBoardHash/);
});

test("board.js keeps guests on Rankings and ignores member-only strip actions", () => {
  const board = read("site/court-kings/board.js");
  assert.match(board, /function guestVisitor\(\)/);
  assert.match(board, /classList.contains\('ck-guest'\) \|\| !html.classList.contains\('ck-auth-on'\)/);
  assert.match(board, /GUEST_BLOCKED_VIEWS = new Set\(\['movers', 'mylist', 'watchlist'\]\)/);
  assert.match(board, /GUEST_BLOCKED_QS = new Set\(\['leaders', 'cushion', 'minutes_up', 'threes', 'form', 'defense', 'saved'\]\)/);
  assert.match(board, /function clampGuestBoardState\(\)/);
  assert.match(board, /state.view = 'rankings'/);
  assert.match(board, /if \(guestVisitor\(\) && GUEST_BLOCKED_QS.has\(el.dataset.qs\)\) return;/);
  assert.match(board, /if \(guestVisitor\(\) && GUEST_BLOCKED_VIEWS.has\(el.dataset.view\)\) return;/);
  assert.match(board, /data-view="rankings"/);
  assert.doesNotMatch(board, /data-view="movers"/);
  assert.match(board, /data-act="toggle-pace" aria-pressed=/);
  assert.match(board, /const showShortcuts = !PUBLIC_PAGE && !guestVisitor\(\)/);
  assert.match(board, /data-qs="leaders"|id: 'leaders'/);
  assert.match(board, /All upcoming games/);
  assert.match(board, /Top 50 scorers/);
  assert.doesNotMatch(board, /Fast-Game Boosts|Pace movers/);
  assert.match(board, /Pace on\x27 : \x27Pace off/);
});

test("signed-in members still get the preset strip and board view tabs in markup", () => {
  const board = read("site/court-kings/board.js");
  const css = read("site/court-kings/board.css");
  assert.match(board, /class="cks-quickstart\$\{/);
  assert.match(board, /data-role="top-games-list"[^>]*><\/div>\s*<div data-role="top-shortcuts"/);
  assert.match(board, /stableTopShortcuts\.render\(showShortcuts \? renderQuickStartBar\(isBeginner, \x27top\x27\)/);
  assert.equal((board.match(/data-act="toggle-pace"/g) || []).length, 1);
  assert.match(board, /class="cks-nav-list"/);
  assert.match(board, /data-act="quick-start"/);
  assert.match(board, /data-act="set-view"/);
  assert.match(css, /\.cks-quickstart \{[\s\S]*display: flex/);
  assert.match(css, /\.cks-nav-list \{[\s\S]*display: flex/);
  assert.doesNotMatch(read("site/theme/ck-prism.css"), /html\.ck-auth-on \.cks-quickstart \{\s*display: none/);
  assert.doesNotMatch(read("site/public-shell.css"), /html\.ck-auth-on \.cks-nav-list \{\s*display: none/);
});
