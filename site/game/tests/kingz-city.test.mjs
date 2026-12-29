import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {qualityMeter} from '../quality.js';
import {blockLolnbaInternals} from '../../../lolnba-route.mjs';

test('one lobby retains steering, ghost practice, fullscreen and hides the retired menus', async()=>{
  const read = path=>readFile(new URL('../'+path,import.meta.url),'utf8');
  const [page, main, training, ghost]=await Promise.all(
    ['index.html','main.js','starter-training/index.html','ghost-practice.js'].map(read));
  assert.doesNotMatch(page,/kingz-city|btn-perf|\.\/online|\.\/guest|PLAY SOLO|coming soon/i);
  for (const id of ['btn-race','btn-start','btn-full','lobby-poker','btn-hoops','steering-mode','quality'])
    assert.ok(page.includes('id="'+id+'"'));
  assert.match(main,/makeGhostPractice\(\{[^}]+settings: steeringControl\.closest/);
  assert.match(ghost,/enabled\.id = "ghost-practice"/);
  assert.match(training,/\.\.\/index\.html/);
  for (const path of ['guest','online','kingz-city/index.html','tests/retired-http.mjs','tournament/pilot.js','perf.js'])
    assert.equal(blockLolnbaInternals('/game/'+path),true);
});
test('Light Mode waits for sustained frame loss and ignores hidden tabs and manual overrides',()=>{
  const transitions=[];
  const meter=qualityMeter(light=>transitions.push(light));
  const run=(frames,ms,visible=true)=>{ for(let i=0;i<frames;i++) meter.sample(ms,visible); };
  meter.select('auto');
  run(59,50); run(60,50,false);
  assert.deepEqual(transitions,[false]);
  run(60,50);
  assert.deepEqual(transitions,[false,true]);
  run(1000,16);
  assert.deepEqual(transitions,[false,true,false]);
  run(3,1200);
  assert.equal(transitions.at(-1),true);
  meter.select('full'); run(100,50);
  assert.equal(transitions.at(-1),false);
  meter.select('light'); run(1200,16);
  assert.equal(transitions.at(-1),true);
});
