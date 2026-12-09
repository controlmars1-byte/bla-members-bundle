import test from "node:test";
import assert from "node:assert/strict";
import { TournamentLobbies, AVATAR_WINDOW_MS, NEXT_LOBBY_MS, TARGET_CAPACITY } from "../tournament/rooms.js";

function fixture(options) {
  let time = 1_000;
  return { lobbies: new TournamentLobbies({ now: () => time, ...options }),
    set(ms) { time = ms; }, add(ms) { time += ms; }, get time() { return time; } };
}

const denies = (fn, code) => assert.throws(fn, { code });
const ids = (n) => Array.from({ length: n }, (_, i) => `player-${i}`);
function startFirst(f, players) {
  for (const id of players) f.lobbies.join(id);
  const room = f.lobbies.openNextLobby();
  f.set(room.lockAt);
  return f.lobbies.startRound(room.id);
}
function allFinish(f, race, reverse = false) {
  f.add(1_000);
  const racers = reverse ? [...race.round.racers].reverse() : race.round.racers;
  racers.forEach((id, tick) => f.lobbies.recordVerifiedFinish(race.id, race.round.number, id, tick % 60));
  return f.lobbies.closeRound(race.id, race.round.number);
}

test("80 logical lobby slots and FIFO overflow are enforced without duplicate tickets", () => {
  const f = fixture();
  const all = ids(83);
  for (const id of all) f.lobbies.join(id);
  const first = f.lobbies.openNextLobby();
  assert.equal(first.capacity, TARGET_CAPACITY);
  assert.deepEqual(first.roster.map(m => m.id), all.slice(0, 80));
  assert.deepEqual(f.lobbies.join(all[79]), { state: "admitted", roomId: first.id });
  assert.deepEqual(f.lobbies.join(all[81]), { state: "queued", position: 2 });
  assert.deepEqual(f.lobbies.queueStatus(), { waiting: 3, nextLobbyEligibleAt: first.openedAt + NEXT_LOBBY_MS });
  f.set(first.openedAt + NEXT_LOBBY_MS - 1);
  denies(() => f.lobbies.openNextLobby(), "NEXT_LOBBY_TOO_EARLY");
  f.add(1);
  const next = f.lobbies.openNextLobby();
  assert.deepEqual(next.roster.map(m => m.id), all.slice(80));
  assert.deepEqual(f.lobbies.snapshot(first.id), first, "a new lobby does not mutate the current room");
});

test("13-second avatar window, no early start, and a hard boundary for late joins", () => {
  const f = fixture({ capacity: 3 });
  f.lobbies.join("A");
  const room = f.lobbies.openNextLobby();
  assert.equal(room.lockAt - room.openedAt, AVATAR_WINDOW_MS);
  assert.deepEqual(f.lobbies.join("B"), { state: "admitted", roomId: room.id });
  denies(() => f.lobbies.selectAvatar(room.id, "C", "zippa"), "NOT_ROSTERED");
  denies(() => f.lobbies.selectAvatar(room.id, "A", "bogus"), "UNKNOWN_AVATAR");
  f.set(room.lockAt - 1);
  assert.equal(f.lobbies.selectAvatar(room.id, "A", "zippa"), "zippa");
  denies(() => f.lobbies.startRound(room.id), "AVATAR_WINDOW_OPEN");
  f.set(room.lockAt);
  denies(() => f.lobbies.selectAvatar(room.id, "A", "pogo"), "ROSTER_LOCKED");
  assert.deepEqual(f.lobbies.join("C"), { state: "queued", position: 1 });
  const round = f.lobbies.startRound(room.id);
  assert.deepEqual(round.roster.map(m => [m.id, m.avatar]), [["A", "zippa"], ["B", "bloop"]]);
  assert.equal(round.round.startedAt, room.lockAt);
});

test("complete target bracket cuts 80→60→40→20→10→3 and ends with a three-player podium", () => {
  const f = fixture();
  let race = startFirst(f, ids(80));
  let n = 80;
  for (const want of [60, 40, 20, 10]) {
    assert.equal(race.round.racers.length, n);
    assert.equal(race.round.final, false);
    const result = allFinish(f, race);
    assert.equal(result.advancers.length, want);
    assert.equal(f.lobbies.snapshot(race.id).roster.filter(m => m.role === "spectator").length, 80 - want);
    race = f.lobbies.startRound(race.id);
    n = want;
  }
  assert.equal(race.round.final, true);
  assert.equal(race.round.racers.length, 10);
  const final = allFinish(f, race, true);
  assert.equal(final.podium.length, 3);
  assert.deepEqual(final.podium.map(p => p.rank), [1, 2, 3]);
  assert.equal(f.lobbies.snapshot(race.id).phase, "complete");
  denies(() => f.lobbies.startRound(race.id), "ROUND_NOT_READY");
});

test("smaller pilot cuts scale and custom cut tables remain valid", () => {
  const f = fixture({ capacity: 8 });
  let race = startFirst(f, ids(8));
  for (const want of [6, 4, 3]) {
    assert.equal(race.round.qualify, want);
    assert.equal(allFinish(f, race).advancers.length, want);
    race = f.lobbies.startRound(race.id);
  }
  assert.equal(allFinish(f, race).podium.length, 3);
  const custom = fixture({ capacity: 8, cuts: [40, 3] });
  let small = startFirst(custom, ids(8));
  assert.equal(allFinish(custom, small).advancers.length, 4);
  small = custom.lobbies.startRound(small.id);
  assert.equal(allFinish(custom, small).podium.length, 3);
  assert.throws(() => fixture({ cuts: [60, 65, 3] }), { code: "BAD_CUTS" });
});

test("placement uses authoritative ticks, resolves ties by seat, and does not promote DNFs", () => {
  const f = fixture({ capacity: 4 });
  const room = startFirst(f, ["A", "B", "C", "D"]);
  f.add(100);
  denies(() => f.lobbies.recordVerifiedFinish(room.id, 2, "A", 1), "STALE_ROUND");
  denies(() => f.lobbies.recordVerifiedFinish(room.id, 1, "X", 1), "NOT_RACING");
  denies(() => f.lobbies.recordVerifiedFinish(room.id, 1, "A", 7), "BAD_FINISH_TICK");
  f.lobbies.recordVerifiedFinish(room.id, 1, "B", 5);
  f.lobbies.recordVerifiedFinish(room.id, 1, "A", 5);
  denies(() => f.lobbies.recordDNF(room.id, 1, "B"), "ALREADY_FINISHED");
  denies(() => f.lobbies.recordVerifiedFinish(room.id, 1, "A", 6), "ALREADY_FINISHED");
  f.lobbies.recordDNF(room.id, 1, "D");
  denies(() => f.lobbies.recordVerifiedFinish(room.id, 1, "D", 6), "ALREADY_DNF");
  denies(() => f.lobbies.closeRound(room.id, 1), "RESULTS_PENDING");
  f.set(room.round.endsAt);
  denies(() => f.lobbies.recordVerifiedFinish(room.id, 1, "C", 6), "ROUND_TIMED_OUT");
  const result = f.lobbies.closeRound(room.id, 1);
  assert.deepEqual(result.placements.map(p => p.id), ["A", "B"]);
  assert.deepEqual(result.dnf, ["C", "D"]);
  assert.deepEqual(result.advancers, ["A", "B"]);
  const final = f.lobbies.startRound(room.id);
  assert.equal(final.round.final, true);
  f.set(final.round.endsAt);
  assert.deepEqual(f.lobbies.closeRound(room.id, 2).podium, []);
  assert.equal(f.lobbies.snapshot(room.id).phase, "complete");
});

test("only eliminated spectators get one allowlisted vote per round and may next queue; exact close ends voting", () => {
  const f = fixture({ capacity: 8, voteMs: 500 });
  const race = startFirst(f, ids(8));
  const result = allFinish(f, race);
  const second = f.lobbies.startRound(race.id);
  const [spectator, other] = race.round.racers.filter(id => !result.advancers.includes(id));
  const racer = result.advancers[0];
  denies(() => f.lobbies.voteForHazard(race.id, 2, racer, "traveling-call"), "NOT_SPECTATING");
  denies(() => f.lobbies.voteForHazard(race.id, 2, "not-in-round", "traveling-call"), "NOT_SPECTATING");
  denies(() => f.lobbies.voteForHazard(race.id, 1, spectator, "traveling-call"), "STALE_ROUND");
  denies(() => f.lobbies.voteForHazard(race.id, 2, spectator, "freeform-hazard"), "UNKNOWN_HAZARD");
  assert.equal(f.lobbies.join(spectator).state, "queued");
  f.lobbies.voteForHazard(race.id, 2, spectator, "free-throw-arms");
  denies(() => f.lobbies.voteForHazard(race.id, 2, spectator, "traveling-call"), "ALREADY_VOTED");
  denies(() => f.lobbies.hazardTally(race.id, 2), "VOTE_OPEN");
  f.set(second.round.voteClosesAt - 1);
  f.lobbies.voteForHazard(race.id, 2, other, "traveling-call");
  f.set(second.round.voteClosesAt);
  denies(() => f.lobbies.voteForHazard(race.id, 2, other, "free-throw-arms"), "VOTE_CLOSED");
  assert.deepEqual(f.lobbies.hazardTally(race.id, 2), { hazard: "traveling-call", count: 1 }, "allowlist order resolves votes tied at one");
  assert.deepEqual(allFinish(f, second).vote, { hazard: "traveling-call", count: 1 });
  const prev = f.lobbies.snapshot(race.id);
  f.set(prev.openedAt + NEXT_LOBBY_MS);
  assert.deepEqual(f.lobbies.openNextLobby().roster.map(m => m.id), [spectator]);
  assert.deepEqual(f.lobbies.snapshot(race.id), prev);
});

test("bounded queue, immutable snapshots, and monotonic server clock", () => {
  const f = fixture({ capacity: 1, maxQueued: 2 });
  assert.deepEqual(f.lobbies.join("A"), { state: "queued", position: 1 });
  assert.deepEqual(f.lobbies.join("B"), { state: "queued", position: 2 });
  denies(() => f.lobbies.join("C"), "QUEUE_FULL");
  assert.equal(f.lobbies.leaveQueue("B"), true);
  assert.deepEqual(f.lobbies.join("C"), { state: "queued", position: 2 });
  const room = f.lobbies.openNextLobby();
  room.roster[0].avatar = "mutated";
  assert.equal(f.lobbies.snapshot(room.id).roster[0].avatar, "bloop");
  f.set(room.openedAt - 1);
  denies(() => f.lobbies.join("D"), "BAD_SERVER_CLOCK");
});

test("a spectator admitted elsewhere cannot steer an old room's ongoing vote", () => {
  const f = fixture({ capacity: 8, roundMs: 180_000, voteMs: 165_000 });
  const first = startFirst(f, ids(8));
  const cut = allFinish(f, first);
  const oldRound = f.lobbies.startRound(first.id);
  const spectator = first.round.racers.find(id => !cut.advancers.includes(id));
  assert.deepEqual(f.lobbies.join(spectator), { state: "queued", position: 1 });
  f.set(first.openedAt + NEXT_LOBBY_MS);
  const next = f.lobbies.openNextLobby();
  assert.deepEqual(f.lobbies.join(spectator), { state: "admitted", roomId: next.id });
  assert.ok(f.time < oldRound.round.voteClosesAt);
  denies(() => f.lobbies.voteForHazard(first.id, 2, spectator, "traveling-call"), "NOT_SPECTATING");
  assert.equal(f.lobbies.snapshot(first.id).phase, "race");
});
