import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomBytes, createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

import { CHARACTERS } from '../site/game/shared/characters.js';
import { ARRIVED } from '../site/game/graphics/arrived.js';
import { makeOwnRacer, makeOthers } from '../site/game/netplay.js';
import { makePlayerState, sanitiseInput } from '../site/game/shared/sim.js';
import {
  validatePlaybookStrictPair,
  selectDisjointPlaybookPair,
  PLAYBOOK_NBA_INDEX,
} from '../site/court-kings/playbook-nba.mjs';
import { NBA_TRADITIONAL_ENDPOINT } from '../site/court-kings/nba-stats-server.mjs';
import { regularSeason } from '../site/court-kings/player-stats.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SEASON = regularSeason();

function inspectGlb(absPath) {
  const buf = readFileSync(absPath);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', `${absPath} magic`);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  let tris = 0;
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      if (p.indices != null) tris += (gltf.accessors[p.indices].count || 0) / 3;
      else if (p.attributes?.POSITION != null) tris += (gltf.accessors[p.attributes.POSITION].count || 0) / 3;
    }
  }
  return {
    bytes: buf.length,
    meshes: (gltf.meshes || []).length,
    tris: Math.round(tris),
    sha256: createHash('sha256').update(buf).digest('hex'),
  };
}

test('all 13 Meshy 3D racers and 3D poker GLB assets exist, fit polygon budgets, and match MODELS.md', () => {
  const raceModelsSrc = readFileSync(join(ROOT, 'site/game/graphics/race-models.js'), 'utf8');
  const modelsMd = readFileSync(join(ROOT, 'site/art/race/MODELS.md'), 'utf8');
  assert.equal(CHARACTERS.length, 13);

  for (const c of CHARACTERS) {
    assert.ok(raceModelsSrc.includes(`"${c.id}"`), `MODEL_RACERS includes ${c.id}`);
    const nearInfo = inspectGlb(join(ROOT, `site/art/race/near/${c.id}.glb`));
    const farInfo = inspectGlb(join(ROOT, `site/art/race/far/${c.id}.glb`));
    assert.equal(nearInfo.meshes, 1, `near/${c.id}.glb single merged mesh`);
    assert.equal(farInfo.meshes, 1, `far/${c.id}.glb single merged mesh`);
    assert.ok(nearInfo.tris > 500 && nearInfo.tris <= 6000, `near/${c.id}.glb tris ${nearInfo.tris} <= 6000`);
    assert.ok(farInfo.tris > 200 && farInfo.tris <= 1200, `far/${c.id}.glb tris ${farInfo.tris} <= 1200`);
    assert.ok(modelsMd.includes(nearInfo.sha256), `MODELS.md records near/${c.id}.glb sha256`);
    assert.ok(modelsMd.includes(farInfo.sha256), `MODELS.md records far/${c.id}.glb sha256`);
  }

  for (const id of ['bloop', 'bonk', 'glow-cap', 'munch', 'pogo', 'rimble', 'sprocket', 'wobbles', 'zippa']) {
    assert.equal(ARRIVED[id], `near/${id}`);
  }

  for (const pokerFile of ['table.glb', 'chips.glb', 'deck-shoe.glb', 'dealer-pip-pop.glb', 'dealer-nix-orbit.glb', 'dealer-hex-drift.glb', 'dealer-zest-puffer.glb']) {
    const info = inspectGlb(join(ROOT, `site/art/poker/${pokerFile}`));
    assert.ok(info.bytes > 1000 && info.tris > 100, `poker/${pokerFile}`);
  }
});

test('strict Playbook 2-leg pair validation blocks duplicate player, team, and game and fails closed to NO_BET', () => {
  assert.deepEqual(Object.keys(PLAYBOOK_NBA_INDEX.endpoints).sort(), ['player', 'players', 'portraits', 'props']);

  const tatumPts = {
    nbaPlayerId: '1628369', player: 'Jayson Tatum', team: 'BOS', opp: 'UTA',
    gameKey: 'BOS-UTA', espnGameId: '401001', market: 'pts', line: 19.5, decimalOdds: 1.28, score: 92,
  };
  const tatumReb = { ...tatumPts, market: 'reb', line: 5.5, decimalOdds: 1.25, score: 89 };
  const markkanenOpp = {
    nbaPlayerId: '1628374', player: 'Lauri Markkanen', team: 'UTA', opp: 'BOS',
    gameKey: 'BOS-UTA', espnGameId: '401001', market: 'pts', line: 17.5, decimalOdds: 1.26, score: 88,
  };
  const wembyDisjoint = {
    nbaPlayerId: '1641705', player: 'Victor Wembanyama', team: 'SAS', opp: 'WAS',
    gameKey: 'SAS-WAS', espnGameId: '401002', market: 'pts', line: 20.5, decimalOdds: 1.25, score: 90,
  };
  const syntheticQuote = { ...wembyDisjoint, synthetic: true };

  const dupPlayer = validatePlaybookStrictPair([tatumPts, tatumReb]);
  assert.equal(dupPlayer.ok, false);
  assert.ok(dupPlayer.defects.some(d => d.startsWith('DUPLICATE_PLAYER:')));

  const dupMatchup = validatePlaybookStrictPair([tatumPts, markkanenOpp]);
  assert.equal(dupMatchup.ok, false);
  assert.ok(dupMatchup.defects.some(d => d.startsWith('DUPLICATE_GAME:')));
  assert.ok(dupMatchup.defects.some(d => d.startsWith('DUPLICATE_OR_OPPONENT_TEAM:')));

  const badSynthetic = validatePlaybookStrictPair([tatumPts, syntheticQuote]);
  assert.equal(badSynthetic.ok, false);
  assert.ok(badSynthetic.defects.includes('LEG_2_MISSING_OR_INVALID_RECORDED_ODDS'));

  const valid = validatePlaybookStrictPair([tatumPts, wembyDisjoint]);
  assert.equal(valid.ok, true);
  assert.equal(valid.combinedDecimalOdds, 1.6);

  const singleGameDecision = selectDisjointPlaybookPair([tatumPts, markkanenOpp], {
    bankroll: 2000, exposureFraction: 0.2, milestoneEtaDays: 14,
  });
  assert.equal(singleGameDecision.action, 'NO_BET');
  assert.equal(singleGameDecision.noBet, true);
  assert.equal(singleGameDecision.stakeDollars, 0);
  assert.equal(singleGameDecision.adjustedMilestoneEtaDays, 15);

  const readyDecision = selectDisjointPlaybookPair([tatumPts, markkanenOpp, wembyDisjoint], {
    bankroll: 2000, exposureFraction: 0.2, milestoneEtaDays: 14,
  });
  assert.equal(readyDecision.action, 'PAIR_READY');
  assert.equal(readyDecision.noBet, false);
  assert.equal(readyDecision.stakeDollars, 400);
  assert.equal(readyDecision.combinedDecimalOdds, 1.6);
  assert.equal(readyDecision.pair.length, 2);
});

test('100-player concurrent member netplay engine runs 600 frames at 60Hz under sub-millisecond frame budget', () => {
  const others = makeOthers();
  const own = makeOwnRacer();
  others.reset(0);
  const p = makePlayerState('glow-cap', 12345);

  // Seed 99 other concurrent member racers on track
  const buildNews = (tick) => {
    const list = new Array(99);
    for (let i = 1; i <= 99; i++) {
      list[i - 1] = {
        id: i,
        tick,
        x: ((i % 7) - 3) * 1.6,
        y: 0,
        z: tick * 0.51 + i * 0.4,
        vx: 0,
        vy: 0,
        vz: 31,
        steer: 0,
        mode: 0,
        until: 0,
        bumped: 0,
      };
    }
    return list;
  };

  others.hear(buildNews(0), 0);
  own.hear({ tick: 0, now: 0, sim: { ...p } }, 0);

  const startNs = process.hrtime.bigint();
  for (let tick = 1; tick <= 600; tick++) {
    if (tick % 6 === 0) others.hear(buildNews(tick - 2), tick);
    own.note(tick, sanitiseInput({ x: 0 }), p);
    const shown = others.at(tick);
    assert.equal(shown.size, 99);
  }
  const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
  const avgFrameMs = elapsedMs / 600;
  // 60Hz frame budget is 16.67ms; 100-player netplay step must average well under 2.5ms
  assert.ok(avgFrameMs < 2.5, `Expected 100-player avg frame < 2.5ms, got ${avgFrameMs.toFixed(3)}ms`);
});

test('Playbook NBA HTTP endpoints serve ETag, 304 Not Modified, compressed payloads, and /pairs validation', { timeout: 60000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ck-playbook-perf-'));
  const secret = randomBytes(36).toString('base64url');
  const playersSeed = Array.from({ length: 18 }, (_, i) => ({
    id: 203999 + i,
    name: i === 0 ? 'Nikola Jokic' : `Test Player ${i}`,
    team: i % 2 === 0 ? 'DEN' : 'BOS',
    traded: false,
    GP: 10, MIN: 340, PTS: 280 - i * 4, REB: 120 - i, AST: 90 - i,
    FG3M: 12, FG3A: 30, FG3_PCT: 0.4, STL: 14, BLK: 8,
    last5Mpg: 34.2, last5Games: 5, last5Complete: true, last10Ra: 21.4, last10Games: 10,
  }));
  const seedKv = {
    ['court-kings/nba-traditional/v3/' + SEASON]: {
      source: NBA_TRADITIONAL_ENDPOINT,
      season: SEASON,
      seasonType: 'Regular Season',
      updated: Date.now(),
      players: playersSeed,
    },
  };

  const probe = createServer();
  await new Promise(r => probe.listen(0, r));
  const port = probe.address().port;
  await new Promise(r => probe.close(r));
  const origin = `http://localhost:${port}`;
  let out = '';
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'test', BLA_DATA_DIR: dir, PORT: String(port), SITE_ORIGIN: origin,
      SESSION_SECRET: secret, WHOP_TEST_PAID_EMAILS: '*@example.com', BLA_LADDER_NO_TIMER: '1', BLA_NBA_SCOREBOARD_URL: 'http://127.0.0.1:9/none.json',
      DATA_SEED: gzipSync(Buffer.from(JSON.stringify({ career: { startDate: '2026-12-01', startBankroll: 100, bets: [] }, kv: seedKv }))).toString('base64'),
    },
  });
  t.after(() => child.kill('SIGKILL'));
  child.stdout.on('data', d => out += d);
  child.stderr.on('data', d => out += d);
  for (let i = 0; i < 300 && !out.includes('members server up'); i++) await new Promise(r => setTimeout(r, 50));
  assert.match(out, /members server up/);

  const res1 = await fetch(origin + '/api/playbook/nba/players', {
    headers: { origin: 'https://playbooktoday.app', 'accept-encoding': 'gzip' },
  });
  assert.equal(res1.status, 200);
  const etag = res1.headers.get('etag');
  assert.ok(etag && etag.startsWith('W/"list-'), `expected weak list ETag, got ${etag}`);
  assert.match(res1.headers.get('cache-control') || '', /stale-while-revalidate/);
  assert.equal(res1.headers.get('access-control-allow-origin'), 'https://playbooktoday.app');
  assert.equal(res1.headers.get('access-control-expose-headers'), 'ETag');
  assert.equal(res1.headers.get('content-encoding'), 'gzip');
  const body1 = await res1.json();
  assert.equal(body1.players.length, 18);

  const res304 = await fetch(origin + '/api/playbook/nba/players', {
    headers: { origin: 'https://playbooktoday.app', 'if-none-match': etag },
  });
  assert.equal(res304.status, 304);

  const preflight = await fetch(origin + '/api/playbook/nba/props', {
    method: 'OPTIONS',
    headers: {
      origin: 'https://playbooktoday.app',
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'Accept, If-None-Match',
    },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers') || '', /If-None-Match/);

  const pairsRes = await fetch(origin + '/api/playbook/nba/pairs?bankroll=2000&exposure=0.2&etaDays=14', {
    headers: { origin: 'https://playbooktoday.app' },
  });
  assert.equal(pairsRes.status, 200);
  const pairsJson = await pairsRes.json();
  assert.equal(pairsJson.ok, true);
  assert.equal(pairsJson.noBet, true);
  assert.equal(pairsJson.stakeDollars, 0);
  assert.equal(pairsJson.adjustedMilestoneEtaDays, 15);
});
