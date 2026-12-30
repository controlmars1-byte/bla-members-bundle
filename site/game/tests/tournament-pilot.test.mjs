import assert from "node:assert/strict";
import test from "node:test";
import { startPilotServer } from "../tournament/serve-pilot.mjs";

async function fixture() {
  let now = 1_000;
  const server = await startPilotServer({ now: () => now, autoTick: false, disconnectMs: 1_100 });
  const call = async (path, { body, token, headers = {} } = {}) => {
    const response = await fetch(server.origin + path, {
      method: body ? "POST" : "GET",
      headers: { ...(body ? { "Content-Type": "application/json", Origin: server.origin } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, out: await response.json() };
  };
  const post = (path, token, body, headers) => call("/api/" + path, { token, body, headers });
  const get = token => call("/api/state", { token }).then(r => {
    assert.equal(r.status, 200);
    return r.out;
  });
  const shift = async (tokens, ms) => {
    assert.ok(ms <= 1_000);
    now += ms;
    return Promise.all(tokens.map(get));
  };
  async function start() {
    const a = (await post("join", null, { alias: "Left Lane" })).out;
    assert.equal(a.state.self.queued, true);
    assert.equal(a.state.room, null);
    const b = (await post("join", null, { alias: "Right Lane" })).out;
    assert.equal(b.state.avatars.length, 13);
    assert.equal(b.state.room.roster.length, 2);
    const l = await get(a.token);
    assert.equal(l.room.id, b.state.room.id);
    assert.equal(l.room.lockAt - l.serverNow, 13_000);
    assert.equal((await post("avatar", a.token, { avatar: "pogo" })).status, 200);
    for (let i = 0; i < 13; i++) await shift([a.token, b.token], 1_000);
    const rr = await get(a.token);
    assert.equal(rr.room.phase, "race");
    assert.equal(rr.room.round.startedAt, (await get(b.token)).room.round.startedAt);
    assert.equal((await post("avatar", a.token, { avatar: "bloop" })).out.error, "ROSTER_LOCKED");
    return { a, b, rr };
  }
  return { server, call, post, shift, get, start };
}

test("two HTTP clients share one start and cannot submit positions or finishes", async () => {
  const f = await fixture();
  try {
    assert.equal((await f.call("/api/state")).status, 401);
    assert.equal((await f.post("join", null, { alias: "Outsider" }, { Origin: "https://example.com" })).status, 403);
    const { a, b, rr } = await f.start();
    const peers = [a.token, b.token];
    assert.equal((await f.post("finish", a.token, { time: 1 })).status, 404);
    const raw = { round: 1, seq: 1, x: -1, jump: false, dive: false, z: 104, finished: true, id: b.state.self.id };
    assert.equal((await f.post("input", a.token, raw)).status, 200);
    assert.equal((await f.post("input", a.token, raw)).out.error, "STALE_INPUT");
    assert.equal((await f.post("input", b.token, { ...raw, x: 1 })).status, 200);
    const [first, second] = await f.shift(peers, 700);
    assert.deepEqual(first.room.racers, second.room.racers);
    assert.ok(first.room.racers.find(x => x.id === a.state.self.id).x < -1);
    assert.ok(first.room.racers.find(x => x.id === b.state.self.id).x > 1);
    assert.ok(first.room.racers.every(x => x.z > 0 && x.z < 40 && !x.finished));

    // Only B heartbeats for a brief interruption. A reuses its exact token,
    // not a new ticket, and observes an advanced position on the same clock.
    const [r] = await f.shift([b.token], 700);
    const returned = await f.get(a.token);
    assert.equal(returned.self.id, a.state.self.id);
    assert.equal(returned.room.id, rr.room.id);
    assert.equal(returned.room.round.startedAt, rr.room.round.startedAt);
    assert.equal(returned.room.round.endsAt, rr.room.round.endsAt);
    assert.equal(returned.self.lastInputSeq, 1);
    assert.deepEqual(returned.room.racers, r.room.racers);
    assert.ok(returned.room.racers.find(x => x.id === returned.self.id).z >
      first.room.racers.find(x => x.id === first.self.id).z);
    assert.equal(returned.room.roster.length, 2);

    let state;
    for (let i = 0; i < 30; i++) {
      [state] = await f.shift(peers, 550);
      if (state.room.phase === "complete") break;
    }
    assert.equal(state.room.phase, "complete");
    assert.equal(state.room.result.placements.length, 2);
    assert.equal(new Set(state.room.result.placements.map(p => p.id)).size, 2);
    assert.deepEqual(state.room.result.dnf, []);
    assert.deepEqual((await f.get(b.token)).room.result, state.room.result);
    assert.equal((await f.post("input", a.token, { ...raw, seq: 2 })).out.error, "NOT_RACING");
  } finally { await f.server.close(); }
});

test("crossing the disconnect grace makes one DNF; reopening does not create another seat or finish", async () => {
  const f = await fixture();
  try {
    const { a, b, rr } = await f.start();
    await f.post("input", a.token, { round: 1, seq: 1, x: 1 });
    await f.shift([a.token], 550);
    // B last heartbeat was at the start. At the exact deadline, the
    // next request processes the expired racer before updating heartbeat.
    await f.shift([a.token], 550);
    const returned = await f.get(b.token);
    assert.equal(returned.room.round.startedAt, rr.room.round.startedAt);
    assert.equal(returned.room.roster.length, 2);
    assert.equal(returned.room.racers.find(p => p.id === b.state.self.id).dnf, true);
    assert.equal((await f.post("input", b.token, { round: 1, seq: 1, x: -1 })).out.error, "NOT_RACING");
    let state;
    for (let i = 0; i < 25; i++) {
      [state] = await f.shift([a.token], 550);
      if (state.room.phase === "complete") break;
    }
    assert.equal(state.room.phase, "complete");
    assert.deepEqual(state.room.result.dnf, [b.state.self.id]);
    assert.equal(state.room.result.placements.length, 1);
    assert.equal(state.room.result.placements[0].id, a.state.self.id);
  } finally { await f.server.close(); }
});
