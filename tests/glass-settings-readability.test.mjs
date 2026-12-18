import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bundle = readFileSync(new URL("../site/assets/index-e710ec1d32.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../site/theme/ck-prism.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");

test("Glass stays available on a phone and still applies the light theme", () => {
  assert.match(bundle, /\.filter\(b=>mobile\|\|b\.id!=="d"\)/);
  assert.match(bundle, /function Ya\(e,t=\$s\(\)\)\{return e===kc&&!t\?QS:e\}/);
  assert.match(bundle, /fu=\[\{id:"f",label:"Arena"\},\{id:"c",label:"Pro"\},\{id:"d",label:"Glass"\},\{id:"n",label:"Neon"\}\]/);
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
  assert.match(html, /ck-prism\.css\?v=glass-settings-1/);
});
