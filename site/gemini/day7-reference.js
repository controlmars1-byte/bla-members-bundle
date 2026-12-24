// DISPLAY ONLY. What the site showed for Ladder Day 7 before the game, and what the box score said after it.
// Pick text and prices are exactly those published by #460 (merged 2026-12-23T23:48:48Z, live 23:49:21Z; tip-off 2026-12-24T03:00Z).
// This is not a Ladder record: nothing here is sent anywhere, settles Coins, changes a level or counts in a hit rate.
// It steps aside by itself as soon as the official ladder carries its own Day 7.
(function (root) {
  "use strict";
  const leg = (player, market, line, need, scored, odds, book, ids) => Object.freeze({ player, market, line, need, scored, reached: scored >= need, game: "DEN @ LAL", odds, book, ...ids });
  const daySeven = Object.freeze({
    day: 7,
    date: "2026-12-24",
    game: "DEN @ LAL",
    outcome: "PENDING", // the official ladder has no Day 7 result
    pendingSlot: true,
    placeholder: false,
    publishToMembers: true,
    trackingOnly: true,
    reference: true,
    odds: null, // no combined price was ever available
    legs: Object.freeze([
      leg("Luka Dončić", "Points", "Over 24.5 (25+)", 25, 24, 1.15, "DraftKings (-660 · ~29.0% off 34.5)", { nbaId: "1629029", espnId: "3945274" }),
      leg("Austin Reaves", "Points", "Over 17.5 (18+)", 18, 18, 1.24, "DraftKings (-411 · ~25.5% off 23.5)", { nbaId: "1630559", espnId: "4066457" }),
    ]),
    summary: "Missed by one point: Luka scored 24 and needed 25. Austin Reaves scored 18 and reached his 18.",
    status: "Reference result only. Day 7 is not recorded in the official ladder yet, so it has no official grade, no Coins were settled and no hit rate changed.",
    note: "Published here on 24 Dec at 10:49 am, before the 2:00 pm tip-off (Melbourne time). Combined SGM quote unavailable from public feed; the single prices are for reference only and are never multiplied. Luka left injured in the third quarter. The bookmaker's injury and void terms were not checked. Play Coins have no cash value; no real wager placed.",
    final: "Final: Denver 132, LA Lakers 110",
    sources: Object.freeze([
      Object.freeze({ label: "NBA game page", url: "https://www.nba.com/game/den-vs-lal-0022600435" }),
      Object.freeze({ label: "ESPN box score", url: "https://www.espn.com/nba/boxscore/_/gameId/401910184" }),
    ]),
  });
  // Shown only while the official ladder is exactly "six done, Day 7 not recorded".
  function awaiting(p) {
    if (!p || p.locked || p.source !== "Ai_Tiffany" || p.level !== 7 || p.done !== 6 || !Array.isArray(p.days)) return false;
    const six = p.days.find((d) => d && d.day === 6);
    return Boolean(six) && six.date === "2026-12-23" && [six.outcome, six.result].some((v) => /^(HIT|WON|WIN)$/i.test(String(v || ""))) && !p.days.some((d) => d && d.day === 7);
  }
  root.CKDaySeven = Object.freeze({ daySeven, awaiting });
})(typeof window !== "undefined" ? window : globalThis);
