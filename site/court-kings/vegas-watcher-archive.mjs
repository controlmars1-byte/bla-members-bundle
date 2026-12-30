// COURT KINGZ — Public Stat Corrections Archive (Isolated Offline / Non-Indexed Renderer)
// Routes (NOT mounted in server.mjs in this handoff; nothing goes live):
//   - /nba-stat-corrections/
//   - /nba-stat-corrections/YYYY-MM-DD/
// Strict privacy boundary: NEVER includes prop lines, picks, grades, hypotheticals, odds, or member data
// in records, HTML, URLs, or metadata. All pages carry noindex,nofollow in this handoff.

import { WATCHER_STATES } from './vegas-watcher.mjs';

export const ARCHIVE_BASE_PATH = '/nba-stat-corrections/';
export const ARCHIVE_ROBOTS_DIRECTIVE = 'noindex,nofollow';
export const ARCHIVE_RESPONSE_HEADERS = Object.freeze({
  'Content-Type': 'text/html; charset=utf-8',
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
});

export const PUBLIC_ARCHIVE_ALLOWED_FIELDS = Object.freeze([
  'nbaScheduleDate',
  'gameId',
  'gameMatchup',
  'playerId',
  'playerName',
  'team',
  'stat',
  'beforeValue',
  'afterValue',
  'netChange',
  'state',
  'policyVersion',
  'sourceName',
  'sourceTimestampLabel',
  'retrievedAtLabel',
  'confirmationBasis',
]);

export const PUBLIC_ARCHIVE_FAQ = Object.freeze([
  Object.freeze({
    question: 'What qualifies as a verified stat correction?',
    answer:
      'Only a rebounds (REB) or assists (AST) reduction confirmed under the frozen event-ledger policy — where a previously credited play event is removed, reassigned, or officially revised and accruals minus net removals reconcile to the official final box score.',
  }),
  Object.freeze({
    question: 'Why are live Watch items excluded from this archive?',
    answer:
      'In-game total fluctuations can reflect feed latency, temporary scoring entries, or later restorations. Provisional Watch items are excluded until event attribution and final score reconciliation pass.',
  }),
  Object.freeze({
    question: 'Why can records lag live broadcasts or post-game box scores?',
    answer:
      'Official NBA scorer reviews and overnight league stat corrections can occur minutes to hours after final buzzer. Entries appear only after retrieval and reconciliation under the frozen policy version.',
  }),
  Object.freeze({
    question: 'How are conflicting sources or missing event records handled?',
    answer:
      'When feeds disagree, arrive out of order without version resolution, or change totals without event attribution, the ledger fails closed to Unknown and does not publish a confirmed correction.',
  }),
  Object.freeze({
    question: 'Does a listed stat correction imply cause or betting-market interference?',
    answer:
      'No. This archive is an objective observational log of official NBA box-score revisions and asserts no cause, fault, or bookmaker involvement.',
  }),
]);

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function isValidNbaScheduleDate(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const ms = Date.parse(`${ymd}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === ymd;
}

export function formatUtcTimestampLabel(iso) {
  if (typeof iso !== 'string' || !iso.trim()) return 'Not provided by source';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Not provided by source';
  return `${new Date(ms).toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '')} UTC`;
}

export function archiveDayPath(nbaScheduleDate) {
  if (!isValidNbaScheduleDate(nbaScheduleDate)) {
    throw new Error(`Invalid NBA schedule date: ${nbaScheduleDate}`);
  }
  return `${ARCHIVE_BASE_PATH}${nbaScheduleDate}/`;
}

/**
 * Extracts strictly allowlisted public archive records for every Confirmed correction
 * (including -1 changes, regardless of whether any prop exists).
 * Explicitly strips and forbids any prop, pick, grade, hypothetical, or member fields.
 */
export function buildPublicArchiveRecords(evaluation, { nbaScheduleDate = null } = {}) {
  const ledgers = Array.isArray(evaluation?.seriesLedgers) ? evaluation.seriesLedgers : [];
  const records = [];

  for (const s of ledgers) {
    if (!s || s.state !== WATCHER_STATES.CONFIRMED || !(s.netVerifiedRemoval > 0)) continue;
    if (nbaScheduleDate && s.nbaScheduleDate !== nbaScheduleDate) continue;
    if (!s.nbaScheduleDate || !isValidNbaScheduleDate(s.nbaScheduleDate)) continue;

    const cleanRecord = Object.freeze({
      nbaScheduleDate: String(s.nbaScheduleDate),
      gameId: String(s.gameId || ''),
      gameMatchup: String(s.gameMatchup || 'NBA Game'),
      playerId: String(s.playerId || ''),
      playerName: String(s.playerName || 'NBA Player'),
      team: String(s.team || ''),
      stat: String(s.stat || '').toUpperCase(),
      beforeValue: Number(s.beforeValue),
      afterValue: Number(s.afterValue),
      netChange: -Math.abs(Number(s.netVerifiedRemoval)),
      state: 'Confirmed',
      policyVersion: String(s.policyVersion),
      sourceName: String(s.sourceName || 'unknown'),
      sourceTimestampLabel: formatUtcTimestampLabel(s.latestSourceTimestamp),
      retrievedAtLabel: formatUtcTimestampLabel(s.latestRetrievedAtUtc),
      confirmationBasis: String(s.confirmationBasis),
    });

    // Enforce strict allowlist invariant
    for (const k of Object.keys(cleanRecord)) {
      if (!PUBLIC_ARCHIVE_ALLOWED_FIELDS.includes(k)) {
        throw new Error(`Forbidden field in public archive record: ${k}`);
      }
    }
    records.push(cleanRecord);
  }

  records.sort((a, b) =>
    b.nbaScheduleDate.localeCompare(a.nbaScheduleDate)
    || a.netChange - b.netChange
    || a.playerName.localeCompare(b.playerName)
    || a.stat.localeCompare(b.stat)
  );

  return Object.freeze(records);
}

function renderFaqHtml() {
  return `<section class="vw-faq" aria-labelledby="vw-faq-heading">
  <h2 id="vw-faq-heading">Frequently Asked Questions</h2>
  ${PUBLIC_ARCHIVE_FAQ.map(item => `<details class="vw-faq-item" open>
    <summary><strong>${esc(item.question)}</strong></summary>
    <p>${esc(item.answer)}</p>
  </details>`).join('\n  ')}
</section>`;
}

function renderArchiveShell({ title, description, canonicalPath, bodyHtml }) {
  // All archive pages stay non-indexed (noindex,nofollow) in this handoff.
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="${ARCHIVE_ROBOTS_DIRECTIVE}">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="https://court-kingz.com${esc(canonicalPath)}">
</head>
<body>
  <main class="vw-archive">
    ${bodyHtml}
    ${renderFaqHtml()}
  </main>
</body>
</html>`;
}

function renderRecordsTable(records) {
  return `<table class="vw-archive-table">
  <thead>
    <tr>
      <th>NBA Date (ET)</th>
      <th>Game</th>
      <th>Player</th>
      <th>Stat</th>
      <th>Before</th>
      <th>After</th>
      <th>Net Change</th>
      <th>State</th>
      <th>Basis</th>
      <th>Policy</th>
      <th>Source</th>
      <th>Source Time</th>
      <th>Retrieved (UTC)</th>
    </tr>
  </thead>
  <tbody>
    ${records.map(r => `<tr>
      <td><a href="${esc(archiveDayPath(r.nbaScheduleDate))}">${esc(r.nbaScheduleDate)}</a></td>
      <td>${esc(r.gameMatchup)}</td>
      <td>${esc(r.playerName)}${r.team ? ` (${esc(r.team)})` : ''}</td>
      <td>${esc(r.stat)}</td>
      <td>${esc(r.beforeValue)}</td>
      <td>${esc(r.afterValue)}</td>
      <td>${esc(r.netChange)}</td>
      <td>${esc(r.state)}</td>
      <td>${esc(r.confirmationBasis)}</td>
      <td>${esc(r.policyVersion)}</td>
      <td>${esc(r.sourceName)}</td>
      <td>${esc(r.sourceTimestampLabel)}</td>
      <td>${esc(r.retrievedAtLabel)}</td>
    </tr>`).join('\n    ')}
  </tbody>
</table>`;
}

/**
 * Renders `/nba-stat-corrections/YYYY-MM-DD/` (always non-indexed in this handoff).
 * Empty days explicitly say "no verified correction recorded" + coverage status,
 * never implying none occurred.
 */
export function renderPublicArchiveDayPage(evaluation, {
  nbaScheduleDate,
  coverageStatus = 'Offline staging / shadow polling not active',
} = {}) {
  const path = archiveDayPath(nbaScheduleDate);
  const records = buildPublicArchiveRecords(evaluation, { nbaScheduleDate });

  const contentHtml = records.length === 0
    ? `<div class="vw-empty-day" data-testid="vw-archive-empty">
        <p><strong>No verified correction recorded</strong> for NBA schedule date ${esc(nbaScheduleDate)} (America/New_York).</p>
        <p class="vw-coverage">Coverage status: ${esc(coverageStatus)}. Absence of a recorded entry reflects current monitoring coverage and does not imply no correction occurred.</p>
      </div>`
    : `<p class="vw-coverage">NBA schedule date ${esc(nbaScheduleDate)} (America/New_York) · Coverage status: ${esc(coverageStatus)} · ${records.length} confirmed record(s).</p>
      ${renderRecordsTable(records)}`;

  const html = renderArchiveShell({
    title: `NBA Stat Corrections (${nbaScheduleDate}) | COURT KINGZ`,
    description: `Verified NBA rebounds and assists stat-correction records for NBA schedule date ${nbaScheduleDate} (ET). Observational log only.`,
    canonicalPath: path,
    bodyHtml: `<nav><a href="${ARCHIVE_BASE_PATH}">NBA Stat Corrections Archive</a> › ${esc(nbaScheduleDate)}</nav>
    <h1>NBA Stat Corrections — ${esc(nbaScheduleDate)} (NBA Schedule Date, ET)</h1>
    ${contentHtml}`,
  });

  return Object.freeze({
    path,
    headers: ARCHIVE_RESPONSE_HEADERS,
    robots: ARCHIVE_ROBOTS_DIRECTIVE,
    recordCount: records.length,
    records,
    html,
  });
}

/**
 * Renders `/nba-stat-corrections/` index page (always non-indexed in this handoff).
 */
export function renderPublicArchiveIndexPage(evaluation, {
  coverageStatus = 'Offline staging / shadow polling not active',
} = {}) {
  const records = buildPublicArchiveRecords(evaluation);
  const contentHtml = records.length === 0
    ? `<div class="vw-empty-day" data-testid="vw-archive-empty">
        <p><strong>No verified correction recorded</strong> in the current archive window.</p>
        <p class="vw-coverage">Coverage status: ${esc(coverageStatus)}. Absence of a recorded entry reflects current monitoring coverage and does not imply no correction occurred.</p>
      </div>`
    : `<p class="vw-coverage">All dates keyed to NBA schedule date (America/New_York) · Coverage status: ${esc(coverageStatus)} · ${records.length} confirmed record(s).</p>
      ${renderRecordsTable(records)}`;

  const html = renderArchiveShell({
    title: 'NBA Stat Corrections Archive (REB & AST) | COURT KINGZ',
    description: 'Verified NBA rebounds and assists stat-correction log. Observational data only; no prop lines or causal claims.',
    canonicalPath: ARCHIVE_BASE_PATH,
    bodyHtml: `<h1>NBA Stat Corrections Archive (Rebounds &amp; Assists)</h1>
    ${contentHtml}`,
  });

  return Object.freeze({
    path: ARCHIVE_BASE_PATH,
    headers: ARCHIVE_RESPONSE_HEADERS,
    robots: ARCHIVE_ROBOTS_DIRECTIVE,
    recordCount: records.length,
    records,
    html,
  });
}
