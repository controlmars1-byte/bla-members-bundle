import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { blockLolnbaInternals, createLolnbaRoute, GAME_ONLINE } from "./retired-http.mjs";
import { createPilot } from "../tournament/pilot.js";
import { AVATAR_WINDOW_MS } from "../tournament/rooms.js";

test("retired fixture keeps the historical pilot session protection without a live entry", async () => {
  let base;
  let t = 0;
  const pilot = createPilot({now: () => t, minionsEnabled: true, fillMultiplayerSeats: true, capacity: 3});
  const route = createLolnbaRoute({ origin: () => base, makeRace: () => pilot, autoTick: false,
    verifyMember: async req => ({
      "test-verified=one": "test-member-1", "test-verified=two": "test-member-2",
    })[req.headers.cookie] });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, base);
    if (route.matches(url.pathname)) route.handle(req, res, url);
    else res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  const req = (name, { cookie, token, origin = base, data } = {}) => fetch(base + GAME_ONLINE + "/api/" + name, {
    method: data ? "POST" : "GET",
    headers: { ...(cookie ? { cookie: "test-verified=" + cookie } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data ? { Origin: origin, "Content-Type": "application/json" } : {}) },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  try {
    const source = await readFile(new URL("../index.html", import.meta.url), "utf8");
    assert.doesNotMatch(source, /href="\.\/(?:online|guest)"/);
    assert.match(source, /id="btn-race"/);
    const page = await fetch(base + GAME_ONLINE);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /ONLINE RACE/);
    assert.match(html, /data-member-race/);
    assert.doesNotMatch(html, /PRIVATE FULL-LENGTH|new-pickups[^>]*\srole="status"[^>]*>Private/i);
    assert.equal((await fetch(base + "/api/join")).status, 404);
    for (const path of ["game/tournament/serve-pilot.mjs","/game/tournament/pilot.js","/game/tournament/rooms.js","/game/tests/full-pilot-driver.mjs"])
      assert.equal(blockLolnbaInternals(path), true);
    for (const path of ["/game/tournament/pilot-3d.js","/game/arena.js","/game/index.html","/game/shot-clock.html"])
      assert.equal(blockLolnbaInternals(path), false);
    assert.equal((await fetch(base + GAME_ONLINE + "/api/bot")).status, 404);
    assert.equal((await req("join", { data: { alias:"One" } })).status, 401);
    assert.equal((await req("join", { cookie:"one", origin:"https://another.invalid", data:{alias:"One"} })).status, 403);
    const joinOne = async () => (await req("join", { cookie:"one", data:{ alias:"One" } })).json();
    const [one, duplicate] = await Promise.all([joinOne(), joinOne()]);
    assert.equal(duplicate.token, one.token, "same member cannot occupy two seats");
    const two = await (await req("join",{cookie:"two",data:{alias:"Two"}})).json();
    assert.notEqual(two.token, one.token);
    assert.equal(two.state.room.id, one.state.room.id);
    assert.equal(two.state.room.aiSeats, 1);
    assert.equal((await req("state", {cookie:"two",token:one.token})).status, 401);
    assert.equal((await req("state", {token:one.token})).status, 401);
    t = AVATAR_WINDOW_MS;
    const state = await (await req("state",{cookie:"one",token:one.token})).json();
    assert.equal(state.room.phase, "race");
    assert.equal(state.room.racers.filter(x => x.aiRacer).length, 1);
    assert.ok(state.room.racers.some(x => x.minion));
    assert.equal(state.room.roster.length, 2);
    assert.doesNotMatch(JSON.stringify(state), /test-member/);
  } finally {
    route.close();
    await new Promise(resolve => {server.close(resolve); server.closeAllConnections();});
  }
});
