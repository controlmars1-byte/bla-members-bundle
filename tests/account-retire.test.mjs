// Removing a named account: only that account goes, admins and other people's ladders are protected, and it stays gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { parseRetired, isRetired, planRemoval, scrub } from '../account-retire.mjs';

const R = { id: 'user_EXAMPLE1', name: 'sample' }, other = 'ck:user_EXAMPLE2';
test('the list needs an id and a matching name', () => {
  assert.deepEqual(parseRetired('user_EXAMPLE1=Sample; bad ;user_EXAMPLE2=;=x'), [R]);
  assert.equal(isRetired([R], R.id, { email: 'sample@example.com' }), true);
  assert.equal(isRetired([R], R.id, { email: 'someone@example.com' }), false);
});
test('the plan covers its own records, edits shared lists and leaves everyone else alone', () => {
  const entries = [['profile/ck:user_EXAMPLE1', {}], ['blt/tx/ck:user_EXAMPLE1/2026-12', []], ['profile/' + other, {}], ['members/index', ['ck:user_EXAMPLE1', other]], ['admin/audit', [{ by: 'user_EXAMPLE1' }]]];
  const p = planRemoval(R, { username: 'sample' }, entries, false);
  assert.deepEqual([p.ok, p.drop, p.edit, p.kept], [true, ['profile/ck:user_EXAMPLE1', 'blt/tx/ck:user_EXAMPLE1/2026-12'], ['members/index'], ['admin/audit']]);
  assert.equal(planRemoval(R, { username: 'sample' }, entries, true).ok, false);
  assert.equal(planRemoval(R, { username: 'nope' }, entries, false).ok, false);
  assert.equal(planRemoval(R, null, [['ladder/follow/' + other, { following: true, target: 'ck:user_EXAMPLE1' }]], false).ok, false, 'another member\'s Coins come first');
});
test('scrub drops only that account from lists, rows and slots', () => {
  assert.deepEqual(scrub({ a: ['ck:user_EXAMPLE1', other], b: [{ uid: 'ck:user_EXAMPLE1' }, { uid: other, n: 1 }], 'ck:user_EXAMPLE1': 1, target: 'ck:user_EXAMPLE1', user_EXAMPLE10: 2 }, R.id), { a: [other], b: [{ uid: other, n: 1 }], target: null, user_EXAMPLE10: 2 });
});
test('through the server: a dry run changes nothing, delete removes one account for good', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ck-retire-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const port = await new Promise(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); }), origin = 'http://localhost:' + port;
  const salt = randomBytes(16), hash = 'pbkdf2-sha256$100000$' + salt.toString('base64url') + '$' + pbkdf2Sync('synthetic-test-only', salt, 100000, 32, 'sha256').toString('base64url');
  const env = { PATH: process.env.PATH, HOME: dir, NODE_ENV: 'test', BLA_DATA_DIR: dir, PORT: String(port), SITE_ORIGIN: origin, SESSION_SECRET: randomBytes(40).toString('hex'), WHOP_TEST_PAID_EMAILS: '*@example.com', BLA_NBA_SCOREBOARD_URL: 'http://127.0.0.1:9/x', DATA_SEED: gzipSync(JSON.stringify({ career: { startDate: '2026-01-01', startBankroll: 100, bets: [] }, kv: {} })).toString('base64'), TEST_MEMBER_USER: 'keeper@example.com', TEST_MEMBER_PASSWORD_HASH: hash, TEST_MEMBER_USER_2: 'sample@example.com', TEST_MEMBER_PASSWORD_HASH_2: hash, CK_RETIRED_ACCOUNTS: 'user_BLAMEMBER2=sample' };
  let child; t.after(() => child?.kill('SIGKILL'));
  const start = async (extra = {}) => { if (child) { const gone = once(child, 'exit'); child.kill('SIGTERM'); await gone; } let log = ''; child = spawn(process.execPath, ['server.mjs'], { cwd: fileURLToPath(new URL('../', import.meta.url)), env: { ...env, ...extra } }); child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d); for (let i = 0; i < 200 && !log.includes('members server up'); i++) await new Promise(r => setTimeout(r, 50)); assert.match(log, /members server up/); return log; };
  const login = async name => { const r = await fetch(origin + '/api/auth/test-login', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ username: name + '@example.com', password: 'synthetic-test-only' }) }); return [r.status, r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')]; };
  // The guest projection intentionally omits account IDs; check the same
  // authenticated leaderboard that retains member identifiers for this audit.
  const names = async () => {
    const [status,cookie] = await login('keeper');
    assert.equal(status,200);
    return (await (await fetch(origin + '/api/public/leaderboards',{headers:{cookie}})).json()).progress.map(r => r.id);
  };
  await start();
  const [s1, c1] = await login('sample'); assert.equal(s1, 200);
  await fetch(origin + '/api/settings', { method: 'PUT', headers: { origin, cookie: c1, 'content-type': 'application/json' }, body: JSON.stringify({ startBankroll: 500 }) });
  assert.match(await start(), /plan only user_BLAMEMBER2/); assert.equal((await login('sample'))[0], 200);
  for (let i = 0; i < 2; i++) {
    assert.match(await start({ CK_RETIRE_MODE: 'delete' }), /removing user_BLAMEMBER2/);
    assert.notEqual((await login('sample'))[0], 200); assert.equal((await login('keeper'))[0], 200);
    assert.ok(!(await names()).some(id => id.includes('BLAMEMBER2'))); assert.ok((await names()).some(id => id.includes('BLATESTER1')));
    assert.equal((await fetch(origin + '/api/me', { headers: { cookie: c1 } })).status, 401, 'an old sign-in stops working');
  }
  await new Promise(r => setTimeout(r, 1500));
  assert.doesNotMatch(await readFile(join(dir, 'bla-members-kv.json'), 'utf8'), /BLAMEMBER2/);
});
