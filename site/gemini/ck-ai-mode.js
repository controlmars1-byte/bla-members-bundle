// AI Mode toggle shared by Settings and Profile.
// ON persists to the member notification prefs and pings Tiffany_ai picks. Play Coins only, never a real bet.
(function (root) {
  var KEY = 'ck.ai.profile.v1';
  var NOTE = 'Turn AI Mode on to get a notification ping whenever Tiffany_ai posts, so your AI can check the notification and prepare the bet slip. Play Coins only. It never places a real bet.';
  function read(store) { try { var raw = store.getItem(KEY); var j = raw ? JSON.parse(raw) : {}; return j && typeof j === 'object' ? j : {}; } catch (e) { return {}; } }
  function getMode(store) { return read(store).mode === 'autopilot' ? 'autopilot' : 'manual'; }
  function setMode(store, mode) {
    var next = mode === 'autopilot' ? 'autopilot' : 'manual';
    var cur = read(store);
    if (next === 'autopilot' && cur.betFormat === 'both') return getMode(store);
    cur.mode = next; cur.updatedAt = new Date().toISOString();
    try { store.setItem(KEY, JSON.stringify(cur)); } catch (e) {}
    try { root.dispatchEvent(new CustomEvent('ck:ai-updated')); } catch (e) {}
    return next;
  }
  function css() {
    if (!root.document || root.document.getElementById('ck-ai-mode-css')) return;
    var st = root.document.createElement('style'); st.id = 'ck-ai-mode-css';
    st.textContent = '.ck-ai-mode{display:flex;gap:6px;margin:8px 0}.ck-ai-mode button{flex:1;min-height:44px;border-radius:10px;border:1px dashed rgba(167,243,208,.55);background:rgba(3,10,8,.55);color:#f8fafc;font-weight:800;font-size:.85rem}.ck-ai-mode button.is-on{background:rgba(57,255,140,.85);color:#04170e;border-style:solid}.ck-ai-mode button:disabled{opacity:.5}.ck-ai-mode-note{font-size:.8rem;color:#cbd5e1;margin:2px 0 0;line-height:1.45}';
    root.document.head.appendChild(st);
  }
  function savePref(on) {
    if (!root.fetch) return Promise.resolve(null);
    return root.fetch('/api/notifications/prefs', {
      method: 'PUT', credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ 'tiffany-picks': !!on })
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function loadPref() {
    if (!root.fetch) return Promise.resolve(null);
    return root.fetch('/api/notifications', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function render(el, store) {
    if (!el) return;
    css();
    var both = read(store).betFormat === 'both';
    var on = getMode(store) === 'autopilot';
    function paint() {
      el.innerHTML = '<div class="ck-ai-mode">' +
        '<button type="button" data-ck-ai-mode-toggle data-testid="ai-mode-toggle" aria-pressed="' + (on ? 'true' : 'false') + '" class="' + (on ? 'is-on' : '') + '"' + (both && !on ? ' disabled' : '') + '>' +
        (on ? 'AI Mode ON' : 'AI Mode OFF') + '</button></div>' +
        '<p class="ck-ai-mode-note">' + NOTE + '</p>';
    }
    paint();
    loadPref().then(function (view) {
      if (!view || !view.topicPrefs) return;
      on = !!view.topicPrefs['tiffany-picks'];
      setMode(store, on ? 'autopilot' : 'manual');
      paint();
    });
    if (el.dataset.ckAiModeBound === '1') return;
    el.dataset.ckAiModeBound = '1';
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-ck-ai-mode-toggle]');
      if (!b || b.disabled) return;
      var next = !on;
      if (next && both) return;
      b.disabled = true;
      savePref(next).then(function (view) {
        on = view && view.topicPrefs ? !!view.topicPrefs['tiffany-picks'] : next;
        setMode(store, on ? 'autopilot' : 'manual');
        paint();
        try { root.CKTiffanyAlerts && root.CKTiffanyAlerts.reload && root.CKTiffanyAlerts.reload(); } catch (e) {}
      });
    });
  }
  var api = { getMode: getMode, setMode: setMode, render: render, KEY: KEY, NOTE: NOTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { root.CKAiMode = api; if (root.document) root.document.addEventListener('DOMContentLoaded', function () { var els = root.document.querySelectorAll('[data-ck-ai-mode]'); for (var i = 0; i < els.length; i++) render(els[i], root.localStorage); }); }
})(typeof window !== 'undefined' ? window : globalThis);
