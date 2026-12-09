import assert from "node:assert/strict";
import { performance, monitorEventLoopDelay } from "node:perf_hooks";
import { availableParallelism, cpus } from "node:os";
import { pathToFileURL } from "node:url";
import { createPilot } from "../pilot.js";
import { startPilotServer } from "../serve-pilot.mjs";
import { minionCount } from "../minion-race.js";
import { AVATAR_WINDOW_MS } from "../rooms.js";
import { percentiles } from "./capacity.mjs";

const PULSE_MS = 100;
const WARMUP_TICKS = 90;
const MEASURE_TICKS = 360;
const FRAME_MS = 1_000 / 60;
const DEFAULT_WALL_MS = 25_000; // fixed loopback ceiling, not a load tool for other hosts
const HOLD_FROM_MS = 4_000;
const HOLD_UNTIL_MS = 5_200;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const clamp = n => Math.max(-1, Math.min(1, n));

function scenario(humans, rooms, wallMs = DEFAULT_WALL_MS) {
  assert([2, 8].includes(humans) && [1, 2].includes(rooms), "Only 1/2 rooms with 2/8 synthetic clients per room");
  assert(Number.isInteger(wallMs) && wallMs >= 8_000 && wallMs <= DEFAULT_WALL_MS);
  return { humans, rooms, wallMs, bots: minionCount(humans),
    options: { capacity: humans, minionsEnabled: true, leaderPickups: true, raceItems: true } };
}

function makeClock() {
  let simulated = 1_000, realFrom = null;
  return {
    now: () => simulated + (realFrom === null ? 0 : Math.floor(performance.now() - realFrom)),
    set: next => { assert(realFrom === null && next >= simulated); simulated = next; },
    go: () => realFrom = performance.now(),
  };
}

async function stage(config, clock, api) {
  const groups = [];
  const joinMs = [];
  for (let n = 0; n < config.rooms; n++) {
    const clients = [];
    const t = performance.now();
    for (let i = 0; i < config.humans; i++) {
      const { token, state } = await api.join("R" + (n + 1) + " Racer " + (i + 1));
      clients.push({ token, id: state.self.id, seq: 0, view: state, index: i });
    }
    joinMs.push(performance.now() - t);
    const record = { clients, id: clients[0].view.room?.id, lockAt: clients[0].view.room?.lockAt,
      itemAccepted: { turtle: 0, laser: 0, rocket: 0 }, itemAttempts: 0, peakVisibleTurtles: 0,
      itemTrafficSupported: false, peakVisibleBeams: 0, peakVisibleRockets: 0, resume: null,
      farthestHumanZ: 0, farthestMinionZ: 0 };
    assert(record.id && Number.isInteger(record.lockAt));
    assert(!groups.some(group => group.id === record.id));
    assert(clients.every(client => client.view.room?.id === record.id));
    groups.push(record);
    for (let elapsed = clock.now(); elapsed < record.lockAt;) {
      elapsed = Math.min(elapsed + 1_000, record.lockAt);
      clock.set(elapsed);
      for (const member of groups.flatMap(group => group.clients)) member.view = await api.state(member.token);
    }
    assert.equal(record.clients[0].view.room.round.startedAt, record.lockAt, "race should start at the simulated lock");
  }
  // In the one-room run the first race has the same 13 s head start as room
  // one in the two-room run. Both runs progress the older room during staging.
  if (config.rooms === 1) {
    const target = clock.now() + AVATAR_WINDOW_MS;
    for (let elapsed = clock.now(); elapsed < target;) {
      elapsed = Math.min(elapsed + 1_000, target);
      clock.set(elapsed);
      for (const member of groups[0].clients) member.view = await api.state(member.token);
    }
  }
  inspectRooms(groups, config);
  return { groups, joinMs };
}

function inspectRooms(groups, { humans, bots }, exact = false) {
  const rosterAcrossRooms = new Set();
  for (const group of groups) {
    const { id, clients } = group;
    const first = clients[0].view.room;
    const own = clients.map(c => c.id).sort();
    const ids = first.racers.map(racer => racer.id).sort();
    assert.equal(ids.length, humans + bots);
    for (const racerId of ids) {
      assert(!rosterAcrossRooms.has(racerId), "racer or minion leaked into a second room");
      rosterAcrossRooms.add(racerId);
    }
    for (const { id: self, seq, view } of clients) {
      assert.equal(view.self.id, self);
      assert.equal(view.room.id, id);
      assert.equal(view.room.phase, "race");
      assert.equal(view.room.round.startedAt, group.lockAt);
      assert.deepEqual(view.room.roster.map(r => r.id).sort(), own);
      assert.deepEqual(view.room.racers.map(r => r.id).sort(), ids);
      assert(view.room.racers.every(r => !r.dnf && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.z)));
      assert(view.self.lastInputSeq <= seq);
      if (exact) assert.deepEqual(view.room.racers, first.racers);
      group.itemTrafficSupported ||= Array.isArray(view.room.itemPads);
      group.peakVisibleTurtles = Math.max(group.peakVisibleTurtles, view.room.turtles?.length ?? 0);
      group.peakVisibleBeams = Math.max(group.peakVisibleBeams, view.room.itemBeams?.length ?? 0);
      group.peakVisibleRockets = Math.max(group.peakVisibleRockets, view.room.rockets?.length ?? 0);
      for (const racer of view.room.racers) {
        if (racer.minion) group.farthestMinionZ = Math.max(group.farthestMinionZ, racer.z);
        else group.farthestHumanZ = Math.max(group.farthestHumanZ, racer.z);
      }
    }
  }
}

function steer(client) {
  const room = client.view.room;
  const next = room.racers.find(r => r.id === client.id);
  assert(next);
  const nearest = [...(room.itemPads ?? []), ...(room.crates ?? [])]
    .filter(p => p.z > next.z + 3 && p.z < next.z + 60)
    .sort((a,b) => a.z - b.z)[0];
  const side = client.index % 3 === 2 ? 11.4 : -11.4;
  const aim = client.index % 2 === 0 && nearest ? nearest.x : side;
  return { seq: ++client.seq, round: room.round.number, forward: 1, x: clamp((aim - next.x) / 1.6) };
}

function item(client) {
  const { heldItem, hasRocket, round } = client.view.room;
  if (heldItem === "turtle" || heldItem === "laser") return { route: "fire-item", round: round.number, kind: heldItem };
  if (hasRocket) return { route: "fire-rocket", round: round.number, kind: "rocket" };
  return null;
}

function report(groups) {
  return groups.map(({ clients, id, lockAt, ...metrics }) => metrics);
}

export async function measureConcurrentTicks(humans, rooms) {
  const config = scenario(humans, rooms);
  const clock = makeClock();
  const pilot = createPilot({ ...config.options, now: clock.now });
  const api = { join: pilot.join, state: pilot.state };
  const { groups } = await stage(config, clock, api);
  const measureFrom = clock.now();
  const samples = [];
  for (let step = 1; step <= WARMUP_TICKS + MEASURE_TICKS; step++) {
    clock.set(measureFrom + Math.ceil(step * FRAME_MS));
    const before = performance.now();
    pilot.advance();
    const ms = performance.now() - before;
    if (step > WARMUP_TICKS) samples.push(ms);
    if (step % 6 === 0) {
      for (const group of groups) for (const client of group.clients) {
        const ack = pilot.apply(client.token, "input", steer(client));
        assert.equal(ack.lastInputSeq, client.seq);
        const next = item(client);
        if (next) {
          group.itemAttempts++;
          const { fired } = pilot.apply(client.token, next.route, next);
          if (fired) group.itemAccepted[next.kind]++;
        }
        client.view = pilot.state(client.token);
      }
      inspectRooms(groups, config, true);
    }
  }
  assert(groups.every(g => g.farthestHumanZ > 2 && g.farthestMinionZ > 2));
  return { humansPerRoom: humans, botsPerRoom: config.bots, rooms, tickMs: percentiles(samples),
    frameBudgetOverruns: samples.filter(ms => ms > FRAME_MS).length, groups: report(groups) };
}

export async function measureConcurrentLoopback(humans, rooms, wallMs) {
  const config = scenario(humans, rooms, wallMs);
  const clock = makeClock();
  const server = await startPilotServer({ ...config.options, port: 0, autoTick: true, now: clock.now });
  const loop = monitorEventLoopDelay({ resolution: 10 });
  try {
    assert.match(server.origin, /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/);
    const request = async (route, token, body) => {
      const begin = performance.now();
      const response = await fetch(server.origin + "/api/" + route, {
        method: body ? "POST" : "GET",
        redirect: "error", signal: AbortSignal.timeout(2_000),
        headers: { ...(body ? { "Content-Type": "application/json", Origin: server.origin } : {}),
          ...(token ? { Authorization: "Bearer " + token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const value = await response.json();
      assert.equal(response.status, route === "join" ? 201 : 200);
      return { value, ms: performance.now() - begin };
    };
    const inputMs = [], stateMs = [], fireMs = [], lagMs = [];
    const { groups, joinMs } = await stage(config, clock, {
      join: async alias => (await request("join", null, { alias })).value,
      state: async token => (await request("state", token)).value,
    });
    const start = clock.go();
    loop.enable();
    for (let due = 0; due < config.wallMs; due += PULSE_MS) {
      const wait = start + due - performance.now();
      if (wait > 0) await delay(wait);
      lagMs.push(Math.max(0, performance.now() - start - due));
      const all = groups.flatMap(group => group.clients.map(client => ({ group, client })));
      const active = all.filter(({ client }) => client.index !== 0 || due < HOLD_FROM_MS || due >= HOLD_UNTIL_MS);
      await Promise.all(active.map(async ({ client, group }) => {
        // While inactive there are no calls from this synthetic identity. On
        // resume, use the same existing token, not a new join or fake reconnect.
        if (client.index === 0 && due === HOLD_UNTIL_MS) {
          const before = client.view.serverNow;
          const result = await request("state", client.token);
          assert.equal(result.value.self.id, client.id);
          assert.equal(result.value.room.id, group.id);
          assert.equal(result.value.self.lastInputSeq, client.seq);
          assert(result.value.room.roster.find(r => r.id === client.id).connected);
          group.resume = { observedIdleMs: result.value.serverNow - before, sameRoom: true, sameSequence: true };
          client.view = result.value;
        }
        const ack = await request("input", client.token, steer(client));
        assert.equal(ack.value.lastInputSeq, client.seq);
        inputMs.push(ack.ms);
        const next = item(client);
        if (next) {
          group.itemAttempts++;
          const { value, ms } = await request(next.route, client.token, next);
          if (value.fired) group.itemAccepted[next.kind]++;
          fireMs.push(ms);
        }
      }));
      await Promise.all(active.map(async ({ client }) => {
        const { value, ms } = await request("state", client.token);
        assert.equal(value.self.lastInputSeq, client.seq);
        assert(value.serverNow >= client.view.serverNow);
        client.view = value;
        stateMs.push(ms);
      }));
      inspectRooms(groups, config);
    }
    assert(groups.every(g => g.resume?.sameRoom && g.farthestHumanZ > 2 && g.farthestMinionZ > 2));
    return { humansPerRoom: humans, botsPerRoom: config.bots, rooms, configuredWallMs: config.wallMs,
      observedWallMs: Math.round(performance.now() - start), startupJoinMs: joinMs.map(ms => +ms.toFixed(3)),
      inputRttMs: percentiles(inputMs), stateRttMs: percentiles(stateMs), itemRttMs: fireMs.length ? percentiles(fireMs) : null,
      batchStartLagMs: percentiles(lagMs), nodeEventLoopDelayP95Ms: +(loop.percentile(95) / 1e6).toFixed(3), groups: report(groups) };
  } finally {
    loop.disable();
    await server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ node: process.version, cpu: cpus()[0]?.model, cores: availableParallelism(),
    warmupTicks: WARMUP_TICKS, measuredTicks: MEASURE_TICKS, inputAndStatePulseMs: PULSE_MS, wallMs: DEFAULT_WALL_MS }));
  for (const humans of [2, 8]) for (const rooms of [1, 2]) {
    console.log(JSON.stringify({ ticks: await measureConcurrentTicks(humans, rooms) }));
    console.log(JSON.stringify({ loopback: await measureConcurrentLoopback(humans, rooms) }));
  }
}
