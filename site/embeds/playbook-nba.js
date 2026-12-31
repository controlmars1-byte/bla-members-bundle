/* Playbook Today NBA embed. Dependency-free. Drop onto a Webflow page. */
(function () {
  var DEFAULT_API = 'https://court-kingz.com';
  var script = document.currentScript;
  var apiBase = (script && script.getAttribute('data-api')) || DEFAULT_API;
  apiBase = String(apiBase).replace(/\/+$/, '');

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function abs(path) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    return apiBase + path;
  }

  function fmt(value, digits) {
    if (typeof value !== 'number' || !isFinite(value)) return '—';
    return digits == null ? String(value) : value.toFixed(digits);
  }

  function portraitSrc(row) {
    return abs(row.portraitPath) || abs(row.headshotPath) || row.nbaHeadshotUrl || '';
  }

  function cardHtml(row) {
    var img = portraitSrc(row);
    return (
      '<article class="pb-nba-card" data-player="' + esc(row.nbaPlayerId || row.espnPlayerId || row.name) + '">' +
        (img ? '<img class="pb-nba-photo" src="' + esc(img) + '" alt="" width="96" height="96" loading="lazy">' : '<div class="pb-nba-photo pb-nba-photo-empty"></div>') +
        '<div class="pb-nba-meta">' +
          '<strong class="pb-nba-name">' + esc(row.name || row.player) + '</strong>' +
          '<span class="pb-nba-team">' + esc(row.team || '') + (row.position ? ' · ' + esc(row.position) : '') + '</span>' +
          (row.ppg != null || row.rpg != null || row.apg != null
            ? '<span class="pb-nba-stats">' + fmt(row.ppg, 1) + ' PPG · ' + fmt(row.rpg, 1) + ' RPG · ' + fmt(row.apg, 1) + ' APG</span>'
            : '') +
          (row.line != null
            ? '<span class="pb-nba-line">' + esc(row.marketLabel || row.market) + ' ' + esc(row.side) + ' ' + fmt(row.line) +
              (row.americanOdds ? ' · ' + esc(row.americanOdds) : '') + '</span>'
            : '') +
          (row.game ? '<span class="pb-nba-game">' + esc(row.game) + '</span>' : '') +
        '</div>' +
      '</article>'
    );
  }

  function ensureStyle() {
    if (document.getElementById('playbook-nba-style')) return;
    var style = document.createElement('style');
    style.id = 'playbook-nba-style';
    style.textContent =
      '.pb-nba{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));font-family:system-ui,sans-serif}' +
      '.pb-nba-card{display:flex;gap:10px;align-items:center;padding:10px;border:1px solid #d7dbe3;border-radius:12px;background:#fff}' +
      '.pb-nba-photo{width:64px;height:64px;object-fit:cover;border-radius:10px;background:#eef1f6}' +
      '.pb-nba-photo-empty{display:block}' +
      '.pb-nba-meta{display:flex;flex-direction:column;gap:2px;min-width:0}' +
      '.pb-nba-name{font-size:15px;line-height:1.2}' +
      '.pb-nba-team,.pb-nba-stats,.pb-nba-line,.pb-nba-game,.pb-nba-status{font-size:12px;color:#445066}' +
      '.pb-nba-status{grid-column:1/-1}';
    document.head.appendChild(style);
  }

  function filterRows(rows, root) {
    var team = (root.getAttribute('data-team') || '').trim().toUpperCase();
    var limit = Number(root.getAttribute('data-limit') || '');
    var out = Array.isArray(rows) ? rows.slice() : [];
    if (team) out = out.filter(function (row) { return String(row.team || '').toUpperCase() === team; });
    if (limit > 0) out = out.slice(0, limit);
    return out;
  }

  function render(root, rows, emptyText) {
    ensureStyle();
    root.classList.add('pb-nba');
    var list = filterRows(rows, root);
    if (!list.length) {
      root.innerHTML = '<p class="pb-nba-status">' + esc(emptyText) + '</p>';
      return;
    }
    root.innerHTML = list.map(cardHtml).join('');
  }

  function load(root) {
    var view = (root.getAttribute('data-playbook-nba') || 'players').toLowerCase();
    var path = view === 'props' ? '/api/playbook/nba/props' : '/api/playbook/nba/players';
    root.innerHTML = '<p class="pb-nba-status">Loading NBA ' + esc(view) + '…</p>';
    fetch(apiBase + path, { credentials: 'omit', headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (view === 'props') render(root, data.props, 'No NBA props are listed right now.');
        else render(root, data.players, data.status === 'unavailable' ? 'NBA player stats are unavailable.' : 'No NBA players matched.');
      })
      .catch(function () {
        root.innerHTML = '<p class="pb-nba-status">NBA data could not be loaded.</p>';
      });
  }

  function boot() {
    var nodes = document.querySelectorAll('[data-playbook-nba]');
    for (var i = 0; i < nodes.length; i++) load(nodes[i]);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
