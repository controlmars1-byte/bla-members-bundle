// Editorial handoff only. Call with an authoritative completed final and a
// separately approved media record, never with client-supplied race entries.
// The result is a draft catalog row, with no write or publication side effect.
import { listRecentFinals } from "../lolnba-tv/recent-finals.js";

export function makeFinalCatalogRow(result, approval, { now = new Date() } = {}) {
  if (result?.status !== "completed" || result.round !== "final" ||
      !Array.isArray(result.entries) || result.entries.length > 1000 ||
      approval?.publication !== "approved-for-tv" || approval.finalId !== result.publicId) return null;
  const humans = new Set();
  for (const entry of result.entries) {
    if (entry?.kind !== "human" || entry.role !== "racer" ||
        entry.verified !== true || entry.participated !== true) continue;
    const id = entry.racerId;
    if (typeof id === "string" && id.length > 0 && id.length <= 128 && id.trim() === id) humans.add(id);
  }
  const row = {
    id: result.publicId,
    title: approval.publicTitle,
    completedAt: result.completedAt,
    approvedAt: approval.approvedAt,
    media: approval.publicMedia,
    status: "completed",
    round: "final",
    publication: "approved-for-tv",
    verifiedHumanRacerCount: humans.size,
  };
  return listRecentFinals({ schemaVersion: 1, finals: [row] }, { now }).length ? Object.freeze(row) : null;
}
