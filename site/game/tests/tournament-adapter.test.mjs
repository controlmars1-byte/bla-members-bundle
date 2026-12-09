import test from "node:test";
import assert from "node:assert/strict";
import { createTournamentLobby, privateTournamentLobby } from "../tournament/tournament-adapter.mjs";

const windows = [
  { id: "test-a", checkInAtMs: 10, startAtMs: 20, endAtMs: 30 },
  { id: "test-b", checkInAtMs: 40, startAtMs: 50, endAtMs: 60 },
];

test("prototype is off even if a schedule is supplied, with no clock access", () => {
  for (const lobby of [privateTournamentLobby, createTournamentLobby({
    windows, now: () => { throw new Error("unexpected clock access"); },
  })]) {
    assert.deepEqual(lobby.status(), { enabled: false });
    assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r1" }).reason, "tournament-disabled");
    assert.equal(lobby.claimStart("test-a").reason, "tournament-disabled");
  }
});

test("check-in uses a server clock and explicit window, not caller-supplied mode or time", () => {
  let nowMs = 9;
  const lobby = createTournamentLobby({ enabled: true, windows, now: () => nowMs });
  assert.equal(lobby.claimStart().reason, "start-window-inactive");
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r1", nowMs: 15 }).reason, "not-open");
  nowMs = 10;
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: " r1" }).reason, "invalid-racer");
  assert.equal(lobby.checkIn({ racerId: "r1" }).reason, "unknown-window");
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r1" }).ok, true);
  nowMs = 20;
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r1" }).reason, "check-in-closed");
  nowMs = 19;
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r2" }).reason, "check-in-closed");
  nowMs = 45;
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r1" }).reason, "check-in-closed");
  assert.equal(lobby.checkIn({ windowId: "test-b", racerId: "r1" }).ok, true);
});

test("roster deduplicates retries at capacity and never includes arrivals after cutoff", () => {
  let nowMs = 10;
  const lobby = createTournamentLobby({ enabled: true, windows, now: () => nowMs, capacity: 2 });
  for (const racerId of ["r1", "r2"]) assert.equal(lobby.checkIn({ windowId: "test-a", racerId }).ok, true);
  assert.deepEqual(lobby.checkIn({ windowId: "test-a", racerId: "r1" }), {
    ok: true, windowId: "test-a", alreadyCheckedIn: true, rosterSize: 2,
  });
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r3" }).reason, "roster-full");
  assert.equal(lobby.claimStart("test-a").reason, "start-window-inactive");
  nowMs = 20;
  assert.deepEqual(lobby.claimStart("test-a").ticket.roster, ["r1", "r2"]);
  nowMs = 11;
  assert.equal(lobby.checkIn({ windowId: "test-a", racerId: "r3" }).reason, "check-in-closed");
});

test("start ticket is unique, immutable and can be recovered after the advertised end", () => {
  let nowMs = 10;
  const lobby = createTournamentLobby({ enabled: true, windows, now: () => nowMs });
  lobby.checkIn({ windowId: "test-a", racerId: "r1" });
  nowMs = 20;
  const started = lobby.claimStart("test-a");
  assert.equal(started.claimed, true);
  assert.deepEqual(started.ticket, { windowId: "test-a", roomKey: "tournament:test-a", startAtMs: 20, roster: ["r1"] });
  assert.throws(() => started.ticket.roster.push("r2"), TypeError);
  nowMs = 30;
  assert.deepEqual(lobby.claimStart("test-a"), { ok: true, claimed: false, ticket: started.ticket });
  nowMs = 50;
  assert.equal(lobby.claimStart("test-b").reason, "empty-roster");
});

test("a missed window cannot start late or create another window's room", () => {
  let nowMs = 10;
  const lobby = createTournamentLobby({ enabled: true, windows, now: () => nowMs });
  lobby.checkIn({ windowId: "test-a", racerId: "r1" });
  nowMs = 50;
  assert.equal(lobby.claimStart("test-a").reason, "start-window-inactive");
  assert.equal(lobby.claimStart("test-b").reason, "empty-roster");
});
