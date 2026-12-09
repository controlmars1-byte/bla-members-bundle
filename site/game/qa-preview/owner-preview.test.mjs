import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import { randomBytes } from "node:crypto";
import { startPilotServer } from "../tournament/serve-pilot.mjs";
import { makeOwnerGate } from "./owner-gate.mjs";
import { startOwnerGateway } from "./owner-preview.mjs";

const secret = () => randomBytes(32).toString("base64url");
const EXTERNAL = "https://lolnba-qa-private-test.onrender.com";
const HOST = new URL(EXTERNAL).host;

function httpCall(port, route, { host = HOST, origin, method = "GET", cookie, bearer, body,
  fetchSite, extra = {} } = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: "127.0.0.1", port, path: route, method,
      headers: { Host: host, ...(origin === undefined ? {} : { Origin: origin }),
        ...(cookie ? { Cookie: cookie } : {}), ...(bearer ? { Authorization: "Bearer " + bearer } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(fetchSite ? { "Sec-Fetch-Site": fetchSite } : {}), ...extra },
    }, response => {
      const chunks = [];
      response.on("data", bytes => chunks.push(bytes));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers,
        text: Buffer.concat(chunks).toString("utf8") }));
    });
    request.once("error", reject);
    request.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

test("unlock is single-use per process, rate-limited, time-bounded and rejects altered cookies", () => {
  let now = 1000;
  const code = secret(), wrong = secret(), expiresAt = now + 7_200_000;
  const gate = makeOwnerGate({ code, expiresAt, clock: () => now });
  for (let i = 0; i < 6; i++) assert.equal(gate.redeem(wrong).status, 403);
  assert.equal(gate.redeem(code).status, 429);
  now += 60_000;
  const unlocked = gate.redeem(code);
  assert.equal(unlocked.status, 204);
  assert.match(unlocked.cookie, /^__Host-lolnba-qa=/);
  assert.match(unlocked.cookie, /Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600$/);
  const cookie = unlocked.cookie.split(";")[0];
  assert(gate.authenticated(cookie));
  assert.equal(gate.authenticated(cookie + "altered"), false);
  assert.equal(gate.authenticated(cookie + "; " + cookie), false);
  assert.equal(gate.redeem(code).status, 403);
  const restarted = makeOwnerGate({ code, expiresAt, clock: () => now });
  assert.equal(restarted.authenticated(cookie), false);
  now += 3_600_000;
  assert.equal(gate.authenticated(cookie), false);
});

test("missing/invalid configuration and canonical-host attempts fail closed", async () => {
  assert.throws(() => makeOwnerGate({ code: "", expiresAt: Date.now()+2_000 }), /required/);
  await assert.rejects(() => startOwnerGateway({
    origin: "https://members.example.com", expiresAt: Date.now()+2_000,
  }), /separate HTTPS/);
  await assert.rejects(() => startOwnerGateway({
    origin: EXTERNAL, expiresAt: Date.now()+15_000_000,
  }), /four hours/);
});

test("real loopback pilot behind preview gate: private assets, strict origin, single Android lobby proof and expiry", async () => {
  let now = 1000, pilotClock = 1000;
  const expiresAt = now + 60000, code = secret();
  const gate = makeOwnerGate({ code, expiresAt, clock: () => now });
  const pilot = await startPilotServer({ port: 0, autoTick: false, now: () => pilotClock,
    minionsEnabled: true, leaderPickups: true, raceItems: true });
  const gateway = await startOwnerGateway({ origin: EXTERNAL, expiresAt, gate, pilot, clock: () => now });
  const call = (path, options) => httpCall(gateway.port, path, options);
  try {
    for (const route of ["/", "/3d", "/pilot.js", "/pilot-3d.css", "/game/arena.js", "/api/state", "/health"]) {
      assert.equal((await call(route)).status, 403, route);
    }
    assert.equal((await call("/api/join", { method: "POST", origin: EXTERNAL, body: { alias: "Guest" } })).status, 403);
    assert.equal((await call("/qa-unlock?code=" + code)).status, 403);
    assert.equal((await call("/qa-unlock", { host: "alternate.onrender.com", extra: { "X-Forwarded-Host": HOST } })).status, 421);
    const unlockPage = await call("/qa-unlock", { fetchSite: "cross-site" });
    assert.equal(unlockPage.status, 200);
    assert.match(unlockPage.text, /history.replaceState/);
    assert.doesNotMatch(unlockPage.text, /arena\.js|cdn\.jsdelivr|api\/state/);
    assert.equal(unlockPage.text.includes(code), false);
    assert.equal((await call("/qa-unlock", { method: "POST", origin: "https://elsewhere.invalid", body: { code } })).status, 403);
    assert.equal((await call("/qa-unlock", { method: "POST", origin: EXTERNAL, body: { code, extra: "x".repeat(2048) } })).status, 413);
    const unlock = await call("/qa-unlock", { method: "POST", origin: EXTERNAL, body: { code } });
    assert.equal(unlock.status, 204);
    const cookie = unlock.headers["set-cookie"][0].split(";")[0];
    assert.equal((await call("/qa-unlock", { method: "POST", origin: EXTERNAL, body: { code } })).status, 403);
    const page = await call("/3d", { cookie });
    assert.equal(page.status, 200);
    assert.match(page.text, /PRIVATE FULL-LENGTH PLAYTEST/);
    assert.match(page.headers["content-security-policy"], /sha256-.*; style-src/);
    assert.match(page.headers["cache-control"], /no-store/);
    assert.equal((await call("/game/arena.js", { cookie })).status, 200);
    for (const path of ["/game/tournament/pilot.js", "/game/tests/pilot-3d.browser.mjs", "/health", "/3d?debug=1", "/%33d"]) {
      assert.equal((await call(path, { cookie })).status, 404, path);
    }
    assert.equal((await call("/api/join", { cookie, method: "POST", body: { alias: "Test Kart" } })).status, 403);
    assert.equal((await call("/api/join", { cookie, method: "POST", origin: EXTERNAL,
      fetchSite: "cross-site", body: { alias: "Test Kart" } })).status, 403);
    const joined = await call("/api/join", { cookie, method: "POST", origin: EXTERNAL, body: { alias: "Test Kart" } });
    assert.equal(joined.status, 201);
    const { token, state } = JSON.parse(joined.text);
    assert.equal(state.rules.fullLength, true);
    assert.equal(state.room.roster.length, 1);
    assert.equal((await call("/api/state", { cookie })).status, 401);
    assert.equal((await call("/api/state", { bearer: token })).status, 403);
    let view;
    for (pilotClock += 1000; pilotClock <= state.room.lockAt; pilotClock += 1000) {
      const snapshot = await call("/api/state", { cookie, bearer: token });
      assert.equal(snapshot.status, 200);
      view = JSON.parse(snapshot.text);
    }
    assert.equal(view.room.phase, "race");
    assert.equal(view.room.racers.filter(p => p.minion).length, 50);
    now = expiresAt;
    assert.equal((await call("/3d", { cookie })).status, 410);
    assert.equal((await call("/qa-unlock")).status, 410);
  } finally {
    await gateway.close();
    await pilot.close();
  }
});
