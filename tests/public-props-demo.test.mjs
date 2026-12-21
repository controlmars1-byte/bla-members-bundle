import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../site/landing.html',import.meta.url),'utf8');
test('public Props demo identifies the historical game, source, and threshold',()=>{
  const panel=html.match(/<section[^>]+aria-labelledby="public-props-heading">([\s\S]*?)<\/section>/)[1];
  assert.match(panel,/Historical example: Dyson Daniels vs\. Orlando, Dec 19, 2026/);
  assert.match(panel,/8\+ rebounds was met: he finished with 9/);
  assert.match(panel,/completed game, not a current pick/);
  assert.match(panel,/https:\/\/www\.nba\.com\/player\/1630700/);
  assert.match(panel,/role="status" aria-atomic="true"/);
  assert.ok(html.indexOf(panel)>html.indexOf('<!-- CTAs -->'));
  assert.ok(html.indexOf(panel)<html.indexOf('<!-- Live KPI Pills -->'));
});

test('the Props filter updates and restores results with no network or account APIs',()=>{
  const code=html.match(/<script id="public-props-demo-script">([\s\S]*?)<\/script>/)[1];
  let chosen='all', change;
  const filter={
    hidden:true,
    querySelector(selector){assert.equal(selector,'input:checked');return {value:chosen};},
    addEventListener(event, callback){assert.equal(event,'change');change=callback;}
  };
  const results={};
  runInNewContext(code,{document:{getElementById(id){
    assert.ok(['public-props-filter','public-props-results'].includes(id));
    return id==='public-props-filter'?filter:results;
  }}});
  assert.equal(filter.hidden,false);
  assert.equal(results.textContent,'9 rebounds · 7 assists');
  chosen='rebounds'; change();
  assert.equal(results.textContent,'9 rebounds');
  chosen='all'; change();
  assert.equal(results.textContent,'9 rebounds · 7 assists');
});
