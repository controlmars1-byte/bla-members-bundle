import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import {
  updateSubscription,
  updatePushDevice,
  requestEmailVerification,
  verifyEmailOwnership,
  setEmailChannelEnabled,
  unsubscribeEmailChannel,
  resolveDeliveryMode,
  sanitizeNotificationPayloads,
  publishPickNotificationEvent,
  evaluateLeaderboardRowActions,
  executeLeaderboardRowAction,
  handlePickNotificationsApi,
} from '../site/court-kings/member-notifications.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { chromium } = await import('playwright').catch(() => ({}));

function createMockKv() {
  const store = new Map();
  return {
    store,
    async get(k) {
      const v = store.get(k);
      return v === undefined ? undefined : structuredClone(v);
    },
    async set(k, v) {
      store.set(k, structuredClone(v));
    },
  };
}

test('Q-NOTIFICATIONS: publish once, duplicate idempotency, rate limit, expiry, and test isolation', async () => {
  const kv = createMockKv();
  const allowed = new Set(['ck:author', 'ck:sub1']);
  const subTime = '2026-12-24T10:00:00.000Z';
  const pubTime = '2026-12-24T10:05:00.000Z';
  const tipTime = '2026-12-24T12:00:00.000Z';

  await updateSubscription(kv, 'ck:sub1', { targetId: 'tiffany_ai', on: true }, subTime, allowed);
  await updatePushDevice(kv, 'ck:sub1', { enabled: true, permission: 'granted', explicitGesture: true }, subTime);

  let transportCalls = 0;
  const pick = {
    id: 'tif-lvl-7',
    kind: 'ladder',
    level: 7,
    publishToMembers: true,
    status: 'PENDING',
    postedAt: pubTime,
    odds: 1.65,
    legs: [{ gameId: '0022600010', player: 'Luka Doncic', market: 'PTS', side: 'over', lineNum: 23.5, tipUTC: tipTime }],
  };

  // First publish: delivers once to in-app inbox, blocks real push under testMode
  const first = await publishPickNotificationEvent({
    publisherId: 'tiffany_ai',
    pick,
    kv,
    now: pubTime,
    env: { NODE_ENV: 'test' },
    options: {
      testMode: true,
      pushTransport: async () => {
        transportCalls += 1;
      },
    },
    allowedMembers: allowed,
  });

  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.deliveredCount, 1);
  assert.equal(transportCalls, 0, 'never sends real notifications during tests');
  assert.equal(first.receipts[0].inAppStatus, 'delivered');
  assert.equal(first.receipts[0].pushStatus, 'test_isolated_dry_run');
  assert.equal(first.receipts[0].realPushSent, false);

  // Duplicate publish of identical pick: idempotent, 0 new deliveries
  const second = await publishPickNotificationEvent({
    publisherId: 'tiffany_ai',
    pick,
    kv,
    now: '2026-12-24T10:06:00.000Z',
    env: { NODE_ENV: 'test' },
    allowedMembers: allowed,
  });
  assert.equal(second.ok, true);
  assert.equal(second.duplicate, true);
  assert.equal(second.deliveredCount, 0);
  assert.equal(second.eventId, first.eventId);

  const inbox = await kv.get('pick-notify/inbox/ck:sub1');
  assert.equal(inbox.length, 1, 'inbox holds exact single deduplicated item');

  // Expiry check: after game tip-off, state endpoint prunes expired notifications
  const postTipRes = await handlePickNotificationsApi(
    new Request('http://localhost/api/pick-notifications/state'),
    'pick-notifications/state',
    'GET',
    { id: 'ck:sub1', roles: ['member'] },
    kv,
    new Date('2026-12-24T12:05:00.000Z'),
    { NODE_ENV: 'test' },
    { getAllowedMembers: () => allowed }
  );
  const postTipState = await postTipRes.json();
  assert.equal(postTipState.unreadCount, 0, 'expired post-tip notification pruned from unread bell');
  assert.equal(postTipState.inbox.length, 0);

  // Rate limit check (maxEventsPerHour: 2)
  for (let i = 1; i <= 2; i++) {
    const okRes = await publishPickNotificationEvent({
      publisherId: 'ck:author',
      pick: {
        id: `m-${i}`,
        shared: true,
        status: 'PENDING',
        postedAt: pubTime,
        odds: 1.72,
        legs: [{ gameId: '0022600010', player: `P${i}`, market: 'PTS', side: 'over', lineNum: 18.5, tipUTC: tipTime }],
      },
      kv,
      now: pubTime,
      options: { maxEventsPerHour: 2, testMode: true },
      allowedMembers: allowed,
    });
    assert.equal(okRes.ok, true);
  }
  const limited = await publishPickNotificationEvent({
    publisherId: 'ck:author',
    pick: {
      id: 'm-3',
      shared: true,
      status: 'PENDING',
      postedAt: pubTime,
      odds: 1.72,
      legs: [{ gameId: '0022600010', player: 'P3', market: 'PTS', side: 'over', lineNum: 18.5, tipUTC: tipTime }],
    },
    kv,
    now: pubTime,
    options: { maxEventsPerHour: 2, testMode: true },
    allowedMembers: allowed,
  });
  assert.equal(limited.ok, false);
  assert.equal(limited.status, 429);
  assert.equal(limited.code, 'RATE_LIMITED');
});

test('Q-NOTIFICATIONS: revocation, per-member on/off independence, denied/unsupported push fallback, and entitlement drop', async () => {
  const kv = createMockKv();
  const allowed = new Set(['ck:m1', 'ck:m2', 'ck:reader']);

  // Denied and unsupported browser push never enable pushDevice, falling back cleanly to in_app_only
  const deniedOut = await updatePushDevice(
    kv,
    'ck:reader',
    { enabled: true, permission: 'denied', explicitGesture: true },
    '2026-12-24T09:00:00.000Z'
  );
  assert.equal(deniedOut.prefs.pushDevice.enabled, false);
  assert.equal(deniedOut.deliveryMode, 'in_app_only');
  assert.equal(deniedOut.fallbackToInApp, true);

  // Without explicitGesture, even granted permission cannot auto-enable pushDevice
  const noGesture = await updatePushDevice(
    kv,
    'ck:reader',
    { enabled: true, permission: 'granted', explicitGesture: false },
    '2026-12-24T09:01:00.000Z'
  );
  assert.equal(noGesture.prefs.pushDevice.enabled, false);

  // Subscribe individually to Member 1 and Tiffany AI, NOT Member 2
  await updateSubscription(kv, 'ck:reader', { targetId: 'ck:m1', on: true }, '2026-12-24T09:05:00.000Z', allowed);
  await updateSubscription(kv, 'ck:reader', { targetId: 'tiffany_ai', on: true }, '2026-12-24T09:05:00.000Z', allowed);

  const mkPick = (id, postedAt) => ({
    id,
    shared: true,
    publishToMembers: true,
    status: 'PENDING',
    postedAt,
    odds: 1.8,
    legs: [{ gameId: '0022600010', player: 'Star', market: 'REB', side: 'over', lineNum: 8.5, tipUTC: '2026-12-24T15:00:00.000Z' }],
  });

  // Member 2 publishes -> reader is NOT subscribed to Member 2 -> 0 deliveries
  const m2Pub = await publishPickNotificationEvent({
    publisherId: 'ck:m2',
    pick: mkPick('m2-p1', '2026-12-24T09:10:00.000Z'),
    kv,
    now: '2026-12-24T09:10:00.000Z',
    allowedMembers: allowed,
    getDisplayName: () => 'SharpTwo',
  });
  assert.equal(m2Pub.deliveredCount, 0);

  // Member 1 publishes -> delivered to reader in-app with denied-push fallback status
  await updatePushDevice(kv, 'ck:reader', { enabled: false, permission: 'denied', explicitGesture: true }, '2026-12-24T09:06:00.000Z');
  const m1Pub = await publishPickNotificationEvent({
    publisherId: 'ck:m1',
    pick: mkPick('m1-p1', '2026-12-24T09:12:00.000Z'),
    kv,
    now: '2026-12-24T09:12:00.000Z',
    allowedMembers: allowed,
    getDisplayName: () => 'AlphaClimber',
  });
  assert.equal(m1Pub.deliveredCount, 1);
  assert.equal(m1Pub.receipts[0].inAppStatus, 'delivered');
  assert.equal(m1Pub.receipts[0].pushStatus, 'fallback_denied_in_app_only');

  // Revoke Member 1 subscription -> future Member 1 pick is NOT delivered, while Tiffany AI stays active
  await updateSubscription(kv, 'ck:reader', { targetId: 'ck:m1', on: false }, '2026-12-24T09:15:00.000Z', allowed);
  const m1AfterRevoke = await publishPickNotificationEvent({
    publisherId: 'ck:m1',
    pick: mkPick('m1-p2', '2026-12-24T09:20:00.000Z'),
    kv,
    now: '2026-12-24T09:20:00.000Z',
    allowedMembers: allowed,
  });
  assert.equal(m1AfterRevoke.deliveredCount, 0, 'revoked member subscription stops immediately');

  // Re-subscribing at 09:30 does NOT replay the 09:20 pick posted prior to new `since`
  await updateSubscription(kv, 'ck:reader', { targetId: 'ck:m1', on: true }, '2026-12-24T09:30:00.000Z', allowed);
  const staleReplay = await publishPickNotificationEvent({
    publisherId: 'ck:m1',
    pick: mkPick('m1-old-0925', '2026-12-24T09:25:00.000Z'),
    kv,
    now: '2026-12-24T09:31:00.000Z',
    allowedMembers: allowed,
  });
  assert.equal(staleReplay.deliveredCount, 0, 'stale pick older than opt-in timestamp is never delivered');

  // Entitlement loss (free/community role): recipient is skipped even if previously subscribed
  const unentitledPub = await publishPickNotificationEvent({
    publisherId: 'tiffany_ai',
    pick: mkPick('tif-after-downgrade', '2026-12-24T09:35:00.000Z'),
    kv,
    now: '2026-12-24T09:35:00.000Z',
    allowedMembers: allowed,
    getRecipientUser: async () => ({ id: 'ck:reader', roles: ['community'] }),
  });
  assert.equal(unentitledPub.deliveredCount, 0);
  assert.equal(unentitledPub.receipts[0].inAppStatus, 'skipped_unentitled');
});

test('Q-NOTIFICATIONS: lock-screen privacy, email/credential scrubbing, and rejection of drafts/hidden/unshared slips', async () => {
  const kv = createMockKv();
  const allowed = new Set(['ck:author', 'ck:reader']);
  await updateSubscription(kv, 'ck:reader', { targetId: 'ck:author', on: true }, '2026-12-24T08:00:00.000Z', allowed);
  await updateSubscription(kv, 'ck:reader', { targetId: 'tiffany_ai', on: true }, '2026-12-24T08:00:00.000Z', allowed);

  // Drafts, hidden slips, unshared member picks, unpublished Tiffany picks, withdrawn picks, and settled picks MUST ALL fail closed
  const basePick = {
    postedAt: '2026-12-24T09:00:00.000Z',
    odds: 1.91,
    status: 'PENDING',
    legs: [{ gameId: '0022600010', player: 'Secret Draft Star', market: 'PTS', side: 'over', lineNum: 29.5, tipUTC: '2026-12-24T14:00:00.000Z' }],
  };

  for (const [pubId, rejectedPick] of [
    ['ck:author', { ...basePick, id: 'd1', shared: true, draft: true }],
    ['ck:author', { ...basePick, id: 'd2', shared: true, hidden: true }],
    ['ck:author', { ...basePick, id: 'd3', shared: true, private: true }],
    ['ck:author', { ...basePick, id: 'd4', shared: false }],
    ['ck:author', { ...basePick, id: 'd5', shared: true, allowCopy: false }],
    ['ck:author', { ...basePick, id: 'd6', shared: true, status: 'HIT' }],
    ['tiffany_ai', { ...basePick, id: 'd7', publishToMembers: false }],
  ]) {
    const res = await publishPickNotificationEvent({
      publisherId: pubId,
      pick: rejectedPick,
      kv,
      now: '2026-12-24T09:05:00.000Z',
      allowedMembers: allowed,
    });
    assert.equal(res.ok, false, `rejected non-shareable pick ${rejectedPick.id}`);
  }

  // Even if displayName lookup accidentally returned a member's email or internal ck: ID, payload scrubbing strips it
  const sanitizedFromEmail = sanitizeNotificationPayloads({
    eventId: 'pne_privacy_1',
    publisherId: 'ck:author',
    publisherName: 'private.member@secretmail.com',
    postedAt: '2026-12-24T09:00:00.000Z',
    expiresAt: '2026-12-24T14:00:00.000Z',
  });
  const serialized = JSON.stringify(sanitizedFromEmail);
  assert.ok(!serialized.includes('@'), 'never exposes member email');
  assert.ok(!serialized.includes('secretmail'), 'never exposes email domain');
  assert.ok(!serialized.includes('Secret Draft Star'), 'never exposes prop player on lock screen');
  assert.ok(!serialized.includes('29.5'), 'never exposes line on lock screen');
  assert.ok(!serialized.includes('1.91'), 'never exposes odds on lock screen');
  assert.equal(sanitizedFromEmail.pushPayload.reviewUrl, '/bot');
  assert.equal(sanitizedFromEmail.inboxItem.reviewUrl, '/bot');
});

test('Q-NOTIFICATIONS: verified Email + Browser Push channel matrix (either/both/neither), address-change/unsubscribe revocation, failure isolation, and AI Watching source', async () => {
  const kv = createMockKv();
  const allowed = new Set(['ck:email_only', 'ck:push_only', 'ck:both', 'ck:neither', 'ck:unverified']);
  const mockMailOutbox = [];
  const t0 = '2026-12-24T08:00:00.000Z';

  // 1. Mandatory ownership verification before email alerts
  await assert.rejects(
    () => setEmailChannelEnabled(kv, 'ck:unverified', { enabled: true }, t0),
    err => err.status === 409 && err.code === 'EMAIL_NOT_VERIFIED'
  );
  const reqUnv = await requestEmailVerification(
    kv,
    'ck:unverified',
    { email: 'unverified.fake@example.test' },
    t0,
    { NODE_ENV: 'test' },
    { testMode: true, mockMailOutbox, siteOrigin: 'https://court-kingz.com' }
  );
  assert.equal(reqUnv.realEmailSent, false);
  assert.equal(reqUnv.prefs.emailChannel.enabled, false);
  assert.equal(reqUnv.prefs.emailChannel.verified, false);
  assert.equal(reqUnv.prefs.emailChannel.pendingVerification, true);
  assert.equal(reqUnv.prefs.emailChannel.maskedEmail, 'u***e@example.test', 'masks email in user prefs');
  await assert.rejects(
    () => setEmailChannelEnabled(kv, 'ck:unverified', { enabled: true }, t0),
    err => err.status === 409 && err.code === 'EMAIL_NOT_VERIFIED'
  );

  // Helper to verify email for a fake test user
  const verifyFakeUserEmail = async (uid, fakeEmail) => {
    const beforeLen = mockMailOutbox.length;
    await requestEmailVerification(
      kv,
      uid,
      { email: fakeEmail },
      t0,
      { NODE_ENV: 'test' },
      { testMode: true, mockMailOutbox, siteOrigin: 'https://court-kingz.com' }
    );
    assert.equal(mockMailOutbox.length, beforeLen + 1);
    const verifyMsg = mockMailOutbox[mockMailOutbox.length - 1];
    assert.equal(verifyMsg.kind, 'verify_ownership');
    assert.equal(verifyMsg.to, fakeEmail);
    // Wrong account cannot claim another user's verification token
    await assert.rejects(
      () => verifyEmailOwnership(kv, { token: verifyMsg.verifyToken, uid: 'ck:wrong_user' }, t0),
      err => err.status === 403 && err.code === 'TOKEN_ACCOUNT_MISMATCH'
    );
    const verified = await verifyEmailOwnership(kv, { token: verifyMsg.verifyToken, uid }, t0);
    assert.equal(verified.prefs.emailChannel.enabled, true);
    assert.equal(verified.prefs.emailChannel.verified, true);
    // Single-use token cannot be reused
    await assert.rejects(
      () => verifyEmailOwnership(kv, { token: verifyMsg.verifyToken, uid }, t0),
      err => err.status === 400 && err.code === 'INVALID_OR_USED_TOKEN'
    );
  };

  // Configure 4 matrix users + 1 unverified user, all subscribed to AI Watching
  await verifyFakeUserEmail('ck:email_only', 'email.only@example.test');
  await verifyFakeUserEmail('ck:both', 'both.channels@example.test');
  await updatePushDevice(kv, 'ck:push_only', { enabled: true, permission: 'granted', explicitGesture: true }, t0);
  await updatePushDevice(kv, 'ck:both', { enabled: true, permission: 'granted', explicitGesture: true }, t0);

  for (const uid of allowed) {
    await updateSubscription(kv, uid, { targetId: 'ai_watching', on: true }, t0, allowed);
  }

  assert.equal(resolveDeliveryMode((await handlePickNotificationsApi(new Request('http://localhost/api/pick-notifications/state'), 'pick-notifications/state', 'GET', { id: 'ck:email_only', roles: ['member'] }, kv, new Date(t0), { NODE_ENV: 'test' })).ok ? (await (await handlePickNotificationsApi(new Request('http://localhost/api/pick-notifications/state'), 'pick-notifications/state', 'GET', { id: 'ck:email_only', roles: ['member'] }, kv, new Date(t0), { NODE_ENV: 'test' })).json()).prefs : {}), 'email_only');

  // 2. AI Watching unpublished / draft / expired entries are rejected
  for (const badAiWatch of [
    { id: 'aw-unpub', published: false, player: 'Watch Star', market: 'Points', line: 'Over 21.5', postedAt: '2026-12-24T08:10:00.000Z', tipAEDT: '2026-12-24T14:00:00.000Z' },
    { id: 'aw-draft', published: true, draft: true, player: 'Watch Star', market: 'Points', line: 'Over 21.5', postedAt: '2026-12-24T08:10:00.000Z', tipAEDT: '2026-12-24T14:00:00.000Z' },
    { id: 'aw-past', published: true, player: 'Watch Star', market: 'Points', line: 'Over 21.5', postedAt: '2026-12-24T08:10:00.000Z', tipAEDT: '2026-12-24T07:59:00.000Z' },
  ]) {
    const rej = await publishPickNotificationEvent({
      publisherId: 'ai_watching',
      pick: badAiWatch,
      kv,
      now: '2026-12-24T08:10:00.000Z',
      env: { NODE_ENV: 'test' },
      options: { testMode: true, mockMailOutbox },
      allowedMembers: allowed,
    });
    assert.equal(rej.ok, false);
  }

  // 3. Publish eligible AI Watching entry across all 5 recipients (either, both, neither, unverified)
  mockMailOutbox.length = 0;
  const aiPub = await publishPickNotificationEvent({
    publisherId: 'ai_watching',
    pick: {
      id: 'aw-live-1',
      published: true,
      player: 'Confidential Watch Player',
      market: 'Points',
      line: 'Over 22.5',
      postedAt: '2026-12-24T08:15:00.000Z',
      tipAEDT: '2026-12-24T14:00:00.000Z',
    },
    kv,
    now: '2026-12-24T08:15:00.000Z',
    env: { NODE_ENV: 'test' },
    options: { testMode: true, mockMailOutbox, siteOrigin: 'https://court-kingz.com' },
    allowedMembers: allowed,
  });

  assert.equal(aiPub.ok, true);
  assert.equal(aiPub.deliveredCount, 5);
  const byUser = new Map(aiPub.receipts.map(r => [r.recipientId, r]));

  assert.equal(byUser.get('ck:email_only').emailStatus, 'test_isolated_mock_sent');
  assert.equal(byUser.get('ck:email_only').pushStatus, 'not_opted_in_in_app_only');
  assert.equal(byUser.get('ck:push_only').emailStatus, 'not_opted_in');
  assert.equal(byUser.get('ck:push_only').pushStatus, 'test_isolated_dry_run');
  assert.equal(byUser.get('ck:both').emailStatus, 'test_isolated_mock_sent');
  assert.equal(byUser.get('ck:both').pushStatus, 'test_isolated_dry_run');
  assert.equal(byUser.get('ck:neither').emailStatus, 'not_opted_in');
  assert.equal(byUser.get('ck:neither').pushStatus, 'not_opted_in_in_app_only');
  assert.equal(byUser.get('ck:unverified').emailStatus, 'unverified_blocked');

  // Exactly 2 single-recipient mock alert emails sent (ck:email_only and ck:both), zero bulk lists, zero leaked pick details or raw emails in receipts!
  assert.equal(mockMailOutbox.length, 2);
  assert.ok(!JSON.stringify(aiPub.receipts).includes('@example.test'), 'receipts never expose raw emails');
  for (const m of mockMailOutbox) {
    assert.equal(typeof m.to, 'string', 'single recipient string only, never bulk list');
    assert.ok(!m.to.includes(','));
    assert.match(m.text, /https:\/\/court-kingz\.com\/bot/);
    assert.match(m.text, /\/api\/pick-notifications\/email\/unsubscribe\?token=/);
    assert.ok(!m.text.includes('Confidential Watch Player'), 'email never exposes private pick details');
    assert.ok(!m.text.includes('22.5'), 'email never exposes line');
  }

  // 4. Changing email address immediately revokes previous consent until new address is verified
  const oldUnsubToken = mockMailOutbox.find(m => m.to === 'email.only@example.test').unsubToken;
  const addrChange = await requestEmailVerification(
    kv,
    'ck:email_only',
    { email: 'new.address@example.test' },
    '2026-12-24T08:20:00.000Z',
    { NODE_ENV: 'test' },
    { testMode: true, mockMailOutbox }
  );
  assert.equal(addrChange.previousConsentRevoked, true);
  assert.equal(addrChange.prefs.emailChannel.enabled, false);
  assert.equal(addrChange.prefs.emailChannel.verified, false);
  // Old unsubscribe token was superseded immediately on address change
  await assert.rejects(
    () => unsubscribeEmailChannel(kv, { token: oldUnsubToken }, '2026-12-24T08:21:00.000Z'),
    err => err.status === 400
  );

  // 5. One-click unsubscribe token on ck:both revokes email consent while keeping Browser Push active!
  const bothUnsubToken = mockMailOutbox.find(m => m.to === 'both.channels@example.test')?.unsubToken;
  assert.ok(bothUnsubToken);
  const unsubOut = await unsubscribeEmailChannel(kv, { token: bothUnsubToken }, '2026-12-24T08:22:00.000Z');
  assert.equal(unsubOut.revoked, true);
  assert.equal(unsubOut.prefs.emailChannel.enabled, false);
  assert.equal(unsubOut.prefs.emailChannel.verified, false);
  assert.equal(unsubOut.prefs.pushDevice.enabled, true, 'Browser Push remains independently enabled');
  assert.equal(unsubOut.deliveryMode, 'browser_push_only');

  // Next publication sends 0 emails to both ck:email_only (unverified new address) and ck:both (unsubscribed), while ck:both still gets push
  mockMailOutbox.length = 0;
  const aiPub2 = await publishPickNotificationEvent({
    publisherId: 'ai_watching',
    pick: {
      id: 'aw-live-2',
      published: true,
      player: 'Second Watch Player',
      market: 'Rebounds',
      line: 'Over 9.5',
      postedAt: '2026-12-24T08:25:00.000Z',
      tipAEDT: '2026-12-24T14:00:00.000Z',
    },
    kv,
    now: '2026-12-24T08:25:00.000Z',
    env: { NODE_ENV: 'test' },
    options: { testMode: true, mockMailOutbox },
    allowedMembers: allowed,
  });
  assert.equal(mockMailOutbox.length, 0, 'zero alert emails after address-change and unsubscribe revocation');
  const bothRcpt2 = aiPub2.receipts.find(r => r.recipientId === 'ck:both');
  assert.equal(bothRcpt2.emailStatus, 'revoked');
  assert.equal(bothRcpt2.pushStatus, 'test_isolated_dry_run');

  // 6. Production gate & single-channel transport failure isolation (non-test env check with mock callbacks only)
  await verifyFakeUserEmail('ck:failure_case', 'fail.mail@example.test');
  allowed.add('ck:failure_case');
  await updatePushDevice(kv, 'ck:failure_case', { enabled: true, permission: 'granted', explicitGesture: true }, t0);
  await updateSubscription(kv, 'ck:failure_case', { targetId: 'ai_watching', on: true }, t0, allowed);

  let realMailTransportCalled = 0;
  const gatedOffPub = await publishPickNotificationEvent({
    publisherId: 'ai_watching',
    pick: {
      id: 'aw-prod-gated',
      published: true,
      player: 'Gated Watch',
      postedAt: '2026-12-24T08:30:00.000Z',
      tipAEDT: '2026-12-24T14:00:00.000Z',
    },
    kv,
    now: '2026-12-24T08:30:00.000Z',
    env: { NODE_ENV: 'production', CK_PICK_EMAIL_LIVE: '0' },
    options: {
      recipientIds: ['ck:failure_case'],
      mailTransport: async () => {
        realMailTransportCalled += 1;
        return { ok: true };
      },
    },
    allowedMembers: allowed,
  });
  assert.equal(realMailTransportCalled, 0, 'production gate off prevents any mailTransport call');
  assert.equal(gatedOffPub.receipts[0].emailStatus, 'production_gated_off');

  let pushDeliveredInMock = 0;
  const isolatedFailPub = await publishPickNotificationEvent({
    publisherId: 'ai_watching',
    pick: {
      id: 'aw-mail-fail',
      published: true,
      player: 'Fail Watch',
      postedAt: '2026-12-24T08:31:00.000Z',
      tipAEDT: '2026-12-24T14:00:00.000Z',
    },
    kv,
    now: '2026-12-24T08:31:00.000Z',
    env: { NODE_ENV: 'production', CK_PICK_EMAIL_LIVE: '1' },
    options: {
      recipientIds: ['ck:failure_case'],
      mailTransport: async () => ({ ok: false }),
      pushTransport: async () => {
        pushDeliveredInMock += 1;
      },
    },
    allowedMembers: allowed,
  });
  assert.equal(isolatedFailPub.receipts[0].emailStatus, 'delivery_failed');
  assert.equal(isolatedFailPub.receipts[0].pushStatus, 'delivered', 'mail failure does not block Browser Push channel');
  assert.equal(pushDeliveredInMock, 1);
});

test('Q-NOTIFICATIONS: live server auth/entitlement, preserved Settings AI Notifications, verified Email + signed-out unsubscribe, 3 Leaderboard actions, and mobile/desktop Playwright UI', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'ck-qnotify-'));
  t.after(() => rm(temp, { recursive: true, force: true }));

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  today.setUTCDate(today.getUTCDate() + 1);
  const eventTip = today.toISOString();
  const clock = new Date(+today - 3600_000);

  const mockFeed = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        scoreboard: {
          games: [
            {
              gameId: '0022601234',
              gameTimeUTC: eventTip,
              gameStatus: 1,
              homeTeam: { teamTricode: 'LAL' },
              awayTeam: { teamTricode: 'BOS' },
            },
          ],
        },
      })
    );
  });
  mockFeed.listen(0, '127.0.0.1');
  await once(mockFeed, 'listening');
  t.after(() => {
    mockFeed.closeAllConnections();
    mockFeed.close();
  });

  const reserve = createServer();
  reserve.listen(0, '127.0.0.1');
  await once(reserve, 'listening');
  const port = reserve.address().port;
  await new Promise(r => reserve.close(r));
  const origin = `http://localhost:${port}`;

  const seed = {
    career: { startDate: '2026-01-01', startBankroll: 100, bets: [] },
    kv: {
      'members/index': ['ck:user_BLATESTER1', 'ck:user_BLAMEMBER2'],
      'profile/ck:user_BLATESTER1': { displayName: 'AuthorKing' },
      'profile/ck:user_BLAMEMBER2': { displayName: 'ReaderPro' },
      'research/latest': {
        props: [{ id: 'prop-1', player: 'Test Star', market: 'points', game: 'BOS @ LAL', tipUTC: eventTip, line: 17.5, odds: 1.65 }],
      },
    },
  };

  const salt = randomBytes(16);
  const hash =
    'pbkdf2-sha256$100000$' +
    salt.toString('base64url') +
    '$' +
    pbkdf2Sync('synthetic-test-only', salt, 100000, 32, 'sha256').toString('base64url');
  const secret = randomBytes(40).toString('hex');

  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH,
      HOME: temp,
      NODE_ENV: 'test',
      BLA_DATA_DIR: temp,
      DATA_SEED: gzipSync(JSON.stringify(seed)).toString('base64'),
      WHOP_TEST_PAID_EMAILS: 'Author@example.com,Reader@example.com',
      SESSION_SECRET: secret,
      TEST_MEMBER_USER: 'Author@example.com',
      TEST_MEMBER_PASSWORD_HASH: hash,
      TEST_MEMBER_USER_2: 'Reader@example.com',
      TEST_MEMBER_PASSWORD_HASH_2: hash,
      TEST_COMMUNITY_USER: 'free@example.com',
      TEST_COMMUNITY_PASSWORD_HASH: hash,
      BLA_TEST_NOW: clock.toISOString(),
      BLA_BLT_NO_CACHE: '1',
      BLA_NBA_SCOREBOARD_URL: `http://127.0.0.1:${mockFeed.address().port}/schedule`,
      BLA_LADDER_NO_TIMER: '1',
      PORT: String(port),
      SITE_ORIGIN: origin,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill('SIGTERM');
      await stopped;
    }
  });

  let serverLog = '';
  child.stdout.on('data', b => (serverLog += b));
  child.stderr.on('data', b => (serverLog += b));
  for (let i = 0; i < 120 && !serverLog.includes('members server up'); i++) {
    await new Promise(r => setTimeout(r, 50));
  }
  assert.match(serverLog, /members server up/);

  const api = (path, cookie = '', method = 'GET', bodyObj = undefined) =>
    fetch(`${origin}/api/${path}`, {
      method,
      headers: {
        origin,
        ...(cookie ? { cookie } : {}),
        ...(bodyObj !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(bodyObj !== undefined ? { body: JSON.stringify(bodyObj) } : {}),
    });

  const login = async email => {
    const r = await api('auth/test-login', '', 'POST', { username: email, password: 'synthetic-test-only' });
    assert.equal(r.status, 200);
    return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  };

  const freeCookie = await login('free@example.com');
  const authorCookie = await login('Author@example.com');
  const readerCookie = await login('Reader@example.com');

  // 1. Auth & entitlement gates
  assert.equal((await api('pick-notifications/state')).status, 401, 'guest denied 401');
  assert.equal((await api('pick-notifications/state', freeCookie)).status, 403, 'free community account denied 403');

  // 2. Existing Settings AI Notifications (/api/notifications + /api/notifications/prefs) remain 100% intact
  const legacyPrefsPut = await api('notifications/prefs', readerCookie, 'PUT', { 'today-bets': true });
  assert.equal(legacyPrefsPut.status, 200);
  const legacyPrefsJson = await legacyPrefsPut.json();
  assert.equal(legacyPrefsJson.topicPrefs['today-bets'], true, 'existing Settings AI Notifications untouched');

  // 3. Reader verifies fake alert email over live HTTP API -> receives mock alert email when Author publishes -> signed-out one-click unsubscribe revokes!
  assert.equal((await api('pick-notifications/email', readerCookie, 'PUT', { enabled: true })).status, 409, 'cannot enable email before ownership verification');
  const reqVerifyRes = await api('pick-notifications/email/request-verify', readerCookie, 'POST', {
    email: 'reader.alerts@example.test',
  });
  assert.equal(reqVerifyRes.status, 200);
  const outbox1 = (await (await api('pick-notifications/test-mail-outbox', readerCookie)).json()).outbox;
  assert.equal(outbox1[0].kind, 'verify_ownership');
  const verifyRes = await api('pick-notifications/email/verify', readerCookie, 'POST', {
    token: outbox1[0].verifyToken,
  });
  assert.equal(verifyRes.status, 200);
  assert.equal((await verifyRes.json()).prefs.emailChannel.verified, true);

  // 4. Reader subscribes to AuthorKing via Leaderboard BELL action; demo & self rows rejected
  const demoReject = await api('pick-notifications/leaderboard-action', readerCookie, 'POST', {
    action: 'copy',
    rowId: 'LegendLane_10',
    demo: true,
  });
  assert.equal(demoReject.status, 400, 'demo row rejected');

  const selfReject = await api('pick-notifications/leaderboard-action', readerCookie, 'POST', {
    action: 'toggle-bell',
    rowId: 'ck:user_BLAMEMBER2',
  });
  assert.equal(selfReject.status, 400, 'self row rejected');

  const bellOn = await api('pick-notifications/leaderboard-action', readerCookie, 'POST', {
    action: 'toggle-bell',
    rowId: 'ck:user_BLATESTER1',
    on: true,
  });
  assert.equal(bellOn.status, 200);
  assert.equal((await bellOn.json()).subscribed, true);

  // 5. SWAP fails closed with 409 SWAP_CONTRACT_UNCONFIRMED (zero automatic coin/target mutation)
  const swapRes = await api('pick-notifications/leaderboard-action', readerCookie, 'POST', {
    action: 'swap',
    rowId: 'ck:user_BLATESTER1',
  });
  assert.equal(swapRes.status, 409);
  const swapJson = await swapRes.json();
  assert.equal(swapJson.code, 'SWAP_CONTRACT_UNCONFIRMED');
  assert.equal(swapJson.autoWager, false);
  assert.equal(swapJson.autoFund, false);

  // 6. COPY rejects unverified selection, and succeeds for real member reusing Play Coins review workflow (no Coins spent)
  const unverifiedCopy = await api('pick-notifications/leaderboard-action', readerCookie, 'POST', {
    action: 'copy',
    rowId: 'ck:user_BLATESTER1',
    quoteVerified: false,
  });
  assert.equal(unverifiedCopy.status, 409);

  const validCopy = await api('pick-notifications/leaderboard-action', readerCookie, 'POST', {
    action: 'copy',
    rowId: 'ck:user_BLATESTER1',
  });
  assert.equal(validCopy.status, 200);
  const validCopyJson = await validCopy.json();
  assert.equal(validCopyJson.neverPlacesBets, true);
  assert.equal(validCopyJson.autoWager, false);
  assert.equal(validCopyJson.reviewUrl, '/bot');

  // 7. AuthorKing starts member ladder & publishes shared pick -> Reader receives generic notification in inbox + mock review email + review alert in /api/bot/alerts!
  assert.equal(
    (await api('ladder/personal', authorCookie, 'POST', { mode: 'member-game', action: 'start', startCoins: 100 })).status,
    200
  );
  const lockRes = await api('ladder/personal', authorCookie, 'POST', {
    mode: 'member-game',
    action: 'picks',
    ids: ['prop-1'],
    shared: true,
  });
  assert.equal(lockRes.status, 200);

  const readerState = await (await api('pick-notifications/state', readerCookie)).json();
  assert.equal(readerState.unreadCount, 1, 'Reader receives 1 unread in-app notification on Author shared pick publish');
  assert.equal(readerState.inbox[0].publisherName, 'AuthorKing');
  assert.equal(readerState.inbox[0].reviewUrl, '/bot');
  assert.equal(readerState.prefs.emailChannel.maskedEmail, 'r***s@example.test', 'state masks Reader email');
  assert.ok(!JSON.stringify(readerState).includes('reader.alerts@example.test'), 'never exposes full email in state JSON');
  assert.ok(!JSON.stringify(readerState.inbox[0]).includes('Author@example.com'));
  assert.ok(!JSON.stringify(readerState.inbox[0]).includes('Test Star'));

  const outboxAfterPick = (await (await api('pick-notifications/test-mail-outbox', readerCookie)).json()).outbox;
  const pickEmail = outboxAfterPick.find(m => m.kind === 'pick_alert');
  assert.ok(pickEmail, 'verified email channel captured 1 mock review email');
  assert.equal(pickEmail.to, 'reader.alerts@example.test');
  assert.match(pickEmail.text, /\/bot/);
  assert.ok(!pickEmail.text.includes('Test Star'), 'mock alert email never exposes private pick details');

  // Signed-out one-click GET unsubscribe link revokes email consent cleanly without session cookie!
  const signedOutUnsub = await fetch(pickEmail.unsubUrl, { method: 'GET' });
  assert.equal(signedOutUnsub.status, 200);
  const afterUnsubState = await (await api('pick-notifications/state', readerCookie)).json();
  assert.equal(afterUnsubState.prefs.emailChannel.enabled, false);
  assert.equal(afterUnsubState.prefs.emailChannel.verified, false);

  const botAlerts = await (await api('bot/alerts', readerCookie)).json();
  assert.equal(botAlerts.neverPlacesBets, true);
  assert.equal(botAlerts.alerts.some(a => a.source === 'ck:user_BLATESTER1'), true, 'COPY routed pick into existing /api/bot/alerts review queue');

  // 8. Playwright mobile (390x844) & desktop (1440x900) browser contract verification
  if (!chromium) return;
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch {
    return;
  }
  t.after(async () => {
    if (browser) await browser.close();
  });

  const clientScript = readFileSync(join(ROOT, 'site/court-kings/member-notifications-client.mjs'), 'utf8');
  const harnessServer = createServer(async (req, res) => {
    if (req.url?.startsWith('/api/')) {
      const upstream = await fetch(`${origin}${req.url}`, {
        method: req.method,
        headers: {
          origin,
          cookie: req.headers['x-test-guest'] === '1' ? '' : readerCookie,
          ...(req.headers['content-type'] ? { 'content-type': req.headers['content-type'] } : {}),
        },
        body: ['GET', 'HEAD'].includes(req.method || '')
          ? undefined
          : await new Promise(resolveBody => {
              let buf = '';
              req.on('data', c => (buf += c));
              req.on('end', () => resolveBody(buf));
            }),
      });
      res.writeHead(upstream.status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(await upstream.text());
      return;
    }
    if (req.url === '/court-kings/member-notifications-client.mjs') {
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
      res.end(clientScript);
      return;
    }
    const isGuestPage = req.url?.includes('guest=1');
    const permMode = req.url?.includes('perm=denied') ? 'denied' : 'granted';
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body { margin: 0; padding: 12px; font-family: system-ui, sans-serif; background: #07120e; color: #f8fafc; }
    .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
    .lb-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; padding: 10px; border: 1px solid rgba(52,211,153,0.25); border-radius: 12px; margin-top: 8px; }
    .actions { display: flex; gap: 6px; flex-wrap: wrap; }
    form { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    input { min-height: 40px; padding: 6px 10px; border-radius: 10px; max-width: 100%; box-sizing: border-box; }
    button { min-height: 40px; padding: 6px 12px; border-radius: 10px; font-weight: 700; }
  </style>
  <script>
    window.__CK_TEST_MODE__ = true;
    window.__permRequests = 0;
    window.__realNotifs = 0;
    window.__navigatedTo = null;
    const permValue = ${JSON.stringify(permMode)};
    window.Notification = function () { window.__realNotifs += 1; };
    window.Notification.permission = 'default';
    window.Notification.requestPermission = async function () {
      window.__permRequests += 1;
      window.Notification.permission = permValue;
      return permValue;
    };
  </script>
</head>
<body>
  <header class="bar">
    <span>COURT KINGZ</span>
    <button type="button" data-ck-notify-bell aria-expanded="false">Bell <span data-ck-notify-badge hidden>0</span></button>
  </header>
  <aside data-ck-notify-panel hidden></aside>
  <section aria-label="AI Notifications">
    <div class="actions">
      <button type="button" data-ck-notify-tiffany aria-pressed="false">Tiffany AI Picks</button>
      <button type="button" data-ck-notify-ai-watching aria-pressed="false">AI Watching</button>
    </div>
    <form data-ck-notify-email-form>
      <input type="email" data-ck-notify-email-input placeholder="you@example.test" />
      <button type="submit" data-ck-notify-email-submit>Verify Email</button>
      <button type="button" data-ck-notify-email-toggle aria-pressed="false">Email Toggle</button>
      <button type="button" data-ck-notify-email-unsub>Unsubscribe Email</button>
    </form>
    <p data-ck-notify-email-status></p>
    <div class="actions">
      <button type="button" data-ck-notify-push-optin>Enable Browser Push</button>
      <button type="button" data-ck-notify-push-revoke>Disable Browser Push</button>
    </div>
    <p data-ck-notify-push-status></p>
  </section>
  <section aria-label="Leaderboard">
    <div class="lb-row" data-ck-lb-row data-member-id="ck:user_BLATESTER1">
      <span>AuthorKing</span>
      <div class="actions">
        <button type="button" data-ck-lb-copy>Copy</button>
        <button type="button" data-ck-lb-swap>Swap</button>
        <button type="button" data-ck-lb-bell aria-pressed="false">Alerts</button>
      </div>
    </div>
    <div class="lb-row" data-ck-lb-row data-demo-row="rocket" data-demo="true">
      <span>LegendLane_10 (Demo)</span>
      <div class="actions">
        <button type="button" data-ck-lb-copy>Copy</button>
        <button type="button" data-ck-lb-swap>Swap</button>
        <button type="button" data-ck-lb-bell aria-pressed="false">Alerts</button>
      </div>
    </div>
    <div class="lb-row" data-ck-lb-row data-member-id="ck:user_BLAMEMBER2" data-self="true">
      <span>ReaderPro (You)</span>
      <div class="actions">
        <button type="button" data-ck-lb-copy>Copy</button>
        <button type="button" data-ck-lb-swap>Swap</button>
        <button type="button" data-ck-lb-bell aria-pressed="false">Alerts</button>
      </div>
    </div>
    <p data-ck-lb-action-status></p>
  </section>
  <script type="module">
    import { createPickNotificationClient } from '/court-kings/member-notifications-client.mjs';
    const client = createPickNotificationClient({
      isGuest: ${isGuestPage ? 'true' : 'false'},
      testMode: true,
      navigate: url => { window.__navigatedTo = url; },
    });
    window.__ckClient = client;
    await client.loadState();
    client.bindContainer(document.body);
    window.__ready = true;
  </script>
</body>
</html>`);
  });
  harnessServer.listen(0, '127.0.0.1');
  await once(harnessServer, 'listening');
  t.after(() => {
    harnessServer.closeAllConnections();
    harnessServer.close();
  });
  const harnessUrl = `http://127.0.0.1:${harnessServer.address().port}`;

  // Guest check: zero permission prompts on page load
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${harnessUrl}/?guest=1`);
    await page.waitForFunction(() => window.__ready === true);
    assert.equal(await page.evaluate(() => window.__permRequests), 0, 'guest never prompted on load');
    assert.equal(await page.locator('[data-ck-notify-tiffany]').isDisabled(), true);
    assert.equal(await page.locator('[data-ck-notify-ai-watching]').isDisabled(), true);
    assert.equal(await page.locator('[data-ck-notify-email-toggle]').isDisabled(), true);
    await ctx.close();
  }

  // Mobile (390x844) with denied push + Email verify flow, and Desktop (1440x900) with granted push + AI Watching toggle
  for (const [vp, perm] of [
    [{ width: 390, height: 844 }, 'denied'],
    [{ width: 1440, height: 900 }, 'granted'],
  ]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    await page.goto(`${harnessUrl}/?perm=${perm}`);
    await page.waitForFunction(() => window.__ready === true);

    // Zero permission requests on page load!
    assert.equal(await page.evaluate(() => window.__permRequests), 0, 'never prompts on page load');

    // No horizontal overflow at mobile 390px or desktop 1440px
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `no horizontal overflow at ${vp.width}px`);

    // Demo row and self row have all 3 buttons disabled
    for (const sel of [
      '[data-demo="true"] [data-ck-lb-copy]',
      '[data-demo="true"] [data-ck-lb-swap]',
      '[data-demo="true"] [data-ck-lb-bell]',
      '[data-self="true"] [data-ck-lb-copy]',
      '[data-self="true"] [data-ck-lb-swap]',
      '[data-self="true"] [data-ck-lb-bell]',
    ]) {
      assert.equal(await page.locator(sel).isDisabled(), true, `${sel} disabled at ${vp.width}px`);
    }

    // Real member row: SWAP stays disabled awaiting Admin contract; BELL is enabled
    assert.equal(await page.locator('[data-member-id="ck:user_BLATESTER1"] [data-ck-lb-swap]').isDisabled(), true);
    assert.equal(await page.locator('[data-member-id="ck:user_BLATESTER1"] [data-ck-lb-bell]').isDisabled(), false);

    // Explicit click on push opt-in triggers permission request once
    await page.click('[data-ck-notify-push-optin]');
    const expectedSubstr = perm === 'denied' ? 'in-app notification bell only' : 'Browser push + in-app bell active';
    await page.waitForFunction(expected => {
      const el = document.querySelector('[data-ck-notify-push-status]');
      return Boolean(el && el.textContent && el.textContent.includes(expected));
    }, expectedSubstr);
    assert.equal(await page.evaluate(() => window.__permRequests), 1);

    if (vp.width === 390) {
      // Email toggle starts disabled before verification; submitting fake email displays pending masked verification status
      assert.equal(await page.locator('[data-ck-notify-email-toggle]').isDisabled(), true);
      await page.fill('[data-ck-notify-email-input]', 'mobile.fake@example.test');
      await page.click('[data-ck-notify-email-submit]');
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-ck-notify-email-status]');
        return Boolean(el && el.textContent && el.textContent.includes('Verification pending for m***e@example.test'));
      });

      // In-app bell works independently even when push is denied & email pending, and clicking review opens /bot
      assert.equal(await page.locator('[data-ck-notify-badge]').textContent(), '1');
      await page.click('[data-ck-notify-bell]');
      await page.click('[data-ck-notify-open]');
      await page.waitForFunction(() => window.__navigatedTo === '/bot');
      assert.equal(await page.evaluate(() => window.__navigatedTo), '/bot');
    } else {
      // Desktop: toggle AI Watching source on
      await page.click('[data-ck-notify-ai-watching]');
      await page.waitForFunction(
        () => document.querySelector('[data-ck-notify-ai-watching]')?.getAttribute('aria-pressed') === 'true'
      );
    }

    // Hard test isolation: zero real browser Notification instances constructed
    assert.equal(await page.evaluate(() => window.__realNotifs), 0, 'zero real notifications fired in browser test');
    await ctx.close();
  }
});
