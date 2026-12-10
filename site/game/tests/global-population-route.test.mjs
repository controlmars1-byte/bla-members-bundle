import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { createLolnbaRoute, GAME_ONLINE } from '../../../lolnba-route.mjs';
import { createPilot } from '../tournament/pilot.js';

test('authenticated global route admits more than 64 members, isolates overflow rooms and reserves Minions', async t => {
  let origin, clock = 0;
  const pilot = createPilot({ now: () => clock, minionsEnabled: true, fillMultiplayerSeats: true, populationSettings: true, maxActiveRooms: 3 });
  const route = createLolnbaRoute({ origin: () => origin, now: () => clock, autoTick: false, makeRace: () => pilot,
    verifyMember: async req => /^qa-member=(\d+)$/.exec(req.headers.cookie || '')?.[1] });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, origin);
    if (route.matches(url.pathname)) route.handle(req, res, url);
    else res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const call = async (id, action, { token, body } = {}) => {
    const response = await fetch(`${origin}${GAME_ONLINE}/api/${action}`, {
      method: body ? 'POST' : 'GET', headers: {
        cookie: `qa-member=${id}`, ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { Origin: origin, 'Content-Type': 'application/json' } : {}),
      }, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json() };
  };
  const seats = [];
  const hundred = { fieldSize: 100, minions: 40, memberLimit: 60 };
  try {
    const invalid = await call(900, 'join', { body: { alias: 'EXAMPLE Invalid', population: { ...hundred, minions: 39 } } });
    assert.equal(invalid.status, 400, 'a client cannot remove reserved Minions');
    for (let id = 1; id <= 121; id++) {
      const joined = await call(id, 'join', { body: { alias: `EXAMPLE ${id}`, population: hundred } });
      assert.equal(joined.status, 201, `member ${id}: ${joined.data.error}`);
      seats.push({ id, ...joined.data });
    }
    assert.equal(new Set(seats.slice(0,60).map(seat => seat.state.room.id)).size, 1);
    assert.equal(new Set(seats.slice(60,120).map(seat => seat.state.room.id)).size, 1);
    assert.equal(new Set([seats[0], seats[60], seats[120]].map(seat => seat.state.room.id)).size, 3,
      'members 61 and 121 open separate lobbies immediately when member places fill');
    const duplicate = await call(1, 'join', { body: { alias: 'EXAMPLE Duplicate', population: { fieldSize: 30, minions: 18, memberLimit: 12 } } });
    assert.equal(duplicate.data.token, seats[0].token, 'one member keeps one place');
    assert.equal(duplicate.data.state.room.population.fieldSize, 100, 'rejoining does not change the host settings');
    assert.equal((await call(61, 'state', { token: seats[0].token })).status, 401, 'tokens stay member-bound across rooms');
    // Maintain each simulated connection through the ordinary lobby countdown.
    for (clock of [4000, 8000, 12000]) {
      for (const seat of seats) assert.equal((await call(seat.id, 'state', { token: seat.token })).status, 200);
    }
    clock = 13000;
    const rooms = [];
    for (const seat of [seats[0], seats[60], seats[120]]) {
      const {status,data} = await call(seat.id, 'state', { token: seat.token });
      assert.equal(status, 200);
      const room = data.room; rooms.push(room);
      assert.equal(room.phase, 'race');
      assert.equal(room.racers.length, 100);
      assert.equal(room.racers.filter(racer => racer.minion).length, 40);
      assert.ok(room.population.minionPercent >= 40);
      assert.ok(room.racers.every(racer => Number.isFinite(racer.x) && Number.isFinite(racer.z)), 'all ordinary AI and Minion positions are finite');
    }
    assert.deepEqual(rooms.map(room => room.roster.length), [60,60,1]);
    assert.deepEqual(rooms.map(room => room.racers.filter(racer => racer.aiRacer).length), [0,0,59]);
    const ids = rooms.map(room => new Set(room.racers.map(racer => racer.id)));
    assert.equal([...ids[0]].some(id => ids[1].has(id) || ids[2].has(id)), false, 'room entities never leak across races');
    // A local bounded workload observation, not a claim about Render or phones.
    const samples = [];
    for (let frame=1; frame<=60; frame++) {
      clock = 13000 + Math.round(frame * 1000 / 60);
      const start = performance.now(); pilot.advance(); samples.push(performance.now()-start);
    }
    samples.sort((a,b) => a-b);
    t.diagnostic(`Three 100-character rooms: local advance p95 ${samples[Math.floor(samples.length*0.95)].toFixed(2)} ms; this is not a production load guarantee.`);
  } finally {
    route.close();
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  }
});
