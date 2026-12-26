// Settings > My Coins keeps the balance card and drops the Add to bankroll form.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const html = read("site/settings.html");
const script = read("site/gemini/my-coins.js");
const server = read("server.mjs");
const dashCss = read("site/gemini/dash-settings.css");
const fontCss = read("site/gemini/matchup-font.css");
const section = html.match(/<section[^>]*id="my-coins"[\s\S]*?<\/section>/)[0];
const RULE = "Your starting Coins are set once. Connect your AI bot to Court Kingz, load just $50, and let it run.";

async function paint(coins, viewport = { width: 390, height: 844 }) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  const page = await browser.newPage({ viewport });
  await page.route("http://t.test/**", async (route) => {
    const url = route.request().url();
    if (url.endsWith("/api/account/my-coins")) return route.fulfill({ json: coins });
    if (url.endsWith("/gemini/dash-settings.css")) return route.fulfill({ contentType: "text/css", body: dashCss });
    if (url.endsWith("/gemini/matchup-font.css")) return route.fulfill({ contentType: "text/css", body: fontCss });
    if (url.endsWith("/fonts/CKMatchupPlain.woff2")) return route.fulfill({ contentType: "font/woff2", body: readFileSync(new URL("../site/fonts/CKMatchupPlain.woff2", import.meta.url)) });
    if (url.endsWith("/fonts/CKMatchup.woff2")) return route.fulfill({ contentType: "font/woff2", body: readFileSync(new URL("../site/fonts/CKMatchup.woff2", import.meta.url)) });
    return route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<html><head><link rel='stylesheet' href='/gemini/matchup-font.css'><link rel='stylesheet' href='/gemini/dash-settings.css'><style>body{background:#06100c;margin:0}</style></head><body><div class='ck-set-embed'>" + section + "</div></body></html>",
    });
  });
  await page.goto("http://t.test/settings");
  await page.addScriptTag({ content: script });
  await page.waitForFunction(() => !document.getElementById("my-coins").hidden);
  await page.evaluate(() => document.fonts.ready);
  return { page, browser };
}

test("Settings My Coins keeps the balance card and has no Add to bankroll form", () => {
  assert.match(html, /id="my-coins"/);
  assert.match(html, /My Coins/);
  assert.match(html, /You started with/);
  assert.doesNotMatch(html, /settings-saved-setup|settings-saved-prompt|AI prompt and Play Coins|These values were saved at first sign-in/);
  assert.match(html, /data-testid="settings-ai-mode"/);
  assert.match(html, /AI Autopilot/);
  assert.doesNotMatch(html, /Manual Research or AI Autopilot/);
  assert.match(html, /Change Password/);
  assert.match(html, /my-coins\.js\?v=no-recent-1/);
  assert.match(html, /data-coins-rule/);
  assert.doesNotMatch(html, /Add to bankroll|How many Coins\?/);
  assert.doesNotMatch(html, /Recent activity|data-coins-recent|data-coins-list/);
  assert.doesNotMatch(script, /Add to bankroll|account\/coin-add|coins-add|Add more Coins to your bank roll/);
  assert.doesNotMatch(script, /Recent activity|data-coins-recent|\$\("list"\)|\$\("recent"\)/);
  assert.match(script, /Opt in again/);
  assert.match(script, /Your starting Coins are set once/);
  assert.match(script, /Connect your AI bot to Court Kingz, load just \$50, and let it run/);
  assert.match(dashCss, /#my-coins \[data-coins-rule\]/);
  assert.match(dashCss, /CK Matchup Plain/);
  assert.match(dashCss, /#6dffab/);
  assert.match(dashCss, /text-shadow: 0 0 8px rgba\(0, 255, 136, \.95\)/);
  assert.match(server, /route === "account\/coin-add"/);
  assert.match(server, /blt\/admin\/adjust/);
  assert.match(server, /route === "account\/my-coins"/);
  assert.match(server, /recent: linked \? \(await bltWallet\(kv2, acct\)\)\.recent : \[\]/);
  assert.match(read("site/gemini/profile-topup.js"), /account\/coin-add/);
  assert.match(read("site/profile.html"), /id="profile-topup"/);
  assert.match(read("site/gemini/dash-settings.js"), /\/settings\.html\?v=no-recent-1/);
  assert.match(read("site/gemini/dash-settings.js"), /\/gemini\/my-coins\.js\?v=no-recent-1/);
  assert.match(read("site/index.html"), /\/gemini\/dash-settings\.js\?v=no-recent-1/);
});

test("Settings paints Balance, In play, and starting Coins without Add to bankroll", async () => {
  const { page, browser } = await paint({
    balance: 304,
    inPlay: 200,
    started: 500,
    chosen: true,
    linked: true,
    maxCoins: 10000,
    add: { enabled: true, free: true, can: true, max: 9495, paid: true },
    optIn: { enabled: false },
    recent: [],
  });
  const card = page.locator("#my-coins");
  assert.match(await card.innerText(), /Balance/);
  assert.equal(await page.locator("[data-coins-balance]").innerText(), "304");
  assert.equal(await page.locator("[data-coins-inplay]").innerText(), "200");
  assert.equal(await page.locator("[data-coins-started]").innerText(), "500");
  assert.equal(await page.locator("[data-coins-rule]").innerText(), RULE);
  const style = await page.locator("[data-coins-rule]").evaluate((el) => {
    const s = getComputedStyle(el);
    return { font: s.fontFamily, color: s.color, glow: s.textShadow, size: parseFloat(s.fontSize) };
  });
  assert.match(style.font, /CK Matchup Plain/);
  assert.equal(style.color, "rgb(109, 255, 171)");
  assert.match(style.glow, /rgba\(0, 255, 136/);
  assert.ok(style.size >= 17, "starting-Coins line stays readable on a phone");
  assert.equal(await page.locator("[data-coins-offers]").isHidden(), true);
  assert.doesNotMatch(await card.innerText(), /Add to bankroll|How many Coins\?|Add more Coins to your bank roll|Recent activity/);
  await browser.close();
});

test("the starting-Coins line keeps the graffiti glow on a desktop Settings card", async () => {
  const { page, browser } = await paint({
    balance: 304, inPlay: 200, started: 500, chosen: true, linked: true, maxCoins: 10000,
    add: { enabled: true, free: true, can: true, max: 9495, paid: true }, optIn: { enabled: false }, recent: [],
  }, { width: 1280, height: 800 });
  assert.equal(await page.locator("[data-coins-rule]").innerText(), RULE);
  const style = await page.locator("[data-coins-rule]").evaluate((el) => {
    const s = getComputedStyle(el);
    return { font: s.fontFamily, color: s.color, glow: s.textShadow };
  });
  assert.match(style.font, /CK Matchup Plain/);
  assert.equal(style.color, "rgb(109, 255, 171)");
  assert.match(style.glow, /rgba\(0, 255, 136/);
  assert.doesNotMatch(await page.locator("#my-coins").innerText(), /Add to bankroll/);
  await browser.close();
});

test("Settings My Coins hides Recent activity even when the ledger still returns it", async () => {
  const { page, browser } = await paint({
    balance: 304.1,
    inPlay: 200,
    started: 500,
    chosen: true,
    linked: true,
    maxCoins: 10000,
    add: { enabled: false },
    optIn: { enabled: false },
    recent: [
      { id: "t1", type: "stake", amount: -200, next: 304.1, at: "2026-12-26T01:00:00.000Z" },
      { id: "t2", type: "start", amount: 500, next: 500, at: "2026-12-25T01:00:00.000Z" },
    ],
  });
  const card = page.locator("#my-coins");
  const text = await card.innerText();
  assert.match(text, /Balance/);
  assert.match(text, /In play/);
  assert.match(text, /You started with/);
  assert.equal(await page.locator("[data-coins-balance]").innerText(), "304");
  assert.equal(await page.locator("[data-coins-inplay]").innerText(), "200");
  assert.equal(await page.locator("[data-coins-started]").innerText(), "500");
  assert.equal(await page.locator("[data-coins-rule]").innerText(), RULE);
  assert.equal(await page.locator("[data-coins-recent]").count(), 0);
  assert.equal(await page.locator("[data-coins-list]").count(), 0);
  assert.doesNotMatch(text, /Recent activity|Coins played|balance 304\.1/);
  await browser.close();
});

test("Settings still offers Opt in again after a member has lost every Coin", async () => {
  const { page, browser } = await paint({
    balance: 0,
    inPlay: 0,
    started: 500,
    chosen: true,
    linked: true,
    maxCoins: 10000,
    add: { enabled: true, free: true, can: false, max: 0, paid: true },
    optIn: { enabled: true, can: true, max: 10000, paid: false },
    recent: [],
  });
  assert.match(await page.locator("#my-coins").innerText(), /Opt in again/);
  assert.doesNotMatch(await page.locator("#my-coins").innerText(), /Add to bankroll/);
  await browser.close();
});
