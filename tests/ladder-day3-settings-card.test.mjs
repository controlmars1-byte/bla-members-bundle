import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const bundle = readFileSync(new URL('../site/assets/index-e710ec1d32.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');

test('Settings Bot view no longer publishes the Day 3 Ladder Challenge Results card', () => {
  assert.doesNotMatch(bundle, /2026-12-09-tiffany-ai-ladder-day-3/);
  assert.doesNotMatch(bundle, /Victor Wembanyama \/ Stephon Castle/);
  assert.doesNotMatch(bundle, /Ladder Challenge — Day 3/);
  assert.match(bundle, /v\.length\?a\.jsxs\("div",\{"data-testid":"tiffany-ladder-results"/);
  assert.match(bundle, /children:"Ladder Challenge Results"/);
  assert.match(bundle, /:null,i\.length\?a\.jsxs\("div",\{className:"tfb-dropped"/);
  assert.match(html, /index-e710ec1d32\.js\?v=aw-green-zone-plus-6-tv-tracker-3-ladder-clean-1/);
});

test('Ladder Day 3 history, Rocket stats, and Settings Bot chrome stay in place', () => {
  assert.match(bundle, /\{"day":3,"date":"2026-12-09","legs":\["Victor Wembanyama 40\+ PRA","Stephon Castle 4\+ Assists"\]/);
  assert.match(bundle, /"day":3,"date":"2026-12-09".*"result":"WON","statResult":"HIT"/);
  assert.match(bundle, /"day":4,"date":"2026-12-11","result":"WON","statResult":"HIT"/);
  assert.match(bundle, /function blaDay3FinalStats\(\)\{return "Wembanyama 50 PRA \(40\+ target\), Castle 4 assists \(4\+ target\)\. Confirmed HIT\."\}/);
  assert.match(bundle, /children:"Back to Settings"/);
  assert.match(bundle, /title:"COURT KINGZ AI · Bot"/);
  assert.match(bundle, /data-testid":"settings-bot-ai"/);
  assert.match(bundle, /a\.jsx\(BlaOn,\{tab:"bot",children:a\.jsx\(sg,\{admin:!!k\}\)\}/);
});
