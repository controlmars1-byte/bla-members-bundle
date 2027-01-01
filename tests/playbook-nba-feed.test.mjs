// Playbook Today NBA feeds: public stats, portraits and props only. No Court Kingz results.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PLAYBOOK_NBA_INDEX,
  projectPlaybookPlayers,
  projectPlaybookProps,
  projectPlaybookPlayer,
  projectPlaybookProp,
} from '../site/court-kings/playbook-nba.mjs';
import { NBA_TRADITIONAL_ENDPOINT } from '../site/court-kings/nba-stats-server.mjs';
import { regularSeason } from '../site/court-kings/player-stats.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SEASON = regularSeason();
const ALLOWED = ['https://playbook-today.webflow.io', 'https://playbooktoday.app', 'https://www.playbooktoday.app'];

test('player and prop projections keep public card fields and drop private research', () => {
  const player = projectPlaybookPlayer({
    id: 203999, name: 'Nikola Jokic', team: 'DEN', GP: 10, MIN: 340, PTS: 280, REB: 120, AST: 90,
    FG3M: 12, FG3A: 30, FG3_PCT: 0.4, STL: 14, BLK: 8, last5Mpg: 34.2, last5Games: 5, last5Complete: true,
    last10Ra: 21.4, last10Games: 10, secret: 'nope',
  });
  assert.equal(player.nbaPlayerId, '203999');
  assert.equal(player.ppg, 28);
  assert.equal(player.rpg, 12);
  assert.equal(player.apg, 9);
  assert.equal(player.portraitPath, '/court-kings/heads/203999-jokic-hoodie.bc3ab7464debaecb.webp');
  assert.equal('secret' in player, false);

  const stats = projectPlaybookPlayers({
    season: '2026-27', status: 'fresh', updated: 1, source: 'NBA.com Traditional',
    players: [{ id: 203999, name: 'Nikola Jokic', team: 'DEN', GP: 10, PTS: 280, REB: 120, AST: 90 }],
  }, { id: '203999' });
  assert.equal(stats.guest, true);
  assert.equal(stats.players.length, 1);

  const prop = projectPlaybookProp({
    id: 'p1', player: 'Nikola Jokic', team: 'DEN', opp: 'LAL', game: 'DEN @ LAL', gameKey: 'DEN-LAL',
    espnGameId: '401000001', espnPlayerId: '3112335', market: 'pts', marketLabel: 'Points', side: 'over',
    line: 26.5, decimalOdds: 1.9, americanOdds: '-110', bookmaker: 'DraftKings', tipISO: '2026-12-31T03:00:00.000Z',
    position: 'C', dvpRank: 26, dvpAllowed: 25.4, score: 91, isScoringMarket: true, zoneMode: 'all',
    breakdown: {
      hidden: true,
      defenseAvailable: true, defensePts: 4.5,
      paceAvailable: true, teamPace: 98.2, oppPace: 102.4, gamePace: 100.3, paceChange: 2.1, pacePts: 2.2, projectedStatDelta: 0.6,
      zonesAvailable: true, zonesSkipped: false, zonePts: 3.1, zoneAttempts: 42,
    },
    zones: {
      rim: { fga: 22, oppFgPct: 68.5, oppRank: 27 },
      paint: { fga: 12, oppFgPct: 45.2, oppRank: 20 },
      midRange: { fga: 8, oppFgPct: 41.0, oppRank: 15 },
    },
    nbaStats: {
      nbaPlayerId: 203999, gp: 10, seasonMarketAvg: 28.0, seasonMpg: 34.0, seasonMpgDisplay: '34.0',
      recentMpg: 36.5, deltaMpg: 2.5, isFullLast5: true, roleRising: true, roleFalling: false, smallSample: false,
    },
    coinEligible: true, source: 'AI Watching',
    logs: [
      { date: '12/29', opp: 'MEM', minutes: 34, stat: 31, secret: true },
      { date: '12/27', opp: 'PHX', minutes: 36, stat: 29 },
      { date: '12/25', opp: 'GSW', minutes: 35, stat: 24 },
    ],
    queenAltLine: { line: 18.5, side: 'over', decimalOdds: 1.4, americanOdds: '-250', bookmaker: 'Sportsbet', reductionPct: 30, source: 'BALLDONTLIE' },
    queenAltMedium: { line: 22.5, side: 'over', decimalOdds: 1.62, americanOdds: '-161', bookmaker: 'DraftKings' },
  });
  assert.equal(prop.line, 26.5);
  assert.equal(prop.headshotPath, '/api/playbook/nba/portraits?id=3112335');
  assert.equal(prop.portraitPath, '/court-kings/heads/203999-jokic-hoodie.bc3ab7464debaecb.webp');
  assert.deepEqual(prop.queenAltLine, { line: 18.5, side: 'over', decimalOdds: 1.4, americanOdds: '-250' });
  assert.equal(prop.score, 91);
  assert.deepEqual(prop.matchupGrade, { label: 'A', tone: 'open' });
  assert.equal(prop.dvpRank, 26);
  assert.equal(prop.dvpAllowed, 25.4);
  assert.equal(prop.pace?.speed, 'Faster');
  assert.equal(prop.pace?.teamPace, 98.2);
  assert.equal(prop.shotZones?.topZone?.id, 'rim');
  assert.equal(prop.shotZones?.topZone?.sharePct, 52);
  assert.equal(prop.seasonAvg, 28);
  assert.equal(prop.last7Avg, 28);
  assert.equal(prop.playingTime?.seasonMpgDisplay, '34.0');
  assert.deepEqual(prop.hitRates?.l5, { hits: 2, decisions: 3, pct: 67 });
  assert.equal(prop.thingsToKnow.length, 3);
  assert.ok(prop.understanding.length >= 2);
  assert.equal(prop.altLines?.low?.line, 18.5);
  assert.equal(prop.altLines?.low?.bookmaker, 'Sportsbet');
  assert.equal(prop.altLines?.medium?.line, 22.5);
  assert.equal('breakdown' in prop, false);
  assert.equal('source' in prop, false);
  assert.equal('coinEligible' in prop, false);
  assert.equal('secret' in (prop.logs[0] || {}), false);

  const slate = projectPlaybookProps({
    generatedAt: '2026-12-31T00:00:00.000Z',
    games: [{ gameKey: 'DEN-LAL', label: 'DEN @ LAL', away: 'DEN', home: 'LAL', espnGameId: '401000001', state: 'pre', propCount: 1, paceL10: { game: 99 } }],
    props: [{ player: 'Nikola Jokic', market: 'pts', line: 26.5, side: 'over', team: 'DEN' }],
  });
  assert.equal(slate.public, true);
  assert.equal(slate.counts.totalProps, 1);
  assert.equal('paceL10' in slate.games[0], false);
  assert.deepEqual(Object.keys(PLAYBOOK_NBA_INDEX.endpoints).sort(), ['player', 'players', 'portraits', 'props']);
  assert.equal('results' in PLAYBOOK_NBA_INDEX.endpoints, false);
  assert.equal('scorecard' in PLAYBOOK_NBA_INDEX.endpoints, false);
});

function harness(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ck-playbook-nba-'));
  const secret = randomBytes(36).toString('base64url');
  const seedKv = {
    ['court-kings/nba-traditional/v3/' + SEASON]: {
      source: NBA_TRADITIONAL_ENDPOINT,
      season: SEASON,
      seasonType: 'Regular Season',
      updated: Date.now(),
      logsSource: 'https://stats.nba.com/stats/playergamelogs',
      players: [{
        id: 203999, name: 'Nikola Jokic', team: 'DEN', traded: false, GP: 10, MIN: 340, PTS: 280, REB: 120, AST: 90,
        FG3M: 12, FG3A: 30, FG3_PCT: 0.4, STL: 14, BLK: 8, last5Mpg: 34.2, last5Games: 5, last5Complete: true, last5: 34.2,
        last10Ra: 21.4, last10Games: 10,
      }],
    },
    'research/latest': {
      props: [],
      alerts: [{ id: 'AW1', player: 'Private Watch', team: 'BOS', game: 'BOS@DET', market: 'Points', side: 'over', line: 20.5 }],
    },
  };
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
        DATA_SEED: gzipSync(Buffer.from(JSON.stringify({ career: { startDate: '2026-12-01', startBankroll: 100, bets: [] }, kv: seedKv }))).toString('base64'),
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

test('Playbook NBA routes are public, guest-safe, and CORS-limited to Playbook origins', { timeout: 90000 }, async t => {
  const origin = await harness(t).start();
  const noCors = (res, label) => {
    assert.equal(res.headers.get('access-control-allow-origin'), null, label);
    assert.equal(res.headers.get('access-control-allow-credentials'), null, label);
  };

  const index = await fetch(origin + '/api/playbook/nba');
  assert.equal(index.status, 200);
  const indexBody = await index.json();
  assert.equal(indexBody.guest, true);
  assert.equal(indexBody.endpoints.results, undefined);
  assert.equal(indexBody.endpoints.scorecard, undefined);

  const players = await (await fetch(origin + '/api/playbook/nba/players')).json();
  assert.equal(players.guest, true);
  assert.equal(players.players[0].name, 'Nikola Jokic');
  assert.equal(players.players[0].ppg, 28);
  assert.doesNotMatch(JSON.stringify(players), /Private Watch|AI Watching|Tiffany|scorecard|hitRatePct/);

  const one = await (await fetch(origin + '/api/playbook/nba/players?id=203999')).json();
  assert.equal(one.players.length, 1);
  assert.equal((await fetch(origin + '/api/playbook/nba/players?id=1')).status, 404);

  const propsRes = await fetch(origin + '/api/playbook/nba/props');
  assert.equal(propsRes.status, 200);
  const props = await propsRes.json();
  assert.equal(props.guest, true);
  assert.equal(props.public, true);
  assert.ok(Array.isArray(props.props));
  assert.doesNotMatch(JSON.stringify(props), /Private Watch|AI Watching|Tiffany|coinEligible|breakdown|hitRatePct|allResults/);

  for (const path of ['/api/playbook/nba/results', '/api/playbook/nba/scorecard', '/api/playbook/nba/queen-alt']) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
  assert.equal((await fetch(origin + '/api/playbook/nba/props', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 405);

  const embed = await fetch(origin + '/embeds/playbook-nba.js');
  assert.equal(embed.status, 200);
  assert.match(await embed.text(), /data-playbook-nba/);
  assert.equal((await fetch(origin + '/court-kings/playbook-nba.mjs')).status, 404);

  for (const site of ALLOWED) {
    for (const path of ['/api/playbook/nba', '/api/playbook/nba/players', '/api/playbook/nba/props', '/api/playbook/nba/portraits?id=203999']) {
      const res = await fetch(origin + path, { headers: { origin: site } });
      assert.ok([200, 400, 404].includes(res.status), path + ' ' + site);
      assert.equal(res.headers.get('access-control-allow-origin'), site, path + ' ' + site);
      assert.equal(res.headers.get('access-control-allow-credentials'), null, path + ' ' + site);
      assert.match(res.headers.get('vary') || '', /(?:^|,\s*)Origin(?:,|$)/i);
    }
    const pre = await fetch(origin + '/api/playbook/nba/players', { method: 'OPTIONS', headers: { origin: site, 'access-control-request-method': 'GET' } });
    assert.equal(pre.status, 204, 'OPTIONS ' + site);
    assert.equal(pre.headers.get('access-control-allow-origin'), site);
    assert.match(pre.headers.get('access-control-allow-methods') || '', /GET/);
  }

  const denied = await fetch(origin + '/api/playbook/nba/players', { headers: { origin: 'https://evil.example' } });
  assert.equal(denied.status, 200);
  noCors(denied, 'disallowed GET');
  noCors(await fetch(origin + '/api/playbook/nba/players', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' } }), 'disallowed OPTIONS');
  noCors(await fetch(origin + '/api/me', { headers: { origin: ALLOWED[0] } }), '/api/me');
  noCors(await fetch(origin + '/api/court-kings/player-stats', { headers: { origin: ALLOWED[0] } }), 'existing player-stats stays same-origin');

  const made = await fetch(origin + '/api/auth/signup', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'member@example.com', displayName: 'Member', password: 'correct-horse' }) });
  assert.equal(made.status, 201);
  const cookie = made.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const memberPlayers = await (await fetch(origin + '/api/playbook/nba/players', { headers: { origin: ALLOWED[0], cookie } })).json();
  assert.equal(memberPlayers.guest, true);
  assert.equal(memberPlayers.players[0].name, 'Nikola Jokic');
});

test('embed snippet stays dependency-free and documents the public feeds', () => {
  const embed = readFileSync(new URL('../site/embeds/playbook-nba.js', import.meta.url), 'utf8');
  const docs = readFileSync(new URL('../docs/playbook-nba.md', import.meta.url), 'utf8');
  assert.match(embed, /credentials: 'omit'/);
  assert.doesNotMatch(embed, /scorecard|queen-alt|\/results/);
  assert.match(docs, /\/api\/playbook\/nba\/players/);
  assert.match(docs, /\/api\/playbook\/nba\/props/);
  assert.match(docs, /playbook-nba\.js/);
  assert.match(docs, /single-leg/);
});
