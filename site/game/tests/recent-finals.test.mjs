import test from "node:test";
import assert from "node:assert/strict";
import { listRecentFinals } from "../lolnba-tv/recent-finals.js";
import { makeFinalCatalogRow } from "../tournament/tv-final-publication.js";

const now = new Date("2026-12-09T00:00:00.000Z");
const completedAt = "2026-12-01T12:00:00.000Z";
const approvedAt = "2026-12-05T01:00:00.000Z";
const cfg = { now };
const approved = (id, more = {}) => ({
  id, status: "completed", round: "final", publication: "approved-for-tv",
  completedAt, approvedAt, title: "Synthetic test final", media: "replays/" + id + ".mp4",
  verifiedHumanRacerCount: 5, ...more,
});
const catalog = (...finals) => ({ schemaVersion: 1, finals });
const racer = (i, more = {}) => ({
  racerId: "internal-" + i, kind: "human", role: "racer", verified: true, participated: true, ...more,
});

test("empty and pending catalog records never appear as public events", () => {
  assert.deepEqual(listRecentFinals(catalog(), cfg), []);
  const rows = listRecentFinals(catalog(
    approved("missing-human-count", { verifiedHumanRacerCount: undefined }),
    approved("starts-only", { status: "active" }),
    approved("semifinal", { round: "semifinal" }),
    approved("not-approved", { publication: "pending" }),
    approved("below-five", { verifiedHumanRacerCount: 4 }),
    approved("elsewhere", { media: "https://elsewhere.invalid/replays/elsewhere.mp4" }),
    approved("future", { approvedAt: "2026-12-11T01:00:00.000Z" }),
    approved("same-id"), approved("same-id"),
    approved("legal", { privateAccountId: "never-expose-this" }),
  ), cfg);
  assert.deepEqual(rows, [{ id: "legal", completedAt, title: "Synthetic test final", media: "replays/legal.mp4" }]);
});

test("show newest first, cap at twelve and reject an oversize catalog", () => {
  const records = Array.from({ length: 17 }, (_, i) => approved("final-" + i, {
    completedAt: "2026-12-" + (i > 9 ? "02" : "01") + "T01:" + String(i).padStart(2, "0") + ":00.000Z",
  }));
  const recent = listRecentFinals(catalog(...records), cfg);
  assert.equal(recent.length, 12);
  assert.equal(recent[0].id, "final-16");
  assert.equal(recent.at(-1).id, "final-5");
  assert.throws(() => listRecentFinals(catalog(...Array(257).fill(records[0])), cfg), /Invalid/);
});

test("count unique verified humans who actually raced; no slots, IDs or approval are synthesized", () => {
  const result = {
    publicId: "draft-final", status: "completed", round: "final", completedAt,
    entries: [
      ...Array.from({ length: 4 }, (_, i) => racer(i)),
      racer(0), racer(90, { role: "spectator" }), racer(91, { kind: "minion" }),
      racer(92, { participated: false }), racer(93, { verified: false }),
    ],
  };
  const approval = {
    finalId: result.publicId, publication: "approved-for-tv", approvedAt,
    publicTitle: "Synthetic test final", publicMedia: "replays/draft-final.mp4",
  };
  assert.equal(makeFinalCatalogRow(result, approval, cfg), null);
  result.entries.push(racer(4));
  assert.equal(makeFinalCatalogRow(result, { ...approval, finalId: "other-final" }, cfg), null);
  const row = makeFinalCatalogRow(result, approval, cfg);
  assert.equal(row.verifiedHumanRacerCount, 5);
  assert.doesNotMatch(JSON.stringify(row), /internal-|entries|racerId/);
  assert.equal(listRecentFinals(catalog(row), cfg).length, 1);
  assert.equal(makeFinalCatalogRow(result, { ...approval, publication: "pending" }, cfg), null);
});
