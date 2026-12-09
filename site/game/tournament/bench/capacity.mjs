import assert from "node:assert/strict";
import { performance, monitorEventLoopDelay } from "node:perf_hooks";
import { availableParallelism, cpus } from "node:os";
import { pathToFileURL } from "node:url";
import { createPilot } from "../pilot.js";
import { startPilotServer } from "../serve-pilot.mjs";
import { minionCount } from "../minion-race.js";
import { AVATAR_WINDOW_MS } from "../rooms.js";

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const BUDGET_MS = 1_000 / 60;
const WARMUP_TICKS = 90;
const SIM_TICKS = 360;
const HTTP_MS = 6_000;
const POLL_MS = 100;

export function percentiles(numbers) {
  assert(numbers.length > 0 && numbers.every(n => Number.isFinite(n) && n >= 0));
  const sorted = [...numbers].sort((a, b) => a - b);
  const quantile = (p) => +sorted[Math.ceil(sorted.length * p) - 1].toFixed(3);
  return { n: sorted.length, p50: quantile(.5), p95: quantile(.95), max: quantile(1) };
}

function setup(humans) {
  assert([2, 8].includes(humans), "Benchmark only supports 2 or 8 synthetic humans");
  const aliases = Array.from({ length: humans }, (_, i) => "Bench Kart " + (i + 1));
  return { humans, aliases, minions: minionCount(humans), options: { capacity: humans, minionsEnabled: true, leaderPickups: true } };
}

function inspect(views, config, selectedIds) {
  const first = views[0].room;
  assert.equal(first.phase, "race");
  assert.equal(first.roster.length, config.humans);
  assert.equal(first.racers.length, config.humans + config.minions);
  assert.equal(first.racers.filter(racer => racer.minion).length, config.minions);
  const knownIds = new Set(first.racers.map(racer => racer.id));
  assert.equal(knownIds.size, first.racers.length);
  for (const id of selectedIds) assert(knownIds.has(id));
  for (const view of views) {
    assert.equal(view.room.id, first.id);
    assert.equal(view.room.round.number, first.round.number);
    assert.equal(view.room.racers.length, first.racers.length);
    assert(view.room.racers.every(racer => Number.isFinite(racer.x) && Number.isFinite(racer.y) && Number.isFinite(racer.z)));
    assert(view.room.roster.every(racer => racer.role === "racer" && racer.connected));
    assert(view.room.racers.every(racer => !racer.dnf));
  }
  return {
    farthestHuman: Math.max(...first.racers.filter(racer => !racer.minion).map(racer => racer.z)),
    farthestMinion: Math.max(...first.racers.filter(racer => racer.minion).map(racer => racer.z)),
  };
}

// Fixed simulated timestamps isolate synchronous authoritative advancement.
// Set the clock immediately before advance(), not via another API that advances it.
export function benchTicks(humans) {
  const config = setup(humans);
  let now = 1_000;
  const pilot = createPilot({ ...config.options, now: () => now });
  const racers = config.aliases.map(alias => ({ ...pilot.join(alias), sequence: 0 }));
  const lockTime = now + AVATAR_WINDOW_MS;
  // Refresh connections before the five-second disconnect cutoff.
  for (now += 1_000; now < lockTime; now += 1_000) {
    for (const racer of racers) pilot.state(racer.token);
  }
  now = lockTime;
  const getViews = () => racers.map(racer => pilot.state(racer.token));
  let views = getViews();
  const { startedAt, number: round } = views[0].room.round;
  const ids = racers.map(v => v.state.self.id);
  inspect(views, config, ids);
  const ticks = [];
  for (let step = 1; step <= WARMUP_TICKS + SIM_TICKS; step++) {
    now = startedAt + Math.ceil(step * 1000 / 60);
    const before = performance.now();
    pilot.advance();
    const elapsed = performance.now() - before;
    if (step > WARMUP_TICKS) ticks.push(elapsed);
    if (step % 4 === 0) for (const racer of racers) {
      const ack = pilot.apply(racer.token, "input", { seq: ++racer.sequence, round, forward: 1, x: 0 });
      assert.equal(ack.lastInputSeq, racer.sequence);
    }
    if (step % 6 === 0) {
      views = getViews();
      const first = views[0].room.racers;
      for (const view of views) assert.deepEqual(view.room.racers, first);
      views.forEach((view, i) => assert.equal(view.self.lastInputSeq, racers[i].sequence));
    }
  }
  const progress = inspect(views, config, ids);
  assert(progress.farthestHuman > 2 && progress.farthestMinion > 2);
  return { humans, minions: config.minions, tickMs: percentiles(ticks), overFrameBudget: ticks.filter(ms => ms > BUDGET_MS).length, ...progress };
}

// Uses the shipped loopback protocol with synthetic clients, without redirect
// following, an arbitrary host/port, credentials, browser, or production traffic.
export async function benchLoopback(humans) {
  const config = setup(humans);
  let lobbyEpoch = 1_000;
  let clockStarted = null;
  const now = () => clockStarted === null ? lobbyEpoch : lobbyEpoch + Math.floor(performance.now() - clockStarted);
  const server = await startPilotServer({ ...config.options, port: 0, autoTick: true, now });
  const loop = monitorEventLoopDelay({ resolution: 10 });
  try {
    const { origin } = server;
    assert.match(origin, /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/);
    const inputRTT = [], stateRTT = [], batchStartLag = [];
    const request = async (route, token, body) => {
      const start = performance.now();
      const result = await fetch(origin + route, {
        method: body ? "POST" : "GET",
        headers: { ...(token ? { Authorization: "Bearer " + token } : {}),
          ...(body ? { "Content-Type": "application/json", Origin: origin } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(2_000),
      });
      const value = await result.json();
      assert.equal(result.status, route === "/api/join" ? 201 : 200, JSON.stringify(value));
      return { value, ms: performance.now() - start };
    };
    const racers = [];
    for (const alias of config.aliases) {
      const { value } = await request("/api/join", null, { alias });
      racers.push({ token: value.token, id: value.state.self.id, sequence: 0 });
    }
    const getStates = () => Promise.all(racers.map(racer => request("/api/state", racer.token)));
    const lockTime = lobbyEpoch + AVATAR_WINDOW_MS;
    for (lobbyEpoch += 1_000; lobbyEpoch < lockTime; lobbyEpoch += 1_000) await getStates();
    lobbyEpoch = lockTime;
    const initial = (await getStates()).map(response => response.value);
    const round = initial[0].room.round.number;
    inspect(initial, config, racers.map(racer => racer.id));
    clockStarted = performance.now();
    loop.enable();
    let progress;
    for (let due = 0; due < HTTP_MS; due += POLL_MS) {
      const remaining = clockStarted + due - performance.now();
      if (remaining > 0) await sleep(remaining);
      batchStartLag.push(Math.max(0, performance.now() - (clockStarted + due)));
      const acks = await Promise.all(racers.map(racer => request("/api/input", racer.token,
        { seq: ++racer.sequence, round, forward: 1, x: 0 })));
      acks.forEach(({ value, ms }, i) => {
        assert.equal(value.lastInputSeq, racers[i].sequence);
        inputRTT.push(ms);
      });
      const measured = await getStates();
      const states = measured.map(({ value, ms }, i) => {
        assert.equal(value.self.lastInputSeq, racers[i].sequence);
        assert(value.serverNow >= initial[i].serverNow, "race clock must not reverse");
        stateRTT.push(ms);
        return value;
      });
      progress = inspect(states, config, racers.map(racer => racer.id));
    }
    assert(progress.farthestHuman > 2 && progress.farthestMinion > 2);
    return { humans, minions: config.minions, inputRttMs: percentiles(inputRTT), stateRttMs: percentiles(stateRTT),
      batchStartLagMs: percentiles(batchStartLag), nodeEventLoopDelayP95Ms: +(loop.percentile(95) / 1e6).toFixed(3), ...progress };
  } finally {
    loop.disable();
    await server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ node: process.version, cpu: cpus()[0]?.model, cores: availableParallelism(),
    warmupTicks: WARMUP_TICKS, ticks: SIM_TICKS, loopbackDurationMs: HTTP_MS, loopbackPollMs: POLL_MS,
    requestedTickHz: 60, budgetMs: BUDGET_MS,
    timing: [benchTicks(2), benchTicks(8)], traffic: [await benchLoopback(2), await benchLoopback(8)],
  }, null, 2));
}
