import test from "node:test";
import assert from "node:assert/strict";
import { createPilot } from "../tournament/pilot.js";
import { AVATAR_WINDOW_MS, TournamentLobbies } from "../tournament/rooms.js";
import { minimumMinions, normalizeRacePopulation, racePopulationView } from "../tournament/race-population.js";

function fixture(options = {}) {
  let now = 0;
  const pilot = createPilot({ now: () => now, populationSettings: true,
    maxActiveRooms: 3, disconnectMs: 60_000, leaderPickups: false, raceItems: false,
    finishZ: 104, ...options });
  return { pilot, at(value) { now = value; pilot.advance(); } };
}
const minions = room => room.racers.filter(r => r.minion);
const ordinaryAI = room => room.racers.filter(r => r.aiRacer);
const members = room => room.racers.filter(r => !r.minion && !r.aiRacer);
const finite = racer => [racer.x, racer.y, racer.z, racer.facing].every(Number.isFinite);
function assertField(room) {
  const p = room.population;
  assert.equal(room.racers.length, p.fieldSize);
  assert.equal(minions(room).length, p.minions);
  assert.equal(ordinaryAI(room).length, p.aiRacers);
  assert.equal(members(room).length, p.members);
  assert.equal(p.members + p.aiRacers + p.minions, p.fieldSize);
  assert.ok(p.minions >= Math.ceil(.4 * p.fieldSize));
  assert.ok(room.racers.every(finite));
}

test("field bounds, rounded Minion minimum and optional smaller member limit are exact", () => {
  assert.deepEqual(normalizeRacePopulation(), { fieldSize: 30, minions: 12, memberLimit: 18, minionPercent: 40 });
  assert.equal(minimumMinions(31), 13);
  assert.deepEqual(normalizeRacePopulation({ fieldSize: 31 }), {
    fieldSize: 31, minions: 13, memberLimit: 18, minionPercent: 1300 / 31,
  });
  assert.deepEqual(normalizeRacePopulation({ fieldSize: 100 }), {
    fieldSize: 100, minions: 40, memberLimit: 60, minionPercent: 40,
  });
  assert.deepEqual(racePopulationView(normalizeRacePopulation({ fieldSize: 100, minions: 60, memberLimit: 20 }), 7), {
    fieldSize: 100, minions: 60, memberLimit: 20, minionPercent: 60, members: 7, aiRacers: 33,
  });
  for (let size = 30; size <= 100; size++) {
    const p = normalizeRacePopulation({ fieldSize: size });
    assert.ok(p.minions / size >= .4);
    assert.equal(p.memberLimit + p.minions, size);
  }
});

test("invalid population cannot reserve a session or weaken the Minion minimum", () => {
  const invalid = [null, [], "30", { fieldSize: null }, { fieldSize: 29 }, { fieldSize: 101 },
    { fieldSize: 30.5 }, { fieldSize: "100" }, { fieldSize: NaN }, { minions: 11 },
    { fieldSize: 31, minions: 12 }, { minions: 30 }, { minions: 12.5 }, { minions: "12" },
    { memberLimit: 0 }, { memberLimit: 19 }, { memberLimit: 1.5 }, { memberLimit: "18" }];
  const { pilot } = fixture();
  for (const value of invalid) {
    assert.throws(() => normalizeRacePopulation(value), RangeError);
    assert.throws(() => pilot.join("Invalid", value), { code: "BAD_POPULATION" });
  }
  const valid = pilot.join("First valid");
  assert.equal(valid.state.room.id, "room-1");
  assert.equal(valid.state.room.hostId, valid.state.self.id);
  assert.equal(valid.state.room.population.members, 1);
});

test("first member is host; fixed lobby settings survive caller and snapshot mutation", () => {
  const { pilot, at } = fixture();
  const preferences = { fieldSize: 31 };
  const host = pilot.join("Host", preferences);
  preferences.fieldSize = 100;
  host.state.room.population.minions = 0;
  const current = pilot.state(host.token);
  assert.equal(current.rules.populationSettings, true);
  assert.deepEqual(current.rules.populationBounds, { minFieldSize: 30, maxFieldSize: 100, minMinionPercent: 40 });
  assert.deepEqual(current.rules.populationDefaults, { fieldSize: 30, minions: 12, memberLimit: 18 });
  assert.equal(current.room.hostId, current.self.id);
  assert.equal(current.room.population.fieldSize, 31);
  assert.equal(current.room.population.minions, 13);
  assert.equal(current.room.population.aiRacers, 17);
  assert.deepEqual(current.room.racers, []);
  at(AVATAR_WINDOW_MS);
  assertField(pilot.state(host.token).room);
});

test("joining members replace ordinary AI before lock and never the host's reserved Minions", () => {
  const { pilot, at } = fixture();
  const host = pilot.join("Host");
  assert.equal(host.state.room.aiSeats, 17);
  const guest = pilot.join("Guest", { fieldSize: 100, minions: 60, memberLimit: 5 });
  assert.equal(guest.state.room.id, host.state.room.id);
  assert.equal(guest.state.room.hostId, host.state.self.id);
  assert.deepEqual(guest.state.room.population, {
    fieldSize: 30, minions: 12, memberLimit: 18, minionPercent: 40, members: 2, aiRacers: 16,
  });
  pilot.apply(guest.token, "queue", { population: { fieldSize: 100, minions: 40 } });
  at(AVATAR_WINDOW_MS);
  const room = pilot.state(host.token).room;
  assertField(room);
  assert.equal(room.population.minions, 12);
  assert.equal(room.population.aiRacers, 16);
  assert.ok(room.standings.every(r => room.roster.some(member => member.id === r.id)));
  assert.throws(() => pilot.state(minions(room)[0].id), { code: "SESSION_REQUIRED" });
  assert.throws(() => pilot.state(ordinaryAI(room)[0].id), { code: "SESSION_REQUIRED" });
});

for (const [fieldSize, memberLimit] of [[30, 18], [100, 60]]) {
  test(`${fieldSize}-character field opens overflow immediately after ${memberLimit} member places fill`, () => {
    const { pilot } = fixture();
    const entries = Array.from({ length: memberLimit + 1 }, (_, i) => pilot.join(`Member ${i + 1}`, { fieldSize }));
    const first = pilot.state(entries[0].token).room;
    const last = entries.at(-1).state.room;
    assert.equal(first.roster.length, memberLimit);
    assert.equal(first.population.aiRacers, 0);
    assert.equal(first.lockAt, AVATAR_WINDOW_MS);
    assert.equal(last.lockAt, AVATAR_WINDOW_MS);
    assert.notEqual(first.id, last.id);
    assert.equal(last.hostId, entries.at(-1).state.self.id);
    assert.equal(last.population.members, 1);
    assert.equal(last.population.aiRacers, memberLimit - 1);
    assert.equal(entries.at(-1).state.self.queued, false);
  });
}

test("each overflow host supplies its own fixed population and a higher Minion ratio is preserved", () => {
  const { pilot, at } = fixture();
  const first = pilot.join("Host One", { fieldSize: 30, minions: 18, memberLimit: 1 });
  const second = pilot.join("Host Two", { fieldSize: 100, minions: 60, memberLimit: 2 });
  const third = pilot.join("Guest", { fieldSize: 31 });
  assert.notEqual(first.state.room.id, second.state.room.id);
  assert.equal(third.state.room.id, second.state.room.id);
  assert.equal(third.state.room.population.memberLimit, 2);
  at(AVATAR_WINDOW_MS);
  for (const entry of [first, second]) {
    const room = pilot.state(entry.token).room;
    assertField(room);
    assert.equal(room.population.minionPercent, 60);
  }
  assert.equal(pilot.state(second.token).room.population.aiRacers, 38);
});

test("queued host preferences cannot be replaced while waiting to open a lobby", () => {
  const lobbies = new TournamentLobbies({ now: () => 0, populationSettings: true, nextLobbyMs: AVATAR_WINDOW_MS });
  lobbies.join("first", { fieldSize: 30, memberLimit: 1 });
  lobbies.openNextLobby();
  lobbies.join("next", { fieldSize: 100, minions: 60, memberLimit: 2 });
  lobbies.join("next", { fieldSize: 30 });
  const room = lobbies.openNextLobby();
  assert.equal(room.hostId, "next");
  assert.equal(room.population.fieldSize, 100);
  assert.equal(room.population.minions, 60);
  assert.equal(room.population.memberLimit, 2);
});

test("an arrival at roster lock enters a separate lobby without taking over a racing bot", () => {
  const { pilot, at } = fixture();
  const first = pilot.join("First");
  at(AVATAR_WINDOW_MS);
  const before = pilot.state(first.token).room;
  const later = pilot.join("Later", { fieldSize: 100 });
  assert.notEqual(later.state.room.id, before.id);
  assert.equal(later.state.room.hostId, later.state.self.id);
  const after = pilot.state(first.token).room;
  assert.deepEqual(after.racers, before.racers);
  assert.deepEqual(after.population, before.population);
  assert.equal(after.roster.length, 1);
  assertField(after);
});

test("59 ordinary AI positions remain finite, separate from 40 reserved Minions", () => {
  const { pilot, at } = fixture();
  const host = pilot.join("Full Field", { fieldSize: 100 });
  at(AVATAR_WINDOW_MS);
  at(AVATAR_WINDOW_MS + 1000);
  const room = pilot.state(host.token).room;
  assertField(room);
  assert.equal(ordinaryAI(room).length, 59);
  assert.equal(minions(room).length, 40);
  assert.ok(ordinaryAI(room).every(r => r.z > 0));
  assert.equal(new Set(room.racers.map(r => r.id)).size, 100);
});

test("separate rooms retain independent inputs, actors and membership", () => {
  const { pilot, at } = fixture();
  const first = pilot.join("One", { fieldSize: 30, memberLimit: 1 });
  const second = pilot.join("Two", { fieldSize: 31, memberLimit: 1 });
  at(AVATAR_WINDOW_MS);
  pilot.apply(first.token, "input", { round: 1, seq: 1, x: -1, id: second.state.self.id, z: 104, finished: true });
  at(AVATAR_WINDOW_MS + 100);
  const a = pilot.state(first.token).room;
  const b = pilot.state(second.token).room;
  assertField(a);
  assertField(b);
  assert.ok(members(a)[0].x < members(b)[0].x);
  assert.ok(!members(b)[0].finished);
  assert.equal(b.roster[0].id, second.state.self.id);
  assert.ok(a.racers.every(r => !b.racers.some(other => other.id === r.id)));
});

for (const [count, expectedMembers, waiting] of [[101, [60, 41], 0], [201, [60, 60, 60], 21]]) {
  test(`${count} members respect population capacities and the independent three-room bound`, () => {
    const { pilot } = fixture();
    const entries = Array.from({ length: count }, (_, i) => pilot.join(`Member ${i}`, { fieldSize: 100 }));
    const rooms = new Map();
    let queued = 0;
    for (const entry of entries) {
      const view = pilot.state(entry.token);
      if (view.room) rooms.set(view.room.id, view.room);
      else { assert.equal(view.self.queued, true); queued++; }
    }
    assert.deepEqual([...rooms.values()].map(r => r.population.members), expectedMembers);
    assert.equal(queued, waiting);
    assert.equal(new Set([...rooms.values()].flatMap(r => r.roster.map(m => m.id))).size, count - waiting);
    for (const room of rooms.values()) assert.equal(room.population.minions, 40);
  });
}

test("population sessions remain bounded at 256 while legacy defaults remain private", () => {
  const { pilot } = fixture({ maxActiveRooms: 64 });
  for (let i = 0; i < 256; i++) pilot.join(`Member ${i}`, { fieldSize: 100 });
  assert.throws(() => pilot.join("Overflow", { fieldSize: 100 }), { code: "PILOT_FULL" });
  const legacy = createPilot({ now: () => 0, leaderPickups: false, raceItems: false });
  const first = legacy.join("Legacy One", { fieldSize: 100 });
  assert.equal(first.state.room, null);
  assert.equal(first.state.rules.capacity, 8);
  assert.equal(first.state.rules.populationSettings, undefined);
  const second = legacy.join("Legacy Two");
  assert.equal(second.state.room.population, undefined);
  assert.equal(second.state.room.hostId, undefined);
});
