import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const js = readFileSync(new URL('../site/assets/index-e710ec1d32.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../site/tv-pairing/pair.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');

test('View 2 Ladder Split mounts the shared TV watch box and drops the top-players fallback', () => {
  const split = js.slice(js.indexOf('function ckLadderSplit('), js.indexOf('function Km('));
  assert.match(split, /hideLower:!0/);
  assert.match(split, /blaTvBox,\{id:"ladder"/);
  assert.match(split, /ck-tv-ladder-left/);
  assert.match(split, /data-ck-ladder-panel/);
  assert.doesNotMatch(split, /blaGameTop/);
  assert.doesNotMatch(split, /TOP PLAYERS/);
  assert.match(js, /function blaTvServices\(\)\{return\[\{id:"lp",name:"NBA League Pass"/);
  assert.match(js, /\{id:"prime",name:"Prime Video"/);
  assert.match(js, /\{id:"kayo",name:"Kayo Sports"/);
  assert.match(js, /function Km\(\)\{return a\.jsxs\("div",\{className:"l5"/);
  assert.match(js, /a\.jsx\(uk,\{\}\)/);
  assert.match(css, /\.ck-tv-ladder-left>\.bla-tvb/);
  assert.match(css, /grid-template-columns:minmax\(0,1\.15fr\) minmax\(16rem,.85fr\)/);
  assert.match(html, /tv-view2-watch-1/);
});
