import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const at = (p) => new URL('../site/' + p, import.meta.url), read = (p) => readFileSync(at(p), 'utf8');

test('the signed-out header button says MEMBERS and still opens sign-in (owner, 29 Dec 2026)', () => {
  const css = read('gemini/graffiti-art.css'), js = read('gemini/graffiti-art.js');
  assert.match(css, /\[data-gfx="members"\] \{ --ga: 800\/300; --gi: url\("\/art\/graffiti\/members\.webp"\)/);
  assert.match(js, /"sign in": "members"/);
  assert.match(js, /"Members, sign in"/);
  assert.doesNotMatch(css + js, /"enter"/);
  assert.ok(existsSync(at('art/graffiti/members.webp')));
  assert.match(read('challenge-center.html'), /href="\/sign-in" data-signed-out/);
});
