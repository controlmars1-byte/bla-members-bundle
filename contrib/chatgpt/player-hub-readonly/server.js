// Wire only inside the existing authenticated paid-member/admin dispatcher.
function blaHubDay(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(value).toISOString().slice(0,10) === value ? value : null;
  return melbourneToday(new Date(value));
}

async function blaHubReadonly(m, user, admin, kv2, vis, url) {
  if (m !== "GET") return deny(405, "GET only");
  if (url.search) return deny(400, "Player Hub shows only your own account.");
  const uid = user.id;
  const walletAllowed = shown(vis, admin, "slip");
  const ladderAllowed = shown(vis, admin, "ladder");
  const [member, profile, rocket, cfg] = await Promise.all([
    kv2.get(K.member(uid)), kv2.get(K.profile(uid)),
    ladderAllowed ? kv2.get(K.rocket(uid)) : null,
    walletAllowed ? bltCfg(kv2) : null
  ]);
  const account = cfg?.enabled ? await kv2.get(BK.acct(uid)) : null;
  const wallet = account ? await bltWallet(kv2, account) : null;
  const achievements = ladderAllowed
    ? lpAchievementData(blaRocketLevelsOf(rocket).filter(row => row && typeof row === "object"))
      .filter(row => row.status === "completed")
      .map(({level, name, achievedAt}) => ({level, name, achievedOn:blaHubDay(achievedAt)}))
    : null;
  return json2(200, {
    profile: {
      username: typeof profile?.username === "string" && /^[A-Za-z0-9_]{3,20}$/.test(profile.username)
        ? profile.username : null,
      memberSince: blaHubDay(member?.createdAt)
    },
    wallet: wallet ? {
      status: "open", balance: bltAcctOut(account).balance, earned: wallet.earned, spent: wallet.spent,
      recent: wallet.recent.map(({type, amount, next, at}) => ({type: ["start","promo","adjust","stake","win","void","loss","reversal"].includes(type) ? type : "activity", amount, balance: next, date: blaHubDay(at)}))
    } : {status: cfg?.enabled ? "unopened" : "unavailable"},
    rocket: achievements ? {completed: achievements.length, total: LP_LEVELS.length, achievements} : null
  });
}
