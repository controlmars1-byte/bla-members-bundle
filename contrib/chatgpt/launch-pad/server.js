// COURT KINGZ Launch Pad achievements. Existing Rocket Ladder remains the sole source of level completion.
var LP_STATE_KEY = (uid) => "launchpad/" + uid;
var LP_LEVELS = [
  { name:"Starter", description:"Complete your first verified Rocket Ladder level.", badge:"🚀" },
  { name:"Ignition", description:"Build momentum with your second verified level.", badge:"🔥" },
  { name:"Blue Flame", description:"Reach the third stage of your Rocket Ladder journey.", badge:"💠" },
  { name:"Reinforced Hull", description:"Strengthen your run with a fourth completed level.", badge:"🛡️" },
  { name:"Twin Engines", description:"Unlock twin-engine flight at level five.", badge:"⚡" },
  { name:"Orbit", description:"Reach Orbit at level six and unlock the 5X eligible reward multiplier.", badge:"🪐" },
  { name:"Advanced Flight", description:"Push beyond Orbit with a seventh completed level.", badge:"🌌" },
  { name:"Hyperdrive", description:"Reach Hyperdrive at level eight.", badge:"💫" },
  { name:"Elite", description:"Enter the Elite tier at level nine.", badge:"👑" },
  { name:"Victory", description:"Complete all ten existing Rocket Ladder levels.", badge:"🏆" }
];
var LP_BP_PER_LEVEL = typeof MH_ROCKET_BP === "number" ? MH_ROCKET_BP : 5;
var LP_VICTORY_BONUS_C = 1000000; // 10,000 Coins, stored in hundredths.
function lpAchievementData(levels) {
  const done = Math.min(Array.isArray(levels) ? levels.length : 0, LP_LEVELS.length);
  return LP_LEVELS.map((meta, index) => {
    const levelNo = index + 1;
    const record = (levels || []).find((x) => Number(x.level) === levelNo) || null;
    return {
      level: levelNo, name: meta.name, description: meta.description, badge: meta.badge,
      status: record ? "completed" : levelNo === done + 1 ? "next" : "locked",
      achievedAt: record ? record.at || (record.slip && record.slip.date) || null : null,
      boostPoints: LP_BP_PER_LEVEL,
      boostPointsSource: "existing Rocket Ladder reward; do not post a second award"
    };
  });
}
// Only server-approved challenge/achievement reward amounts are eligible. Never pass a member-entered amount.
// Wager stakes, bet payouts, Coin slip settlements, Rocket Ladder's existing 5 BP award and leaderboard prizes are excluded.
function lpRewardPlan(baseAmount, rewardKind, levels) {
  const base = Number(baseAmount);
  if (!Number.isSafeInteger(base) || base < 0) return { error:"Reward base must be a non-negative server-calculated integer." };
  const eligible = rewardKind === "challenge" || rewardKind === "achievement";
  const orbit = Array.isArray(levels) && levels.length >= 6;
  const multiplier = eligible && orbit ? 5 : 1;
  const total = base * multiplier;
  if (!Number.isSafeInteger(total)) return { error:"Boosted reward exceeds the safe integer limit." };
  return { base, rewardKind, eligible, orbitUnlocked:orbit, multiplier, total };
}
async function lpRoute(req, route, m, user, admin, kv2, deps, now, url) {
  const uid = user.id, nowMs = now ? now.getTime() : Date.now(), nowIso = new Date(nowMs).toISOString();
  try {
    const levels = blaRocketLevelsOf(await kv2.get(K.rocket(uid)));
    const state = await kv2.get(LP_STATE_KEY(uid)) || {};
    if (route === "lp") {
      if (m !== "GET") return deny(405,"GET only");
      const done = Math.min(levels.length, LP_LEVELS.length);
      const rewardPreview = lpRewardPlan(10,"challenge",levels);
      return json2(200,{
        achievements:lpAchievementData(levels), done, total:LP_LEVELS.length, progressPct:Math.round(done/LP_LEVELS.length*100),
        orbitUnlocked:levels.length>=6, rewardMultiplier:levels.length>=6?5:1, rewardPreview,
        victoryComplete:done>=LP_LEVELS.length, victoryClass50OptIn:!!state.victoryClass50OptInAt,
        victoryClass50OptInAt:state.victoryClass50OptInAt||null, victoryClaimedAt:state.victoryClaimedAt||null,
        victoryBonusCoins:10000, bonusEligible:done>=LP_LEVELS.length&&!!state.victoryClass50OptInAt&&!state.victoryClaimedAt
      });
    }
    if (m !== "POST") return deny(405,"POST only");
    if (route === "lp/opt-in") {
      const b = await body(req);
      if (b.confirm !== true) return deny(400,"Confirm the virtual $50 classification opt-in.");
      return blaLocked("lp:"+uid,async()=>{
        const current = await kv2.get(LP_STATE_KEY(uid)) || {};
        if (current.victoryClass50OptInAt) return json2(200,{ok:true,alreadyOptedIn:true});
        current.victoryClass50OptInAt = nowIso;
        await kv2.set(LP_STATE_KEY(uid),current);
        await blaAudit(kv2,user,"Launch Pad virtual $50 classification opt-in","No payment, deposit, stake or Coin deduction.");
        return json2(200,{ok:true,alreadyOptedIn:false});
      });
    }
    if (route === "lp/claim-victory") {
      return blaLocked("lp:"+uid,async()=>{
        const current = await kv2.get(LP_STATE_KEY(uid)) || {};
        const currentLevels = blaRocketLevelsOf(await kv2.get(K.rocket(uid)));
        if (currentLevels.length < LP_LEVELS.length) return deny(409,"Complete all ten Rocket Ladder levels before claiming Victory.");
        if (!current.victoryClass50OptInAt) return deny(409,"Opt in to the virtual $50 classification first. No payment is required.");
        if (current.victoryClaimedAt) return deny(409,"The Victory bonus has already been claimed.");
        const cfg = await bltCfg(kv2);
        if (!cfg.enabled) return deny(409,"Coins are not open yet. No bonus was issued.");
        const uow = bltUow(kv2);
        if (!await uow.get(BK.acct(uid))) return deny(409,"Open your Coins account before claiming the virtual Victory bonus.");
        await bltPost(uow,uid,"promo",LP_VICTORY_BONUS_C,nowIso,{
          ref:"launchpad:victory:"+uid,
          audit:{by:"system",reason:"Victory achievement — 10,000 virtual Coins; no cash value"}
        });
        current.victoryClaimedAt = nowIso;
        uow.put(LP_STATE_KEY(uid),current);
        await uow.commit();
        await blaAudit(kv2,user,"Launch Pad Victory bonus claimed","10,000 virtual Coins; no cash value.");
        return json2(200,{ok:true,coins:10000,claimedAt:nowIso});
      });
    }
    return deny(404,"Unknown Launch Pad route.");
  } catch(e) {
    console.error("launch pad:",e&&e.message);
    return deny(500,"Launch Pad could not complete that request. No real-money action was taken.");
  }
}
