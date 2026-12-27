import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Prop Breakdown heading reads Last Ten while chart data and line selectors remain',()=>{
 const source=readFileSync(new URL('../site/court-kings/board.js',import.meta.url),'utf8');
 assert.equal((source.match(/<span>Last Ten<\/span>/g)||[]).length,1);
 assert.doesNotMatch(source,/Last 10 games played' : 'Last 10 appearances/);
 assert.match(source,/data-testid="ck-chart-add-slip"/);
});
