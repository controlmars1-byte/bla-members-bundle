(function () {
  var list = document.getElementById("ck-live-top20");
  if (!list) return;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function coinsLabel(row) {
    var n = Number(row && row.coins);
    if (!Number.isFinite(n)) return "Play Coins";
    return Math.round(n).toLocaleString("en-US") + " Play Coins";
  }

  function paint(rows) {
    if (!rows.length) {
      list.innerHTML = '<li class="ck-live-empty">The live Top 20 fills in as members climb. No ranks are invented here.</li>';
      return;
    }
    list.innerHTML = rows.map(function (row, index) {
      var name = esc(row.displayName || "Member");
      var level = Number(row.level) || 1;
      var tier = esc(row.tier || ("Level " + level));
      var id = row.id || row.displayName || "";
      var payload = esc(JSON.stringify({
        id: row.id || null,
        displayName: row.displayName || "Member",
        rank: index + 1,
        level: level,
        tier: row.tier || "",
        coins: row.coins,
        units: row.units,
        strike: row.strike
      }));
      return (
        '<li class="ck-scout-row" data-scout-id="' + esc(id) + '" data-scout-row="' + payload + '" tabindex="0" role="button" aria-label="Open scout card for ' + name + '">' +
          '<span class="ck-live-rank">' + (index + 1) + "</span>" +
          "<div><strong>" + name + "</strong><div class=\"ck-live-meta\">Level " + level + " · " + tier + "</div></div>" +
          '<span class="ck-live-meta">' + esc(coinsLabel(row)) + "</span>" +
        "</li>"
      );
    }).join("");
    if (window.CKScoutCard) window.CKScoutCard.bindRoot(list);
  }

  fetch("/api/public/leaderboards", { credentials: "same-origin" })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      var rows = data && Array.isArray(data.ladderLeaders) ? data.ladderLeaders.slice() : [];
      rows.sort(function (a, b) {
        var level = (Number(b.level) || 0) - (Number(a.level) || 0);
        if (level) return level;
        return (Number(b.coins) || 0) - (Number(a.coins) || 0);
      });
      paint(rows.slice(0, 20));
    })
    .catch(function () {
      paint([]);
    });
})();
