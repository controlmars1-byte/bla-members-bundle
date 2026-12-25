// Manual Research / AI Autopilot (Simulated) switch shared by Settings and Profile.
// Same saved value as the AI hub Step 5 (ck.ai.profile.v1 "mode"). Play Coins only, never a real bet.
(function (root) {
  var KEY = 'ck.ai.profile.v1';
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
    st.textContent = '.ck-ai-mode{display:flex;gap:6px;margin:8px 0}.ck-ai-mode button{flex:1;min-height:36px;border-radius:10px;border:1px dashed rgba(167,243,208,.55);background:rgba(3,10,8,.55);color:#f8fafc;font-weight:800;font-size:.78rem}.ck-ai-mode button.is-on{background:rgba(57,255,140,.85);color:#04170e;border-style:solid}.ck-ai-mode button:disabled{opacity:.5}.ck-ai-mode-note{font-size:.75rem;color:#cbd5e1;margin:2px 0 0}';
    root.document.head.appendChild(st);
  }
  function render(el, store) {
    if (!el) return;
    css();
    var both = read(store).betFormat === 'both';
    function paint() {
      var m = getMode(store);
      el.innerHTML = '<div class="ck-ai-mode" role="group" aria-label="Research mode">' +
        '<button type="button" data-ck-ai-mode-btn="manual" class="' + (m === 'manual' ? 'is-on' : '') + '" data-testid="ai-mode-manual">Manual Research</button>' +
        '<button type="button" data-ck-ai-mode-btn="autopilot" class="' + (m === 'autopilot' ? 'is-on' : '') + '"' + (both ? ' disabled' : '') + ' data-testid="ai-mode-autopilot">AI Autopilot (Simulated)</button></div>' +
        '<p class="ck-ai-mode-note">Autopilot copies the leader\'s units, scaled by your own percentage, in Play Coins only. It never places a real bet.</p>';
    }
    paint();
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-ck-ai-mode-btn]');
      if (!b || b.disabled) return;
      setMode(store, b.getAttribute('data-ck-ai-mode-btn')); paint();
    });
  }
  var api = { getMode: getMode, setMode: setMode, render: render, KEY: KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) { root.CKAiMode = api; if (root.document) root.document.addEventListener('DOMContentLoaded', function () { var els = root.document.querySelectorAll('[data-ck-ai-mode]'); for (var i = 0; i < els.length; i++) render(els[i], root.localStorage); }); }
})(typeof window !== 'undefined' ? window : globalThis);
