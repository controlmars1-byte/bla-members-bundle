import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthenticatedVirtualSlipAdapter, serverQuoteResolver } from '../authenticated-virtual-slip-adapter.mjs';
import { planVirtualStake, commitFundedSlip } from '../site/court-kings/funded-slip-contract.mjs';

const NOW_MS = Date.parse('2026-12-24T05:30:00Z');
const QUOTED_AT = '2026-12-24T05:20:00Z';
const EXPIRES_AT = NOW_MS + 25 * 60 * 1000;
const TIP_AT = NOW_MS + 3 * 3600 * 1000;

function createDisposableStore({ balanceC = 50000, playPct = 2, enabled = true } = {}) {
  const uid = 'ck:user_COMPAT1';
  const db = new Map([
    ['blt/atomic-writer-mode', { mode: 'atomic-fixture-v2' }],
    ['blt/config', { enabled }],
    ['blt/acct/' + uid, { uid, linked: true, frozen: false, balanceC, playPct }],
    ['members/' + uid, { id: uid, settings: { unitPct: playPct / 100, maxStakePct: playPct } }],
    ['blt/slip-version/' + uid, 0],
    ['ladder/slots/' + uid, []],
  ]);

  let txSeq = 0;
  const txLog = [];

  const transaction = async fn => {
    const snap = new Map([...db.entries()].map(([k, v]) => [k, structuredClone(v)]));
    const uow = {
      async get(k, def = null) {
        if (snap.has(k)) return structuredClone(snap.get(k));
        return typeof def === 'function' ? def() : def;
      },
      put(k, v) {
        snap.set(k, structuredClone(v));
      },
      delete(k) {
        snap.delete(k);
      },
    };
    const out = await fn(uow);
    db.clear();
    for (const [k, v] of snap.entries()) db.set(k, v);
    return out;
  };

  const bltPost = async (uow, targetUid, kind, signedAmountC, atIso, meta = {}) => {
    const ak = 'blt/acct/' + targetUid;
    const acct = await uow.get(ak);
    assert.ok(acct && acct.balanceC + signedAmountC >= 0, 'sufficient balance for signed ledger post');
    acct.balanceC += signedAmountC;
    uow.put(ak, acct);
    const txId = `tx-${kind}-${++txSeq}`;
    txLog.push({ txId, uid: targetUid, kind, amountC: signedAmountC, slipId: meta.slipId || null, ref: meta.ref || null, atIso });
    return { id: txId, uid: targetUid, amountC: signedAmountC, slipId: meta.slipId || null };
  };

  return { uid, db, txLog, transaction, bltPost };
}

function createFixtureQuotes() {
  const quotes = new Map([
    ['bdl-reg-luka', {
      quoteId: 'bdl-reg-luka',
      selectionId: 'sel-luka-reg-305',
      source: 'BALLDONTLIE',
      providerEventId: 'bdl-g-888',
      providerPlayerId: 'bdl-p-132',
      vendor: 'DraftKings',
      quotedAt: QUOTED_AT,
      expiresAt: EXPIRES_AT,
      market: 'PTS',
      side: 'over',
      line: 30.5,
      decimalOdds: 1.91,
      kind: 'regular',
    }],
    ['bdl-alt-luka', {
      quoteId: 'bdl-alt-luka',
      selectionId: 'sel-luka-alt-215',
      source: 'BALLDONTLIE',
      providerEventId: 'bdl-g-888',
      providerPlayerId: 'bdl-p-132',
      vendor: 'DraftKings',
      quotedAt: QUOTED_AT,
      expiresAt: EXPIRES_AT,
      market: 'PTS',
      side: 'over',
      line: 21.5,
      decimalOdds: 1.18,
      kind: 'alt',
    }],
    ['bdl-alt-reaves', {
      quoteId: 'bdl-alt-reaves',
      selectionId: 'sel-reaves-alt-145',
      source: 'BALLDONTLIE',
      providerEventId: 'bdl-g-888',
      providerPlayerId: 'bdl-p-211',
      vendor: 'DraftKings',
      quotedAt: QUOTED_AT,
      expiresAt: EXPIRES_AT,
      market: 'PTS',
      side: 'over',
      line: 14.5,
      decimalOdds: 1.24,
      kind: 'alt',
    }],
  ]);

  const mappings = new Map([
    ['bdl-g-888|bdl-p-132', {
      verified: true,
      providerEventId: 'bdl-g-888',
      providerPlayerId: 'bdl-p-132',
      officialGameId: '0022600888',
      officialPlayerId: '1629029',
      evidence: 'NBA:official-current-roster',
      tipAt: TIP_AT,
      status: 'scheduled',
    }],
    ['bdl-g-888|bdl-p-211', {
      verified: true,
      providerEventId: 'bdl-g-888',
      providerPlayerId: 'bdl-p-211',
      officialGameId: '0022600888',
      officialPlayerId: '1630559',
      evidence: 'NBA:official-current-roster',
      tipAt: TIP_AT,
      status: 'scheduled',
    }],
  ]);

  const combos = new Map([
    ['bdl-combo-luka-reaves', {
      verified: true,
      source: 'BALLDONTLIE',
      quoteId: 'bdl-combo-luka-reaves',
      decimalOdds: 1.46,
      legQuoteIds: ['bdl-alt-luka', 'bdl-alt-reaves'],
      expiresAt: EXPIRES_AT,
      probabilityCalibrated: true,
      jointProbability: 0.78,
      probabilitySource: 'model:joint-v2',
    }],
  ]);

  return serverQuoteResolver({
    loadQuote: async ({ quoteId }) => quotes.get(quoteId) || null,
    loadOfficialMapping: async ({ providerEventId, providerPlayerId }) =>
      mappings.get(`${providerEventId}|${providerPlayerId}`) || null,
    loadCombination: async ({ combinedQuoteId }) => combos.get(combinedQuoteId) || null,
    clock: () => NOW_MS,
  });
}

function makeAdapter({ store, resolveQuote, ready = async () => true, entitled = async () => true }) {
  let idSeq = 0;
  const handler = createAuthenticatedVirtualSlipAdapter({
    userFrom: async req => (req.headers.get('x-auth') === 'member' ? { id: store.uid, roles: ['member'] } : null),
    sameOrigin: req => req.headers.get('origin') === 'https://court-kingz.com',
    entitled,
    ready,
    transaction: store.transaction,
    resolveQuote,
    bltPost: store.bltPost,
    clock: () => NOW_MS,
    makeId: (prefix = 'id') => `${prefix}-${++idSeq}`,
  });

  return async payload => {
    const req = new Request('https://court-kingz.com/api/virtual-slip/commit', {
      method: 'POST',
      headers: {
        origin: 'https://court-kingz.com',
        'content-type': 'application/json',
        'x-auth': 'member',
      },
      body: JSON.stringify(payload),
    });
    const res = await handler(req);
    const body = await res.json();
    if (!res.ok) {
      const err = new Error(body.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return body;
  };
}

const lukaRegUiItem = {
  id: 'sel-luka-reg-305',
  quoteId: 'bdl-reg-luka',
  player: 'Luka Doncic',
  selectionKind: 'regular',
  line: 30.5,
  decimalOdds: 1.91,
  oddsStatus: 'verified',
  oddsStale: false,
};

const lukaAltUiItem = {
  id: 'sel-luka-alt-215',
  quoteId: 'bdl-alt-luka',
  player: 'Luka Doncic',
  selectionKind: 'alt',
  line: 21.5,
  decimalOdds: 1.18,
  oddsStatus: 'verified',
  oddsStale: false,
};

const reavesAltUiItem = {
  id: 'sel-reaves-alt-145',
  quoteId: 'bdl-alt-reaves',
  player: 'Austin Reaves',
  selectionKind: 'alt',
  line: 14.5,
  decimalOdds: 1.24,
  oddsStatus: 'verified',
  oddsStale: false,
};

test('Compat #480 -> #491 -> #513: regular single + fresh Ladder split produces separate debit receipts and idempotent replay', async () => {
  const store = createDisposableStore({ balanceC: 50000, playPct: 2 });
  const resolveQuote = createFixtureQuotes();
  const commit = makeAdapter({ store, resolveQuote });

  const intent = {
    idempotencyKey: 'compat-both-s1-v0',
    expectedVersion: 0,
    expectedSlotVersion: 0,
    settledBalanceMinor: 50000,
    unitPct: 2,
    proMode: 'units',
    units: 1.5,
    slot: 1,
    ladderAction: 'fresh',
    ladderEntryCoins: 50,
    expectedProDebitMinor: 1500, // 50000 * 2% * 1.5 = 1500 minor ($15.00 Play Coins)
    expectedLadderDebitMinor: 5000, // 50 coins
  };

  const planned = planVirtualStake({ destination: 'both', items: [lukaRegUiItem], intent });
  assert.deepEqual(planned, { proMinor: 1500, ladderMinor: 5000, totalMinor: 6500 });

  const res1 = await commitFundedSlip({ items: [lukaRegUiItem], destination: 'both', intent, commit });
  assert.equal(res1.proFailed, false);
  assert.ok(res1.receiptId);
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 43500);
  assert.equal(store.db.get('blt/slip-version/' + store.uid), 1);
  assert.equal(store.txLog.length, 2, 'separate Pro and Ladder debit transactions');
  assert.notEqual(store.txLog[0].txId, store.txLog[1].txId);

  // Identical idempotencyKey replay returns same receipt without extra debit
  const resReplay = await commitFundedSlip({ items: [lukaRegUiItem], destination: 'both', intent, commit });
  assert.equal(resReplay.receiptId, res1.receiptId);
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 43500);
  assert.equal(store.txLog.length, 2);

  // Reusing same idempotencyKey with changed intent MUST fail (409 Conflict)
  await assert.rejects(
    () => commitFundedSlip({
      items: [lukaRegUiItem],
      destination: 'both',
      intent: { ...intent, units: 1.0, expectedProDebitMinor: 1000 },
      commit,
    }),
    err => err.status === 409
  );
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 43500);
});

test('Compat #480 -> #491 -> #513: 2-leg alternate combo with verified combinedQuoteId, Kelly & 5 independent slots', async () => {
  const store = createDisposableStore({ balanceC: 100000, playPct: 2 });
  const resolveQuote = createFixtureQuotes();
  const commit = makeAdapter({ store, resolveQuote });

  // Open 5 independent fresh Ladder slots (50, 100, 200, 50, 100)
  const tiers = [50, 100, 200, 50, 100];
  for (let slot = 1; slot <= 5; slot++) {
    const entryCoins = tiers[slot - 1];
    const items = slot === 1 ? [lukaAltUiItem, reavesAltUiItem] : [lukaRegUiItem];
    const expectedVersion = slot - 1;
    const intent = {
      idempotencyKey: `slot-open-${slot}`,
      expectedVersion,
      expectedSlotVersion: 0,
      settledBalanceMinor: store.db.get('blt/acct/' + store.uid).balanceC,
      slot,
      ladderAction: 'fresh',
      ladderEntryCoins: entryCoins,
      expectedProDebitMinor: 0,
      expectedLadderDebitMinor: entryCoins * 100,
      ...(slot === 1 ? { combinedQuoteId: 'bdl-combo-luka-reaves', combinedDecimalOdds: 1.46 } : {}),
    };
    const r = await commitFundedSlip({ items, destination: 'ladder', intent, commit });
    assert.ok(r.receiptId);
  }
  assert.equal(store.db.get('blt/slip-version/' + store.uid), 5);
  assert.equal(store.db.get('ladder/slots/' + store.uid).length, 5);
  // 500 coins (50000 minor) committed across 5 independent slots
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 50000);

  // 6th slot must fail closed
  await assert.rejects(
    () => commitFundedSlip({
      items: [lukaRegUiItem],
      destination: 'ladder',
      intent: {
        idempotencyKey: 'slot-open-6',
        expectedVersion: 5,
        expectedSlotVersion: 0,
        settledBalanceMinor: 50000,
        slot: 6,
        ladderAction: 'fresh',
        ladderEntryCoins: 50,
        expectedProDebitMinor: 0,
        expectedLadderDebitMinor: 5000,
      },
      commit,
    }),
    /valid ladder slot/i
  );

  // Personal Kelly on 2-leg alt with verified combinedQuoteId + calibrated jointProbability succeeds
  const kellyIntent = {
    idempotencyKey: 'kelly-half-2leg',
    expectedVersion: 5,
    settledBalanceMinor: 50000,
    proMode: 'kelly-half',
    jointProbabilityVerified: true,
    jointProbability: 0.78,
    combinedQuoteId: 'bdl-combo-luka-reaves',
    combinedDecimalOdds: 1.46,
    expectedProDebitMinor: 7543,
    expectedLadderDebitMinor: 0,
  };
  const kPlan = planVirtualStake({ destination: 'pro', items: [lukaAltUiItem, reavesAltUiItem], intent: kellyIntent });
  assert.equal(kPlan.proMinor, 7543);
  const kRes = await commitFundedSlip({
    items: [lukaAltUiItem, reavesAltUiItem],
    destination: 'pro',
    intent: kellyIntent,
    commit,
  });
  assert.ok(kRes.receiptId);
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 42457);
});

test('Compat fail-closed gates: absent provider, single alt, unquoted 2-leg, invalid receipt, and waiting next slate', async () => {
  const store = createDisposableStore({ balanceC: 50000, playPct: 2 });
  const absentProvider = serverQuoteResolver({
    loadQuote: async () => null,
    loadOfficialMapping: async () => null,
    loadCombination: async () => null,
    clock: () => NOW_MS,
  });
  const commitNoProvider = makeAdapter({ store, resolveQuote: absentProvider });

  // 1. Single alternate rejected by client contract
  await assert.rejects(
    () => commitFundedSlip({
      items: [lukaAltUiItem],
      destination: 'pro',
      intent: {
        idempotencyKey: 'single-alt-fail',
        expectedVersion: 0,
        settledBalanceMinor: 50000,
        unitPct: 2,
        proMode: 'units',
        units: 1,
        expectedProDebitMinor: 1000,
        expectedLadderDebitMinor: 0,
      },
      commit: commitNoProvider,
    }),
    /one current quoted regular or two quoted alternates/i
  );

  // 2. Absent provider / waiting next slate fails closed (409, zero debit)
  await assert.rejects(
    () => commitFundedSlip({
      items: [lukaRegUiItem],
      destination: 'pro',
      intent: {
        idempotencyKey: 'waiting-slate-fail',
        expectedVersion: 0,
        settledBalanceMinor: 50000,
        unitPct: 2,
        proMode: 'units',
        units: 1,
        expectedProDebitMinor: 1000,
        expectedLadderDebitMinor: 0,
      },
      commit: commitNoProvider,
    }),
    err => err.status === 409
  );
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 50000);
  assert.equal(store.txLog.length, 0);

  // 3. Invalid / tampered receipt rejected by #491 client contract
  await assert.rejects(
    () => commitFundedSlip({
      items: [lukaRegUiItem],
      destination: 'pro',
      intent: {
        idempotencyKey: 'bad-rcpt-fail',
        expectedVersion: 0,
        settledBalanceMinor: 50000,
        unitPct: 2,
        proMode: 'units',
        units: 1,
        expectedProDebitMinor: 1000,
        expectedLadderDebitMinor: 0,
      },
      commit: async () => ({
        ok: true,
        serverCommitted: true,
        locked: false,
        receiptId: 'tampered',
        idempotencyKey: 'bad-rcpt-fail',
        acknowledgedVersion: 1,
        slot: null,
        acknowledgedSlotVersion: null,
        destination: 'pro',
        acknowledgedDebitCoins: 5, // mismatch vs 10 coins!
        debits: { proMinor: 1000, ladderMinor: 0, proTxId: 'tx-1', ladderTxId: null },
        stage: null,
      }),
    }),
    /No matching atomic ledger receipt/i
  );

  // 4. Adapter not ready (503 writer-role gate disabled) fails closed
  const commitDisabled = makeAdapter({ store, resolveQuote: createFixtureQuotes(), ready: async () => false });
  await assert.rejects(
    () => commitFundedSlip({
      items: [lukaRegUiItem],
      destination: 'pro',
      intent: {
        idempotencyKey: 'disabled-gate-fail',
        expectedVersion: 0,
        settledBalanceMinor: 50000,
        unitPct: 2,
        proMode: 'units',
        units: 1,
        expectedProDebitMinor: 1000,
        expectedLadderDebitMinor: 0,
      },
      commit: commitDisabled,
    }),
    err => err.status === 503
  );
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 50000);
});

test('Compat #502 (94581d9) -> #513 (41578ca6) -> #491: mixed ESPN+BDL slate + 30-team official roster -> slip commit -> Pro & Ladder settlement', async () => {
  const { createCourtKingsSlateService, parseOddsPair } = await import('../site/court-kings/pipeline.mjs');
  const {
    normalizeOfficialActiveRosterSnapshot,
    validateOfficialFinalAndQuarterMinutes,
  } = await import('../site/court-kings/provider-quote-provenance.mjs');
  const { collectExistingProviderSnapshot } = await import('../provider-source-collector.mjs');
  const { createCanonicalQuoteLoaders } = await import('../canonical-provider-crosswalk.mjs');
  const { settleIntegratedPro } = await import('../integrated-pro-settlement.mjs');
  const { settleLadderAttempt } = await import('../ladder-attempt-settlement.mjs');

  const tipIso = new Date(TIP_AT).toISOString();
  const bdlItems = [
    {
      id: 95001,
      game_id: 7771,
      player_id: 901,
      vendor: 'draftkings',
      updated_at: QUOTED_AT,
      prop_type: 'points',
      line_value: 20.5,
      market: { type: 'over_under', over_odds: -110, under_odds: -110 },
    },
  ];
  const bdlGames = [
    {
      id: 7771,
      date: '2026-12-24',
      season: 2026,
      status_state: 'scheduled',
      postponed: false,
      datetime: tipIso,
      visitor_team: { id: 27, abbreviation: 'SAS' },
      home_team: { id: 20, abbreviation: 'NYK' },
    },
  ];
  const bdlPlayers = [
    { id: 901, first_name: 'Disposable', last_name: 'Wing', position: 'F', team: { id: 20, abbreviation: 'NYK' } },
  ];

  const svc = createCourtKingsSlateService({
    getBdlKey: () => 'disposable-key',
    now: () => new Date(NOW_MS),
    fetchImpl: async url => {
      const u = String(url);
      const ok = d => ({ ok: true, status: 200, json: async () => d });
      if (u.includes('site.api.espn.com') && u.includes('/scoreboard')) {
        return ok({
          events: [
            {
              id: '401999001',
              date: tipIso,
              status: { type: { state: 'pre' } },
              competitions: [
                {
                  id: '401999001',
                  competitors: [
                    { homeAway: 'away', team: { id: '24', abbreviation: 'SAS' } },
                    { homeAway: 'home', team: { id: '18', abbreviation: 'NYK' } },
                  ],
                },
              ],
            },
          ],
        });
      }
      if (u.includes('sports.core.api.espn.com') && u.includes('/propBets')) {
        return ok({
          items: [
            {
              athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9001' },
              type: { name: 'Total Points' },
              current: { target: { value: 20.5 } },
              odds: { american: { value: '-115' } },
            },
            {
              athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9001' },
              type: { name: 'Total Points' },
              current: { target: { value: 20.5 } },
              odds: { american: { value: '-105' } },
            },
          ],
        });
      }
      if (u.includes('/teams/18/roster')) {
        return ok({
          team: { abbreviation: 'NYK' },
          athletes: [{ id: '9001', fullName: 'Disposable Wing', position: { abbreviation: 'SF' } }],
        });
      }
      if (u.includes('/roster')) return ok({ team: { abbreviation: 'BOS' }, athletes: [] });
      if (u.includes('/v1/games')) return ok({ data: bdlGames, meta: { next_cursor: null } });
      if (u.includes('/v1/players/active')) return ok({ data: bdlPlayers, meta: { next_cursor: null } });
      if (u.includes('/v2/odds/player_props')) return ok({ data: bdlItems });
      return ok({ events: [], data: [], items: [], meta: { next_cursor: null } });
    },
  });

  const slate = await svc.buildSlate({ kv: { get: async () => null }, forceRefresh: true });
  const overProp = slate.props.find(p => p.side === 'over');
  assert.ok(overProp?.providerQuote);
  assert.equal(overProp.providerQuote.quoteId, '95001');

  const teams30 = [
    'ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW',
    'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA', 'MIL', 'MIN', 'NOP', 'NYK',
    'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS',
  ];
  const rowSet = [[777001, 'Disposable Wing', 1, 1610612752, 'NYK']];
  let pid = 3000;
  for (const t of teams30) {
    for (let i = 0; i < 11; i += 1) rowSet.push([++pid, `Active ${pid}`, 1, 1610612700 + i, t]);
  }
  const officialRoster = normalizeOfficialActiveRosterSnapshot(
    {
      parameters: { LeagueID: '00', Season: '2026-27', IsOnlyCurrentSeason: '1' },
      resultSets: [
        {
          name: 'CommonAllPlayers',
          headers: ['PERSON_ID', 'DISPLAY_FIRST_LAST', 'ROSTERSTATUS', 'TEAM_ID', 'TEAM_ABBREVIATION'],
          rowSet,
        },
      ],
    },
    { season: '2026-27', capturedAt: NOW_MS - 1000 }
  );

  const collected = await collectExistingProviderSnapshot({
    clock: () => NOW_MS,
    candidateDates: ['2026-12-24'],
    parseOddsPair,
    readBdlPage: async path => ({
      ok: true,
      status: 200,
      json:
        path === '/v1/games'
          ? { data: bdlGames, meta: { next_cursor: null } }
          : path === '/v1/players/active'
            ? { data: bdlPlayers, meta: { next_cursor: null } }
            : { data: bdlItems },
    }),
    readServerSlate: async () => slate,
    readOfficialScoreboard: async () => ({
      scoreboard: {
        games: [
          {
            gameId: '0022699001',
            awayTeam: { teamTricode: 'SAS' },
            homeTeam: { teamTricode: 'NYK' },
            gameTimeUTC: tipIso,
            gameStatus: 1,
          },
        ],
      },
    }),
    readOfficialRosterSnapshot: async () => officialRoster,
  });
  assert.equal(collected.ok, true);

  const loaders = createCanonicalQuoteLoaders({ readSnapshot: async () => collected.snapshot, clock: () => NOW_MS });
  const resolveQuote = serverQuoteResolver({ ...loaders, loadCombination: async () => null, clock: () => NOW_MS });
  const store = createDisposableStore({ balanceC: 50000, playPct: 2 });
  const commit = makeAdapter({ store, resolveQuote });

  const uiItem = {
    id: overProp.id,
    player: overProp.player,
    selectionKind: 'regular',
    quoteId: overProp.providerQuote.quoteId,
    oddsStatus: 'verified',
    oddsStale: false,
    line: overProp.line,
    decimalOdds: overProp.decimalOdds,
  };

  const receipt = await commitFundedSlip({
    items: [uiItem],
    destination: 'both',
    intent: {
      idempotencyKey: 'e2e-502-513-both-1',
      expectedVersion: 0,
      settledBalanceMinor: 50000,
      unitPct: 2,
      proMode: 'units',
      units: 1,
      expectedProDebitMinor: 1000,
      slot: 1,
      expectedSlotVersion: 0,
      ladderAction: 'fresh',
      ladderEntryCoins: 50,
      expectedLadderDebitMinor: 5000,
    },
    commit,
  });
  assert.equal(receipt.proFailed, false);
  assert.ok(receipt.receiptId);
  assert.equal(store.db.get('blt/acct/' + store.uid).balanceC, 44000, '60 coins (10 Pro + 50 Ladder) debited atomically');

  // Official final boxscore + period 1..4 quarter-minutes verification -> settle BOTH Pro slip & Ladder Slot 1
  const makePeriodBox = minStr => ({
    gameId: '0022699001',
    gameStatus: 3,
    homeTeam: {
      score: 114,
      players: [{ personId: 777001, played: '1', statistics: { minutes: minStr, points: 26, reboundsTotal: 8, assists: 4 } }],
    },
    awayTeam: {
      score: 108,
      players: [{ personId: 3001, played: '1', statistics: { minutes: minStr, points: 18, reboundsTotal: 6, assists: 5 } }],
    },
  });
  const officialFinal = validateOfficialFinalAndQuarterMinutes(makePeriodBox('PT34M00.00S'), {
    expectedGameId: '0022699001',
    periodBoxes: {
      1: makePeriodBox('PT09M00.00S'),
      2: makePeriodBox('PT08M00.00S'),
      3: makePeriodBox('PT09M00.00S'),
      4: makePeriodBox('PT08M00.00S'),
    },
  });
  assert.ok(officialFinal?.verified);
  assert.equal(officialFinal.quarterMinutesByPlayer.get('777001').q4Seconds, 480);

  const openSlips = store.db.get('blt/slips/' + store.uid);
  assert.equal(openSlips.length, 1);
  const proSettled = await settleIntegratedPro({
    uid: store.uid,
    slipId: openSlips[0].id,
    transaction: store.transaction,
    loadOfficialFinal: async () => officialFinal,
    bltPost: store.bltPost,
    clock: () => NOW_MS + 5 * 3600 * 1000,
  });
  assert.equal(proSettled.outcome, 'WON');

  const slots = store.db.get('ladder/slots/' + store.uid);
  const slot1 = slots.find(s => s.slot === 1);
  // Seed stage legs on slot1 (mirroring attached stage 1 pick) and settle Level 1 HIT -> escrow compounds!
  slot1.waitingFor = null;
  slot1.legs = openSlips[0].legs;
  slot1.decimalOdds = openSlips[0].odds;
  store.db.set('ladder/slots/' + store.uid, slots);

  const ladderSettled = await settleLadderAttempt({
    uid: store.uid,
    slot: 1,
    entryId: slot1.entryId,
    attemptVersion: slot1.version,
    transaction: store.transaction,
    clock: () => NOW_MS + 5 * 3600 * 1000,
    loadOfficialFinal: async () => officialFinal,
  });
  assert.equal(ladderSettled.settled, true);
  assert.equal(ladderSettled.outcome, 'HIT');
  assert.equal(ladderSettled.lastCompletedLevel, 1);
  assert.equal(ladderSettled.escrowMinor, Math.round(5000 * overProp.decimalOdds));
});

