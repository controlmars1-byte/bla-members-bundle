import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("the whole NFT deck is hidden and empty without changing level-nine catalogue, lock status or boost data", () => {
  const context = { window: {} };
  runInNewContext(read("site/gemini/level-cards.js"), context);
  const api = context.window.CKLevelCards;
  const before = JSON.stringify(api.getCatalog());
  const host = { hidden: false, children: ["previous card", "Prev", "Next"], tabIndex: 0,
    removeAttribute(name) { assert.equal(name, "tabindex"); delete this.tabIndex; },
    replaceChildren() { this.children = []; }
  };
  const cards = api.render(host, 8, undefined, { eligible: true });
  assert.equal(host.hidden, true);
  assert.deepEqual(host.children, []);
  assert.equal(host.tabIndex, undefined);
  assert.equal(cards[8].name, "Court Kingz Crown NFT");
  assert.equal(cards[8].perk, "Royal Gold Crown NFT + 5 BP");
  assert.equal(cards[8].unlocked, false);
  assert.equal(api.render(host, 9, undefined, { eligible: true })[8].unlocked, true);
  assert.equal(api.render(host, 10, undefined, { eligible: false }).some(x => x.unlocked), false);
  assert.equal(JSON.stringify(api.getCatalog()), before);
  assert.match(read("site/gemini/level-cards.css"), /\.ck-level-cards,[\s\S]*?display: none !important/);
  assert.match(read("site/gemini/level-cards.css"), /\.bot-level-row:has\(> #tiffany-level-cards\)[^\n]+grid-template-columns: minmax\(0, 1fr\)/);
  const legacy = read("site/gemini/ck-emerald.css");
  assert.match(legacy, /\.lp-wrap \.lp-swipe-wrap,[\s\S]*?\.lp-wrap \.lp-head > div:first-child \{ display: none !important/);
  assert.doesNotMatch(legacy, /\.lp-wrap \{ display: none !important/);
});
test("there is no NFT promotion in visible public/signup/Settings copy", () => {
  const publicMarkup = read("site/landing.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  for (const html of [publicMarkup, read("site/foundations/accounts.js"), read("site/foundations/settings.js")]) assert.doesNotMatch(html, /\bNFTs?\b/i);
  assert.match(publicMarkup, /Minimum \$1\.50 odds every level/);
  assert.match(publicMarkup, /Rollover Pot/);
  assert.match(read("site/foundations/settings.js"), /Late joiners follow only/);
});
test("Bot strips only the known NFT-specific notice and preserves underlying non-NFT reward eligibility", () => {
  const bot = read("site/gemini/bot.js");
  const fn = /function visiblePrizeNotice\(value\) \{[\s\S]*?\n  \}/.exec(bot)?.[0];
  assert.ok(fn);
  const ctx = {};
  runInNewContext(fn, ctx);
  assert.equal(ctx.visiblePrizeNotice("Started at Level 1 — eligible for Level 10 prizes and NFT cards."),"Started at Level 1 — eligible for Level 10 prizes.");
  assert.equal(ctx.visiblePrizeNotice("Joined at Level 7 — Follow-only (no prizes). Only ladders started from Level 1 qualify for prizes. NFT cards unlock only when following from Level 1 through completion."),"Joined at Level 7 — Follow-only (no prizes). Only ladders started from Level 1 qualify for prizes.");
  assert.match(bot, /prize.textContent = visiblePrizeNotice\(followed.prizeNotice\)/);
  assert.match(bot, /notice.textContent = follow \? visiblePrizeNotice\(follow.prizeNotice\)/);
});

let chromium;
try { ({ chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright")); } catch {}
test("the paused deck occupies zero space and every optional-panel combination keeps the next visible box one grid gap away", {skip: !chromium && "Playwright required for layout"}, async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || undefined});
  try {
    const css = read("site/gemini/level-cards.css") + "\n" + read("site/gemini/street-arena.css");
    const page = await browser.newPage();
    for (const width of [375,1280]) {
      await page.setViewportSize({width,height:900});
      for (const prefs of [true,false]) for (const history of [true,false]) {
        await page.setContent(`<style>${css}
          .sa-page,.sa-main,[data-ladder-panels]{display:grid;gap:16px}
          .sa-page [hidden]{display:none!important}
          .sa-arena{height:80px}.sa-stats{height:80px}.ladder-picker{height:auto;padding:12px}
          .ladder-last-three,.ladder-board-panel,[data-admin-history-preview],details{height:90px}
          .ld-control{height:52px}
        </style><main class="sa-page"><div class="sa-main"><section class="sa-arena"></section><section class="sa-stats"></section><aside class="ladder-picker"><button class="ld-control">Start ladder</button><div class="ck-level-cards" id="level-cards"><div style="height:360px">NFT Card <button>Prev</button><button>Next</button></div></div></aside></div>
        <details data-ladder-preferences ${prefs?"":"hidden"}><summary>Preferences</summary></details><section data-admin-history-preview ${history?"":"hidden"}>Example</section>
        <section data-ladder-panels><article class="ladder-last-three">Tiffany picks</article><article class="ladder-board-panel">Leaderboard</article></section></main>`);
        const measured=await page.evaluate(({prefs,history})=>{
          const next=document.querySelector(prefs?"[data-ladder-preferences]":history?"[data-admin-history-preview]":".ladder-last-three");
          const picker=document.querySelector(".ladder-picker");
          return {gap:Math.round(next.getBoundingClientRect().top-picker.getBoundingClientRect().bottom),deck:document.querySelector("#level-cards").getBoundingClientRect().height,button:picker.querySelector("button").getBoundingClientRect().height};
        }, {prefs,history});
        assert.equal(measured.deck,0);
        assert.equal(measured.button,52);
        assert.ok(measured.gap>=15&&measured.gap<=17,JSON.stringify({width,prefs,history,...measured}));
      }
    }
  } finally { await browser.close(); }
});
