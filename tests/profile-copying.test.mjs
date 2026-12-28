// Members you copy: the box on the Profile page (owner, 28 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../site/' + p, import.meta.url), 'utf8');
test('the box sits under Bankroll % and Add Coin, with three tabs, Both in the middle, and a cancel button', () => {
  const html = read('profile.html'), js = read('gemini/profile-copying.js'), bets = read('gemini/my-bets.js');
  assert.ok(html.indexOf('id="profile-bankroll"') < html.indexOf('id="profile-topup"') && html.indexOf('id="profile-topup"') < html.indexOf('id="profile-copying"'));
  assert.match(html, /profile-copying\.js/);
  assert.match(js, /\["pro", "Pro Bettor"\], \["both", "Both"\], \["ladder", "Ladder"\]/);
  assert.match(js, /action: "copy-what"/); assert.match(js, /action: "stop-copy"/); assert.match(js, /Yes, stop copying/);
  assert.match(js, /get\("member"\)\) return/, "never on another member's card");
  assert.match(bets, /\/profile#profile-copying/, 'Bets links to it');
});
