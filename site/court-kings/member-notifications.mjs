// Admin Q-NOTIFICATIONS server contract & HTTP router for COURT KINGZ.
// Preserves existing Settings AI Notifications (/api/notifications*), enforces independent opt-in
// Email (with mandatory ownership verification, single-recipient authorized transport, address-change
// & unsubscribe revocation) and Browser Push (individual browser permission) — either, both, or neither —
// across Tiffany AI, followed Leaderboard members, and AI Watching when actually published and eligible.
import { createHash, randomBytes } from 'node:crypto';

const DEFAULT_PREFS = () => ({
  tiffany: { on: false, since: null, updatedAt: null, revokedAt: null },
  aiWatching: { on: false, since: null, updatedAt: null, revokedAt: null },
  members: {},
  emailChannel: {
    enabled: false,
    verified: false,
    maskedEmail: null,
    pendingVerification: false,
    updatedAt: null,
    verifiedAt: null,
    revokedAt: null,
  },
  pushDevice: { enabled: false, permission: 'default', updatedAt: null, revokedAt: null },
});

const DEFAULT_EMAIL_PRIVATE = () => ({
  verifiedEmail: null,
  pendingEmail: null,
  verifyTokenHash: null,
  verifyExpiresAt: null,
  unsubTokenHash: null,
  unsubToken: null,
  consentVersion: 0,
});

const NO_STORE_HEADERS = Object.freeze({
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
});

const sha256Hex = val => createHash('sha256').update(String(val)).digest('hex');

export function isGuestUser(user) {
  return !user || !user.id || user.id === 'guest' || (Array.isArray(user.roles) && user.roles.includes('guest'));
}

export function isEntitledMember(user) {
  if (isGuestUser(user) || !Array.isArray(user.roles)) return false;
  return user.roles.includes('member') || user.roles.includes('admin');
}

export function normalizeNotificationEmail(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || s.length > 254) return null;
  if (!/^[^\s@<>,"';:\\]+@[^\s@<>,"';:\\]+\.[^\s@<>,"';:\\]{2,}$/.test(s)) return null;
  return s;
}

export function maskEmailAddress(email) {
  const norm = normalizeNotificationEmail(email);
  if (!norm) return null;
  const [local, domain] = norm.split('@');
  const maskedLocal =
    local.length <= 2
      ? `${local[0] || '*'}***`
      : `${local[0]}***${local[local.length - 1]}`;
  return `${maskedLocal}@${domain}`;
}

export function safeReviewPath(rawPath) {
  const s = String(rawPath || '/bot').trim();
  if (!s.startsWith('/') || s.startsWith('//') || /[\r\n\t]/.test(s)) return '/bot';
  return s;
}

export function safePublicPublisherName(publisherId, rawName) {
  if (publisherId === 'tiffany_ai') return 'Tiffany AI';
  if (publisherId === 'ai_watching') return 'AI Watching';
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
  const base = DEFAULT_PREFS();
  if (!saved || typeof saved !== 'object') return base;
  return {
    tiffany: { ...base.tiffany, ...(saved.tiffany || {}) },
    aiWatching: { ...base.aiWatching, ...(saved.aiWatching || {}) },
    members: saved.members && typeof saved.members === 'object' ? { ...saved.members } : {},
    emailChannel: { ...base.emailChannel, ...(saved.emailChannel || {}) },
    pushDevice: { ...base.pushDevice, ...(saved.pushDevice || {}) },
  };
}

async function getEmailPrivate(kv, uid) {
  const saved = await kv.get('pick-notify/email-private/' + uid);
  if (!saved || typeof saved !== 'object') return DEFAULT_EMAIL_PRIVATE();
  return { ...DEFAULT_EMAIL_PRIVATE(), ...saved };
}

async function setEmailPrivate(kv, uid, rec) {
  await kv.set('pick-notify/email-private/' + uid, rec);
  return rec;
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
  if (prefs?.aiWatching?.on) return true;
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
  const emailOn = Boolean(prefs?.emailChannel?.enabled && prefs?.emailChannel?.verified);
  const pushOn = Boolean(prefs?.pushDevice?.enabled && prefs?.pushDevice?.permission === 'granted');
  if (emailOn && pushOn) return 'email_and_browser_push';
  if (emailOn) return 'email_only';
  if (pushOn) return 'browser_push_only';
  return 'in_app_only';
}

function isTestEnvironment(env, options = {}) {
  return Boolean(
    options.testMode === true ||
      env?.NODE_ENV === 'test' ||
      env?.BLA_TEST_NOW
  );
}

async function sendSingleRecipientMail({ to, subject, text, html, meta }, kv, env, options = {}) {
  const cleanTo = normalizeNotificationEmail(to);
  if (!cleanTo) {
    return { ok: false, status: 'invalid_recipient', realEmailSent: false };
  }
  // Never allow bulk arrays, CC, or BCC
  const message = {
    to: cleanTo,
    subject: String(subject || 'COURT KINGZ Notification'),
    text: String(text || ''),
    html: String(html || ''),
  };

  if (isTestEnvironment(env, options)) {
    const captured = {
      ...meta,
      toMasked: maskEmailAddress(cleanTo),
      toRecipientHash: sha256Hex(cleanTo).slice(0, 16),
      subject: message.subject,
      text: message.text,
      html: message.html,
    };
    if (Array.isArray(options.mockMailOutbox)) {
      options.mockMailOutbox.push({ ...captured, to: cleanTo });
    }
    if (kv) {
      const box = (await kv.get('pick-notify/test-mail-outbox')) || [];
      box.unshift({ ...captured, to: cleanTo });
      await kv.set('pick-notify/test-mail-outbox', box.slice(0, 50));
    }
    return { ok: true, status: 'test_isolated_mock_sent', realEmailSent: false };
  }

  if (env?.CK_PICK_EMAIL_LIVE !== '1') {
    return { ok: false, status: 'production_gated_off', realEmailSent: false };
  }

  if (typeof options.mailTransport !== 'function') {
    return { ok: false, status: 'provider_unconfigured', realEmailSent: false };
  }

  try {
    const res = await options.mailTransport(message);
    if (res && res.ok) {
      return { ok: true, status: 'delivered', realEmailSent: true, transport: res.transport || 'authorized' };
    }
    return { ok: false, status: res?.skipped ? 'provider_unconfigured' : 'delivery_failed', realEmailSent: false };
  } catch {
    return { ok: false, status: 'delivery_failed', realEmailSent: false };
  }
}

export async function requestEmailVerification(
  kv,
  uid,
  { email },
  now,
  env = process.env,
  options = {}
) {
  const normalized = normalizeNotificationEmail(email);
  if (!normalized) {
    const err = new Error('Enter a valid email address.');
    err.status = 400;
    err.code = 'INVALID_EMAIL';
    throw err;
  }

  const currentDate = now ? new Date(now) : new Date();
  const nowMs = currentDate.getTime();
  const nowIso = currentDate.toISOString();

  const prefs = await getUserPrefs(kv, uid);
  const priv = await getEmailPrivate(kv, uid);

  // Changing or re-entering an email immediately revokes any previous consent and invalidates old tokens
  if (priv.verifyTokenHash) {
    await kv.set('pick-notify/email-verify-token/' + priv.verifyTokenHash, null);
  }
  if (priv.unsubTokenHash) {
    await kv.set('pick-notify/email-unsub-token/' + priv.unsubTokenHash, null);
  }
  const hadPriorConsent = Boolean(priv.verifiedEmail || prefs.emailChannel?.verified || prefs.emailChannel?.enabled);

  const nextConsentVersion = (Number(priv.consentVersion) || 0) + 1;
  const rawVerifyToken = randomBytes(24).toString('base64url');
  const verifyTokenHash = sha256Hex(rawVerifyToken);
  const verifyExpiresAt = nowMs + 30 * 60 * 1000;

  const nextPriv = {
    verifiedEmail: null,
    pendingEmail: normalized,
    verifyTokenHash,
    verifyExpiresAt,
    unsubTokenHash: null,
    unsubToken: null,
    consentVersion: nextConsentVersion,
  };
  await setEmailPrivate(kv, uid, nextPriv);
  await kv.set('pick-notify/email-verify-token/' + verifyTokenHash, {
    uid,
    consentVersion: nextConsentVersion,
    expiresAt: verifyExpiresAt,
  });

  prefs.emailChannel = {
    enabled: false,
    verified: false,
    maskedEmail: maskEmailAddress(normalized),
    pendingVerification: true,
    updatedAt: nowIso,
    verifiedAt: null,
    revokedAt: hadPriorConsent ? nowIso : prefs.emailChannel?.revokedAt || null,
  };
  await setUserPrefs(kv, uid, prefs);

  const siteOrigin = String(options.siteOrigin || env?.SITE_ORIGIN || 'https://court-kingz.com').replace(/\/+$/, '');
  const verifyUrl = `${siteOrigin}/settings?verifyEmailToken=${encodeURIComponent(rawVerifyToken)}`;

  const mailRes = await sendSingleRecipientMail(
    {
      to: normalized,
      subject: 'COURT KINGZ — Verify your alert email address',
      text: `Confirm ownership of this email address to enable COURT KINGZ pick review notifications:\n${verifyUrl}\n\nThis link expires in 30 minutes. If you did not request this, ignore this email.`,
      html: `<p>Confirm ownership of this email address to enable COURT KINGZ pick review notifications:</p><p><a href="${verifyUrl}">Verify email address</a></p><p>This link expires in 30 minutes. COURT KINGZ notifications open the review page only and never place or fund bets automatically.</p>`,
      meta: { kind: 'verify_ownership', uid, verifyToken: rawVerifyToken, verifyUrl, at: nowIso },
    },
    kv,
    env,
    options
  );

  return {
    ok: true,
    prefs,
    deliveryMode: resolveDeliveryMode(prefs),
    previousConsentRevoked: hadPriorConsent,
    verificationMailStatus: mailRes.status,
    realEmailSent: mailRes.realEmailSent,
  };
}

export async function verifyEmailOwnership(kv, { token, uid = null }, now) {
  const cleanToken = String(token ?? '').trim();
  if (!cleanToken || cleanToken.length < 16) {
    const err = new Error('Valid verification token required.');
    err.status = 400;
    err.code = 'INVALID_VERIFY_TOKEN';
    throw err;
  }

  const currentDate = now ? new Date(now) : new Date();
  const nowMs = currentDate.getTime();
  const nowIso = currentDate.toISOString();

  const tokenHash = sha256Hex(cleanToken);
  const lookup = await kv.get('pick-notify/email-verify-token/' + tokenHash);
  if (!lookup || !lookup.uid) {
    const err = new Error('Verification link is invalid or already used.');
    err.status = 400;
    err.code = 'INVALID_OR_USED_TOKEN';
    throw err;
  }
  if (uid && lookup.uid !== uid) {
    const err = new Error('Verification token belongs to a different account.');
    err.status = 403;
    err.code = 'TOKEN_ACCOUNT_MISMATCH';
    throw err;
  }

  const ownerUid = lookup.uid;
  const priv = await getEmailPrivate(kv, ownerUid);
  if (
    !priv.pendingEmail ||
    priv.verifyTokenHash !== tokenHash ||
    priv.consentVersion !== lookup.consentVersion ||
    !Number.isFinite(priv.verifyExpiresAt) ||
    nowMs > priv.verifyExpiresAt
  ) {
    await kv.set('pick-notify/email-verify-token/' + tokenHash, null);
    const err = new Error('Verification token expired or superseded.');
    err.status = 410;
    err.code = 'EXPIRED_VERIFY_TOKEN';
    throw err;
  }

  // Consume single-use verification token
  await kv.set('pick-notify/email-verify-token/' + tokenHash, null);

  const rawUnsubToken = randomBytes(24).toString('base64url');
  const unsubTokenHash = sha256Hex(rawUnsubToken);
  const verifiedEmail = priv.pendingEmail;

  await setEmailPrivate(kv, ownerUid, {
    verifiedEmail,
    pendingEmail: null,
    verifyTokenHash: null,
    verifyExpiresAt: null,
    unsubTokenHash,
    unsubToken: rawUnsubToken,
    consentVersion: priv.consentVersion,
  });
  await kv.set('pick-notify/email-unsub-token/' + unsubTokenHash, {
    uid: ownerUid,
    consentVersion: priv.consentVersion,
  });

  const prefs = await getUserPrefs(kv, ownerUid);
  prefs.emailChannel = {
    enabled: true,
    verified: true,
    maskedEmail: maskEmailAddress(verifiedEmail),
    pendingVerification: false,
    updatedAt: nowIso,
    verifiedAt: nowIso,
    revokedAt: null,
  };
  await setUserPrefs(kv, ownerUid, prefs);

  return {
    ok: true,
    prefs,
    deliveryMode: resolveDeliveryMode(prefs),
  };
}

export async function setEmailChannelEnabled(kv, uid, { enabled }, nowIso) {
  if (typeof enabled !== 'boolean') {
    const err = new Error('Boolean enabled value required.');
    err.status = 400;
    throw err;
  }
  const now = nowIso || new Date().toISOString();
  const prefs = await getUserPrefs(kv, uid);
  const priv = await getEmailPrivate(kv, uid);

  if (enabled && (!prefs.emailChannel?.verified || !priv.verifiedEmail)) {
    const err = new Error('Verify email ownership before enabling email notifications.');
    err.status = 409;
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }

  prefs.emailChannel = {
    ...prefs.emailChannel,
    enabled,
    updatedAt: now,
    revokedAt: !enabled ? now : null,
  };
  await setUserPrefs(kv, uid, prefs);
  return {
    ok: true,
    prefs,
    deliveryMode: resolveDeliveryMode(prefs),
  };
}

export async function unsubscribeEmailChannel(kv, { token = null, uid = null }, nowIso) {
  const now = nowIso || new Date().toISOString();
  let targetUid = uid;

  if (token) {
    const cleanToken = String(token).trim();
    const unsubHash = sha256Hex(cleanToken);
    const lookup = await kv.get('pick-notify/email-unsub-token/' + unsubHash);
    if (!lookup || !lookup.uid) {
      const err = new Error('Unsubscribe link is invalid or already used.');
      err.status = 400;
      err.code = 'INVALID_UNSUB_TOKEN';
      throw err;
    }
    const privCheck = await getEmailPrivate(kv, lookup.uid);
    if (privCheck.unsubTokenHash !== unsubHash || privCheck.consentVersion !== lookup.consentVersion) {
      await kv.set('pick-notify/email-unsub-token/' + unsubHash, null);
      const err = new Error('Unsubscribe token was already superseded.');
      err.status = 400;
      err.code = 'SUPERSEDED_UNSUB_TOKEN';
      throw err;
    }
    targetUid = lookup.uid;
    await kv.set('pick-notify/email-unsub-token/' + unsubHash, null);
  }

  if (!targetUid) {
    const err = new Error('Unsubscribe requires a valid token or signed-in member.');
    err.status = 401;
    throw err;
  }

  const priv = await getEmailPrivate(kv, targetUid);
  if (priv.verifyTokenHash) {
    await kv.set('pick-notify/email-verify-token/' + priv.verifyTokenHash, null);
  }
  if (priv.unsubTokenHash) {
    await kv.set('pick-notify/email-unsub-token/' + priv.unsubTokenHash, null);
  }
  await setEmailPrivate(kv, targetUid, {
    verifiedEmail: null,
    pendingEmail: null,
    verifyTokenHash: null,
    verifyExpiresAt: null,
    unsubTokenHash: null,
    unsubToken: null,
    consentVersion: (Number(priv.consentVersion) || 0) + 1,
  });

  const prefs = await getUserPrefs(kv, targetUid);
  prefs.emailChannel = {
    enabled: false,
    verified: false,
    maskedEmail: null,
    pendingVerification: false,
    updatedAt: now,
    verifiedAt: null,
    revokedAt: now,
  };
  await setUserPrefs(kv, targetUid, prefs);

  return {
    ok: true,
    revoked: true,
    prefs,
    deliveryMode: resolveDeliveryMode(prefs),
  };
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
  } else if (targetId === 'ai_watching') {
    const prev = Boolean(prefs.aiWatching.on);
    prefs.aiWatching.on = on;
    prefs.aiWatching.updatedAt = now;
    if (on && !prev) {
      prefs.aiWatching.since = now;
      prefs.aiWatching.revokedAt = null;
    } else if (!on && prev) {
      prefs.aiWatching.revokedAt = now;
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

export function sanitizeNotificationPayloads({
  eventId,
  publisherId,
  publisherName,
  postedAt,
  expiresAt,
  reviewUrl = '/bot',
}) {
  const displayName = safePublicPublisherName(publisherId, publisherName);
  const safePath = safeReviewPath(reviewUrl);
  const genericBody =
    publisherId === 'tiffany_ai'
      ? 'Tiffany AI posted a new published pick to review.'
      : publisherId === 'ai_watching'
        ? 'AI Watching published a new pre-game entry to review.'
        : `${displayName} posted a new shared pick to review.`;

  // Strictly generic lock-screen / browser / email summary:
  // ZERO player names, prop lines, odds, stakes, balances, emails, or credentials.
  const pushPayload = Object.freeze({
    eventId,
    tag: eventId,
    title: 'COURT KINGZ',
    body: genericBody,
    reviewUrl: safePath,
    genericOnly: true,
  });

  const inboxItem = {
    id: eventId,
    eventId,
    publisherId,
    publisherType:
      publisherId === 'tiffany_ai'
        ? 'tiffany_ai'
        : publisherId === 'ai_watching'
          ? 'ai_watching'
          : 'member',
    publisherName: displayName,
    title: publisherId === 'ai_watching' ? 'New AI Watching entry to review' : 'New published pick to review',
    body: genericBody,
    reviewUrl: safePath,
    createdAt: postedAt,
    expiresAt,
    unread: true,
  };

  return { pushPayload, inboxItem };
}

function buildGenericReviewEmail({ siteOrigin, reviewPath, genericBody, unsubToken, eventId }) {
  const base = String(siteOrigin || 'https://court-kingz.com').replace(/\/+$/, '');
  const reviewHref = `${base}${safeReviewPath(reviewPath)}`;
  const unsubHref = unsubToken
    ? `${base}/api/pick-notifications/email/unsubscribe?token=${encodeURIComponent(unsubToken)}`
    : `${base}/settings`;

  return {
    subject: 'COURT KINGZ — New published entry ready to review',
    text: `${genericBody}\n\nOpen COURT KINGZ to review (sign-in required; never places or funds a slip automatically):\n${reviewHref}\n\nUnsubscribe from COURT KINGZ email notifications:\n${unsubHref}\nRef: ${eventId}`,
    html: `<p>${genericBody}</p><p><a href="${reviewHref}">Review on COURT KINGZ</a> (sign-in required; never places or funds a slip automatically).</p><p><a href="${unsubHref}">Unsubscribe from email alerts</a></p>`,
    reviewHref,
    unsubHref,
  };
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
  const isSpecialSource = publisherId === 'tiffany_ai' || publisherId === 'ai_watching';
  if (!isSpecialSource && (publisherId.startsWith('demo:') || (allowedMembers.size > 0 && !allowedMembers.has(publisherId)))) {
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
  if (publisherId === 'ai_watching' && pick.published !== true && pick.publishToMembers !== true) {
    return { ok: false, status: 422, code: 'UNPUBLISHED_AI_WATCHING', error: 'AI Watching entry is not published' };
  }
  if (!isSpecialSource && pick.shared !== true) {
    return { ok: false, status: 422, code: 'UNSHARED_MEMBER_PICK', error: 'Member pick is not marked shared' };
  }
  if (pick.allowCopy === false) {
    return { ok: false, status: 422, code: 'WITHDRAWN_PICK', error: 'Withdrawn picks never notify' };
  }
  if (!isSpecialSource && typeof isPublisherAllowCopy === 'function') {
    const allowedShare = await isPublisherAllowCopy(publisherId, pick);
    if (allowedShare === false) {
      return { ok: false, status: 422, code: 'WITHDRAWN_PICK', error: 'Publisher disabled copy/sharing' };
    }
  }

  if (publisherId === 'ai_watching') {
    if (pick.status && !['PENDING', 'ACTIVE', 'OPEN'].includes(String(pick.status).toUpperCase())) {
      return { ok: false, status: 422, code: 'NON_ACTIVE_AI_WATCHING', error: 'Only active pre-tip AI Watching entries notify' };
    }
    const hasSubject = Boolean(pick.player || (Array.isArray(pick.legs) && pick.legs.length > 0));
    if (!hasSubject) {
      return { ok: false, status: 422, code: 'INCOMPLETE_AI_WATCHING', error: 'Eligible AI Watching subject required' };
    }
  } else {
    if (pick.status !== 'PENDING') {
      return { ok: false, status: 422, code: 'NON_PENDING_PICK', error: 'Only pending published picks can notify' };
    }
    const odds = Number(pick.odds ?? pick.decimalOdds ?? 0);
    if (!Number.isFinite(odds) || odds <= 1) {
      return { ok: false, status: 422, code: 'UNVERIFIED_ODDS', error: 'Verified decimal odds > 1.0 required' };
    }
  }

  const postedAt = typeof pick.postedAt === 'string' ? pick.postedAt : null;
  const postedMs = postedAt ? Date.parse(postedAt) : NaN;
  if (!postedAt || !/T/.test(postedAt) || !Number.isFinite(postedMs) || postedMs > nowMs + 60_000) {
    return { ok: false, status: 422, code: 'INVALID_POSTED_AT', error: 'Valid non-future postedAt timestamp required' };
  }

  const legs = Array.isArray(pick.legs) ? pick.legs : [];
  const tipTimes = legs
    .map(l => Date.parse(l?.tipUTC || l?.tipISO || l?.tipAEDT || l?.expiresAt || ''))
    .filter(t => Number.isFinite(t));
  for (const topTip of [pick.tipUTC, pick.tipISO, pick.tipAEDT, pick.expiresAt]) {
    if (topTip && Number.isFinite(Date.parse(topTip))) tipTimes.push(Date.parse(topTip));
  }
  const earliestTip = tipTimes.length > 0 ? Math.min(...tipTimes) : postedMs + 24 * 3600 * 1000;
  const maxExpiry = postedMs + 24 * 3600 * 1000;
  const expiryMs = Math.min(earliestTip, maxExpiry);
  if (expiryMs <= nowMs) {
    return { ok: false, status: 422, code: 'EXPIRED_PUBLICATION', error: 'Expired or started game cannot notify' };
  }
  const expiresAt = new Date(expiryMs).toISOString();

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
    pick.kind || (publisherId === 'ai_watching' ? 'ai_watching' : 'pick'),
    pick.canonicalKey || pick.id || JSON.stringify([pick.player || '', pick.market || '', pick.line ?? '', canonicalLegs]),
    postedAt,
    pick.level ?? pick.day ?? null,
  ];
  const eventId = 'pne_' + sha256Hex(JSON.stringify(eventKeyData)).slice(0, 32);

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

  const rawPublisherName =
    publisherId === 'tiffany_ai'
      ? 'Tiffany AI'
      : publisherId === 'ai_watching'
        ? 'AI Watching'
        : await getDisplayName(publisherId);
  const reviewPath = safeReviewPath(pick.reviewUrl || '/bot');
  const { pushPayload, inboxItem } = sanitizeNotificationPayloads({
    eventId,
    publisherId,
    publisherName: rawPublisherName,
    postedAt,
    expiresAt,
    reviewUrl: reviewPath,
  });

  const eventRecord = {
    eventId,
    publisherId,
    publisherName: inboxItem.publisherName,
    postedAt,
    expiresAt,
    reviewUrl: reviewPath,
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

  const isTestMode = isTestEnvironment(env, options);
  const siteOrigin = String(options.siteOrigin || env?.SITE_ORIGIN || 'https://court-kingz.com').replace(/\/+$/, '');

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
    } else if (publisherId === 'ai_watching') {
      subscribed = Boolean(recipientPrefs.aiWatching?.on && recipientPrefs.aiWatching?.since);
      subSince = recipientPrefs.aiWatching?.since || null;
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

    const receiptId = 'rcpt_' + sha256Hex(eventId + ':' + recipientId).slice(0, 20);

    if (!isEntitledMember(resolvedUser)) {
      receipts.push({
        receiptId,
        eventId,
        recipientId,
        inAppStatus: 'skipped_unentitled',
        emailStatus: 'skipped_unentitled',
        pushStatus: 'skipped_unentitled',
        realEmailSent: false,
        realPushSent: false,
        deliveredAt: nowIso,
      });
      continue;
    }

    // 1. In-app notification bell/inbox (deduplicated per eventId + recipientId)
    const inAppDedupKey = `pick-notify/dedup/${eventId}:${recipientId}:inapp`;
    let inAppStatus = 'duplicate_skipped';
    if (!(await kv.get(inAppDedupKey))) {
      const inboxKey = 'pick-notify/inbox/' + recipientId;
      const inbox = (await kv.get(inboxKey)) || [];
      if (!inbox.some(i => i.eventId === eventId)) {
        inbox.unshift({ ...inboxItem });
        await kv.set(inboxKey, inbox.slice(0, 50));
      }
      await kv.set(inAppDedupKey, { at: nowIso });
      inAppStatus = 'delivered';
    }

    // 2. Independent Email channel (single verified recipient only, zero bulk lists, opens review page)
    const emailDedupKey = `pick-notify/dedup/${eventId}:${recipientId}:email`;
    const ec = recipientPrefs.emailChannel || {};
    const privEmail = await getEmailPrivate(kv, recipientId);
    let emailStatus = 'not_opted_in';
    let realEmailSent = false;

    if (await kv.get(emailDedupKey)) {
      emailStatus = 'duplicate_skipped';
    } else if (ec.enabled && ec.verified && privEmail.verifiedEmail) {
      const builtEmail = buildGenericReviewEmail({
        siteOrigin,
        reviewPath,
        genericBody: pushPayload.body,
        unsubToken: privEmail.unsubToken,
        eventId,
      });
      const mailOut = await sendSingleRecipientMail(
        {
          to: privEmail.verifiedEmail,
          subject: builtEmail.subject,
          text: builtEmail.text,
          html: builtEmail.html,
          meta: {
            kind: 'pick_alert',
            eventId,
            publisherId,
            recipientId,
            reviewUrl: builtEmail.reviewHref,
            unsubUrl: builtEmail.unsubHref,
            unsubToken: privEmail.unsubToken,
            at: nowIso,
          },
        },
        kv,
        env,
        options
      );
      emailStatus = mailOut.status;
      realEmailSent = mailOut.realEmailSent;
      if (mailOut.ok) {
        await kv.set(emailDedupKey, { at: nowIso, status: emailStatus });
      }
    } else if (ec.pendingVerification && !ec.verified) {
      emailStatus = 'unverified_blocked';
    } else if (ec.revokedAt) {
      emailStatus = 'revoked';
    }

    // 3. Independent Browser Push channel (individual browser permission, deduplicated)
    const pushDedupKey = `pick-notify/dedup/${eventId}:${recipientId}:push`;
    const pd = recipientPrefs.pushDevice || {};
    let pushStatus = 'not_opted_in_in_app_only';
    let realPushSent = false;

    if (await kv.get(pushDedupKey)) {
      pushStatus = 'duplicate_skipped';
    } else if (pd.enabled && pd.permission === 'granted') {
      if (isTestMode) {
        pushStatus = 'test_isolated_dry_run';
        realPushSent = false;
        await kv.set(pushDedupKey, { at: nowIso, status: pushStatus });
      } else if (typeof options.pushTransport === 'function') {
        try {
          await options.pushTransport({ recipientId, pushPayload });
          pushStatus = 'delivered';
          realPushSent = true;
          await kv.set(pushDedupKey, { at: nowIso, status: pushStatus });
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
      inAppStatus,
      emailStatus,
      pushStatus,
      realEmailSent,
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
  const currentNow = now ? new Date(now) : new Date();
  const nowIso = currentNow.toISOString();
  const nowMs = currentNow.getTime();
  const subPath = String(route || '').replace(/^\/?(?:api\/)?pick-notifications\/?/, '').replace(/\/+$/, '');
  const lock = typeof deps.lock === 'function' ? deps.lock : (_k, fn) => fn();

  // Public token-based one-click email unsubscribe works even when signed out
  if (subPath === 'email/unsubscribe' && (m === 'POST' || m === 'GET')) {
    let token = null;
    try {
      token = new URL(req.url).searchParams.get('token');
    } catch {}
    if (!token && m === 'POST') {
      const body = await parseJsonBody(req, deps);
      token = body?.token || null;
    }
    const authedUid = !isGuestUser(user) && isEntitledMember(user) ? user.id : null;
    if (!token && !authedUid) {
      return jsonRes(401, { error: 'Unsubscribe token or signed-in member required' });
    }
    try {
      const out = await unsubscribeEmailChannel(kv, { token, uid: token ? null : authedUid }, nowIso);
      return jsonRes(200, { ok: true, revoked: true, deliveryMode: out.deliveryMode });
    } catch (e) {
      return jsonRes(e.status || 400, { ok: false, code: e.code || 'UNSUB_FAILED', error: e.message });
    }
  }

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
  const mailOptions = {
    mailTransport: deps.mailTransport || null,
    siteOrigin: deps.siteOrigin || env?.SITE_ORIGIN || 'https://court-kingz.com',
  };

  if (m === 'GET' && subPath === 'test-mail-outbox') {
    if (!isTestEnvironment(env)) {
      return jsonRes(404, { error: 'Not found' });
    }
    const outbox = (await kv.get('pick-notify/test-mail-outbox')) || [];
    return jsonRes(200, { ok: true, outbox });
  }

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
      emailLiveEnabled: Boolean(env?.CK_PICK_EMAIL_LIVE === '1'),
      pushProviderConfigured: Boolean(env?.CK_WEB_PUSH_PROVIDER_ENABLED === '1'),
      reviewUrl: '/bot',
      neverPlacesBets: true,
      swapContractConfirmed: false,
    });
  }

  if (m === 'POST' && subPath === 'email/request-verify') {
    const body = await parseJsonBody(req, deps);
    return lock('pick-notify:' + user.id, async () => {
      try {
        const out = await requestEmailVerification(kv, user.id, body, currentNow, env, mailOptions);
        return jsonRes(200, out);
      } catch (e) {
        return jsonRes(e.status || 400, { ok: false, code: e.code || 'EMAIL_VERIFY_REQUEST_FAILED', error: e.message });
      }
    });
  }

  if (m === 'POST' && subPath === 'email/verify') {
    const body = await parseJsonBody(req, deps);
    return lock('pick-notify:' + user.id, async () => {
      try {
        const out = await verifyEmailOwnership(kv, { token: body.token, uid: user.id }, currentNow);
        return jsonRes(200, out);
      } catch (e) {
        return jsonRes(e.status || 400, { ok: false, code: e.code || 'EMAIL_VERIFY_FAILED', error: e.message });
      }
    });
  }

  if (m === 'PUT' && subPath === 'email') {
    const body = await parseJsonBody(req, deps);
    return lock('pick-notify:' + user.id, async () => {
      try {
        if (typeof body.email === 'string') {
          const out = await requestEmailVerification(kv, user.id, body, currentNow, env, mailOptions);
          return jsonRes(200, out);
        }
        const out = await setEmailChannelEnabled(kv, user.id, body, nowIso);
        return jsonRes(200, out);
      } catch (e) {
        return jsonRes(e.status || 400, { ok: false, code: e.code || 'EMAIL_UPDATE_FAILED', error: e.message });
      }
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
    if ((publisherId === 'tiffany_ai' || publisherId === 'ai_watching') && !isAdmin) {
      return jsonRes(403, { error: 'Only admin may publish Tiffany AI or AI Watching notifications' });
    }
    const result = await publishPickNotificationEvent({
      publisherId,
      pick: body.pick,
      kv,
      now: currentNow,
      env,
      options: { ...(body.options || {}), ...mailOptions },
      allowedMembers,
      getDisplayName,
      getRecipientUser,
      isPublisherAllowCopy,
    });
    return jsonRes(result.status || 200, result);
  }

  return jsonRes(404, { error: 'Unknown pick-notifications route' });
}
