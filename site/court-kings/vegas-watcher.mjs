// COURT KINGZ — VEGAS WATCHER: LIVE STAT CORRECTIONS (Fable 5.2 Event-Backed Correction Ledger)
// Isolated, read-only offline implementation (G0–G2). Off by default; nothing goes live from this module.
// Tracks REB and AST ONLY per exact (gameId, playerId).
// ZERO writes to slips, settlement, Coins, Ladder, wagers, permissions, billing, or Top Prop Results.

export const VEGAS_WATCHER_ENABLED_DEFAULT = false;
export const VEGAS_WATCHER_POLICY_VERSION = 'vw-ledger-v1.0';
export const VEGAS_WATCHER_HEADING = 'VEGAS WATCHER — LIVE STAT CORRECTIONS';
export const VEGAS_WATCHER_DISCLAIMER =
  'Observational stat-correction ledger only — playful branding, not a claim of betting-market or bookmaker interference. Official HIT/MISS/VOID grades and hit rates remain unchanged.';
export const VEGAS_WATCHER_HYPOTHETICAL_LABEL = 'Hypothetical: stat retained. Official result unchanged.';

export const VEGAS_WATCHER_ALLOWED_STATS = new Set(['reb', 'ast']);
export const VEGAS_WATCHER_STAMP_THRESHOLD = 4;

export const LEDGER_ENTRY_TYPES = Object.freeze({
  ACCRUAL: 'ACCRUAL',
  REVISION_DOWN: 'REVISION_DOWN',
  RESTORATION: 'RESTORATION',
  UNATTRIBUTED: 'UNATTRIBUTED',
});

export const WATCHER_STATES = Object.freeze({
  NONE: 'None',
  WATCH: 'Watch',
  CONFIRMED: 'Confirmed',
  RESTORED: 'Restored',
  UNKNOWN: 'Unknown',
});

export const CONFIRMATION_BASIS = Object.freeze({
  EVENT_LEDGER: 'EVENT_LEDGER',
  TOTALS_ONLY: 'TOTALS_ONLY',
  UNCONFIRMED: 'UNCONFIRMED',
});

// Pure portable SHA-256 (works identically in Node.js and browser ES modules with zero dependencies)
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(n, x) {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(input) {
  const str = typeof input === 'string' ? input : JSON.stringify(input ?? '');
  const bytes = new TextEncoder().encode(str);
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t += 1) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t += 1) {
      const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
      const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t += 1) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[t] + w[t]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map(x => x.toString(16).padStart(8, '0')).join('');
}

function normStr(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

export function normalizeTrackedStat(v) {
  const s = String(v || '').trim().toLowerCase();
  if (s === 'reb' || s === 'rebound' || s === 'rebounds') return 'reb';
  if (s === 'ast' || s === 'assist' || s === 'assists') return 'ast';
  return null;
}

function parseIsoMs(v) {
  if (typeof v !== 'string' || !v.trim()) return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

function escHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

export function createVegasWatcherStore() {
  return Object.freeze({
    rawObservations: Object.freeze([]),
    pollFailures: Object.freeze([]),
  });
}

function normalizeEventEvidence(ev, index) {
  if (!ev || typeof ev !== 'object') return null;
  const rawType = String(ev.entryType || ev.type || '').trim().toUpperCase();
  const entryType = LEDGER_ENTRY_TYPES[rawType] || LEDGER_ENTRY_TYPES.UNATTRIBUTED;
  const amountNum = Number(ev.amount);
  const amount = Number.isInteger(amountNum) && amountNum > 0 ? amountNum : null;
  return Object.freeze({
    entryType,
    entryId: normStr(ev.entryId) || `ev-entry-${index}`,
    eventId: normStr(ev.eventId),
    linkedRevisionId: normStr(ev.linkedRevisionId),
    amount,
    reason: normStr(ev.reason) || null,
    verified: ev.verified !== false,
  });
}

/**
 * Appends a single raw observation immutably. Never deletes duplicates; duplicates
 * collapse at the ledger layer by idempotencyKey. Null values are NEVER coerced to zero.
 */
export function appendRawObservation(store = createVegasWatcherStore(), raw = {}) {
  const existing = Array.isArray(store?.rawObservations) ? store.rawObservations : [];
  const failures = Array.isArray(store?.pollFailures) ? store.pollFailures : [];

  const gameId = normStr(raw.gameId);
  const playerId = normStr(raw.playerId);
  const stat = normalizeTrackedStat(raw.stat);
  const source = normStr(raw.source)?.toLowerCase() || 'unknown_source';
  const endpoint = normStr(raw.endpoint) || '/unknown';
  const period = Number.isInteger(raw.period) && raw.period >= 0 ? raw.period : null;
  const sourceTimestamp = normStr(raw.sourceTimestamp);
  const sourceVersion = Number.isInteger(raw.sourceVersion) ? raw.sourceVersion : (Number.isInteger(raw.sequence) ? raw.sequence : null);
  const retrievedAtUtc = normStr(raw.retrievedAtUtc) || '1970-01-01T00:00:00.000Z';

  // Missing values: null is NOT zero!
  let observedTotal = null;
  if (raw.observedTotal !== null && raw.observedTotal !== undefined && raw.observedTotal !== '') {
    const n = Number(raw.observedTotal);
    if (Number.isInteger(n) && n >= 0) observedTotal = n;
  }

  const normalizedEvents = Array.isArray(raw.events)
    ? Object.freeze(raw.events.map((e, idx) => normalizeEventEvidence(e, idx)).filter(Boolean))
    : null;

  const canonicalPayload = JSON.stringify({
    gameId,
    playerId,
    stat,
    observedTotal,
    source,
    endpoint,
    period,
    sourceTimestamp,
    sourceVersion,
    isOfficialFinal: Boolean(raw.isOfficialFinal),
    events: normalizedEvents,
  });
  const payloadHash = normStr(raw.payloadHash) || sha256Hex(canonicalPayload);
  const idempotencyKey = normStr(raw.idempotencyKey)
    || `${source}|${endpoint}|${gameId ?? 'unmapped-game'}|${playerId ?? 'unmapped-player'}|${stat ?? 'untracked'}|${sourceVersion ?? 'no-seq'}|${sourceTimestamp ?? 'no-ts'}|${payloadHash}`;

  const record = Object.freeze({
    observationIndex: existing.length,
    idempotencyKey,
    gameId,
    nbaScheduleDate: normStr(raw.nbaScheduleDate) || null,
    gameMatchup: normStr(raw.gameMatchup) || null,
    playerId,
    playerName: normStr(raw.playerName) || null,
    team: normStr(raw.team) || null,
    playerMapped: Boolean(gameId && playerId && raw.playerMapped !== false),
    stat,
    rawStat: normStr(raw.stat),
    observedTotal,
    source,
    endpoint,
    period,
    sourceTimestamp,
    sourceTsMs: parseIsoMs(sourceTimestamp),
    sourceVersion,
    retrievedAtUtc,
    retrievedAtMs: parseIsoMs(retrievedAtUtc),
    payloadHash,
    isOfficialFinal: raw.isOfficialFinal === true,
    events: normalizedEvents,
  });

  return Object.freeze({
    rawObservations: Object.freeze([...existing, record]),
    pollFailures: failures,
  });
}

/**
 * Ingests a provider poll response. Fails closed on HTTP 429, timeout, or 5xx/network outage:
 * records an immutable transport failure entry and invents ZERO observations or state transitions.
 */
export function ingestPollBatch(store = createVegasWatcherStore(), pollResult = {}) {
  const existing = Array.isArray(store?.rawObservations) ? store.rawObservations : [];
  const failures = Array.isArray(store?.pollFailures) ? store.pollFailures : [];

  const status = Number(pollResult?.status ?? 0);
  const failed = !pollResult
    || pollResult.ok !== true
    || pollResult.timeout === true
    || Boolean(pollResult.error)
    || status === 429
    || status >= 400
    || status === 0;

  if (failed) {
    const failureEntry = Object.freeze({
      failureIndex: failures.length,
      source: normStr(pollResult?.source) || 'unknown_source',
      endpoint: normStr(pollResult?.endpoint) || '/unknown',
      status: Number.isFinite(status) ? status : 0,
      timeout: Boolean(pollResult?.timeout),
      error: normStr(pollResult?.error) || (status === 429 ? 'rate_limited_429' : 'provider_unavailable'),
      retrievedAtUtc: normStr(pollResult?.retrievedAtUtc) || '1970-01-01T00:00:00.000Z',
      failClosed: true,
    });
    return Object.freeze({
      rawObservations: existing,
      pollFailures: Object.freeze([...failures, failureEntry]),
    });
  }

  let nextStore = store;
  for (const obs of Array.isArray(pollResult.observations) ? pollResult.observations : []) {
    nextStore = appendRawObservation(nextStore, {
      source: pollResult.source,
      endpoint: pollResult.endpoint,
      retrievedAtUtc: pollResult.retrievedAtUtc,
      ...obs,
    });
  }
  return nextStore;
}

/**
 * Evaluates the event-backed Correction Ledger for a single (gameId, playerId, stat) series.
 * Replaces peak-minus-final with explicit ACCRUAL / REVISION_DOWN / RESTORATION / UNATTRIBUTED entries
 * and enforces the reconciliation check: accruals - netVerifiedRemoval === officialFinalValue.
 */
export function evaluatePlayerStatLedger(seriesObservations = [], options = {}) {
  const policyVersion = normStr(options.policyVersion) || VEGAS_WATCHER_POLICY_VERSION;
  const allowTotalsOnlyFallback = options.allowTotalsOnlyFallback === true; // strictly false by default

  const ledgerEntries = [];
  const stateTransitions = [];
  const auditNotes = [];
  const revisionById = new Map();

  let currentState = WATCHER_STATES.NONE;
  let confirmationBasis = CONFIRMATION_BASIS.UNCONFIRMED;
  function transitionTo(nextState, reason, timestampUtc, extra = {}) {
    if (currentState !== nextState || extra.forceLog) {
      stateTransitions.push(Object.freeze({
        fromState: currentState,
        toState: nextState,
        reason,
        timestampUtc: timestampUtc || '1970-01-01T00:00:00.000Z',
        policyVersion,
        ...extra,
      }));
      currentState = nextState;
    }
  }

  const seenIdempotencyKeys = new Set();
  const latestVersionBySource = new Map();
  const latestSourceTsBySource = new Map();
  const valueAtSourceVersion = new Map();
  const officialFinalsBySource = new Map();

  let collapsedDuplicates = 0;
  let ignoredOutOfOrder = 0;
  let totalAccruals = 0;
  let grossRevisionDown = 0;
  let linkedRestorations = 0;

  let lastValidTotal = null;
  let officialFinalValue = null;
  let hasUnattributed = false;
  let hasConflict = false;
  let hasUnmapped = false;
  let hasNullAfterStart = false;

  // Totals-only tracking (used ONLY if allowTotalsOnlyFallback === true and zero event entries exist)
  let sawTotalsOnlyDrop = false;
  let totalsOnlyBaselineBeforeDrop = null;
  let totalsOnlyLowestAfterDrop = null;
  let sawRiseAfterTotalsOnlyDrop = false;
  let usedEventLedger = false;

  let meta = {
    gameId: null,
    nbaScheduleDate: null,
    gameMatchup: null,
    playerId: null,
    playerName: null,
    team: null,
    stat: null,
    sourceName: null,
    latestSourceTimestamp: null,
    latestRetrievedAtUtc: null,
  };

  for (const obs of seriesObservations) {
    if (!obs) continue;
    const tsUtc = obs.retrievedAtUtc || obs.sourceTimestamp || '1970-01-01T00:00:00.000Z';

    meta = {
      gameId: meta.gameId || obs.gameId,
      nbaScheduleDate: meta.nbaScheduleDate || obs.nbaScheduleDate,
      gameMatchup: meta.gameMatchup || obs.gameMatchup,
      playerId: meta.playerId || obs.playerId,
      playerName: meta.playerName || obs.playerName,
      team: meta.team || obs.team,
      stat: meta.stat || obs.stat,
      sourceName: obs.source || meta.sourceName,
      latestSourceTimestamp: obs.sourceTimestamp ?? meta.latestSourceTimestamp,
      latestRetrievedAtUtc: obs.retrievedAtUtc || meta.latestRetrievedAtUtc,
    };

    if (!VEGAS_WATCHER_ALLOWED_STATS.has(obs.stat)) {
      auditNotes.push(Object.freeze({ type: 'untracked_stat_ignored', rawStat: obs.rawStat, timestampUtc: tsUtc }));
      continue;
    }

    // 1. Collapse duplicates at the ledger layer by idempotency key (never deleting raw observations)
    if (seenIdempotencyKeys.has(obs.idempotencyKey)) {
      collapsedDuplicates += 1;
      auditNotes.push(Object.freeze({
        type: 'duplicate_collapsed',
        idempotencyKey: obs.idempotencyKey,
        timestampUtc: tsUtc,
      }));
      continue;
    }
    seenIdempotencyKeys.add(obs.idempotencyKey);

    // 2. Unmapped player or game -> fail closed to Unknown
    if (!obs.playerMapped || !obs.gameId || !obs.playerId) {
      hasUnmapped = true;
      transitionTo(WATCHER_STATES.UNKNOWN, 'unmapped_player_or_game', tsUtc);
      continue;
    }

    // 3. Out-of-order / conflicting version checks per source
    const src = obs.source || 'unknown_source';
    if (obs.sourceVersion !== null) {
      const svKey = `${src}|${obs.sourceVersion}`;
      if (valueAtSourceVersion.has(svKey) && valueAtSourceVersion.get(svKey) !== obs.observedTotal) {
        hasConflict = true;
        transitionTo(WATCHER_STATES.UNKNOWN, 'conflicting_same_source_version', tsUtc);
        continue;
      }
      if (obs.observedTotal !== null) valueAtSourceVersion.set(svKey, obs.observedTotal);

      const prevVer = latestVersionBySource.get(src);
      if (prevVer !== undefined && obs.sourceVersion < prevVer) {
        ignoredOutOfOrder += 1;
        auditNotes.push(Object.freeze({
          type: 'late_out_of_order_ignored',
          source: src,
          sourceVersion: obs.sourceVersion,
          latestSourceVersion: prevVer,
          timestampUtc: tsUtc,
        }));
        continue;
      }
      latestVersionBySource.set(src, obs.sourceVersion);
    } else if (obs.sourceTsMs !== null) {
      const prevTs = latestSourceTsBySource.get(src);
      if (prevTs !== undefined && obs.sourceTsMs < prevTs) {
        ignoredOutOfOrder += 1;
        auditNotes.push(Object.freeze({
          type: 'late_out_of_order_timestamp_ignored',
          source: src,
          sourceTimestamp: obs.sourceTimestamp,
          timestampUtc: tsUtc,
        }));
        continue;
      }
      latestSourceTsBySource.set(src, obs.sourceTsMs);
    }

    // 4. Missing / null observed value -> NEVER zero, NEVER Confirmed
    if (obs.observedTotal === null) {
      hasNullAfterStart = true;
      auditNotes.push(Object.freeze({ type: 'null_observed_value', source: src, timestampUtc: tsUtc }));
      if (obs.isOfficialFinal || currentState !== WATCHER_STATES.WATCH) {
        transitionTo(WATCHER_STATES.UNKNOWN, 'null_observed_value', tsUtc);
      }
      continue;
    }

    // 5. Cross-source conflict check on official finals or simultaneous period/version
    if (obs.isOfficialFinal) {
      officialFinalsBySource.set(src, obs.observedTotal);
      const distinctFinalValues = new Set(officialFinalsBySource.values());
      if (distinctFinalValues.size > 1 && (!obs.events || obs.events.length === 0)) {
        hasConflict = true;
        transitionTo(WATCHER_STATES.UNKNOWN, 'conflicting_official_finals', tsUtc);
        continue;
      }
      officialFinalValue = obs.observedTotal;
    }

    // 6. Initial baseline observation
    if (lastValidTotal === null) {
      if (Array.isArray(obs.events) && obs.events.length > 0) {
        usedEventLedger = true;
        let stepSum = 0;
        for (const ev of obs.events) {
          if (ev.entryType === LEDGER_ENTRY_TYPES.ACCRUAL && ev.amount && ev.eventId) {
            totalAccruals += ev.amount;
            stepSum += ev.amount;
            ledgerEntries.push(Object.freeze({
              entryType: LEDGER_ENTRY_TYPES.ACCRUAL,
              entryId: ev.entryId,
              eventId: ev.eventId,
              amount: ev.amount,
              beforeValue: stepSum - ev.amount,
              afterValue: stepSum,
              timestampUtc: tsUtc,
            }));
          } else {
            hasUnattributed = true;
            ledgerEntries.push(Object.freeze({
              entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
              entryId: ev.entryId,
              amount: ev.amount,
              reason: 'invalid_initial_event',
              timestampUtc: tsUtc,
            }));
          }
        }
        if (stepSum !== obs.observedTotal) {
          hasUnattributed = true;
          ledgerEntries.push(Object.freeze({
            entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
            entryId: `unattr-init-${obs.observationIndex}`,
            amount: Math.abs(obs.observedTotal - stepSum),
            reason: 'initial_event_sum_mismatch',
            timestampUtc: tsUtc,
          }));
        }
      } else {
        // Seed initial credited baseline accrual for observed starting cumulative total
        totalAccruals += obs.observedTotal;
        if (obs.observedTotal > 0) {
          ledgerEntries.push(Object.freeze({
            entryType: LEDGER_ENTRY_TYPES.ACCRUAL,
            entryId: `baseline-accrual-${obs.observationIndex}`,
            eventId: 'baseline_credited_plays',
            amount: obs.observedTotal,
            beforeValue: 0,
            afterValue: obs.observedTotal,
            timestampUtc: tsUtc,
          }));
        }
      }
      lastValidTotal = obs.observedTotal;
      if (hasUnattributed || hasConflict || hasUnmapped) {
        transitionTo(WATCHER_STATES.UNKNOWN, 'unattributed_initial_state', tsUtc);
      }
      continue;
    }

    // 7. Subsequent cumulative changes
    const delta = obs.observedTotal - lastValidTotal;
    const hasExplicitEvents = Array.isArray(obs.events) && obs.events.length > 0;

    if (hasExplicitEvents) {
      usedEventLedger = true;
      let runningValue = lastValidTotal;
      let expectedDelta = 0;

      for (const ev of obs.events) {
        if (!ev.amount) {
          hasUnattributed = true;
          ledgerEntries.push(Object.freeze({
            entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
            entryId: ev.entryId,
            amount: null,
            reason: 'missing_event_amount',
            timestampUtc: tsUtc,
          }));
          continue;
        }

        if (ev.entryType === LEDGER_ENTRY_TYPES.ACCRUAL) {
          if (!ev.eventId) {
            hasUnattributed = true;
            ledgerEntries.push(Object.freeze({
              entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
              entryId: ev.entryId,
              amount: ev.amount,
              reason: 'accrual_missing_play_event_id',
              timestampUtc: tsUtc,
            }));
          } else {
            const beforeVal = runningValue;
            runningValue += ev.amount;
            expectedDelta += ev.amount;
            totalAccruals += ev.amount;
            ledgerEntries.push(Object.freeze({
              entryType: LEDGER_ENTRY_TYPES.ACCRUAL,
              entryId: ev.entryId,
              eventId: ev.eventId,
              amount: ev.amount,
              beforeValue: beforeVal,
              afterValue: runningValue,
              timestampUtc: tsUtc,
            }));
          }
        } else if (ev.entryType === LEDGER_ENTRY_TYPES.REVISION_DOWN) {
          if (!ev.eventId && !ev.reason) {
            hasUnattributed = true;
            ledgerEntries.push(Object.freeze({
              entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
              entryId: ev.entryId,
              amount: ev.amount,
              reason: 'revision_down_missing_evidence',
              timestampUtc: tsUtc,
            }));
          } else {
            const beforeVal = runningValue;
            runningValue -= ev.amount;
            expectedDelta -= ev.amount;
            grossRevisionDown += ev.amount;
            const revRecord = {
              entryType: LEDGER_ENTRY_TYPES.REVISION_DOWN,
              entryId: ev.entryId,
              eventId: ev.eventId,
              amount: ev.amount,
              remainingRemoved: ev.amount,
              beforeValue: beforeVal,
              afterValue: runningValue,
              reason: ev.reason,
              verified: ev.verified !== false,
              timestampUtc: tsUtc,
            };
            revisionById.set(ev.entryId, revRecord);
            if (ev.eventId && !revisionById.has(`event:${ev.eventId}`)) {
              revisionById.set(`event:${ev.eventId}`, revRecord);
            }
            ledgerEntries.push(Object.freeze({ ...revRecord }));
          }
        } else if (ev.entryType === LEDGER_ENTRY_TYPES.RESTORATION) {
          const targetRev = (ev.linkedRevisionId && revisionById.get(ev.linkedRevisionId))
            || (ev.eventId && revisionById.get(`event:${ev.eventId}`))
            || null;
          if (!targetRev || targetRev.remainingRemoved < ev.amount) {
            hasUnattributed = true;
            ledgerEntries.push(Object.freeze({
              entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
              entryId: ev.entryId,
              amount: ev.amount,
              reason: 'unlinked_or_excess_restoration',
              timestampUtc: tsUtc,
            }));
          } else {
            const beforeVal = runningValue;
            runningValue += ev.amount;
            expectedDelta += ev.amount;
            targetRev.remainingRemoved -= ev.amount;
            linkedRestorations += ev.amount;
            ledgerEntries.push(Object.freeze({
              entryType: LEDGER_ENTRY_TYPES.RESTORATION,
              entryId: ev.entryId,
              eventId: ev.eventId || targetRev.eventId,
              linkedRevisionId: targetRev.entryId,
              amount: ev.amount,
              beforeValue: beforeVal,
              afterValue: runningValue,
              timestampUtc: tsUtc,
            }));
          }
        } else {
          hasUnattributed = true;
          ledgerEntries.push(Object.freeze({
            entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
            entryId: ev.entryId,
            amount: ev.amount,
            reason: ev.reason || 'unattributed_change',
            timestampUtc: tsUtc,
          }));
        }
      }

      if (expectedDelta !== delta) {
        hasUnattributed = true;
        ledgerEntries.push(Object.freeze({
          entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
          entryId: `unattr-residual-${obs.observationIndex}`,
          amount: Math.abs(delta - expectedDelta),
          reason: 'event_delta_mismatch_with_observed_total',
          timestampUtc: tsUtc,
        }));
      }
    } else if (delta < 0) {
      // Drop in cumulative total with NO event-level evidence
      if (!sawTotalsOnlyDrop) {
        sawTotalsOnlyDrop = true;
        totalsOnlyBaselineBeforeDrop = lastValidTotal;
        totalsOnlyLowestAfterDrop = obs.observedTotal;
      } else {
        totalsOnlyLowestAfterDrop = Math.min(totalsOnlyLowestAfterDrop, obs.observedTotal);
      }
      transitionTo(WATCHER_STATES.WATCH, 'mapped_total_dropped_awaiting_verification', tsUtc);
    } else if (delta > 0) {
      // Total rose with NO event evidence
      if (sawTotalsOnlyDrop || grossRevisionDown > 0) {
        sawRiseAfterTotalsOnlyDrop = true;
        hasUnattributed = true;
        ledgerEntries.push(Object.freeze({
          entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
          entryId: `unattr-rise-${obs.observationIndex}`,
          amount: delta,
          reason: 'post_drop_rise_without_event_evidence',
          timestampUtc: tsUtc,
        }));
      } else {
        // Pre-drop live box-score upward increase without active watch/revision:
        // Note: if event ledger isn't active yet, track baseline accruals while total only rises monotonically.
        totalAccruals += delta;
        ledgerEntries.push(Object.freeze({
          entryType: LEDGER_ENTRY_TYPES.ACCRUAL,
          entryId: `monotonic-accrual-${obs.observationIndex}`,
          eventId: 'monotonic_pre_drop_box_accrual',
          amount: delta,
          beforeValue: lastValidTotal,
          afterValue: obs.observedTotal,
          timestampUtc: tsUtc,
        }));
      }
    }

    lastValidTotal = obs.observedTotal;

    // Evaluate state after this accepted observation
    const currentNetEventRemoval = Math.max(0, grossRevisionDown - linkedRestorations);
    const hasUnverifiedRevision = [...revisionById.values()]
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .some(r => r.remainingRemoved > 0 && !r.verified);

    if (hasConflict || hasUnmapped || hasUnattributed) {
      confirmationBasis = CONFIRMATION_BASIS.UNCONFIRMED;
      transitionTo(WATCHER_STATES.UNKNOWN, 'missing_conflicting_or_unattributed_evidence', tsUtc);
    } else if (usedEventLedger) {
      // Reconciliation check: accruals minus net removals must equal current/final total
      const expectedTotal = totalAccruals - currentNetEventRemoval;
      const targetToMatch = officialFinalValue !== null ? officialFinalValue : lastValidTotal;
      if (expectedTotal !== targetToMatch) {
        confirmationBasis = CONFIRMATION_BASIS.UNCONFIRMED;
        transitionTo(WATCHER_STATES.UNKNOWN, 'reconciliation_mismatch_accruals_minus_removals', tsUtc);
      } else if (grossRevisionDown > 0 && currentNetEventRemoval === 0) {
        confirmationBasis = CONFIRMATION_BASIS.EVENT_LEDGER;
        transitionTo(WATCHER_STATES.RESTORED, 'linked_restoration_brought_net_to_zero', tsUtc);
      } else if (currentNetEventRemoval > 0) {
        if (!hasUnverifiedRevision && (obs.isOfficialFinal || officialFinalValue !== null)) {
          confirmationBasis = CONFIRMATION_BASIS.EVENT_LEDGER;
          transitionTo(WATCHER_STATES.CONFIRMED, 'verified_event_revision_down', tsUtc, {
            netVerifiedRemoval: currentNetEventRemoval,
          });
        } else {
          confirmationBasis = CONFIRMATION_BASIS.UNCONFIRMED;
          transitionTo(WATCHER_STATES.WATCH, 'provisional_revision_awaiting_final_confirmation', tsUtc);
        }
      }
    } else if (sawTotalsOnlyDrop) {
      if (obs.isOfficialFinal) {
        if (
          allowTotalsOnlyFallback
          && !sawRiseAfterTotalsOnlyDrop
          && !hasNullAfterStart
          && officialFinalValue === totalsOnlyLowestAfterDrop
        ) {
          const fallbackDrop = totalsOnlyBaselineBeforeDrop - totalsOnlyLowestAfterDrop;
          confirmationBasis = CONFIRMATION_BASIS.TOTALS_ONLY;
          transitionTo(WATCHER_STATES.CONFIRMED, 'totals_only_monotonic_drop_matched_official_final', tsUtc, {
            netVerifiedRemoval: fallbackDrop,
            confirmationBasis: CONFIRMATION_BASIS.TOTALS_ONLY,
          });
        } else {
          confirmationBasis = CONFIRMATION_BASIS.UNCONFIRMED;
          ledgerEntries.push(Object.freeze({
            entryType: LEDGER_ENTRY_TYPES.UNATTRIBUTED,
            entryId: `unattr-final-${obs.observationIndex}`,
            amount: Math.max(0, (totalsOnlyBaselineBeforeDrop ?? lastValidTotal) - lastValidTotal),
            reason: allowTotalsOnlyFallback ? 'totals_only_conditions_not_met' : 'event_evidence_required_by_policy',
            timestampUtc: tsUtc,
          }));
          transitionTo(WATCHER_STATES.UNKNOWN, 'unattributed_totals_drop_without_approved_evidence', tsUtc);
        }
      }
    }
  }

  // Final net verified removal strictly from confirmed ledger (or approved TOTALS_ONLY fallback)
  let netVerifiedRemoval = 0;
  if (currentState === WATCHER_STATES.CONFIRMED) {
    if (confirmationBasis === CONFIRMATION_BASIS.EVENT_LEDGER) {
      netVerifiedRemoval = Math.max(0, grossRevisionDown - linkedRestorations);
    } else if (confirmationBasis === CONFIRMATION_BASIS.TOTALS_ONLY) {
      netVerifiedRemoval = Math.max(0, (totalsOnlyBaselineBeforeDrop ?? 0) - (officialFinalValue ?? 0));
    }
  }

  // Final safety check on reconciliation whenever officialFinalValue is known on EVENT_LEDGER
  const reconciliationMatches = confirmationBasis === CONFIRMATION_BASIS.EVENT_LEDGER && officialFinalValue !== null
    ? (totalAccruals - netVerifiedRemoval) === officialFinalValue
    : (confirmationBasis === CONFIRMATION_BASIS.TOTALS_ONLY && officialFinalValue !== null
      ? (totalsOnlyBaselineBeforeDrop - netVerifiedRemoval) === officialFinalValue
      : null);

  if (reconciliationMatches === false) {
    transitionTo(WATCHER_STATES.UNKNOWN, 'final_reconciliation_check_failed', meta.latestRetrievedAtUtc);
    netVerifiedRemoval = 0;
    confirmationBasis = CONFIRMATION_BASIS.UNCONFIRMED;
  }

  const afterValue = officialFinalValue ?? lastValidTotal;
  const beforeValue = currentState === WATCHER_STATES.CONFIRMED && afterValue !== null
    ? afterValue + netVerifiedRemoval
    : (totalsOnlyBaselineBeforeDrop ?? (totalAccruals > 0 ? totalAccruals : afterValue));

  return Object.freeze({
    ...meta,
    state: currentState,
    policyVersion,
    confirmationBasis,
    totalAccruals,
    grossRevisionDown,
    linkedRestorations,
    netVerifiedRemoval,
    netChange: currentState === WATCHER_STATES.CONFIRMED ? -netVerifiedRemoval : 0,
    beforeValue,
    afterValue,
    officialFinalValue,
    reconciliationMatches,
    collapsedDuplicates,
    ignoredOutOfOrder,
    ledgerEntries: Object.freeze(ledgerEntries),
    stateTransitions: Object.freeze(stateTransitions),
    auditNotes: Object.freeze(auditNotes),
  });
}

function normalizePropMarket(rawMarket) {
  const m = String(rawMarket || '').trim().toLowerCase().replace(/\s+/g, '');
  if (m === 'reb' || m === 'rebounds' || m === 'rebound') return 'REB';
  if (m === 'ast' || m === 'assists' || m === 'assist') return 'AST';
  if (m === 'reb+ast' || m === 'ra' || m === 'rebounds+assists' || m === 'ast+reb') return 'REB+AST';
  return 'UNSUPPORTED';
}

/**
 * Computes the private-section-only hypothetical comparison for eligible missed props.
 * Allowed ONLY when grade === 'miss', state is Confirmed, market is REB, AST, or REB+AST,
 * and frozen original line is present. Never included in public archive outputs.
 */
export function computePrivateHypothetical(prop, playerGameLedger) {
  if (!prop || typeof prop !== 'object' || !playerGameLedger) return null;
  const grade = String(prop.grade || '').trim().toLowerCase();
  if (grade !== 'miss') return null; // excludes hit, push, void, pending

  const frozenLine = Number(prop.line);
  if (!Number.isFinite(frozenLine)) return null; // excludes missing lines

  const side = String(prop.side || 'over').trim().toLowerCase();
  if (side !== 'over') return null; // Over-side miss against retained removal

  const market = normalizePropMarket(prop.market);
  if (market === 'UNSUPPORTED') return null; // excludes PRA, PTS, PTS+REB, etc.

  const rebLedger = playerGameLedger.stats?.reb || null;
  const astLedger = playerGameLedger.stats?.ast || null;

  let officialFinal = null;
  let netRemoval = 0;

  if (market === 'REB') {
    if (!rebLedger || rebLedger.state !== WATCHER_STATES.CONFIRMED || rebLedger.officialFinalValue === null) return null;
    officialFinal = rebLedger.officialFinalValue;
    netRemoval = rebLedger.netVerifiedRemoval;
  } else if (market === 'AST') {
    if (!astLedger || astLedger.state !== WATCHER_STATES.CONFIRMED || astLedger.officialFinalValue === null) return null;
    officialFinal = astLedger.officialFinalValue;
    netRemoval = astLedger.netVerifiedRemoval;
  } else if (market === 'REB+AST') {
    if (!rebLedger || !astLedger) return null;
    if (rebLedger.state === WATCHER_STATES.UNKNOWN || astLedger.state === WATCHER_STATES.UNKNOWN) return null;
    if (rebLedger.state !== WATCHER_STATES.CONFIRMED && astLedger.state !== WATCHER_STATES.CONFIRMED) return null;
    if (rebLedger.officialFinalValue === null || astLedger.officialFinalValue === null) return null;
    officialFinal = rebLedger.officialFinalValue + astLedger.officialFinalValue;
    netRemoval = rebLedger.netVerifiedRemoval + astLedger.netVerifiedRemoval;
  }

  if (netRemoval <= 0 || officialFinal === null) return null;

  const hypotheticalTotal = officialFinal + netRemoval;
  const wouldHaveCleared = hypotheticalTotal > frozenLine;
  const wouldHavePushed = hypotheticalTotal === frozenLine;

  return Object.freeze({
    market,
    frozenOriginalLine: frozenLine,
    officialFinalValue: officialFinal,
    netVerifiedRemoval: netRemoval,
    hypotheticalTotal,
    wouldHaveCleared,
    wouldHavePushed,
    comparisonOutcome: wouldHaveCleared
      ? 'would have cleared'
      : (wouldHavePushed ? 'would have pushed' : 'would still have missed'),
    label: VEGAS_WATCHER_HYPOTHETICAL_LABEL,
  });
}

function formatFourPlusBreakdown(rebRemoved, astRemoved) {
  const parts = [];
  if (rebRemoved > 0) parts.push(`−${rebRemoved} REB`);
  if (astRemoved > 0) parts.push(`−${astRemoved} AST`);
  return parts.join(' / ');
}

/**
 * Evaluates the entire Vegas Watcher store across all games and players:
 * - Computes per-(gameId, playerId, stat) event-backed ledgers
 * - Computes per-(gameId, playerId) 4+ stamp (NEVER across players, NEVER offsetting,
 *   recomputed dynamically with STAMP_ISSUED / STAMP_REMOVED audit log)
 * - Attaches private-only linked prop summaries & hypotheticals without mutating props.
 */
export function evaluateVegasWatcherStore(store = createVegasWatcherStore(), options = {}) {
  const policyVersion = normStr(options.policyVersion) || VEGAS_WATCHER_POLICY_VERSION;
  const allowTotalsOnlyFallback = options.allowTotalsOnlyFallback === true;
  const stampThreshold = Number.isInteger(options.stampThreshold) && options.stampThreshold > 0
    ? options.stampThreshold
    : VEGAS_WATCHER_STAMP_THRESHOLD;
  const linkedProps = Array.isArray(options.linkedProps) ? options.linkedProps : [];

  const rawObservations = Array.isArray(store?.rawObservations) ? store.rawObservations : [];

  // Group raw observations by (gameId || unmapped, playerId || unmapped, stat)
  const seriesGroups = new Map();
  for (const obs of rawObservations) {
    if (!obs || !VEGAS_WATCHER_ALLOWED_STATS.has(obs.stat)) continue;
    const gKey = obs.gameId || `__unmapped_game_${obs.observationIndex}`;
    const pKey = obs.playerId || `__unmapped_player_${obs.observationIndex}`;
    const sKey = `${gKey}|${pKey}|${obs.stat}`;
    if (!seriesGroups.has(sKey)) seriesGroups.set(sKey, []);
    seriesGroups.get(sKey).push(obs);
  }

  // Compute step-by-step stamp audit history per (gameId, playerId) across chronological observations
  const pgRawObs = new Map();
  for (const obs of rawObservations) {
    if (!obs || !VEGAS_WATCHER_ALLOWED_STATS.has(obs.stat) || !obs.gameId || !obs.playerId) continue;
    const pgKey = `${obs.gameId}|${obs.playerId}`;
    if (!pgRawObs.has(pgKey)) pgRawObs.set(pgKey, []);
    pgRawObs.get(pgKey).push(obs);
  }

  const seriesLedgers = [];
  const playerGamesMap = new Map();

  for (const [, obsList] of seriesGroups) {
    const ledger = evaluatePlayerStatLedger(obsList, { policyVersion, allowTotalsOnlyFallback });
    seriesLedgers.push(ledger);

    const pgKey = `${ledger.gameId || 'unmapped'}|${ledger.playerId || 'unmapped'}`;
    if (!playerGamesMap.has(pgKey)) {
      playerGamesMap.set(pgKey, {
        gameId: ledger.gameId,
        nbaScheduleDate: ledger.nbaScheduleDate,
        gameMatchup: ledger.gameMatchup,
        playerId: ledger.playerId,
        playerName: ledger.playerName,
        team: ledger.team,
        stats: {},
      });
    }
    const pg = playerGamesMap.get(pgKey);
    pg.nbaScheduleDate = pg.nbaScheduleDate || ledger.nbaScheduleDate;
    pg.gameMatchup = pg.gameMatchup || ledger.gameMatchup;
    pg.playerName = pg.playerName || ledger.playerName;
    pg.team = pg.team || ledger.team;
    pg.stats[ledger.stat] = ledger;
  }

  const playerGames = [];
  for (const [pgKey, pg] of playerGamesMap) {
    const netRebRemoved = pg.stats.reb?.state === WATCHER_STATES.CONFIRMED ? pg.stats.reb.netVerifiedRemoval : 0;
    const netAstRemoved = pg.stats.ast?.state === WATCHER_STATES.CONFIRMED ? pg.stats.ast.netVerifiedRemoval : 0;
    const combinedNetVerifiedRemoval = netRebRemoved + netAstRemoved;
    const hasFourPlusStamp = Boolean(pg.gameId && pg.playerId && combinedNetVerifiedRemoval >= stampThreshold);

    // Reconstruct stamp issuance / removal audit log across progressive prefixes of this player/game's observations
    const stampAuditLog = [];
    const chron = pgRawObs.get(pgKey) || [];
    let wasStamped = false;
    let prevCombined = 0;
    for (let i = 0; i < chron.length; i += 1) {
      const prefix = chron.slice(0, i + 1);
      const rebPre = prefix.filter(o => o.stat === 'reb');
      const astPre = prefix.filter(o => o.stat === 'ast');
      const rNet = rebPre.length
        ? evaluatePlayerStatLedger(rebPre, { policyVersion, allowTotalsOnlyFallback }).netVerifiedRemoval
        : 0;
      const aNet = astPre.length
        ? evaluatePlayerStatLedger(astPre, { policyVersion, allowTotalsOnlyFallback }).netVerifiedRemoval
        : 0;
      const comb = rNet + aNet;
      const nowStamped = comb >= stampThreshold;
      const tsUtc = chron[i].retrievedAtUtc || chron[i].sourceTimestamp || '1970-01-01T00:00:00.000Z';
      if (!wasStamped && nowStamped) {
        stampAuditLog.push(Object.freeze({
          action: 'STAMP_ISSUED',
          previousNet: prevCombined,
          newNet: comb,
          breakdown: formatFourPlusBreakdown(rNet, aNet),
          timestampUtc: tsUtc,
        }));
      } else if (wasStamped && !nowStamped) {
        stampAuditLog.push(Object.freeze({
          action: 'STAMP_REMOVED',
          previousNet: prevCombined,
          newNet: comb,
          breakdown: formatFourPlusBreakdown(rNet, aNet) || '0 confirmed net removals',
          timestampUtc: tsUtc,
        }));
      }
      wasStamped = nowStamped;
      prevCombined = comb;
    }

    const matchingProps = pg.gameId && pg.playerId
      ? linkedProps.filter(p => normStr(p?.gameId) === pg.gameId && normStr(p?.playerId) === pg.playerId)
      : [];

    const propEvaluations = matchingProps.map(p => Object.freeze({
      propId: normStr(p.id) || null,
      market: p.market || null,
      line: Number.isFinite(Number(p.line)) ? Number(p.line) : null,
      side: p.side || 'over',
      officialGrade: p.grade || 'unknown',
      hypothetical: computePrivateHypothetical(p, pg),
    }));

    const linkedPropOutcomeStatus = matchingProps.length === 0
      ? 'no_linked_prop'
      : matchingProps.map(p => `${p.market || 'PROP'}: ${String(p.grade || 'unknown').toUpperCase()}`).join(', ');

    playerGames.push(Object.freeze({
      ...pg,
      stats: Object.freeze({ ...pg.stats }),
      netRebRemoved,
      netAstRemoved,
      combinedNetVerifiedRemoval,
      hasFourPlusStamp,
      stampBreakdown: combinedNetVerifiedRemoval > 0 ? formatFourPlusBreakdown(netRebRemoved, netAstRemoved) : '0',
      stampAuditLog: Object.freeze(stampAuditLog),
      linkedPropOutcomeStatus,
      propEvaluations: Object.freeze(propEvaluations),
    }));
  }

  const stateCounts = {
    watch: seriesLedgers.filter(s => s.state === WATCHER_STATES.WATCH).length,
    confirmed: seriesLedgers.filter(s => s.state === WATCHER_STATES.CONFIRMED).length,
    restored: seriesLedgers.filter(s => s.state === WATCHER_STATES.RESTORED).length,
    unknown: seriesLedgers.filter(s => s.state === WATCHER_STATES.UNKNOWN).length,
    fourPlusStamps: playerGames.filter(pg => pg.hasFourPlusStamp).length,
    pollFailures: Array.isArray(store?.pollFailures) ? store.pollFailures.length : 0,
  };

  return Object.freeze({
    heading: VEGAS_WATCHER_HEADING,
    disclaimer: VEGAS_WATCHER_DISCLAIMER,
    policyVersion,
    allowTotalsOnlyFallback,
    stampThreshold,
    stateCounts: Object.freeze(stateCounts),
    seriesLedgers: Object.freeze(seriesLedgers),
    playerGames: Object.freeze(playerGames),
    pollFailures: store?.pollFailures || Object.freeze([]),
  });
}

/**
 * Isolated renderer for the private bottom section of Top Prop Results.
 * Off by default (enabled = VEGAS_WATCHER_ENABLED_DEFAULT = false).
 * Leaves Top Prop Results query, layout, and stored outcomes untouched, and provides
 * a neutral placeholder slot for Gemini Neon's header/stamp art.
 */
export function renderVegasWatcherPrivateSection(evaluation, { enabled = VEGAS_WATCHER_ENABLED_DEFAULT } = {}) {
  if (!enabled || !evaluation) return '';

  const visibleItems = evaluation.playerGames.filter(pg => {
    const rState = pg.stats.reb?.state;
    const aState = pg.stats.ast?.state;
    return [rState, aState].some(st =>
      st === WATCHER_STATES.WATCH || st === WATCHER_STATES.CONFIRMED || st === WATCHER_STATES.RESTORED || st === WATCHER_STATES.UNKNOWN
    );
  });

  const rowsHtml = visibleItems.length === 0
    ? `<p class="cks-vw-empty">No live watches or verified REB/AST stat corrections recorded in this window.</p>`
    : visibleItems.map(pg => {
        const badges = [];
        for (const key of ['reb', 'ast']) {
          const s = pg.stats[key];
          if (!s || s.state === WATCHER_STATES.NONE) continue;
          const netText = s.state === WATCHER_STATES.CONFIRMED ? ` (−${s.netVerifiedRemoval} ${key.toUpperCase()})` : '';
          badges.push(`<span class="cks-vw-state is-${escHtml(s.state.toLowerCase())}">${escHtml(key.toUpperCase())}: ${escHtml(s.state)}${escHtml(netText)}</span>`);
        }
        const stampHtml = pg.hasFourPlusStamp
          ? `<div class="cks-vw-stamp-slot" data-testid="ck-vw-four-plus-stamp" data-art-slot="gemini-neon-4plus-stamp">
               <strong>VERIFIED STAT CORRECTION (${escHtml(pg.stampBreakdown)})</strong>
               <span>Linked prop: ${escHtml(pg.linkedPropOutcomeStatus)}</span>
             </div>`
          : '';
        const hyposHtml = pg.propEvaluations
          .filter(pe => pe.hypothetical)
          .map(pe => {
            const h = pe.hypothetical;
            return `<div class="cks-vw-hypothetical" data-testid="ck-vw-hypothetical">
              <span>${escHtml(h.market)} Over ${escHtml(h.frozenOriginalLine)}: final ${escHtml(h.officialFinalValue)}, retained total ${escHtml(h.hypotheticalTotal)} (${escHtml(h.comparisonOutcome)}).</span>
              <em>${escHtml(h.label)}</em>
            </div>`;
          })
          .join('');

        return `<article class="cks-vw-card" data-game-id="${escHtml(pg.gameId || '')}" data-player-id="${escHtml(pg.playerId || '')}">
          <div class="cks-vw-card-head">
            <strong>${escHtml(pg.playerName || 'Unmapped Player')}</strong>
            ${pg.gameMatchup ? `<span class="cks-neu">· ${escHtml(pg.gameMatchup)}</span>` : ''}
            <div class="cks-vw-badges">${badges.join(' ')}</div>
          </div>
          ${stampHtml}
          ${hyposHtml}
        </article>`;
      }).join('\n');

  return `<section class="cks-vegas-watcher" data-testid="ck-vegas-watcher-section">
  <header class="cks-vw-header">
    <div class="cks-vw-art-placeholder" data-testid="ck-vegas-watcher-art-slot" data-art-slot="gemini-neon-vegas-watcher-banner" aria-hidden="true"></div>
    <h3>${escHtml(VEGAS_WATCHER_HEADING)}</h3>
    <p class="cks-vw-disclaimer">${escHtml(VEGAS_WATCHER_DISCLAIMER)}</p>
  </header>
  <div class="cks-vw-list">
    ${rowsHtml}
  </div>
</section>`;
}
