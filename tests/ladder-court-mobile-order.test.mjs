import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../site/challenge-center.html',import.meta.url),'utf8');
test('existing 3D court precedes the join controls in DOM, while desktop puts the court left and the panels right',()=>{
  const court=html.indexOf('<canvas id="ladder-canvas">'), join=html.indexOf('data-ladder-picker>');
  const prizes=html.indexOf('id="level-cards"'), rankings=html.indexOf('Ladder Challenge Leaderboard');
  const combined=html.indexOf('data-ladder-combined'), balls=html.indexOf('id="ladder-balls"'), dock=html.indexOf('data-lobby-chat-dock');
  assert.ok(!html.includes('data-member-game'), 'green Your Ladder / Start your own ladder box is removed');
  assert.ok(court>=0 && court<join && join<prizes && prizes<combined && combined<balls && balls<dock && dock<rankings);
  assert.equal((html.match(/data-ladder-combined/g)||[]).length,1);
  assert.equal((html.match(/id="ladder-balls"/g)||[]).length,1);
  assert.doesNotMatch(html, /data-compact-leaderboard|Top 10 preview|View Full Leaderboard/);
  assert.match(html,/<section class="sa-arena [^"]*"/);
  const css=readFileSync(new URL('../site/gemini/street-arena.css',import.meta.url),'utf8');
  assert.match(css,/\.sa-main>\.sa-arena\{grid-area:2\/1\/4\/2\}/);
  assert.match(css,/\.sa-stats\{grid-area:2\/2\/3\/3\}/);
  assert.match(html,/canvas-shell w-full h-\[460px\] sm:h-\[535px\] lg:h-\[595px\]/);
  assert.equal((html.match(/id="ladder-canvas"/g)||[]).length,1);
  assert.equal((html.match(/data-ladder-start(?:\s|>)/g)||[]).length,1);
  assert.equal((html.match(/id="level-cards"/g)||[]).length,1);
});

test('Token Leaders is the first thing under the menu on the Challenge Center (owner, 29 Dec 2026)',()=>{
  const slot=html.indexOf('data-token-board'), menu=html.indexOf('</header>'), lobby=html.indexOf('data-ck-lobby-3d');
  assert.ok(menu>=0 && menu<slot && slot<lobby);
  const js=readFileSync(new URL('../site/gemini/token-board.js',import.meta.url),'utf8');
  assert.match(js,/querySelector\("\[data-token-board\]"\)/);
});
