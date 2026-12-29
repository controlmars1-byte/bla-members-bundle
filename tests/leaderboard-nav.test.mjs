import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bundle = readFileSync(new URL("../site/assets/index-e710ec1d32.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../site/foundations/app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
const legacy = readFileSync(new URL("../site/foundations/index.html", import.meta.url), "utf8");
const headerFit = readFileSync(new URL("../site/foundations/header-fit.css", import.meta.url), "utf8");

test("bottom navigation is Leaders, with the Hub tab hidden and the Trophy Room and Trophies tab removed", () => {
  assert.match(bundle, /const BLA_HUB_TAB_VISIBLE=!1/);
  assert.match(bundle, /const main=\["court-kings","challenges","leaderboard","forums","settings"\]/);
  assert.match(bundle, /\(BLA_HUB_TAB_VISIBLE\|\|c!=="forums"\)/);
  assert.match(bundle, /const navLabels=\{"court-kings":"Court Kings",challenges:"Challenge Center",leaderboard:"Leaders",forums:"Hub",settings:"Settings",ladder:"Ladder"\}/);
  assert.doesNotMatch(bundle, /navLabels=\{[^}]*leaderboard:"Leaderboard"/);
  assert.match(bundle, /forums:"Hub",settings:"Settings"/);
  assert.doesNotMatch(bundle, /trophy-room:"Trophy Room"/);
  assert.doesNotMatch(bundle, /"Trophies"/);
  assert.doesNotMatch(bundle, /BLA_TR_GROUP/);
  assert.doesNotMatch(bundle, /trophy-nested-tabs/);
  assert.doesNotMatch(bundle, /Trophy Room/);
  assert.match(bundle, /if\(id==="trophy-room"\)id="leaderboard"/);
  assert.match(bundle, /if\(v==="trophy-room"\)v="leaderboard"/);
  assert.match(bundle, /if\(pick==="trophy-room"\)pick="leaderboard"/);
  assert.match(bundle, /case"trophy-room":case"leaderboard":return a\.jsx\(blaLeaderboard,/);
  assert.doesNotMatch(bundle, /case"trophy-room":case"challenge-guide"/);
  assert.match(app, /page === 'trophy-room'/);
  assert.match(app, /params\.set\('member', 'leaderboard'\)/);
  assert.match(app, /navigate\('leaderboard'\)/);
  assert.doesNotMatch(app, /mountTrophyRoom/);
  assert.doesNotMatch(app, /'trophy-room': 'Trophy Room'/);
  assert.doesNotMatch(html, /trophy-room\.css/);
  assert.match(html, /index-e710ec1d32\.js\?v=aw-green-zone-plus-6-tv-tracker-3-ladder-clean-1/);
  assert.match(legacy, /oldPage === 'trophy-room' \? 'leaderboard'/);
  assert.doesNotMatch(legacy, /pages = \[[^\]]*trophy-room/);
  assert.match(headerFit, /\.mb-tabbar \.mb-tab span \{[\s\S]*white-space: normal/);
});

test("Leaders page source includes the Gemini Live NBA Leaderboard board", () => {
  const boardJs = readFileSync(new URL("../site/ck-leaders-board.js", import.meta.url), "utf8");
  const boardCss = readFileSync(new URL("../site/ck-leaders-board.css", import.meta.url), "utf8");
  assert.match(readFileSync(new URL("../site/leaderboard.html", import.meta.url), "utf8"), /Live NBA Leaderboard/);
  assert.match(readFileSync(new URL("../site/leaderboard.html", import.meta.url), "utf8"), /10-Level Ladder Rankings/);
  assert.match(boardJs, /Live NBA Leaderboard/);
  assert.match(boardJs, /10-Level Ladder Rankings/);
  assert.match(boardJs, /DunkMaster_99/);
  assert.match(boardJs, /\/api\/public\/challenge/);
  assert.match(boardCss, /#34d399/);
  assert.match(boardCss, /#f5b942|#fcd34d|#fbbf24/);
});
