/* Owner-approved display prices for these exact historical cards; not settlement data. */
(function (global) {
  const displayed = {
    3: {
      date: "2026-12-09",
      game: "SAS @ MEM",
      legs: [
        ["Victor Wembanyama", "PRA", "40+", "SAS @ MEM", "1.22"],
        ["Stephon Castle", "Assists", "4+", "SAS @ MEM", "1.20"],
      ],
    },
    4: {
      date: "2026-12-11",
      game: "UTA @ LAL · SAS @ BOS",
      legs: [
        ["Walker Kessler", "Double-double", "Yes", "UTA @ LAL", "1.60"],
        ["Victor Wembanyama", "Made two-pointers", "8+", "SAS @ BOS", "1.20"],
      ],
    },
  };

  function matches([player, market, line, game], leg) {
    return player === leg?.player && market === leg.market && line === leg.line && game === leg.game;
  }

  function forLeg(card, leg) {
    const approved = displayed[card?.day];
    const settled = card?.outcome === "HIT" || card?.outcome === "WON";
    if (!approved || !settled || card.source !== "Ai_Tiffany" || card.pendingSlot || leg?.odds != null ||
        card.date !== approved.date || card.game !== approved.game || card.legs?.length !== approved.legs.length ||
        !approved.legs.every((wanted) => card.legs.some((item) => matches(wanted, item)))) return null;
    const entry = approved.legs.find((wanted) => matches(wanted, leg));
    return entry ? `Odds ${entry[4]}` : null;
  }

  global.CKTiffanyLegDisplayOdds = Object.freeze({ forLeg });
})(window);
