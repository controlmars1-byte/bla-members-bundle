// Ladder status and badges follow the visible Challenge Center chat.
// Run: node --test tests/challenge-status-chat-anchor.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

const { chromium } = await import("playwright").catch(() => ({ chromium: null }));
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-status-chat-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  BLA_LADDER_NO_TIMER: "1",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
  WHOP_TEST_PAID_EMAILS: "*@example.com",
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startServer() {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (d) => { output += String(d); });
  child.stderr.on("data", (d) => { output += String(d); });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("server did not start: " + output)), 20000);
    child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } });
    child.once("exit", (c) => rej(new Error("server exited " + c + ": " + output)));
  });
  return { origin, stop: () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); }) };
}

async function memberCookies(origin) {
  const email = "status" + Date.now() + "@example.com";
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName: "Status Chat", password: "correct-horse" }),
  });
  assert.equal(created.status, 201);
  const cookie = created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const setup = await fetch(origin + "/api/account/welcome-setup", {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({ username: "StatusChat", coins: 500, pct: 2, aiPrompt: "Synthetic status chat fixture prompt only." }),
  });
  assert.equal(setup.status, 200);
  const started = await fetch(origin + "/api/ladder/personal", {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/json" },
    body: JSON.stringify({ mode: "member-game", action: "start", startCoins: 50 }),
  });
  assert.equal(started.status, 200);
  const follow = await fetch(origin + "/api/ladder/follow", {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/json" },
    body: JSON.stringify({ target: "tiffany_ai", startCoins: 50, autoPrepare: true }),
  });
  assert.equal(follow.status, 200);
  return created.headers.getSetCookie().map((c) => {
    const [name, ...v] = c.split(";")[0].split("=");
    return { name, value: v.join("="), url: origin };
  });
}

const fixtureChat = () => {
  document.querySelectorAll(".lc-chat, .lc-tab").forEach((el) => el.remove());
  const tab = document.createElement("button");
  tab.className = "lc-tab";
  tab.type = "button";
  tab.hidden = true;
  const chat = document.createElement("section");
  chat.className = "lc-chat";
  chat.setAttribute("aria-label", "Fixture ladder chat");
  chat.innerHTML = "<h3>Tiffany AI ladder chat</h3><p>Fixture chat for status placement.</p>";
  chat.style.minHeight = "80px";
  const arena = document.querySelector(".sa-arena");
  const anchor = arena.querySelector(".sa-full") || arena.querySelector(".canvas-shell");
  // Same insertion as ladder-court.js place(): tab and chat straight after Play full screen.
  anchor.after(tab, chat);
};

const progressLayout = () => {
  const settled = document.querySelector(".sa-card.sa-settled");
  const pending = document.querySelector(".sa-card.sa-pending");
  const games = document.querySelector("[data-lobby-games]");
  const stats = document.querySelector(".sa-stats");
  const settledBox = settled.getBoundingClientRect();
  const pendingBox = pending.getBoundingClientRect();
  return {
    settledVisible: !settled.hidden && getComputedStyle(settled).display !== "none" && settledBox.width > 0,
    pendingVisible: !pending.hidden && getComputedStyle(pending).display !== "none" && pendingBox.width > 0,
    settledLeft: settledBox.left < pendingBox.left,
    sameRow: Math.abs(settledBox.top - pendingBox.top) < 4,
    gapClear: games.getBoundingClientRect().bottom <= stats.getBoundingClientRect().top + 1,
    liveBg: getComputedStyle(document.querySelector(".lb-live")).backgroundColor,
  };
};

test("ladder status follows the visible chat on phone and desktop", { skip: !chromium, timeout: 90000 }, async () => {
  const server = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ["--no-sandbox"] });
  try {
    const cookies = await memberCookies(server.origin);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    await context.addCookies(cookies);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.progressLayout = () => {
        const settled = document.querySelector(".sa-card.sa-settled");
        const pending = document.querySelector(".sa-card.sa-pending");
        const games = document.querySelector("[data-lobby-games]");
        const stats = document.querySelector(".sa-stats");
        const settledBox = settled.getBoundingClientRect();
        const pendingBox = pending.getBoundingClientRect();
        return {
          settledVisible: !settled.hidden && getComputedStyle(settled).display !== "none" && settledBox.width > 0,
          pendingVisible: !pending.hidden && getComputedStyle(pending).display !== "none" && pendingBox.width > 0,
          settledLeft: settledBox.left < pendingBox.left,
          sameRow: Math.abs(settledBox.top - pendingBox.top) < 4,
          gapClear: games.getBoundingClientRect().bottom <= stats.getBoundingClientRect().top + 1,
          liveBg: getComputedStyle(document.querySelector(".lb-live")).backgroundColor,
        };
      };
    });
    await page.goto(server.origin + "/challenge-center", { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".lb-live");
    await page.waitForSelector("#ladder-balls .lb-ball");
    await page.waitForTimeout(500);

    const dockCase = await page.evaluate(() => {
      const block = document.querySelector("[data-ladder-combined]");
      const dock = document.querySelector("[data-lobby-chat-dock]");
      return {
        copies: document.querySelectorAll("[data-ladder-combined]").length,
        balls: document.querySelectorAll("#ladder-balls .lb-ball").length,
        aboveDock: block?.nextElementSibling === dock,
        visible: !!block && getComputedStyle(block).display !== "none" && block.getBoundingClientRect().height > 0,
        live: document.querySelector(".lb-live")?.innerText || "",
        progress: window.progressLayout(),
      };
    });
    assert.equal(dockCase.copies, 1);
    assert.equal(dockCase.balls, 2);
    assert.equal(dockCase.aboveDock, true);
    assert.equal(dockCase.visible, true);
    assert.equal(dockCase.progress.settledVisible, true);
    assert.equal(dockCase.progress.pendingVisible, true);
    assert.equal(dockCase.progress.settledLeft, true);
    assert.equal(dockCase.progress.sameRow, true);
    assert.equal(dockCase.progress.gapClear, true);
    assert.equal(dockCase.progress.liveBg, "rgb(6, 18, 12)");
    assert.match(dockCase.live, /Level 7/);
    assert.match(dockCase.live, /WAITING|Next pick not published yet/);

    await page.locator('#ladder-balls .lb-ball[aria-label^="Ladder 2"]').click();
    await page.waitForSelector("#lb-panel:not([hidden])");
    const switched = await page.evaluate(() => ({
      open: document.querySelector('#ladder-balls .lb-ball[aria-label^="Ladder 2"]')?.getAttribute("aria-expanded"),
      panel: document.querySelector("#lb-panel")?.innerText || "",
      aboveDock: document.querySelector("[data-ladder-combined]")?.nextElementSibling === document.querySelector("[data-lobby-chat-dock]"),
    }));
    assert.equal(switched.open, "true");
    assert.match(switched.panel, /My own ladder|Level/);
    assert.equal(switched.aboveDock, true);
    await page.locator('#ladder-balls .lb-ball[aria-label^="Ladder 1"]').click();
    await page.waitForFunction(() => document.querySelector('#ladder-balls .lb-ball[aria-label^="Ladder 1"]')?.getAttribute("aria-expanded") === "true");

    await page.evaluate(fixtureChat);
    await page.waitForTimeout(300);
    const chatCase = await page.evaluate(() => {
      const block = document.querySelector("[data-ladder-combined]");
      const chat = document.querySelector(".lc-chat");
      const dock = document.querySelector("[data-lobby-chat-dock]");
      const full = document.querySelector(".sa-arena .sa-full");
      return {
        copies: document.querySelectorAll("[data-ladder-combined]").length,
        aboveChat: block?.nextElementSibling === chat,
        afterFullScreen: !full || full.nextElementSibling?.classList.contains("lc-tab") || full.nextElementSibling === block,
        inArena: !!block?.closest(".sa-arena"),
        visible: !!block && getComputedStyle(block).display !== "none" && block.getBoundingClientRect().height > 0,
        dockHidden: getComputedStyle(dock).display === "none",
        progress: window.progressLayout(),
      };
    });
    assert.equal(chatCase.copies, 1);
    assert.equal(chatCase.aboveChat, true);
    assert.equal(chatCase.afterFullScreen, true);
    assert.equal(chatCase.inArena, true);
    assert.equal(chatCase.visible, true);
    assert.equal(chatCase.progress.settledVisible, true);
    assert.equal(chatCase.progress.pendingVisible, true);
    assert.equal(chatCase.progress.settledLeft, true);
    assert.equal(chatCase.progress.sameRow, true);
    assert.equal(chatCase.progress.liveBg, "rgb(6, 18, 12)");

    const moves = await page.evaluate(async () => {
      let count = 0;
      const status = document.querySelector("[data-ladder-combined]");
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if ([...record.addedNodes, ...record.removedNodes].includes(status)) count += 1;
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      await new Promise((resolve) => setTimeout(resolve, 700));
      observer.disconnect();
      return count;
    });
    assert.equal(moves, 0);

    await page.evaluate(() => document.querySelector(".lc-chat")?.remove());
    await page.waitForTimeout(300);
    const restored = await page.evaluate(() => {
      const block = document.querySelector("[data-ladder-combined]");
      const dock = document.querySelector("[data-lobby-chat-dock]");
      return {
        copies: document.querySelectorAll("[data-ladder-combined]").length,
        aboveDock: block?.nextElementSibling === dock,
        visible: !!block && getComputedStyle(block).display !== "none" && block.getBoundingClientRect().height > 0,
      };
    });
    assert.equal(restored.copies, 1);
    assert.equal(restored.aboveDock, true);
    assert.equal(restored.visible, true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(400);
    await page.evaluate(fixtureChat);
    await page.waitForTimeout(400);
    const desktop = await page.evaluate(() => {
      const block = document.querySelector("[data-ladder-combined]");
      const dock = document.querySelector("[data-lobby-chat-dock]");
      const chat = document.querySelector(".lc-chat");
      const blockBox = block.getBoundingClientRect();
      const dockBox = dock.getBoundingClientRect();
      return {
        copies: document.querySelectorAll("[data-ladder-combined]").length,
        aboveDock: block?.nextElementSibling === dock,
        chatInDock: !!chat && dock.contains(chat),
        visible: blockBox.height > 0 && getComputedStyle(block).display !== "none",
        stacked: blockBox.bottom <= dockBox.top + 2,
        rightColumn: blockBox.left > 700,
        progress: window.progressLayout(),
      };
    });
    assert.equal(desktop.copies, 1);
    assert.equal(desktop.aboveDock, true);
    assert.equal(desktop.chatInDock, true);
    assert.equal(desktop.visible, true);
    assert.equal(desktop.stacked, true);
    assert.equal(desktop.rightColumn, true);
    assert.equal(desktop.progress.settledVisible, true);
    assert.equal(desktop.progress.pendingVisible, true);
    assert.equal(desktop.progress.liveBg, "rgb(6, 18, 12)");
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
    await server.stop();
  }
});
