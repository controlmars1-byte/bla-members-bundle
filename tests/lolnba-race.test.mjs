import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, COUNTDOWN_MS, LOUNGE_MS, raceClock } from '../lolnba-race.mjs';
import { HEAT_MS, track } from '../lolnba-heat.mjs';
import { CHARACTERS } from '../site/game/shared/characters.js';

function fixture(n) {
  let now = 100000;
  const game = createRace({ now: () => now });
  const enter = i => game.join('user' + i, CHARACTERS[i%8].id);
  const see = i => game.clock.forMember('user' + i);
  for (let i=0; i<n; i++) enter(i);
  return { game, enter, see, step(ms) { now += ms; game.advance(); } };
}

test('clock is read-only and a member only occupies one seat', () => {
  assert.deepEqual(Object.keys(raceClock), ['forMember','onStart']);
  const {game, step, enter, see} = fixture(1);
  assert.equal(see(0).state, 'queued');
  assert.equal(see(0).msToRace, COUNTDOWN_MS); // one member is enough
  assert.equal(see(3).state, 'idle');
  assert.ok(Object.isFrozen(see(0)));
  assert.ok(!game.join(null, 'bloop') && !game.join('uid','invalid'));
  enter(0); enter(1); enter(1);
  assert.equal(game.view('user1').waiting, 2);
  assert.equal(see(0).msToRace, COUNTDOWN_MS);
  step(1000);
  assert.equal(see(0).msToRace, COUNTDOWN_MS - 1000);
  game.leave('user0');
  assert.equal(see(1).msToRace, COUNTDOWN_MS - 1000); // the other one still races
  game.leave('user1');
  assert.equal(see(1).msToRace, null);
  step(HEAT_MS);
  assert.equal(game.heat, null);
});

test('100 humans, one closed field, late queue, all cuts and race-start callbacks', () => {
  const {game, step, see, enter} = fixture(101);
  const events = [];
  const off = game.clock.onStart(e => events.push(e));
  step(COUNTDOWN_MS);
  assert.equal(see(100).state, 'queued');
  enter(101); enter(0);
  assert.equal(game.view('user101').queue, 2);
  let total = 0;
  const themes = new Set();
  for (const [level, n] of [100,50,30,20].entries()) {
    total += n;
    assert.equal(events.length, total);
    assert.equal(game.heat.racers.length,n);
    assert.equal(see(0).state, 'racing');
    assert.equal(see(0).msToRace, 0);
    assert.equal(events.at(-1).raceId, game.id);
    themes.add(game.view('user0').theme);
    // Synthetic server results here exercise ranking, never sent to a socket.
    for (const p of game.heat.racers) Object.assign(p.sim,{finished:true,finishTime:100+p.seat});
    step(1);
    const results = game.drain();
    assert.equal(game.drain().length,0);
    assert.equal(results.length,n);
    assert.equal(see(n-1).state, 'idle');
    if (level < 3) {
      assert.equal(see(0).state,'racing');
      assert.equal(see(0).msToRace, LOUNGE_MS);
      step(LOUNGE_MS - 1);
      assert.equal(game.heat,null);
      step(1);
    } else {
      assert.equal(see(0).state,'idle');
      assert.deepEqual(results[0].podium,[1,2,3]);
    }
  }
  assert.equal(themes.size,4);
  assert.equal(new Set(events.map(e => e.raceId+'-'+e.uid)).size,total);
  off();
  step(COUNTDOWN_MS);
  assert.equal(see(100).state,'racing');
  assert.equal(events.length,total);
});

test('inputs cannot set tokens, places, clock or coordinates, including after timeout', () => {
  const {game, step, see} = fixture(3);
  step(COUNTDOWN_MS);
  const m = { t:'input', seq:1, raceId:game.id, z:4000, score:500, tokens:9, finished:true, x:10000 };
  assert.equal(game.control('user5', m),false);
  assert.equal(game.control('user0', {...m,raceId:'other'}),false);
  assert.equal(game.control('user0', m),true);
  assert.equal(game.control('user0', m),false);
  step(100);
  assert.equal(game.heat.tick,6);
  const p = game.heat.racers[0];
  assert.ok(p.sim.z < 10 && !p.sim.finished);
  assert.equal(game.heat.self(p).tokens,0);
  assert.equal(JSON.stringify(game.heat.frame()).includes('user'),false);
  game.leave('user1');
  step(HEAT_MS);
  assert.equal(see(0).state,'racing');
  assert.deepEqual(game.drain().map(p=>[p.place,p.time]),[[1,null],[2,null]]); // out of time: placed by distance, and a tie by seat
  assert.equal(game.control('user0', m),false);
});

test('a real track crossing awards a marker only once', () => {
  const {game,step} = fixture(2);
  step(COUNTDOWN_MS);
  const {x,z} = track.marks[0], p = game.heat.racers[0];
  for (let i=0;i<2;i++) {
    Object.assign(p.sim,{ x,z:z-.2,vz:30,grounded:true });
    step(20);
  }
  assert.equal(game.heat.self(p).tokens,1);
});
