import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../site/leaderboard.html', import.meta.url), 'utf8');
test('Rocket Leaderboard scales only its existing brand logo: desktop 2.0x, mobile 1.5x', () => {
  assert.match(html, /<header id="rocket-leaderboard-header" class="ck-page-nav mb-4">/);
  assert.match(html, /<a class="ck-page-brand" href="\/"><img src="\/brand\/ck-logo.png" alt="Court Kingz"\s*\/>/);
  assert.match(html, /@media \(min-width: 901px\)\s*\{\s*html body #rocket-leaderboard-header\.ck-page-nav \.ck-page-brand img\s*\{\s*height: 94px !important;\s*max-width: 144px;/);
  assert.match(html, /@media \(min-width: 701px\) and \(max-width: 900px\)\s*\{\s*html body #rocket-leaderboard-header\.ck-page-nav \.ck-page-brand img\s*\{\s*height: 70\.5px !important;\s*max-width: 108px;/);
  assert.match(html, /@media \(max-width: 700px\)\s*\{\s*html body #rocket-leaderboard-header\.ck-page-nav \.ck-page-brand img\s*\{\s*height: clamp\(69px, 16\.8vw, 71\.25px\) !important;\s*max-width: min\(102px, 33vw\);/);
  assert.match(html, /html body header\.ck-page-nav \.ck-nav-toggle\s*\{\s*flex: 0 0 44px;/);
  assert.match(html, /<nav aria-label="Primary">/);
  assert.match(html, /href="\/sign-in" data-signed-out/);
});
