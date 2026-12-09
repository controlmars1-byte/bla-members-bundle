// Optional real-browser smoke. npm install --no-save playwright (or set the
// path to an existing Playwright module) and install Chromium to run it.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { startPilotServer } from "./serve-pilot.mjs";

const playwright = process.env.PILOT_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.PILOT_PLAYWRIGHT_MODULE).href : "playwright";
const { chromium } = await import(playwright);
const host = await startPilotServer();
let browser;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  browser = await chromium.launch({
    ...(process.env.PILOT_CHROMIUM ? { executablePath: process.env.PILOT_CHROMIUM } : {}),
    headless: true,
  });
  async function open(alias) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const frames = [];
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", async response => {
      if (response.ok() && response.url().endsWith("/api/state"))
        try { frames.push(await response.json()); } catch {}
    });
    await page.goto(host.origin);
    await page.locator("#alias").fill(alias);
    await page.getByRole("button", { name: "Join local queue" }).click();
    return { context, page, frames, errors };
  }
  const a = await open("Left Lane");
  await a.page.getByText(/waiting for a second/i).waitFor();
  const b = await open("Right Lane");
  for (const x of [a, b]) await x.page.getByRole("heading", { name: "Avatar lobby" }).waitFor();
  assert.equal(await a.page.locator("#avatar option").count(), 8);
  await a.page.locator("#avatar").selectOption("zippa");
  await b.page.locator("#avatar").selectOption("pogo");
  await a.page.getByText(/Right Lane · Pogo · lobby/).waitFor();
  await b.page.getByText(/Left Lane · Zippa · lobby/).waitFor();
  const lobbyA = a.frames.find(x => x.room?.phase === "lobby");
  const lobbyB = b.frames.find(x => x.room?.phase === "lobby");
  assert.ok(lobbyA && lobbyB);
  assert.equal(lobbyA.room.id, lobbyB.room.id);
  assert.equal(lobbyA.room.lockAt, lobbyB.room.lockAt);

  await Promise.all([a, b].map(x => x.page.getByRole("heading", { name: /Round 1/ }).waitFor({ timeout: 15_000 })));
  const startA = a.frames.find(x => x.room?.phase === "race");
  const startB = b.frames.find(x => x.room?.phase === "race");
  assert.equal(startA.room.round.startedAt, startB.room.round.startedAt);
  assert.ok(startA.room.round.startedAt >= lobbyA.room.lockAt);

  // Send a control from each real browser; snapshot positions differ.
  await a.page.keyboard.down("d");
  await b.page.keyboard.down("a");
  await sleep(650);
  await a.page.keyboard.up("d");
  await b.page.keyboard.up("a");
  const before = a.frames.findLast(x => x.room?.phase === "race");
  const prePos = before.room.racers.find(p => p.id === before.self.id);
  assert.ok(prePos.x < -1 && prePos.z > 0);
  assert.ok(before.room.racers.some(p => p.id !== before.self.id && p.x > 1));
  // Cut A’s browser network altogether. B must keep moving on the same
  // server clock during the outage before A reconnects with its saved token.
  await a.context.setOffline(true);
  await a.page.getByText(/connection interrupted/i).waitFor({ timeout: 1_500 });
  await sleep(400);
  const meanwhile = b.frames.findLast(x => x.room?.phase === "race");
  assert.ok(meanwhile.serverNow > before.serverNow);
  assert.equal(meanwhile.room.round.startedAt, before.room.round.startedAt);
  const justBeforeReload = a.frames.length;
  await a.context.setOffline(false);
  await a.page.reload();
  await a.page.getByRole("heading", { name: /Round 1/ }).waitFor({ timeout: 3_000 });
  const last = a.frames.slice(justBeforeReload).find(x => x.room?.phase === "race");
  assert.ok(last, "returning browser must receive a mid-race snapshot");
  assert.equal(last.self.id, before.self.id);
  assert.equal(last.room.id, before.room.id);
  assert.equal(last.room.round.number, before.room.round.number);
  assert.equal(last.room.round.startedAt, before.room.round.startedAt);
  assert.equal(last.room.round.endsAt, before.room.round.endsAt);
  assert.equal(last.room.roster.length, 2);
  assert.ok(last.room.racers.find(p => p.id === last.self.id).z >= prePos.z, "server progress cannot reset on reload");
  assert.ok(last.serverNow >= before.serverNow);
  console.log("PASS: two isolated Chromium clients share room and start; network outage and reload mid-race preserve racer ID, roster, server clock, and progress.");

  await Promise.all([a, b].map(x => x.page.getByRole("heading", { name: "Match complete" }).waitFor({ timeout: 16_000 })));
  const finalA = a.frames.findLast(x => x.room?.phase === "complete");
  const finalB = b.frames.findLast(x => x.room?.phase === "complete");
  assert.deepEqual(finalA.room.result, finalB.room.result);
  assert.equal(finalA.room.result.placements.length, 2);
  assert.equal(new Set(finalA.room.result.placements.map(x => x.id)).size, 2);
  assert.deepEqual(finalA.room.result.dnf, []);
  assert.equal(finalA.room.racers.every(p => p.finished && p.z === finalA.rules.finishZ), true);
  assert.deepEqual([...a.errors, ...b.errors], []);
  console.log("PASS: both racers reached the server-run finish marker; clients agree on two unique placements, no DNF.");
} finally {
  await browser?.close();
  await host.close();
}
