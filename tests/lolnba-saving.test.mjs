import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { COUNTDOWN_MS, LOUNGE_MS, SAVE_TRIES, SAVE_WAIT_MS, createRace } from '../lolnba-race.mjs';
import { site } from './helpers-lolnba-site.mjs';

// The real race with a clock the test moves and a save check the test answers. `step` lets that answer arrive before the next tick.
function room(answer) {
  let at = 1e6; const race = createRace({ now: () => at }), starts = []; race.clock.onStart((e) => starts.push(e.uid)); race.startWhen(answer);
  return { race, starts, join: (...ids) => ids.forEach((id) => race.join(id, 'nix-orbit')), state: (id) => race.clock.forMember(id).state,
    async step(ms) { at += ms; race.advance(at); await wait(0); at += 20; race.advance(at); },
    async finish() { for (const r of race.heat.racers) Object.assign(r.sim, { finished: true, finishTime: 100 + r.seat }); await this.step(1); return race.drain(); } };
}

test('a race that is due starts only if saving works at that moment', async () => {
  let ok = false, asks = 0; const r = room(async () => { asks++; return ok; }); r.join('ana', 'ben'); assert.equal(asks, 0);
  await r.step(COUNTDOWN_MS); assert.deepEqual([r.state('ana'), r.state('ben'), r.starts, r.race.refused(), asks], ['idle', 'idle', [], ['ana', 'ben'], 1]);
  assert.deepEqual([r.race.refused(), r.race.view('ana').phase], [[], 'waiting']);
  ok = true; r.join('ana'); await r.step(COUNTDOWN_MS); assert.deepEqual([r.state('ana'), r.starts, asks], ['racing', ['ana'], 2]);
});

test('a broken save check, or none in time, counts as a no', async () => {
  for (const answer of [async () => { throw new Error('disk'); }, async () => undefined, () => 'yes']) { const r = room(answer); r.join('ana'); await r.step(COUNTDOWN_MS); assert.deepEqual([r.state('ana'), r.starts], ['idle', []]); }
  const slow = room(() => new Promise(() => {})); slow.join('ana'); await slow.step(COUNTDOWN_MS); assert.equal(slow.state('ana'), 'queued', 'the clock waits at zero'); assert.equal(slow.race.clock.forMember('ana').msToRace, 0);
  await slow.step(SAVE_WAIT_MS); assert.deepEqual([slow.state('ana'), slow.starts, slow.race.refused()], ['idle', [], ['ana']]);
});

test('between rounds the race waits for saving to come back, and stops if it does not', async () => {
  let ok = true; const r = room(async () => ok); r.join('ana', 'ben'); await r.step(COUNTDOWN_MS); await r.finish(); ok = false;
  await r.step(LOUNGE_MS); assert.deepEqual([r.state('ana'), r.race.heat, r.race.view('ana').held], ['racing', null, true]); assert.ok(r.race.clock.forMember('ana').msToRace > 0);
  ok = true; await r.step(COUNTDOWN_MS); assert.deepEqual([r.race.view('ana').level, r.race.view('ana').held, r.race.heat.racers.length], [2, false, 2]);
  await r.finish(); ok = false; await r.step(LOUNGE_MS); for (let i = 1; i < SAVE_TRIES; i++) await r.step(COUNTDOWN_MS);
  assert.deepEqual([r.state('ana'), r.race.refused().sort(), r.race.view('ana').phase], ['idle', ['ana', 'ben'], 'waiting']); assert.equal(r.starts.length, 4);
});

test('on the real server a failed save stops a race at the door and at the end of its countdown', { timeout: 90000 }, async (t) => {
  const s = await site(t, [], { WHOP_TEST_PAID_EMAILS: 'paid@race.example.com,second@race.example.com' });
  const member = async (email) => { const ws = await s.socket('/api/lolnba/socket', await s.account(email), true), seen = []; ws.on('message', (raw) => { const m = JSON.parse(raw); if (['lobby', 'notice', 'start'].includes(m.t)) seen.push(m); });
    return { ws, seen, ask() { seen.length = 0; ws.send(JSON.stringify({ t: 'join', avatar: 'nix-orbit' })); }, async until(what, ms = 5000) { for (let i = 0; i < ms / 25; i++) { const m = seen.find(what); if (m) return m; await wait(25); } return null; }, state: () => seen.filter((m) => m.t === 'lobby').at(-1)?.state }; };
  const one = await member('paid@race.example.com'), two = await member('second@race.example.com');
  // The server writes to this name first, so a folder in its place makes every save fail, whoever runs the test.
  const trap = join(s.dir, 'bla-members-kv.json.tmp'), queued = (m) => m.state === 'queued', paused = (m) => m.t === 'notice' && /paused while we fix saving/.test(m.error), started = (m) => m.t === 'start';
  await mkdir(trap); one.ask(); assert.ok(await one.until(paused)); assert.ok(!one.seen.some(queued), 'refused at the door');
  await rmdir(trap); one.ask(); assert.ok(await one.until(queued), 'open again as soon as a save works');
  // A good save a moment ago lets nobody else in: saving breaks right after the first member joined, and the second asks straight away.
  await mkdir(trap); two.ask(); assert.ok(await two.until(paused), 'the second member is refused'); assert.ok(!two.seen.some(queued), 'and was never queued');
  assert.ok(await one.until(paused, 20000), 'refused as the countdown ends'); await wait(300); assert.equal(one.state(), 'idle'); assert.ok(![...one.seen, ...two.seen].some(started));
  await rmdir(trap); one.ask(); two.ask(); assert.ok(await one.until(queued) && await two.until(queued), 'two at once, both backed by a save'); assert.ok(await one.until(started, 20000) && await two.until(started), 'and they race once saving is back'); one.ws.close(); two.ws.close();
});
