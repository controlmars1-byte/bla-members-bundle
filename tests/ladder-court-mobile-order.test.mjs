import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../site/challenge-center.html',import.meta.url),'utf8');
test('existing 3D court precedes the join controls in DOM, while desktop keeps the sidebar left and court right',()=>{
  const court=html.indexOf('<canvas id="ladder-canvas">'), join=html.indexOf('data-ladder-picker>');
  const prizes=html.indexOf('id="level-cards"'), rankings=html.indexOf('Rocket Ladder Leaderboard');
  assert.ok(!html.includes('data-member-game'), 'green Your Ladder / Start your own ladder box is removed');
  assert.ok(court>=0 && court<join && join<prizes && prizes<rankings);
  assert.match(html,/<section class="lg:col-span-9 lg:col-start-4 lg:row-start-1[^"]*"/);
  assert.match(html,/<aside class="lg:col-span-3 lg:col-start-1 lg:row-start-1[^"]*"/);
  assert.match(html,/canvas-shell w-full h-\[460px\] sm:h-\[535px\] lg:h-\[595px\]/);
  assert.equal((html.match(/id="ladder-canvas"/g)||[]).length,1);
  assert.equal((html.match(/data-ladder-start(?:\s|>)/g)||[]).length,1);
  assert.equal((html.match(/id="level-cards"/g)||[]).length,1);
});
