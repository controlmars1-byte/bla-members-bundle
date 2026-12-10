import test from "node:test";
import assert from "node:assert/strict";
import { createPilot } from "../tournament/pilot.js";
import { minionCount } from "../tournament/minion-race.js";
import { AVATAR_WINDOW_MS } from "../tournament/rooms.js";

const seed = ({ capacity = 3, ...options } = {}) => {
  let now = 0;
  const pilot = createPilot({ now: () => now, capacity, fillMultiplayerSeats: true,
    minionsEnabled: true, disconnectMs: 25_000, ...options });
  return { pilot, at: value => { now = value; pilot.advance(); } };
};
const ai = room => room.racers.filter(p => p.aiRacer);
const minions = room => room.racers.filter(p => p.minion);

test("solo join reserves capacity for humans until lock, then fills only multiplayer seats", () => {
  const { pilot, at } = seed();
  const human = pilot.join("Member");
  assert.equal(human.state.room.aiSeats, 2);
  assert.deepEqual(human.state.room.racers, []);
  at(AVATAR_WINDOW_MS);
  at(AVATAR_WINDOW_MS + 1000);
  const room = pilot.state(human.token).room;
  assert.deepEqual(ai(room).map(p => p.alias), ["AI Racer 1", "AI Racer 2"]);
  assert.ok(ai(room).every(p => p.z > 0 && !p.minion));
  assert.equal(minions(room).length, minionCount(1));
  assert.equal(room.roster.length, 1);
  assert.throws(() => pilot.state(ai(room)[0].id), {code: "SESSION_REQUIRED"});
  assert.ok(room.standings.every(r => !r.id.includes("-ai-")));
});

test("real players joining before lock take priority, including a fully human lobby", () => {
  const { pilot, at } = seed();
  const first = pilot.join("Member 1");
  at(1000);
  assert.equal(pilot.join("Member 2").state.room.aiSeats, 1);
  at(2000);
  const third = pilot.join("Member 3");
  assert.equal(third.state.room.aiSeats, 0);
  at(AVATAR_WINDOW_MS + 10);
  const room = pilot.state(first.token).room;
  assert.equal(room.roster.length, 3);
  assert.equal(ai(room).length, 0);
  assert.equal(minions(room).length, minionCount(3));
});

test("late humans start a separate race; active AI seats and IDs remain isolated", () => {
  const { pilot, at } = seed();
  const first = pilot.join("First racer");
  at(AVATAR_WINDOW_MS + 1000);
  const firstRoom = pilot.state(first.token).room;
  const second = pilot.join("Later racer");
  assert.notEqual(second.state.room.id, firstRoom.id);
  assert.equal(second.state.room.aiSeats, 2);
  at(2 * AVATAR_WINDOW_MS + 1010);
  const secondRoom = pilot.state(second.token).room;
  const ids = room => ai(room).map(p => p.id);
  assert.equal(ids(secondRoom).length, 2);
  assert.ok(ids(secondRoom).every(id => !ids(firstRoom).includes(id)));
  assert.deepEqual(ids(pilot.state(first.token).room), ids(firstRoom));
  assert.ok(secondRoom.roster.every(r => r.id !== first.state.self.id));
});

test("legacy pilot remains unchanged and creates neither AI players nor a bot account", () => {
  const { pilot, at } = seed({fillMultiplayerSeats: false});
  const human = pilot.join("Only Member");
  at(AVATAR_WINDOW_MS + 10);
  const room = pilot.state(human.token).room;
  assert.equal(room.aiSeats, undefined);
  assert.equal(ai(room).length, 0);
  assert.equal(room.roster.length, 1);
  assert.throws(() => pilot.state(room.racers.find(p => p.minion).id), {code: "SESSION_REQUIRED"});
});

test("busy production-style pool queues late members without displacing the active race", () => {
  const { pilot, at } = seed({maxActiveRooms:1});
  const first = pilot.join("First");
  at(AVATAR_WINDOW_MS);
  const active = pilot.state(first.token);
  const later = pilot.join("Later");
  assert.equal(later.state.self.queued,true);
  assert.equal(later.state.room,null);
  assert.equal(pilot.state(first.token).room.id,active.room.id);
  assert.equal(ai(pilot.state(first.token).room).length,2);
});
