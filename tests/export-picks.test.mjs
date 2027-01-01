// Private unplayed-picks export: auth, field projection, and pending-only King/Queen rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectExportPicks, exportSignaturePayload, parseExportVerifyKey, verifyExportSignature } from '../site/court-kings/export-picks.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const KEY = 'export-test-key-24chars-min';
const nowMs = Date.parse('2026-12-28T21:00:00Z');

const kingRow = {
  id: 'king-1', espnGameId: '1', espnPlayerId: '2', gameKey: 'DEN-BOS', game: 'DEN @ BOS',
  player: 'Test King', team: 'DEN', opp: 'BOS', market: 'pts', side: 'over', line: 22.5,
  gameState: 'pre', tipISO: '2026-12-28T22:00:00Z', decimalOdds: 1.91, americanOdds: '-110', bookmaker: 'DraftKings',
};

test('export projection keeps unplayed King and Queen fields and drops finals', () => {
  const slate = {
    props: [kingRow],
    kingProps: { ids: ['king-1'], rules: { 'king-1': 'court-v2' }, until: nowMs + 60_000 },
  };
  const week = {
    kingHistory: [
      { id: 'saved-king', snapshotKey: 'saved-king', date: '2026-12-28', player: 'Saved King', team: 'LAL', game: 'LAL @ GSW', market: 'pts', side: 'over', line: 25.5, grade: 'pending', kingRule: 'original', tipISO: '2026-12-28T23:00:00Z' },
      { id: 'done-king', player: 'Done King', market: 'pts', side: 'over', line: 20.5, grade: 'hit', kingRule: 'original', tipISO: '2026-12-28T20:00:00Z' },
    ],
    queenHistory: [
      { id: 'saved-queen', snapshotKey: 'saved-queen', date: '2026-12-28', player: 'Saved Queen', team: 'NYK', game: 'NYK @ BKN', market: 'reb', side: 'over', line: 10.5, grade: 'pending', tipISO: '2026-12-28T23:30:00Z' },
      { id: 'done-queen', player: 'Done Queen', market: 'ast', side: 'over', line: 8.5, grade: 'miss', tipISO: '2026-12-28T20:00:00Z' },
    ],
  };
  const savedEntries = [
    { id: 'saved-queen', snapshotKey: 'saved-queen', player: 'Saved Queen', team: 'NYK', opp: 'BKN', game: 'NYK @ BKN', market: 'reb', side: 'over', line: 10.5, tipISO: '2026-12-28T23:30:00Z', queenAltLine: { line: 7.5, decimalOdds: 1.35, americanOdds: '-286', bookmaker: 'Sportsbet' }, decimalOdds: 1.87, americanOdds: '-115', bookmaker: 'DraftKings' },
  ];
  const body = collectExportPicks({ slate, statsData: { status: 'stale', players: [] }, week, savedEntries, nowMs });
  assert.equal(body.ok, true);
  const king = body.picks.find(p => p.id === 'king-1');
  assert.equal(king.section, 'king');
  assert.equal(king.signal, "King's Court v2");
  assert.equal(king.player, 'Test King');
  assert.equal(king.opponent, 'BOS');
  assert.equal(king.line, 22.5);
  assert.equal(king.decimalOdds, 1.91);
  assert.equal(king.status, 'pending');
  const savedKing = body.picks.find(p => p.id === 'saved-king');
  assert.equal(savedKing.signal, 'Original King Signal');
  const queen = body.picks.find(p => p.id === 'saved-queen');
  assert.equal(queen.section, 'queen');
  assert.equal(queen.signal, 'Queen Alt');
  assert.deepEqual(queen.queenAltLine, { line: 7.5, price: 1.35 });
  assert.equal(queen.decimalOdds, 1.35);
  assert.equal(body.picks.some(p => p.id === 'done-king' || p.id === 'done-queen'), false);
  assert.equal(body.picks.every(p => p.status === 'pending'), true);
});

test('tipped or started games stay out of the unplayed export', () => {
  const started = { ...kingRow, tipISO: '2026-12-28T20:00:00Z', gameState: 'in' };
  const slate = { props: [started], kingProps: { ids: ['king-1'], rules: { 'king-1': 'original' }, until: nowMs + 60_000 } };
  const body = collectExportPicks({ slate, week: { kingHistory: [], queenHistory: [] }, nowMs });
  assert.deepEqual(body.picks, []);
});

function harness(t, extraEnv = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ck-export-picks-'));
  const secret = randomBytes(36).toString('base64url');
  let child;
  t.after(() => child?.kill('SIGKILL'));
  const start = async () => {
    const probe = createServer();
    await new Promise(r => probe.listen(0, r));
    const port = probe.address().port;
    await new Promise(r => probe.close(r));
    const origin = `http://localhost:${port}`;
    let out = '';
    child = spawn(process.execPath, ['server.mjs'], {
      cwd: ROOT,
      env: {
        PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'test', BLA_DATA_DIR: dir, PORT: String(port), SITE_ORIGIN: origin,
        SESSION_SECRET: secret, WHOP_TEST_PAID_EMAILS: '*@example.com', BLA_LADDER_NO_TIMER: '1', BLA_NBA_SCOREBOARD_URL: 'http://127.0.0.1:9/none.json',
        DATA_SEED: gzipSync(Buffer.from(JSON.stringify({ career: { startDate: '2026-12-01', startBankroll: 100, bets: [] }, kv: {} }))).toString('base64'),
        ...extraEnv,
      },
    });
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => out += d);
    for (let i = 0; i < 300 && !out.includes('members server up'); i++) await new Promise(r => setTimeout(r, 50));
    assert.match(out, /members server up/);
    return origin;
  };
  return { start };
}

test('GET /api/export/picks requires the bearer key, returns 401 otherwise, and sends no CORS', { timeout: 90000 }, async t => {
  const origin = await harness(t, { EXPORT_API_KEY: KEY }).start();
  const noCors = res => {
    assert.equal(res.headers.get('access-control-allow-origin'), null);
    assert.equal(res.headers.get('access-control-allow-credentials'), null);
  };

  const missing = await fetch(origin + '/api/export/picks');
  assert.equal(missing.status, 401);
  noCors(missing);

  const wrong = await fetch(origin + '/api/export/picks', { headers: { authorization: 'Bearer wrong-export-key-value-xx' } });
  assert.equal(wrong.status, 401);
  noCors(wrong);

  const posted = await fetch(origin + '/api/export/picks', { method: 'POST', headers: { authorization: 'Bearer ' + KEY, origin, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(posted.status, 405);

  const ok = await fetch(origin + '/api/export/picks', { headers: { authorization: 'Bearer ' + KEY, origin: 'https://evil.example' } });
  assert.equal(ok.status, 200);
  noCors(ok);
  assert.match(ok.headers.get('cache-control') || '', /no-store/);
  const body = await ok.json();
  assert.equal(body.ok, true);
  assert.ok(Array.isArray(body.picks));
  assert.equal(JSON.stringify(body).includes(KEY), false);

  const guestSlate = await fetch(origin + '/api/court-kings/slate');
  assert.equal(guestSlate.status, 200);
});

test('GET /api/export/picks stays 401 when EXPORT_API_KEY is unset', { timeout: 90000 }, async t => {
  const origin = await harness(t).start();
  const res = await fetch(origin + '/api/export/picks', { headers: { authorization: 'Bearer ' + KEY } });
  assert.equal(res.status, 401);
});

test('Ed25519 export signatures accept a fresh stamp and reject skew or a bad key', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const spkiB64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const rawB64 = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');
  const now = Date.now();
  const stamp = String(now);
  const signature = sign(null, Buffer.from(exportSignaturePayload(stamp), 'utf8'), privateKey).toString('base64');
  assert.equal(verifyExportSignature({ timestamp: stamp, signature, verifyKey: pem, nowMs: now }), true);
  assert.equal(verifyExportSignature({ timestamp: stamp, signature, verifyKey: spkiB64, nowMs: now }), true);
  assert.equal(verifyExportSignature({ timestamp: stamp, signature, verifyKey: rawB64, nowMs: now }), true);
  assert.equal(verifyExportSignature({ timestamp: String(now - 6 * 60 * 1000), signature, verifyKey: pem, nowMs: now }), false);
  assert.equal(verifyExportSignature({ timestamp: stamp, signature: Buffer.alloc(64).toString('base64'), verifyKey: pem, nowMs: now }), false);
  assert.equal(parseExportVerifyKey('not-a-key'), null);
});

test('GET /api/export/picks accepts a valid Ed25519 signature and keeps 401/429 behaviour', { timeout: 90000 }, async t => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const origin = await harness(t, { EXPORT_VERIFY_KEY: pem }).start();
  const signed = (stamp = Date.now()) => {
    const timestamp = String(stamp);
    return {
      'x-export-timestamp': timestamp,
      'x-export-signature': sign(null, Buffer.from(exportSignaturePayload(timestamp), 'utf8'), privateKey).toString('base64'),
    };
  };

  const missing = await fetch(origin + '/api/export/picks');
  assert.equal(missing.status, 401);

  const stale = await fetch(origin + '/api/export/picks', { headers: signed(Date.now() - 6 * 60 * 1000) });
  assert.equal(stale.status, 401);

  const bad = await fetch(origin + '/api/export/picks', { headers: { 'x-export-timestamp': String(Date.now()), 'x-export-signature': Buffer.alloc(64).toString('base64') } });
  assert.equal(bad.status, 401);

  const ok = await fetch(origin + '/api/export/picks', { headers: signed() });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), null);
  const body = await ok.json();
  assert.equal(body.ok, true);
  assert.ok(Array.isArray(body.picks));

  let limited = 0;
  for (let i = 0; i < 32; i++) {
    const res = await fetch(origin + '/api/export/picks', { headers: signed() });
    if (res.status === 429) limited++;
  }
  assert.ok(limited > 0);
});
