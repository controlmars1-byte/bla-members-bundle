import assert from "node:assert/strict";
import test from "node:test";
import { measureConcurrentTicks } from "./capacity-rooms.mjs";

test("fixed-clock benchmark executes one and two distinct 51-racer rooms", async () => {
  for (const [humans, bots] of [[2, 49], [8, 43]]) for (const rooms of [1, 2]) {
    const result = await measureConcurrentTicks(humans, rooms);
    assert.equal(result.humansPerRoom, humans);
    assert.equal(result.botsPerRoom, bots);
    assert.equal(result.rooms, rooms);
    assert.equal(result.tickMs.n, 360);
    assert.equal(result.groups.length, rooms);
    assert(result.groups.every(group => group.itemTrafficSupported && group.farthestHumanZ > 2 && group.farthestMinionZ > 2));
  }
});
