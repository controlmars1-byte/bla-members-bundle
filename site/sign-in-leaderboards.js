(function () {
  var root = document.querySelector("[data-signin-leaderboards]");
  if (!root) return;

  var LIMIT = 15;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function setStatus(kind, text) {
    var el = root.querySelector('[data-signin-lb-status="' + kind + '"]');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || "";
  }

  function publicName(row) {
    var name = String((row && (row.displayName || row.name)) || "Member");
    return /@/.test(name) ? "Member" : name;
  }

  function pct(value) {
    if (value == null || value === "") return "—";
    var n = Number(value);
    return Number.isFinite(n) ? n + "%" : "—";
  }

  function ranked(rows) {
    return (Array.isArray(rows) ? rows : []).slice().sort(function (a, b) {
      var rankA = Number(a && a.rank);
      var rankB = Number(b && b.rank);
      if (Number.isFinite(rankA) && Number.isFinite(rankB) && rankA !== rankB) return rankA - rankB;
      return 0;
    }).slice(0, LIMIT);
  }

  function rocketScore(row) {
    if (row.ladderStrike != null && Number.isFinite(Number(row.ladderStrike))) return pct(row.ladderStrike);
    if (row.coins != null && Number.isFinite(Number(row.coins))) return Math.round(Number(row.coins)).toLocaleString("en-US") + " coins";
    return "—";
  }

  function rocketMeta(row) {
    var bits = [];
    if (row.level != null && Number.isFinite(Number(row.level))) bits.push("Level " + Number(row.level));
    if (row.ladderWins != null || row.ladderRuns != null) {
      bits.push((Number(row.ladderWins) || 0) + " wins / " + (Number(row.ladderRuns) || 0) + " runs");
    } else if (row.completions != null && Number(row.completions) > 0) {
      bits.push("x" + Number(row.completions));
    }
    return bits.join(" · ") || "Ladder Challenge";
  }

  function proScore(row) {
    if (row.units != null && Number.isFinite(Number(row.units))) return Number(row.units).toFixed(1) + " U";
    if (row.coins != null && Number.isFinite(Number(row.coins))) return Math.round(Number(row.coins)).toLocaleString("en-US") + " coins";
    return "—";
  }

  function proMeta(row) {
    var bits = [pct(row.strike) + " strike"];
    if (row.record) bits.push(String(row.record));
    else if (row.hits != null && Number.isFinite(Number(row.hits))) bits.push(Number(row.hits) + " hits");
    return bits.join(" · ");
  }

  function paintList(listId, rows, kind) {
    var list = document.getElementById(listId);
    if (!list) return;
    var view = ranked(rows);
    if (!view.length) {
      list.innerHTML = "";
      setStatus(kind, kind === "pro" ? "No Professional Bettors entries yet." : "No Ladder Challenge entries yet.");
      return;
    }
    setStatus(kind, "");
    list.innerHTML = view.map(function (row, idx) {
      var rank = Number(row.rank) > 0 ? Number(row.rank) : idx + 1;
      var meta = kind === "pro" ? proMeta(row) : rocketMeta(row);
      var score = kind === "pro" ? proScore(row) : rocketScore(row);
      return '<li class="si-board-row' + (rank <= 3 ? " is-top" : "") + '" data-live-row="' + kind + '">' +
        '<span class="si-board-rank">#' + rank + "</span>" +
        '<span class="si-board-name">' + esc(publicName(row)) + "</span>" +
        '<span class="si-board-score">' + esc(score) + "</span>" +
        '<span class="si-board-meta">' + esc(meta) + "</span>" +
        "</li>";
    }).join("");
  }

  function paint(live) {
    if (!live) {
      paintList("signin-rocket-lb", [], "rocket");
      paintList("signin-pro-lb", [], "pro");
      setStatus("rocket", "Ladder Challenge is unavailable.");
      setStatus("pro", "Professional Bettors is unavailable.");
      return;
    }
    paintList("signin-rocket-lb", live.ladderLeaders || live.ladder, "rocket");
    paintList("signin-pro-lb", live.progress, "pro");
  }

  fetch("/api/public/leaderboards", { credentials: "same-origin" })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(paint)
    .catch(function () { paint(null); });
})();
