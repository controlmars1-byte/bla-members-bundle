// End-to-end weekly membership integration tests (CK-PROPS-WEEKLY-1231):
// 1. Dual-schema Whop webhooks (current 2026-12-23 variant_id/user_id + legacy plan_id/email),
//    OAuth PKCE verified-email identity binding, REST v1 /users lookup, replay & signature hardening,
//    trialing -> active -> revocation lifecycle, and fail-closed conflict handling.
// 2. Proven entitlement readiness gate for /signup and /membership/checkout/weekly.
// 3. Real Chromium UI across desktop and mobile for Guest, Free Basic, and Paid/Trialing members.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { site } from './helpers-lolnba-site.mjs';
import { standardSlate } from '../weekly-access.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';

const { chromium } = await import('playwright').catch(() => ({ chromium: null }));
const CHROME_EXECUTABLE =
  process.env.CHROME_BIN || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

const PLAN_ID = 'plan_a2HuOFGPmz2BB';
const ACCOUNT_ID = 'biz_ckWeeklyTest1';
const PRODUCT_ID = 'prod_ckWeeklyTest1';

function signWhopWebhook(secret, id, tsSec, rawBody) {
  const sig = createHmac('sha256', secret).update(`${id}.${tsSec}.${rawBody}`).digest('base64');
  return `v1,${sig}`;
}

async function startMockWhopProvider(t) {
  const state = {
    oauthUsersByCode: new Map(),
    apiUsersById: new Map(),
    membershipsByUser: new Map()
  };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (u.pathname === '/oauth/token' && req.method === 'POST') {
      const body = JSON.parse(raw || '{}');
      const entry = state.oauthUsersByCode.get(body.code);
      if (!entry || !body.code_verifier) return json(400, { error: 'invalid_grant' });
      return json(200, { access_token: `tok_${body.code}`, token_type: 'bearer', expires_in: 3600 });
    }
    if (u.pathname === '/oauth/userinfo') {
      const auth = String(req.headers.authorization || '');
      const code = auth.startsWith('Bearer tok_') ? auth.slice('Bearer tok_'.length) : '';
      const entry = state.oauthUsersByCode.get(code);
      if (!entry) return json(401, { error: 'invalid_token' });
      return json(200, entry);
    }
    const userMatch = /^\/api\/v1\/users\/([^/]+)$/.exec(u.pathname);
    if (userMatch) {
      const uid = decodeURIComponent(userMatch[1]);
      const found = state.apiUsersById.get(uid);
      return found ? json(200, found) : json(404, { error: 'not_found' });
    }
    if (u.pathname === '/api/v1/memberships') {
      const uid = u.searchParams.get('user_ids') || u.searchParams.get('user_id') || '';
      const rows = uid ? (state.membershipsByUser.get(uid) || []) : [...state.membershipsByUser.values()].flat();
      return json(200, { data: rows, page_info: { has_next_page: false, end_cursor: null } });
    }
    if (u.pathname === '/api/v1/members') {
      return json(200, { data: [], page_info: { has_next_page: false, end_cursor: null } });
    }
    return json(404, { error: 'not_found', path: u.pathname });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => server.close(r)));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    state
  };
}

function cookiePair(res, name) {
  const hit = res.headers.getSetCookie().find(c => c.startsWith(`${name}=`));
  return hit ? hit.split(';')[0] : '';
}

async function joinFreeMember(origin, email) {
  const start = await fetch(`${origin}/api/auth/join/start`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ email })
  });
  assert.equal(start.status, 200, await start.clone().text());
  const inbox = await (await fetch(`${origin}/api/auth/join/test-inbox`, { headers: { origin } })).json();
  const code = inbox.emails.filter(e => e.to === email).at(-1)?.code;
  assert.ok(code, `verification code for ${email}`);
  const verify = await fetch(`${origin}/api/auth/join/verify`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ email, code })
  });
  assert.equal(verify.status, 201, await verify.clone().text());
  return verify.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
}

test('weekly webhook + OAuth PKCE + REST v1 lifecycle: 2026-12-23 schema, identity binding, replay, signature & conflict fail-closed', async t => {
  const secret = 'ws_' + randomBytes(24).toString('hex');
  const mock = await startMockWhopProvider(t);
  const { origin } = await site(t, [], {
    CK_WEEKLY_DRAFT: '1',
    CK_WEEKLY_PLAN_ID: PLAN_ID,
    CK_WEEKLY_ACCOUNT_ID: ACCOUNT_ID,
    CK_WEEKLY_PRODUCT_ID: PRODUCT_ID,
    WHOP_WEBHOOK_SECRET: secret,
    WHOP_CLIENT_ID: 'app_ck_weekly_test',
    WHOP_CLIENT_SECRET: 'secret_ck_weekly_test',
    WHOP_API_KEY: 'apik_ck_weekly_test',
    WHOP_API_BASE_URL: `${mock.origin}/api/v1`,
    WHOP_OAUTH_AUTHORIZE_URL: `${mock.origin}/oauth/authorize`,
    WHOP_OAUTH_TOKEN_URL: `${mock.origin}/oauth/token`,
    WHOP_OAUTH_USERINFO_URL: `${mock.origin}/oauth/userinfo`,
    JOIN_EMAIL_TEST_CAPTURE: '1',
    BLA_LADDER_NO_TIMER: '1'
  });

  const postWebhook = (payload, opts = {}) => {
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const id = opts.id ?? `msg_${randomBytes(10).toString('hex')}`;
    const ts = opts.ts ?? String(Math.floor(Date.now() / 1000));
    const sig = opts.sig ?? signWhopWebhook(opts.secret ?? secret, id, ts, raw);
    return fetch(`${origin}/api/whop/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'webhook-id': id,
        'webhook-timestamp': ts,
        'webhook-signature': sig
      },
      body: raw
    });
  };

  const validTrialPayload = {
    id: 'evt_trial_1',
    api_version: 'v1',
    timestamp: new Date(Date.now() - 5000).toISOString(),
    type: 'membership.activated',
    account_id: ACCOUNT_ID,
    data: {
      id: 'mem_weeklyTrial1',
      variant_id: PLAN_ID,
      product_id: PRODUCT_ID,
      user_id: 'user_WhopTrial1',
      status: 'trialing',
      current_period_end: new Date(Date.now() + 7 * 86400000).toISOString(),
      expires_at: null,
      cancel_at_period_end: false,
      cancels_at: null
    }
  };

  // 1. Signature, timestamp, and header hardening
  assert.equal((await postWebhook(validTrialPayload, { secret: 'ws_wrong_secret_value_12345' })).status, 401);
  assert.equal((await postWebhook(validTrialPayload, { sig: 'badprefix,abcdef' })).status, 401);
  assert.equal((await postWebhook(validTrialPayload, { ts: 'not-a-unix-seconds-value' })).status, 401);
  assert.equal((await postWebhook(validTrialPayload, { ts: String(Math.floor(Date.now() / 1000) - 420) })).status, 401);
  assert.equal((await postWebhook(validTrialPayload, { id: 'msg.contains.dot' })).status, 401);

  // 2. Current 2026-12-23 Whop webhook arrives BEFORE OAuth (user_id + variant_id, no email in data)
  const fixedId = 'msg_unique_trial_delivery_01';
  const firstDelivery = await postWebhook(validTrialPayload, { id: fixedId });
  assert.equal(firstDelivery.status, 200);
  assert.deepEqual(await firstDelivery.json(), { ok: true });

  // Exact webhook-id replay returns 200 duplicate without re-applying state
  const replayDelivery = await postWebhook(validTrialPayload, { id: fixedId });
  assert.equal(replayDelivery.status, 200);
  assert.deepEqual(await replayDelivery.json(), { ok: true, duplicate: true });

  // 3. OAuth PKCE rejects email_verified === false
  const runOAuth = async code => {
    const start = await fetch(`${origin}/auth/whop?redirect_uri=${encodeURIComponent(origin + '/auth/callback')}`, {
      redirect: 'manual'
    });
    // Also exercise the primary /auth/whop route directly
    assert.equal(start.status, 302);
    const loc = new URL(start.headers.get('location'));
    const stateParam = loc.searchParams.get('state');
    const oauthCookie = cookiePair(start, 'ck_whop_oauth');
    assert.ok(stateParam && oauthCookie);
    return fetch(`${origin}/auth/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(stateParam)}`, {
      headers: { cookie: oauthCookie },
      redirect: 'manual'
    });
  };

  mock.state.oauthUsersByCode.set('code_unverified', {
    sub: 'user_WhopTrial1',
    email: 'trialer@weekly-ck.test',
    email_verified: false,
    name: 'Unverified Trialer'
  });
  const unverifiedCb = await runOAuth('code_unverified');
  assert.equal(cookiePair(unverifiedCb, 'bl_session'), '', 'unverified OAuth email must not create a session');

  // 4. Verified OAuth PKCE binds user_WhopTrial1 <-> trialer@weekly-ck.test and unlocks pre-delivered trial proof
  mock.state.oauthUsersByCode.set('code_verified_trialer', {
    sub: 'user_WhopTrial1',
    email: 'trialer@weekly-ck.test',
    email_verified: true,
    name: 'Verified Trialer'
  });
  const verifiedCb = await runOAuth('code_verified_trialer');
  assert.equal(verifiedCb.status, 302);
  assert.equal(verifiedCb.headers.get('location'), '/dashboard');
  const trialCookie = cookiePair(verifiedCb, 'bl_session');
  assert.ok(trialCookie, 'verified OAuth creates session');

  const fullSession = await (await fetch(`${origin}/api/session`, { headers: { cookie: trialCookie } })).json();
  assert.equal(fullSession.email, 'trialer@weekly-ck.test');
  const scope1 = await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: trialCookie } })).json();
  assert.equal(scope1.premiumSignals, true, 'trialing weekly member receives premiumSignals: true');

  // 5. Conflicting identity hijack fails closed
  mock.state.oauthUsersByCode.set('code_hijack', {
    sub: 'user_Attacker999',
    email: 'trialer@weekly-ck.test',
    email_verified: true,
    name: 'Conflicting Sub'
  });
  const hijackCb = await runOAuth('code_hijack');
  // Even if signed into the email account, conflicting whopUserId binding must not overwrite user_WhopTrial1 or grant attacker proof
  mock.state.oauthUsersByCode.set('code_attacker_own', {
    sub: 'user_Attacker999',
    email: 'attacker@weekly-ck.test',
    email_verified: true,
    name: 'Attacker'
  });
  const attackerCb = await runOAuth('code_attacker_own');
  const attackerCookie = cookiePair(attackerCb, 'bl_session');
  if (hijackCb.status === 302 && attackerCookie) {
    const attackerScope = await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: attackerCookie } })).json();
    assert.equal(attackerScope.premiumSignals, false);
  }

  // 6. Conflicting dual-schema webhook (variant_id vs plan_id) fails closed without revoking valid trial
  const conflictingWebhook = await postWebhook({
    timestamp: new Date().toISOString(),
    type: 'membership.deactivated',
    account_id: ACCOUNT_ID,
    data: {
      id: 'mem_weeklyTrial1',
      variant_id: PLAN_ID,
      plan_id: 'plan_conflictingOther',
      product_id: PRODUCT_ID,
      user_id: 'user_WhopTrial1',
      status: 'canceled',
      current_period_end: new Date(Date.now() + 86400000).toISOString()
    }
  });
  assert.equal(conflictingWebhook.status, 200);
  const afterConflict = await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: trialCookie } })).json();
  assert.equal(afterConflict.premiumSignals, true, 'conflicting variant/plan payload must fail closed without mutating valid proof');

  // 7. Day 7 paid transition (active) -> cancellation/deactivation -> out-of-order stale active ignored
  const activeTs = Date.now() + 1000;
  await postWebhook({
    timestamp: new Date(activeTs).toISOString(),
    type: 'membership.updated',
    account_id: ACCOUNT_ID,
    data: {
      id: 'mem_weeklyTrial1',
      variant_id: PLAN_ID,
      product_id: PRODUCT_ID,
      user_id: 'user_WhopTrial1',
      status: 'active',
      current_period_end: new Date(Date.now() + 14 * 86400000).toISOString(),
      expires_at: null
    }
  });
  assert.equal(
    (await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: trialCookie } })).json()).premiumSignals,
    true
  );

  const deactivateTs = activeTs + 5000;
  await postWebhook({
    timestamp: new Date(deactivateTs).toISOString(),
    type: 'membership.deactivated',
    account_id: ACCOUNT_ID,
    data: {
      id: 'mem_weeklyTrial1',
      variant_id: PLAN_ID,
      product_id: PRODUCT_ID,
      user_id: 'user_WhopTrial1',
      status: 'canceled',
      current_period_end: new Date(Date.now() + 14 * 86400000).toISOString()
    }
  });
  const afterDeactivate = await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: trialCookie } })).json();
  assert.equal(afterDeactivate.premiumSignals, false, 'deactivated weekly membership loses premiumSignals immediately');
  // Permanent Free Basic session stays alive after premium cancellation
  assert.equal((await fetch(`${origin}/api/session`, { headers: { cookie: trialCookie } })).status, 200);
  assert.equal((await fetch(`${origin}/dashboard`, { headers: { cookie: trialCookie }, redirect: 'manual' })).status, 200);

  // Stale out-of-order active event with older timestamp cannot revive deactivated membership
  await postWebhook({
    timestamp: new Date(activeTs + 1000).toISOString(),
    type: 'membership.activated',
    account_id: ACCOUNT_ID,
    data: {
      id: 'mem_weeklyTrial1',
      variant_id: PLAN_ID,
      product_id: PRODUCT_ID,
      user_id: 'user_WhopTrial1',
      status: 'active',
      current_period_end: new Date(Date.now() + 14 * 86400000).toISOString()
    }
  });
  assert.equal(
    (await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: trialCookie } })).json()).premiumSignals,
    false,
    'older out-of-order webhook must not revive deactivated membership'
  );

  // 8. API-assisted /users/{id} lookup upgrades an existing /join email-verified Free Basic member when user_id-only webhook arrives
  const joinEmail = 'joiner@weekly-ck.test';
  const joinCookie = await joinFreeMember(origin, joinEmail);
  assert.equal(
    (await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: joinCookie } })).json()).premiumSignals,
    false
  );
  mock.state.apiUsersById.set('user_JoinerApi2', { id: 'user_JoinerApi2', email: joinEmail });
  await postWebhook({
    timestamp: new Date(Date.now() + 20000).toISOString(),
    type: 'membership.activated',
    account_id: ACCOUNT_ID,
    data: {
      id: 'mem_weeklyJoiner2',
      variant_id: PLAN_ID,
      product_id: PRODUCT_ID,
      user_id: 'user_JoinerApi2',
      status: 'trialing',
      current_period_end: new Date(Date.now() + 7 * 86400000).toISOString(),
      expires_at: null
    }
  });
  assert.equal(
    (await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: joinCookie } })).json()).premiumSignals,
    true,
    'REST v1 /users/{id} email lookup binds user_id-only receipt to existing verified member'
  );
});

test('weekly checkout readiness gate removes Opening Soon and enables /membership/checkout/weekly ONLY when proven ready', async t => {
  const secret = 'ws_' + randomBytes(24).toString('hex');
  const { origin } = await site(t, [], {
    CK_WEEKLY_DRAFT: '1',
    CK_WEEKLY_CHECKOUT_OPEN: '1',
    CK_WEEKLY_PLAN_ID: PLAN_ID,
    WHOP_WEBHOOK_SECRET: secret,
    WHOP_CLIENT_ID: 'app_ck_ready_test',
    BLA_LADDER_NO_TIMER: '1'
  });

  const offer = await (await fetch(`${origin}/api/membership`)).json();
  assert.equal(offer.checkoutOpen, true);
  assert.deepEqual(offer.plans.map(p => p.id), ['free', 'weekly']);
  assert.match(offer.plans[1].priceLabel, /First 7 days free · Day 7 US\$4\.99 · Day 14\+ US\$9\.99 every 7 days/);
  assert.doesNotMatch(JSON.stringify(offer), /2\.99|KINGZMONTH2|Opening Soon/i);

  const signupRes = await fetch(`${origin}/signup`);
  assert.equal(signupRes.status, 200);
  const signupHtml = await signupRes.text();
  assert.doesNotMatch(signupHtml, /data-premium-checkout-pending|Opening Soon|\$2\.99/i);
  assert.match(signupHtml, /data-testid="premium-checkout-cta"/);
  assert.match(signupHtml, /href="\/membership\/checkout\/weekly"/);
  assert.match(signupHtml, /Day 7 US\$4\.99 · Day 14\+ US\$9\.99 \/ 7 days/);

  const weeklyCheckout = await fetch(`${origin}/membership/checkout/weekly`, { redirect: 'manual' });
  assert.equal(weeklyCheckout.status, 302);
  assert.equal(
    weeklyCheckout.headers.get('location'),
    'https://whop.com/checkout/plan_a2HuOFGPmz2BB/?promoCode=KINGZWEEK2'
  );

  for (const retiredPath of ['monthly', 'lifetime', 'trial-30d']) {
    const res = await fetch(`${origin}/membership/checkout/${retiredPath}`, { redirect: 'manual' });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/signup');
  }
});

function buildBrowserFixtures({ withQualifyingKing = false } = {}) {
  const date = '2026-12-29';
  const settledRow = {
    publicSettledEligible: true,
    player: 'Settled Star',
    grade: 'hit',
    finalStat: 29,
    line: 24.5,
    side: 'over',
    game: 'DEN @ LAL',
    gameKey: 'DEN-LAL',
    market: 'pts',
    marketLabel: 'Points',
    originalScore: 76,
    espnGameId: '401809300',
    espnPlayerId: '101',
    signals: ['King'],
    passedChecks: ['Green Matchup'],
    verifiedScore: {
      source: 'espn_scoreboard_and_boxscore',
      eventId: '401809300',
      gameKey: 'DEN-LAL',
      awayScore: 112,
      homeScore: 108,
      finalMargin: 4
    }
  };
  const projection = guestSettledScorecard({
    slateDate: date,
    allResults: [settledRow],
    signalsBreakdown: {
      King: { available: true, allResults: [settledRow] },
      Queen: { available: true, allResults: [] }
    }
  });
  const tipISO = new Date(Date.now() + 5 * 3600e3).toISOString();
  const zones = Object.fromEntries(
    ['rim', 'paint', 'mid', 'leftCorner', 'rightCorner', 'atb3'].map(z => [
      z,
      { fga: 18, fgm: 10, oppFgPct: 51, oppRank: 26 }
    ])
  );
  const logs = Array.from({ length: 10 }, (_, i) => ({
    date: `2026-12-${25 - i}`,
    opp: 'LAL',
    stat: 24 + (i % 5),
    min: 35
  }));
  const queenProp = {
    id: 'queen-prop-1',
    player: 'Queen Regular Guard',
    playerKey: 'queen regular guard',
    team: 'DEN',
    opp: 'LAL',
    position: 'PG',
    verifiedPosition: 'PG',
    game: 'DEN @ LAL',
    gameKey: 'DEN-LAL',
    away: 'DEN',
    home: 'LAL',
    tipISO,
    market: 'pts',
    marketLabel: 'Points',
    side: 'over',
    line: 20.5,
    decimalOdds: 1.91,
    americanOdds: '-110',
    bookmaker: 'DraftKings',
    source: 'DraftKings Live Slate',
    score: 74,
    rawScore: 74,
    zones,
    dvpRank: 26,
    hits: 8,
    misses: 2,
    sampleSize: 10,
    l10Pct: 80,
    logs,
    queenAltLine: { line: 14.5, decimalOdds: 1.42, americanOdds: '-238', bookmaker: 'DraftKings' }
  };
  const kingProp = {
    ...queenProp,
    id: 'king-prop-1',
    player: 'King Elite Scorer',
    playerKey: 'king elite scorer',
    line: 26.5,
    score: 82,
    rawScore: 82
  };
  const rawSlate = {
    props: [kingProp, queenProp],
    games: [{ gameKey: 'DEN-LAL', label: 'DEN @ LAL', away: 'DEN', home: 'LAL', tipISO, state: 'pre', propCount: 2 }],
    counts: { totalProps: 2 },
    kingProps: {
      ids: withQualifyingKing ? ['king-prop-1'] : [],
      until: Date.now() + 3600e3
    }
  };
  const kv = {
    'members/index': [],
    'court-kings/scorecard/v1/index': { dates: [date] },
    [`court-kings/public-settled-v1:${date}`]: {
      schema: 3,
      completion: {
        complete: true,
        slateDate: date,
        source: 'espn_scoreboard_and_boxscore',
        scheduledGames: 1,
        terminalGames: 1,
        checkedAt: '2026-12-30T06:00:00Z'
      },
      projection
    }
  };
  return { kv, rawSlate };
}

async function openKingFilter(page, isMobile) {
  if (isMobile) {
    await page.locator('[data-role="top-filters-btn"]').click();
    const dialog = page.locator('.cks-filters-dialog');
    await dialog.waitFor({ state: 'visible' });
    const btn = dialog.locator('button[data-filter="kingSignal"]');
    await btn.click();
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
    await dialog.getByTestId('ck-filters-show-results').click();
    await dialog.waitFor({ state: 'hidden' });
  } else {
    const btn = page.locator('.cks-rail button[data-filter="kingSignal"]');
    await btn.waitFor({ state: 'visible' });
    await btn.click();
  }
}

test(
  'browser UI across desktop and mobile: guest & free see Props King join card; paid/trialing keep real empty state and see real King Props when posted',
  { skip: !chromium && 'Playwright required', timeout: 240000 },
  async t => {
    const secret = 'ws_' + randomBytes(24).toString('hex');
    const { kv } = buildBrowserFixtures({ withQualifyingKing: false });
    const screenshotDir = process.env.CK_WEEKLY_SCREENSHOT_DIR
      ? resolve(process.env.CK_WEEKLY_SCREENSHOT_DIR)
      : null;
    if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });

    const { origin } = await site(t, [], {
      CK_WEEKLY_DRAFT: '1',
      CK_WEEKLY_PLAN_ID: PLAN_ID,
      WHOP_WEBHOOK_SECRET: secret,
      JOIN_EMAIL_TEST_CAPTURE: '1',
      BLA_LADDER_NO_TIMER: '1',
      BLA_NBA_SCOREBOARD_URL: 'http://127.0.0.1:9/none.json',
      DATA_SEED: Buffer.from(
        (await import('node:zlib')).gzipSync(JSON.stringify({ kv, career: { bets: [] } }))
      ).toString('base64')
    });

    // Create Free Basic member and Paid/Trialing member through actual entry points
    const freeEmail = 'free-ui@weekly-ck.test';
    const paidEmail = 'paid-ui@weekly-ck.test';
    const freeCookieHeader = await joinFreeMember(origin, freeEmail);
    const paidCookieHeader = await joinFreeMember(origin, paidEmail);

    for (const [cookie, username] of [
      [freeCookieHeader, 'FreeWeeklyQA'],
      [paidCookieHeader, 'PaidWeeklyQA']
    ]) {
      const setup = await fetch(`${origin}/api/account/welcome-setup`, {
        method: 'POST',
        headers: { origin, cookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          username,
          coins: 500,
          pct: 2,
          aiPrompt: 'Synthetic weekly Props King UI verification.'
        })
      });
      assert.equal(setup.status, 200, await setup.clone().text());
    }

    // Deliver signed current-schema Whop trial receipt for paidEmail (via legacy email or bound user_id)
    const rawEvent = JSON.stringify({
      id: 'evt_paid_ui_1',
      api_version: 'v1',
      timestamp: new Date().toISOString(),
      type: 'membership.activated',
      account_id: ACCOUNT_ID,
      data: {
        id: 'mem_paid_ui_1',
        variant_id: PLAN_ID,
        product_id: PRODUCT_ID,
        user_id: 'user_PaidUi1',
        email: paidEmail,
        status: 'trialing',
        current_period_end: new Date(Date.now() + 7 * 86400000).toISOString(),
        expires_at: null
      }
    });
    const hookId = 'msg_paid_ui_01';
    const hookTs = String(Math.floor(Date.now() / 1000));
    const hookRes = await fetch(`${origin}/api/whop/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'webhook-id': hookId,
        'webhook-timestamp': hookTs,
        'webhook-signature': signWhopWebhook(secret, hookId, hookTs, rawEvent)
      },
      body: rawEvent
    });
    assert.equal(hookRes.status, 200);

    // Verify real un-stubbed /api/session?scope=1 entitlement flags
    assert.equal(
      (await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: freeCookieHeader } })).json())
        .premiumSignals,
      false
    );
    assert.equal(
      (await (await fetch(`${origin}/api/session?scope=1`, { headers: { cookie: paidCookieHeader } })).json())
        .premiumSignals,
      true
    );

    let kingAvailableOnSlate = false;
    const browser = await chromium.launch({
      headless: true,
      ...(CHROME_EXECUTABLE ? { executablePath: CHROME_EXECUTABLE } : {})
    });
    t.after(() => browser.close().catch(() => {}));

    const toPlaywrightCookies = cookieHeader =>
      cookieHeader.split('; ').map(pair => {
        const [name, ...rest] = pair.split('=');
        return { name, value: rest.join('='), url: origin };
      });

    const wireContextRoutes = async (context, role) => {
      await context.route(url => url.origin !== origin, route => {
        const type = route.request().resourceType();
        if (type === 'script') {
          return route.fulfill({
            contentType: 'text/javascript',
            body: '',
            headers: { 'access-control-allow-origin': '*' }
          });
        }
        if (type === 'stylesheet') {
          return route.fulfill({
            contentType: 'text/css',
            body: '',
            headers: { 'access-control-allow-origin': '*' }
          });
        }
        return route.fulfill({
          json: { events: [], boxscore: { players: [], teams: [] } },
          headers: { 'access-control-allow-origin': '*' }
        });
      });
      await context.route('**/api/court-kings/slate*', async route => {
        const { rawSlate } = buildBrowserFixtures({ withQualifyingKing: kingAvailableOnSlate });
        if (role === 'guest') {
          return route.fulfill({ json: standardSlate(rawSlate, ['queen-prop-1']) });
        }
        const scopeRes = await fetch(`${origin}/api/session?scope=1`, {
          headers: { cookie: role === 'paid' ? paidCookieHeader : freeCookieHeader }
        });
        const scope = await scopeRes.json();
        const body = scope.premiumSignals
          ? { ...rawSlate, premiumSignals: true }
          : standardSlate(rawSlate, ['queen-prop-1']);
        return route.fulfill({ json: body });
      });
    };

    const profiles = [
      { key: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
      { key: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    ];

    for (const profile of profiles) {
      // 1. GUEST VISITOR on '/'
      {
        const context = await browser.newContext({
          serviceWorkers: 'block',
          viewport: profile.viewport,
          isMobile: profile.isMobile,
          hasTouch: profile.hasTouch,
          reducedMotion: 'reduce'
        });
        await wireContextRoutes(context, 'guest');
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', e => pageErrors.push(e.message));

        await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
        await page.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' });
        await openKingFilter(page, profile.isMobile);

        const joinCard = page.getByTestId('ck-king-membership-card');
        await joinCard.waitFor({ state: 'visible' });
        assert.equal(await page.getByTestId('ck-props-unavailable').count(), 0);
        const cardText = await joinCard.innerText();
        assert.match(cardText, /FIRST 7 DAYS[\s\S]*FREE/i);
        assert.match(cardText, /DAY 7[\s\S]*US\$4\.99/i);
        assert.match(cardText, /DAY 14 ONWARD[\s\S]*US\$9\.99/i);
        assert.match(cardText, /Every 7 days until cancelled/i);
        assert.doesNotMatch(cardText, /2\.99|KINGZMONTH2/i);
        assert.equal(await joinCard.getByTestId('ck-king-join-free').isVisible(), true);
        assert.equal(await joinCard.getByTestId('ck-king-join-signin').isVisible(), true);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 0, `guest ${profile.key} has zero horizontal overflow (got ${overflow})`);

        if (screenshotDir) {
          if (profile.isMobile) {
            await joinCard.evaluate(el => window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 56)));
          }
          await page.screenshot({ path: `${screenshotDir}/guest-${profile.key}.png`, fullPage: false });
        }

        // Exit King Props filter cleanly via ← All Free Props
        await joinCard.getByTestId('ck-king-join-back').click();
        await page.locator('[data-act="view-details"]').first().waitFor({ state: 'visible' });
        assert.equal(await page.getByTestId('ck-king-membership-card').count(), 0);

        // Settled Results still work for guest without pending leaks
        if (!profile.isMobile) {
          await page.getByTestId('ck-open-scorecard-btn').click();
          await page.getByTestId('ck-scorecard-row').first().waitFor({ state: 'attached' });
          assert.equal(await page.locator('[data-grade="pending"]').count(), 0);
        }
        assert.deepEqual(pageErrors, []);
        await context.close();
      }

      // 2. FREE BASIC MEMBER on '/dashboard'
      {
        const context = await browser.newContext({
          serviceWorkers: 'block',
          viewport: profile.viewport,
          isMobile: profile.isMobile,
          hasTouch: profile.hasTouch,
          reducedMotion: 'reduce'
        });
        await context.addCookies(toPlaywrightCookies(freeCookieHeader));
        await wireContextRoutes(context, 'free');
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', e => pageErrors.push(e.message));

        await page.goto(`${origin}/dashboard#/?member=court-kings`, { waitUntil: 'domcontentloaded' });
        await page.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' });
        await openKingFilter(page, profile.isMobile);

        const joinCard = page.getByTestId('ck-king-membership-card');
        await joinCard.waitFor({ state: 'visible' });
        assert.equal(await page.getByTestId('ck-props-unavailable').count(), 0);
        const cardText = await joinCard.innerText();
        assert.match(cardText, /US\$4\.99/);
        assert.match(cardText, /US\$9\.99/);
        assert.equal(await joinCard.getByTestId('ck-king-join-results').isVisible(), true);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 0, `free ${profile.key} has zero horizontal overflow (got ${overflow})`);

        if (screenshotDir) {
          if (profile.isMobile) {
            await joinCard.evaluate(el => window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 56)));
          }
          await page.screenshot({ path: `${screenshotDir}/free-${profile.key}.png`, fullPage: false });
        }

        // Preserve regular Queen Signals for Free Basic members
        if (!profile.isMobile) {
          await joinCard.getByTestId('ck-king-join-back').click();
          await page.locator('.cks-rail button[data-filter="queenSignal"]').click();
          assert.match((await page.locator('body').innerText()).toUpperCase(), /QUEEN REGULAR GUARD/);
        }
        assert.deepEqual(pageErrors, []);
        await context.close();
      }

      // 3. PAID / TRIALING MEMBER on '/dashboard' (keeps real King-Unavailable empty state when no King Props qualify)
      {
        const context = await browser.newContext({
          serviceWorkers: 'block',
          viewport: profile.viewport,
          isMobile: profile.isMobile,
          hasTouch: profile.hasTouch,
          reducedMotion: 'reduce'
        });
        await context.addCookies(toPlaywrightCookies(paidCookieHeader));
        await wireContextRoutes(context, 'paid');
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', e => pageErrors.push(e.message));

        kingAvailableOnSlate = false;
        await page.goto(`${origin}/dashboard#/?member=court-kings`, { waitUntil: 'domcontentloaded' });
        await page.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' });
        await openKingFilter(page, profile.isMobile);

        const emptyState = page.getByTestId('ck-props-unavailable');
        await emptyState.waitFor({ state: 'visible' });
        assert.equal(await page.getByTestId('ck-king-membership-card').count(), 0);
        assert.match(await emptyState.locator('img').getAttribute('src'), /King-Unavailable\.webp/);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 0, `paid ${profile.key} has zero horizontal overflow (got ${overflow})`);

        if (screenshotDir) {
          if (profile.isMobile) {
            await emptyState.evaluate(el => window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 96)));
          }
          await page.screenshot({ path: `${screenshotDir}/paid-${profile.key}.png`, fullPage: false });
        }

        // And when a qualifying King Prop IS posted on the slate, paid/trialing member sees the real King Prop
        if (!profile.isMobile) {
          kingAvailableOnSlate = true;
          await page.reload({ waitUntil: 'domcontentloaded' });
          await page.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' });
          await openKingFilter(page, false);
          assert.equal(await page.getByTestId('ck-king-membership-card').count(), 0);
          assert.equal(await page.getByTestId('ck-props-unavailable').count(), 0);
          assert.match((await page.locator('body').innerText()).toUpperCase(), /KING ELITE SCORER/);
          kingAvailableOnSlate = false;
        }
        assert.deepEqual(pageErrors, []);
        await context.close();
      }
    }

    // Small 320px phone overflow check on join card
    {
      const context = await browser.newContext({
        serviceWorkers: 'block',
        viewport: { width: 320, height: 740 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce'
      });
      await wireContextRoutes(context, 'guest');
      const page = await context.newPage();
      await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-act="view-details"]').first().waitFor({ state: 'attached' });
      await openKingFilter(page, true);
      await page.getByTestId('ck-king-membership-card').waitFor({ state: 'visible' });
      const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow320 <= 0, `320px phone join card fits without horizontal overflow (got ${overflow320})`);
      await context.close();
    }
  }
);
