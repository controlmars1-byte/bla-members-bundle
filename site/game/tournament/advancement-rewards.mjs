import { createHash } from "node:crypto";

// Server-side only. Do not feed this function an HTTP payload or a client result.
// Before integration, match race seats to authenticated, persistent wallet members.
export function advancementRewards({ tournamentId, result, memberForSeat, coinsPerAdvance }) {
  if (typeof tournamentId!=="string" || !tournamentId || !Number.isSafeInteger(result?.round) ||
      result.round<1 || !Array.isArray(result.advancers) || !Array.isArray(result.placements) ||
      !Number.isSafeInteger(coinsPerAdvance) || coinsPerAdvance<0) throw new TypeError("Invalid advance reward policy");
  if (!coinsPerAdvance) return [];
  const finishers=new Set(result.placements.map(r=>r.id)), noFinish=new Set(result.dnf??[]);
  const ids=new Set();
  return result.advancers.flatMap(seat=>{
    if (!finishers.has(seat) || noFinish.has(seat)) return [];
    const member=memberForSeat(seat);
    if (!member || member.bot || typeof member.walletId!=="string" || !member.walletId || ids.has(member.walletId)) return [];
    ids.add(member.walletId);
    const id=createHash("sha256").update(JSON.stringify([tournamentId,result.round,member.walletId])).digest("hex");
    return [Object.freeze({ id:"lolnba-advance:"+id,walletId:member.walletId,
      amount:coinsPerAdvance,source:"race-advancement" })];
  });
}
