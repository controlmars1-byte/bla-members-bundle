import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bundle = readFileSync(new URL("../site/assets/index-e710ec1d32.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/theme/ck-prism.css", import.meta.url), "utf8");
const boardCss = readFileSync(new URL("../site/court-kings/board.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");

// The member site has one fixed look since 24 Dec 2026; the style list and its light theme stay in the code.
test("Glass is no longer offered in Settings, and its light theme code is intact", () => {
  assert.doesNotMatch(bundle, /availStyles/);
  assert.match(bundle, /function Ya\(e,t=\$s\(\)\)\{return e===kc&&!t\?QS:e\}/);
  assert.match(bundle, /fu=\[\{id:"g",label:"Emerald & Gold Glass"\},\{id:"f",label:"Arena"\},\{id:"c",label:"Pro"\},\{id:"d",label:"Glass"\},\{id:"n",label:"Neon"\}\]/);
  assert.match(bundle, /e==="e"\|\|e==="d"\?t\.setAttribute\("data-theme","light"\)/);
  assert.doesNotMatch(html, /if \(s === 'd' && phone\) s = 'f'/);
});

test("Glass Settings cards are light frosted and other visual styles are not retargeted", () => {
  assert.match(css, /html\[data-mb-style="d"\] \.ckx-set-card \{[\s\S]*backdrop-filter: blur\(18px\) saturate\(145%\)/);
  assert.match(css, /html\[data-mb-style="d"\] \.fa-name input \{[\s\S]*background: rgba\(255, 255, 255, 0\.88\)/);
  assert.match(css, /html\[data-mb-style="d"\] \.fa-name input::placeholder \{[\s\S]*color: #475569/);
  assert.match(css, /html\[data-mb-style="d"\] \.ckx-set-card \.ckx-set-link-btn \{[\s\S]*color: #6b3f00/);
  assert.equal(css.includes('html[data-mb-style="f"] .ckx-set-card'), false);
  assert.equal(css.includes('html[data-mb-style="c"] .ckx-set-card'), false);
  assert.equal(css.includes('html[data-mb-style="n"] .ckx-set-card'), false);
  assert.match(html, /href="\/theme\/ck-prism\.css"/);
});

test("Glass prop breakdown hero keeps a light player name on the dark card", () => {
  assert.match(boardCss, /html\[data-mb-style="d"\] \.cks-drawer\.is-mobile-open \.cks-drawer-hero \.cks-player-name[\s\S]*color: #ffffff !important/);
  assert.match(boardCss, /html\[data-mb-style="d"\] \.cks-drawer\.is-mobile-open \.cks-drawer-hero \.cks-prop-line \{[\s\S]*color: #e2e8f0 !important/);
  assert.match(html, /href="\/theme\/ck-prism\.css"/);
  assert.doesNotMatch(html, /ck-prism\.css\?/);
});

test("Glass prop feed cards and search bar keep dark readable text", () => {
  assert.match(boardCss, /html\[data-mb-style="d"\] \.cks-mcard \.cks-neu[\s\S]*color: #334155 !important/);
  assert.match(boardCss, /html\[data-mb-style="d"\] \.cks-mcard \.cks-warn-rising[\s\S]*color: #065f46 !important/);
  assert.match(boardCss, /html\[data-mb-style="d"\] \.cks-mcard-metrics b\.cks-neu \{[\s\S]*color: #1e293b !important/);
  assert.match(boardCss, /html\[data-mb-style="d"\] \.cks-search-filter-row[\s\S]*color: #0f172a !important/);
  assert.match(boardCss, /html\[data-mb-style="d"\] \.cks-qs-chip,[\s\S]*color: #0f172a !important/);
  assert.equal(boardCss.includes('.cks-qs-label'), false);
  assert.equal(boardCss.includes('html[data-mb-style="f"] .cks-mcard .cks-neu'), false);
  assert.equal(boardCss.includes('html[data-mb-style="n"] .cks-mcard .cks-neu'), false);
});
