// One random original player head for a new member, chosen once by the server and then kept.
// Uses only the roster the props service already has in memory: no roster refresh, no paid call, no artwork made.
import { LEADERBOARD_MARKETS, computeSeasonLeaders, normalizePlayerName } from "./court-kings/player-stats.mjs";

export const TEAMS = Object.freeze(["ATL","BOS","BKN","CHA","CHI","CLE","DAL","DEN","DET","GSW","HOU","IND","LAC","LAL","MEM","MIA","MIL","MIN","NOP","NYK","OKC","ORL","PHI","PHX","POR","SAC","SAS","TOR","UTA","WAS"]);
const teamSet = new Set(TEAMS);
const same = (a, b) => Boolean(a && b && a.kind === b.kind && a.id === b.id && a.team === b.team);

export function cleanPlayerDp(v) {
  return v && v.kind === "player" && typeof v.id === "string" && /^\d{1,12}$/.test(v.id) && teamSet.has(v.team) ? { kind: "player", id: v.id, team: v.team } : null;
}
// The top 50 of every prop category, each player once, matched to the verified roster by exact name.
// A name that is missing, or shared by two roster players, is left out rather than guessed.
export function topListPlayers(rosterRows, players) {
  const names = new Set();
  for (const m of LEADERBOARD_MARKETS) for (const p of computeSeasonLeaders(players || [], m.code)) names.add(normalizePlayerName(p.name));
  // Include FGM only for starter heads; leave shared Props leaderboards/filters unchanged.
  // Until the normal NBA totals refresh carries verified FGM, preserve the ten-category pool.
  const fgmLeaders = (Array.isArray(players) ? players : []).filter(p => p && p.GP > 0 && Number.isSafeInteger(p.id) && p.id > 0 && Number.isSafeInteger(p.FGM) && p.FGM >= 0)
    .sort((a, b) => b.FGM - a.FGM || a.id - b.id).slice(0, 50);
  for (const p of fgmLeaders) names.add(normalizePlayerName(p.name));
  const byName = new Map();
  for (const r of rosterRows || []) { const k = normalizePlayerName(r?.name); byName.set(k, byName.has(k) ? null : r); }
  return [...names].map((n) => byName.get(n)).filter(Boolean);
}
export function catalogOf(rosterRows) {
  const out = [];
  for (const r of rosterRows || []) { const dp = cleanPlayerDp({ kind: "player", id: String(r?.espnPlayerId || ""), team: r?.team }); if (dp && r.name) out.push(dp); }
  return out;
}

// Runs under the member's own lock, so two sign-ups or tabs at once still give one result.
// Only a brand-new account carries starterPending; every other member is left exactly as they are.
export async function assignStarter({ id, lock, read, write, rows, hasPhoto, random }) {
  return lock(async () => {
    const profile = (await read(id)) || {};
    if (profile.starterPending !== true) return cleanPlayerDp(profile.starter);
    const pool = catalogOf(await rows());
    for (let tries = 0; tries < 5 && pool.length; tries++) {
      const [pick] = pool.splice(random(pool.length), 1);
      if (!await hasPhoto(pick.id)) continue;
      const now = (await read(id)) || {};
      if (now.starterPending !== true) return cleanPlayerDp(now.starter);
      await write(id, { ...now, starter: pick, avatar: now.avatar && now.avatar.kind === "upload" ? now.avatar : pick, starterPending: false });
      return pick;
    }
    return null; // no roster or photo yet: the member keeps the ordinary crown and this is tried again at their next visit
  });
}

// What a member may save as their own picture. A new-style member changes it only by uploading; removing the upload brings back their own head.
export function nextAvatar({ requested, current, profile, normalize }) {
  const wanted = normalize(requested), p = profile || {}, starter = cleanPlayerDp(p.starter);
  if (requested && requested.kind === "upload" && wanted.kind !== "upload") return { error: "Use a PNG, JPG or WebP photo under about 85 KB." };
  if (wanted.kind === "upload") return { avatar: wanted };
  if (starter) return { avatar: starter };
  if (p.starterPending === true) return { avatar: null };
  const player = cleanPlayerDp(requested);
  if (player) return { avatar: same(player, current) ? player : current };
  return { avatar: wanted };
}
