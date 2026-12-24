// Admin Q-NOTIFICATIONS server contract & HTTP router for COURT KINGZ.
// Preserves existing Settings AI Notifications (/api/notifications*), enforces strict opt-in,
// lock-screen privacy, idempotency, rate limits, test isolation, and Play Coins review-only actions.
import { createHash } from 'node:crypto';

const DEFAULT_PREFS = () => ({
  tiffany: { on: false, since: null, updatedAt: null, revokedAt: null },
  members: {},
  pushDevice: { enabled: false, permission: 'default', updatedAt: null, revokedAt: null },
});

const NO_STORE_HEADERS = Object.freeze({
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
});

export function isGuestUser(user) {
  return !user || !user.id || user.id === 'guest' || (Array.isArray(user.roles) && user.roles.includes('guest'));
}

export function isEntitledMember(user) {
  if (isGuestUser(user) || !Array.isArray(user.roles)) return false;
  return user.roles.includes('member') || user.roles.includes('admin');
}

export function safePublicPublisherName(publisherId, rawName) {
  if (publisherId === 'tiffany_ai') return 'Tiffany AI';
  const cleaned = String(rawName ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (
    !cleaned ||
    cleaned.includes('@') ||
    /^ck:/i.test(cleaned) ||
    /pbkdf2|bearer|session|token|secret|password/i.test(cleaned) ||
    cleaned.length > 48
  ) {
    return 'Court Kingz Member';
  }
  return cleaned;
}

export async function getUserPrefs(kv, uid) {
  const saved = await kv.get('pick-notify/prefs/' + uid);
  if (!saved || typeof saved !== 'object') return DEFAULT_PREFS();
  return {
    tiffany: { ...DEFAULT_PREFS().tiffany, ...(saved.tiffany || {}) },
    members: saved.members && typeof saved.members === 'object' ? { ...saved.members } : {},
    pushDevice: { ...DEFAULT_PREFS().pushDevice, ...(saved.pushDevice || {}) },
  };
}

async function trackSubscriberIndex(kv, uid, hasAnyActive) {
  const key = 'pick-notify/subscribers-index';
  const cur = new Set(Array.isArray(await kv.get(key)) ? await kv.get(key) : []);
  if (hasAnyActive) cur.add(uid);
  else cur.delete(uid);
  await kv.set(key, [...cur]);
}

function hasAnyActiveSubscription(prefs) {
  if (prefs?.tiffany?.on) return true;
  for (const sub of Object.values(prefs?.members || {})) {
    if (sub?.on) return true;
  }
  return false;
}

export async function setUserPrefs(kv, uid, prefs) {
  await kv.set('pick-notify/prefs/' + uid, prefs);
  await trackSubscriberIndex(kv, uid, hasAnyActiveSubscription(prefs));
  return prefs;
}

export function resolveDeliveryMode(prefs) {
  const pd = prefs?.pushDevice || {};
  if (pd.enabled && pd.permission === 'granted') return 'browser_push_and_in_app';
  return 'in_app_only';
}

export async function updateSubscription(kv, uid, { targetId, on, demo }, nowIso, allowedMembers = new Set()) {
  if (typeof on !== 'boolean') {
    const err = new Error('Boolean on state required');
    err.status = 400;
    throw err;
  }
  if (demo === true) {
    const err = new Error('Demo or unavailable rows cannot trigger actions.');
    err.status = 400;
    throw err;
  }
  const prefs = await getUserPrefs(kv, uid);
  const now = nowIso || new Date().toISOString();

  if (targetId === 'tiffany_ai') {
    const prev = Boolean(prefs.tiffany.on);
    prefs.tiffany.on = on;
    prefs.tiffany.updatedAt = now;
    if (on && !prev) {
      prefs.tiffany.since = now;
      prefs.tiffany.revokedAt = null;
    } else if (!on && prev) {
      prefs.tiffany.revokedAt = now;
    }
  } else {
    if (
      typeof targetId !== 'string' ||
      !targetId ||
      targetId === uid ||
      targetId.startsWith('demo:') ||
      !allowedMembers.has(targetId)
    ) {
      const err = new Error('Choose another listed real member');
      err.status = 400;
      throw err;
    }
    const cur = prefs.members[targetId] || { on: false, since: null, updatedAt: null, revokedAt: null };
    const prev = Boolean(cur.on);
    cur.on = on;
    cur.updatedAt = now;
    if (on && !prev) {
      cur.since = now;
      cur.revokedAt = null;
    } else if (!on && prev) {
      cur.revokedAt = now;
    }
    prefs.members[targetId] = cur;
  }

  await setUserPrefs(kv, uid, prefs);
  return prefs;
}

export async function updatePushDevice(kv, uid, { enabled, permission, explicitGesture }, nowIso) {
  const prefs = await getUserPrefs(kv, uid);
  const now = nowIso || new Date().toISOString();
  const allowedPerms = new Set(['default', 'granted', 'denied', 'unsupported']);
  const perm = allowedPerms.has(permission) ? permission : (prefs.pushDevice.permission || 'default');

  // Browser push can ONLY activate after explicit individual opt-in gesture AND granted browser permission.
  const canEnable = Boolean(enabled === true && explicitGesture === true && perm === 'granted');
  const wasEnabled = Boolean(prefs.pushDevice.enabled);

  prefs.pushDevice = {
    enabled: canEnable,
    permission: perm,
    updatedAt: now,
    revokedAt: !canEnable && (wasEnabled || enabled === false) ? now : prefs.pushDevice.revokedAt,
  };
  await setUserPrefs(kv, uid, prefs);
  return {
    prefs,
    deliveryMode: resolveDeliveryMode(prefs),
    fallbackToInApp: Boolean(enabled === true && !canEnable),
  };
}

export function sanitizeNotificationPayloads({ eventId, publisherId, publisherName, postedAt, expiresAt }) {
  const displayName = safePublicPublisherName(publisherId, publisherName);
  const genericBody =
    publisherId === 'tiffany_ai'
      ? 'Tiffany AI posted a new published pick to review.'
      : `${displayName} posted a new shared pick to review.`;

  // Strictly generic lock-screen / browser notification payload:
  // ZERO player names, prop lines, odds, stakes, balances, emails, or credentials.
  const pushPayload = Object.freeze({
    eventId,
    tag: eventId,
    title: 'COURT KINGZ',
    body: genericBody,
    reviewUrl: '/bot',
    genericOnly: true,
  });

  const inboxItem = {
    id: eventId,
    eventId,
    publisherId,
    publisherType: publisherId === 'tiffany_ai' ? 'tiffany_ai' : 'member',
    publisherName: displayName,
    title: 'New published pick to review',
    body: genericBody,
    reviewUrl: '/bot',
    createdAt: postedAt,
    expiresAt,
    unread: true,
  };

  return { pushPayload, inboxItem };
}

export async function publishPickNotificationEvent({
  publisherId,
  pick,
  kv,
  now,
  env = process.env,
  options = {},
  allowedMembers = new Set(),
  getDisplayName = id => id,
  getRecipientUser = null,
  isPublisherAllowCopy = null,
}) {
  const currentDate = now ? new Date(now) : new Date();
  const nowMs = currentDate.getTime();
  const nowIso = currentDate.toISOString();

  if (!publisherId || typeof publisherId !== 'string') {
    return { ok: false, status: 400, code: 'INVALID_PUBLISHER', error: 'Invalid publisher' };
  }
  if (publisherId !== 'tiffany_ai' && (publisherId.startsWith('demo:') || (allowedMembers.size > 0 && !allowedMembers.has(publisherId)))) {
    return { ok: false, status: 400, code: 'UNLISTED_PUBLISHER', error: 'Publisher is not an authorized member' };
  }
  if (!pick || typeof pick !== 'object') {
    return { ok: false, status: 400, code: 'INVALID_PICK', error: 'Invalid pick' };
  }
  if (pick.draft === true || pick.private === true || pick.hidden === true) {
    return { ok: false, status: 422, code: 'PRIVATE_OR_DRAFT', error: 'Private drafts and hidden slips never notify' };
  }
  if (publisherId === 'tiffany_ai' && pick.publishToMembers !== true) {
    return { ok: false, status: 422, code: 'UNPUBLISHED_TIFFANY_PICK', error: 'Tiffany pick is not published to members' };
  }
  if (publisherId !== 'tiffany_ai' && pick.shared !== true) {
    return { ok: false, status: 422, code: 'UNSHARED_MEMBER_PICK', error: 'Member pick is not marked shared' };
  }
  if (pick.allowCopy === false) {
    return { ok: false, status: 422, code: 'WITHDRAWN_PICK', error: 'Withdrawn picks never notify' };
  }
  if (publisherId !== 'tiffany_ai' && typeof isPublisherAllowCopy === 'function') {
    const allowedShare = await isPublisherAllowCopy(publisherId, pick);
    if (allowedShare === false) {
      return { ok: false, status: 422, code: 'WITHDRAWN_PICK', error: 'Publisher disabled copy/sharing' };
    }
  }
  if (pick.status !== 'PENDING') {
    return { ok: false, status: 422, code: 'NON_PENDING_PICK', error: 'Only pending published picks can notify' };
  }

  const postedAt = typeof pick.postedAt === 'string' ? pick.postedAt : null;
  const postedMs = postedAt ? Date.parse(postedAt) : NaN;
  if (!postedAt || !/T/.test(postedAt) || !Number.isFinite(postedMs) || postedMs > nowMs + 60_000) {
    return { ok: false, status: 422, code: 'INVALID_POSTED_AT', error: 'Valid non-future postedAt timestamp required' };
  }

  const legs = Array.isArray(pick.legs) ? pick.legs : [];
  const tipTimes = legs
    .map(l => Date.parse(l?.tipUTC || l?.tipISO || l?.expiresAt || ''))
    .filter(t => Number.isFinite(t));
  if (pick.tipUTC && Number.isFinite(Date.parse(pick.tipUTC))) {
    tipTimes.push(Date.parse(pick.tipUTC));
  }
  const earliestTip = tipTimes.length > 0 ? Math.min(...tipTimes) : postedMs + 24 * 3600 * 1000;
  const maxExpiry = postedMs + 24 * 3600 * 1000;
  const expiryMs = Math.min(earliestTip, maxExpiry);
  if (expiryMs <= nowMs) {
    return { ok: false, status: 422, code: 'EXPIRED_PUBLICATION', error: 'Expired or started game cannot notify' };
  }
  const expiresAt = new Date(expiryMs).toISOString();

  const odds = Number(pick.odds ?? pick.decimalOdds ?? 0);
  if (!Number.isFinite(odds) || odds <= 1) {
    return { ok: false, status: 422, code: 'UNVERIFIED_ODDS', error: 'Verified decimal odds > 1.0 required' };
  }

  // Deterministic stable event ID for deduplication/idempotency
  const canonicalLegs = legs.map(l => [
    String(l?.gameId || l?.game || ''),
    String(l?.player || ''),
    String(l?.market || l?.prop || ''),
    String(l?.side || ''),
    String(l?.lineNum ?? l?.line ?? ''),
  ]);
  const eventKeyData = [
    publisherId,
    pick.kind || 'pick',
    pick.canonicalKey || pick.id || JSON.stringify(canonicalLegs),
    postedAt,
    pick.level ?? pick.day ?? null,
  ];
  const eventId = 'pne_' + createHash('sha256').update(JSON.stringify(eventKeyData)).digest('hex').slice(0, 32);

  const eventStorageKey = 'pick-notify/event/' + eventId;
  const existingEvent = await kv.get(eventStorageKey);
  if (existingEvent) {
    const existingReceipts = (await kv.get('pick-notify/event-receipts/' + eventId)) || [];
    return { ok: true, eventId, duplicate: true, deliveredCount: 0, receipts: existingReceipts };
  }

  // Per-publisher rate limit (default 6 new publications per hour)
  const rateLimitKey = 'pick-notify/ratelimit/' + publisherId;
  const windowMs = Number(options.rateLimitWindowMs) > 0 ? Number(options.rateLimitWindowMs) : 3600 * 1000;
  const maxEventsPerWindow = Number(options.maxEventsPerHour) > 0 ? Number(options.maxEventsPerHour) : 6;
  const rawTimestamps = Array.isArray((await kv.get(rateLimitKey))?.timestamps)
    ? (await kv.get(rateLimitKey)).timestamps
    : [];
  const activeTimestamps = rawTimestamps.filter(ts => nowMs - ts < windowMs);
  if (activeTimestamps.length >= maxEventsPerWindow) {
    return { ok: false, status: 429, code: 'RATE_LIMITED', error: 'Notification publish rate limit exceeded' };
  }
  activeTimestamps.push(nowMs);
  await kv.set(rateLimitKey, { timestamps: activeTimestamps });

  const rawPublisherName = publisherId === 'tiffany_ai' ? 'Tiffany AI' : await getDisplayName(publisherId);
  const { pushPayload, inboxItem } = sanitizeNotificationPayloads({
    eventId,
    publisherId,
    publisherName: rawPublisherName,
    postedAt,
    expiresAt,
  });

  const eventRecord = {
    eventId,
    publisherId,
    publisherName: inboxItem.publisherName,
    postedAt,
    expiresAt,
    reviewUrl: '/bot',
    createdAt: nowIso,
  };
  await kv.set(eventStorageKey, eventRecord);

  const eventsIndex = (await kv.get('pick-notify/events-index')) || [];
  if (!eventsIndex.includes(eventId)) {
    await kv.set('pick-notify/events-index', [eventId, ...eventsIndex].slice(0, 500));
  }

  const indexedSubscribers = (await kv.get('pick-notify/subscribers-index')) || [];
  const candidateRecipients = Array.isArray(options.recipientIds)
    ? [...new Set(options.recipientIds)]
    : [...new Set([...indexedSubscribers, ...allowedMembers])];

  const isTestMode = Boolean(
    options.testMode === true ||
      env?.NODE_ENV === 'test' ||
      env?.BLA_TEST_NOW
  );

  const receipts = [];
  let deliveredCount = 0;

  for (const recipientId of candidateRecipients) {
    if (!recipientId || recipientId === publisherId) continue;

    const recipientPrefs = await getUserPrefs(kv, recipientId);
    let subscribed = false;
    let subSince = null;
    if (publisherId === 'tiffany_ai') {
      subscribed = Boolean(recipientPrefs.tiffany?.on && recipientPrefs.tiffany?.since);
      subSince = recipientPrefs.tiffany?.since || null;
    } else {
      const mSub = recipientPrefs.members?.[publisherId];
      subscribed = Boolean(mSub?.on && mSub?.since);
      subSince = mSub?.since || null;
    }
    if (!subscribed || !subSince) continue;
    // Never replay stale publications posted before the member opted in
    if (postedMs < Date.parse(subSince)) continue;

    const resolvedUser =
      options.recipientUsers?.[recipientId] ||
      (typeof getRecipientUser === 'function' ? await getRecipientUser(recipientId) : { id: recipientId, roles: ['member'] });

    const receiptId = 'rcpt_' + createHash('sha256').update(eventId + ':' + recipientId).digest('hex').slice(0, 20);

    if (!isEntitledMember(resolvedUser)) {
      const skipped = {
        receiptId,
        eventId,
        recipientId,
        inAppStatus: 'skipped_unentitled',
        pushStatus: 'skipped_unentitled',
        realPushSent: false,
        deliveredAt: nowIso,
      };
      receipts.push(skipped);
      continue;
    }

    const inboxKey = 'pick-notify/inbox/' + recipientId;
    const inbox = (await kv.get(inboxKey)) || [];
    if (!inbox.some(i => i.eventId === eventId)) {
      inbox.unshift({ ...inboxItem });
      await kv.set(inboxKey, inbox.slice(0, 50));
    }

    let pushStatus = 'not_opted_in_in_app_only';
    let realPushSent = false;
    const pd = recipientPrefs.pushDevice || {};

    if (pd.enabled && pd.permission === 'granted') {
      if (isTestMode) {
        // Hard test isolation: never fire real external/browser push notifications during tests
        pushStatus = 'test_isolated_dry_run';
        realPushSent = false;
      } else if (typeof options.pushTransport === 'function') {
        try {
          await options.pushTransport({ recipientId, pushPayload });
          pushStatus = 'delivered';
          realPushSent = true;
        } catch {
          pushStatus = 'transport_error_in_app_only';
        }
      } else {
        pushStatus = 'provider_unconfigured_in_app_only';
      }
    } else if (pd.permission === 'denied') {
      pushStatus = 'fallback_denied_in_app_only';
    } else if (pd.permission === 'unsupported') {
      pushStatus = 'fallback_unsupported_in_app_only';
    } else if (pd.revokedAt) {
      pushStatus = 'revoked_in_app_only';
    }

    const receipt = {
      receiptId,
      eventId,
      recipientId,
      inAppStatus: 'delivered',
      pushStatus,
      realPushSent,
      deliveredAt: nowIso,
    };
    receipts.push(receipt);
    deliveredCount += 1;

    const rcptKey = 'pick-notify/receipts/' + recipientId;
    const prevReceipts = (await kv.get(rcptKey)) || [];
    await kv.set(rcptKey, [receipt, ...prevReceipts].slice(0, 100));
  }

  await kv.set('pick-notify/event-receipts/' + eventId, receipts);
  return {
    ok: true,
    eventId,
    duplicate: false,
    deliveredCount,
    pushPayload,
    receipts,
  };
}

export function evaluateLeaderboardRowActions(row, viewerId, prefs, copyState, allowedMembers = new Set()) {
  const unconfirmedSwap = {
    enabled: false,
    label: 'Swap',
    contractConfirmed: false,
    reason: 'swap_contract_pending_admin_confirmation',
    existingSingleTargetSwitchCandidate: false,
  };

  if (!row || row.demo === true || row.unavailable === true || !row.id || String(row.id).startsWith('demo:') || !allowedMembers.has(row.id)) {
    const disabled = { enabled: false, reason: 'demo_or_unavailable' };
    return {
      copy: { ...disabled, label: 'Copy' },
      swap: unconfirmedSwap,
      bell: { ...disabled, subscribed: false, ariaPressed: 'false' },
    };
  }

  if (row.id === viewerId) {
    const selfDisabled = { enabled: false, reason: 'self_row' };
    return {
      copy: { ...selfDisabled, label: 'You' },
      swap: unconfirmedSwap,
      bell: { ...selfDisabled, subscribed: false, ariaPressed: 'false' },
    };
  }

  const isLocked = Boolean(copyState?.locked);
  const allowCopy = row.allowCopy !== false;
  const currentCopyTarget = copyState?.target || null;
  const hasUnverifiedSelection = row.quoteVerified === false || (row.publishedPick && row.publishedPick.coinEligible === false);

  let copyEval;
  if (isLocked) {
    copyEval = { enabled: false, label: 'Copy', reason: copyState?.reason || 'locked' };
  } else if (!allowCopy) {
    copyEval = { enabled: false, label: 'Copy', reason: 'sharing_off' };
  } else if (hasUnverifiedSelection) {
    copyEval = { enabled: false, label: 'Copy', reason: 'unverified_selection' };
  } else if (currentCopyTarget === row.id) {
    copyEval = { enabled: false, label: 'Copying', active: true, reason: 'already_copying_this_member' };
  } else if (currentCopyTarget && currentCopyTarget !== row.id) {
    copyEval = { enabled: false, label: 'Copy', reason: 'already_copying_other_member' };
  } else {
    copyEval = { enabled: true, label: 'Copy', reviewOnly: true, reviewUrl: '/bot' };
  }

  const existingSingleTargetSwitchCandidate = Boolean(
    currentCopyTarget && currentCopyTarget !== row.id && !isLocked && allowCopy && !hasUnverifiedSelection
  );
  const swapEval = {
    ...unconfirmedSwap,
    existingSingleTargetSwitchCandidate,
  };

  const memberSub = prefs?.members?.[row.id];
  const bellSubscribed = Boolean(memberSub?.on);
  const bellEval = {
    enabled: true,
    subscribed: bellSubscribed,
    ariaPressed: bellSubscribed ? 'true' : 'false',
    deliveryMode: resolveDeliveryMode(prefs),
  };

  return { copy: copyEval, swap: swapEval, bell: bellEval };
}

export async function executeLeaderboardRowAction(
  kv,
  viewerId,
  { action, rowId, demo, unavailable, on, quoteVerified },
  nowIso,
  allowedMembers = new Set(),
  helpers = {}
) {
  if (!viewerId || viewerId === 'guest') {
    const err = new Error('Sign in required');
    err.status = 401;
    throw err;
  }
  if (
    demo === true ||
    unavailable === true ||
    typeof rowId !== 'string' ||
    !rowId ||
    rowId.startsWith('demo:') ||
    !allowedMembers.has(rowId)
  ) {
    const err = new Error('Demo or unavailable rows cannot trigger actions.');
    err.status = 400;
    err.code = 'DEMO_OR_UNAVAILABLE_ROW';
    throw err;
  }
  if (rowId === viewerId) {
    const err = new Error('Cannot trigger leaderboard member actions on your own row.');
    err.status = 400;
    err.code = 'SELF_ROW';
    throw err;
  }

  if (action === 'toggle-bell') {
    const currentPrefs = await getUserPrefs(kv, viewerId);
    const nextOn = typeof on === 'boolean' ? on : !Boolean(currentPrefs.members?.[rowId]?.on);
    const prefs = await updateSubscription(kv, viewerId, { targetId: rowId, on: nextOn }, nowIso, allowedMembers);
    return {
      ok: true,
      action: 'toggle-bell',
      rowId,
      subscribed: Boolean(prefs.members?.[rowId]?.on),
      deliveryMode: resolveDeliveryMode(prefs),
      autoWager: false,
      autoFund: false,
    };
  }

  if (action === 'copy') {
    if (quoteVerified === false) {
      const err = new Error('Unverified quote or ineligible line cannot be staged for review.');
      err.status = 409;
      err.code = 'UNVERIFIED_SELECTION';
      err.autoWager = false;
      err.autoFund = false;
      throw err;
    }
    if (typeof helpers.isMemberAllowCopy === 'function') {
      const allowed = await helpers.isMemberAllowCopy(rowId);
      if (allowed === false) {
        const err = new Error('This member has turned off pick copying.');
        err.status = 409;
        err.code = 'COPY_DISABLED_BY_MEMBER';
        throw err;
      }
    }
    const copyState = typeof helpers.getCopyState === 'function' ? await helpers.getCopyState(viewerId) : null;
    if (copyState?.locked) {
      const err = new Error(copyState.reason || 'Locked until tomorrow');
      err.status = 409;
      err.code = 'COPY_WINDOW_LOCKED';
      throw err;
    }
    if (copyState?.target && copyState.target !== rowId) {
      const err = new Error('Already copying another member; standalone Swap behavior requires Admin contract confirmation.');
      err.status = 409;
      err.code = 'ALREADY_COPYING_OTHER_MEMBER';
      throw err;
    }
    if (typeof helpers.copyMember === 'function') {
      const copyRes = await helpers.copyMember(rowId);
      if (copyRes && typeof copyRes.status === 'number') {
        const payload = await copyRes.json().catch(() => ({}));
        if (copyRes.status >= 400) {
          const err = new Error(payload.error || 'Could not copy member picks');
          err.status = copyRes.status;
          err.code = 'COPY_REJECTED';
          throw err;
        }
        return {
          ok: true,
          action: 'copy',
          target: payload.target || rowId,
          reviewUrl: '/bot',
          autoWager: false,
          autoFund: false,
          neverPlacesBets: true,
          message: 'Following shared picks for explicit review on Bot. No Coins spent automatically.',
        };
      }
    }
    return {
      ok: true,
      action: 'copy',
      target: rowId,
      reviewUrl: '/bot',
      autoWager: false,
      autoFund: false,
      neverPlacesBets: true,
      message: 'Following shared picks for explicit review on Bot. No Coins spent automatically.',
    };
  }

  if (action === 'swap') {
    const err = new Error(
      'Standalone Swap contract is awaiting Admin confirmation; no automatic swap, wager, or funding executed.'
    );
    err.status = 409;
    err.code = 'SWAP_CONTRACT_UNCONFIRMED';
    err.autoWager = false;
    err.autoFund = false;
    throw err;
  }

  const err = new Error('Unknown leaderboard action');
  err.status = 400;
  throw err;
}

async function parseJsonBody(req, deps) {
  if (typeof deps.readBody === 'function') {
    return (await deps.readBody(req)) || {};
  }
  if (req && typeof req.json === 'function') {
    return (await req.json().catch(() => ({}))) || {};
  }
  return {};
}

export async function handlePickNotificationsApi(req, route, m, user, kv, now, env = process.env, deps = {}) {
  const jsonRes = (status, payload) => new Response(JSON.stringify(payload), { status, headers: NO_STORE_HEADERS });

  if (isGuestUser(user)) {
    return jsonRes(401, { error: 'Sign in required' });
  }
  if (!isEntitledMember(user)) {
    return jsonRes(403, { error: 'Members only' });
  }

  const allowedMembers = typeof deps.getAllowedMembers === 'function' ? await deps.getAllowedMembers() : new Set();
  const getDisplayName = deps.getDisplayName || (id => id);
  const getRecipientUser = deps.getRecipientUser || null;
  const isPublisherAllowCopy = deps.isMemberAllowCopy || null;
  const lock = typeof deps.lock === 'function' ? deps.lock : (_k, fn) => fn();
  const currentNow = now ? new Date(now) : new Date();
  const nowIso = currentNow.toISOString();
  const nowMs = currentNow.getTime();
  const subPath = String(route || '').replace(/^\/?(?:api\/)?pick-notifications\/?/, '').replace(/\/+$/, '');

  if (m === 'GET' && (subPath === '' || subPath === 'state')) {
    const prefs = await getUserPrefs(kv, user.id);
    const inboxKey = 'pick-notify/inbox/' + user.id;
    const rawInbox = (await kv.get(inboxKey)) || [];
    const validInbox = rawInbox.filter(i => !i.expiresAt || Date.parse(i.expiresAt) > nowMs);
    if (validInbox.length !== rawInbox.length) {
      await kv.set(inboxKey, validInbox);
    }
    const copyState = typeof deps.getCopyState === 'function' ? await deps.getCopyState(user.id) : null;
    return jsonRes(200, {
      prefs,
      deliveryMode: resolveDeliveryMode(prefs),
      inbox: validInbox,
      unreadCount: validInbox.filter(i => i.unread).length,
      copyState,
      pushProviderConfigured: Boolean(env?.CK_WEB_PUSH_PROVIDER_ENABLED === '1'),
      reviewUrl: '/bot',
      neverPlacesBets: true,
      swapContractConfirmed: false,
    });
  }

  if (m === 'PUT' && subPath === 'subscriptions') {
    const body = await parseJsonBody(req, deps);
    return lock('pick-notify:' + user.id, async () => {
      try {
        const prefs = await updateSubscription(kv, user.id, body, nowIso, allowedMembers);
        return jsonRes(200, { ok: true, prefs, deliveryMode: resolveDeliveryMode(prefs) });
      } catch (e) {
        return jsonRes(e.status || 400, { ok: false, error: e.message });
      }
    });
  }

  if (m === 'PUT' && subPath === 'push-device') {
    const body = await parseJsonBody(req, deps);
    return lock('pick-notify:' + user.id, async () => {
      try {
        const out = await updatePushDevice(kv, user.id, body, nowIso);
        return jsonRes(200, { ok: true, ...out });
      } catch (e) {
        return jsonRes(e.status || 400, { ok: false, error: e.message });
      }
    });
  }

  if (m === 'POST' && subPath === 'seen') {
    const body = await parseJsonBody(req, deps);
    return lock('pick-notify:' + user.id, async () => {
      const inboxKey = 'pick-notify/inbox/' + user.id;
      const inbox = ((await kv.get(inboxKey)) || []).filter(i => !i.expiresAt || Date.parse(i.expiresAt) > nowMs);
      for (const item of inbox) {
        if (!body.eventId || item.eventId === body.eventId) item.unread = false;
      }
      await kv.set(inboxKey, inbox);
      return jsonRes(200, { ok: true, unreadCount: inbox.filter(i => i.unread).length });
    });
  }

  if (m === 'POST' && subPath === 'row-actions') {
    const body = await parseJsonBody(req, deps);
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 100) : [];
    const prefs = await getUserPrefs(kv, user.id);
    const copyState = typeof deps.getCopyState === 'function' ? await deps.getCopyState(user.id) : null;
    const evaluations = {};
    for (const r of rows) {
      const key = String(r?.rowKey || r?.id || '');
      if (!key) continue;
      evaluations[key] = evaluateLeaderboardRowActions(r, user.id, prefs, copyState, allowedMembers);
    }
    return jsonRes(200, { ok: true, evaluations, copyState });
  }

  if (m === 'POST' && subPath === 'leaderboard-action') {
    const body = await parseJsonBody(req, deps);
    return lock('pick-notify:' + user.id, async () => {
      try {
        const result = await executeLeaderboardRowAction(kv, user.id, body, nowIso, allowedMembers, deps);
        return jsonRes(200, result);
      } catch (e) {
        return jsonRes(e.status || 400, {
          ok: false,
          code: e.code || 'ACTION_FAILED',
          error: e.message,
          autoWager: false,
          autoFund: false,
        });
      }
    });
  }

  if (m === 'POST' && subPath === 'publish') {
    const body = await parseJsonBody(req, deps);
    const publisherId = body.publisherId || user.id;
    const isAdmin = Array.isArray(user.roles) && user.roles.includes('admin');
    if (!isAdmin && publisherId !== user.id) {
      return jsonRes(403, { error: 'Not authorized to publish for another member' });
    }
    if (publisherId === 'tiffany_ai' && !isAdmin) {
      return jsonRes(403, { error: 'Only admin may publish Tiffany AI notifications' });
    }
    const result = await publishPickNotificationEvent({
      publisherId,
      pick: body.pick,
      kv,
      now: currentNow,
      env,
      options: body.options || {},
      allowedMembers,
      getDisplayName,
      getRecipientUser,
      isPublisherAllowCopy,
    });
    return jsonRes(result.status || 200, result);
  }

  return jsonRes(404, { error: 'Unknown pick-notifications route' });
}
