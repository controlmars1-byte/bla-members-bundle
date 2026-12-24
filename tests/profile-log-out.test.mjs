import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const hub = read('site/gemini/profile-hub.js');

// Runs the real page script with a stand-in page. The server side of sign-out, including that the old
// session stops working, is covered by persistent-session and user-accounts tests.
async function click(reply) {
  let press; const calls = [], went = [];
  const button = { disabled: false, addEventListener: (_, f) => { press = f; } }, failed = { hidden: true };
  const document = { addEventListener() {}, querySelector: s => ({ '[data-log-out]': button, '[data-log-out-status]': failed })[s] || null };
  const window = { CKProfile: { loadSession: async () => ({ name: 'T' }), applyChip() {} } };
  const fetch = async (url, o) => { calls.push([url, o.method, o.credentials]); return reply(); };
  new Function('document', 'window', 'fetch', 'location', hub)(document, window, fetch, { assign: u => went.push(u), replace() {} });
  await press();
  return { calls, went, button, failed };
}

test('Log Out ends the server session, then goes home', async () => {
  const r = await click(() => ({ ok: true }));
  assert.deepEqual(r.calls, [['/api/auth/logout', 'POST', 'same-origin']]);
  assert.deepEqual(r.went, ['/']);
});

test('if sign-out fails the member is told and stays put', async () => {
  for (const reply of [() => ({ ok: false }), () => { throw new Error('offline'); }]) {
    const r = await click(reply);
    assert.deepEqual([r.went, r.failed.hidden, r.button.disabled], [[], false, false]);
  }
});

test('the button is on the profile page only, not in any header', () => {
  const page = read('site/profile.html');
  assert.match(page, /<button type="button" data-log-out data-testid="profile-log-out">Log Out<\/button>/);
  assert.ok(page.indexOf('data-log-out') > page.indexOf('</header>'));
  for (const f of ['settings', 'bot', 'leaderboard', 'challenge-center', 'index']) assert.doesNotMatch(read(`site/${f}.html`), /data-log-out/, f);
});
