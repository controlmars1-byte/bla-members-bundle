// This frame uses the same board and player drawers as the site, with public data only.
export function startPreview(state, render, load, disposed) {
  const get = id => document.getElementById(id);
  const stripActions = () => document.querySelectorAll('[data-act="toggle-list"],[data-act="star"],[data-act="stake-coins-single"],[data-act="toggle-slip"],[data-act="go-page"]').forEach(el => el.remove());
  stripActions();
  new MutationObserver(stripActions).observe(document.body, {childList:true,subtree:true});
  const viewed = new Set();
  let players = new Set(), loading = false;
  const meter = document.querySelector('progress');
  function progress() {
    const count = [...viewed].filter(name => players.has(name)).length;
    meter.max = players.size || 1;
    meter.value = count;
    get('count').textContent = count + ' of ' + players.size + ' players viewed';
  }
  function filter() {
    state.q = get('player').value.trim();
    state.market = get('market').value;
    state.side = get('side').value;
    state.visibleLimit = 12;
    render();
  }
  get('player').addEventListener('input',filter);
  for (const id of ['side','market']) get(id).addEventListener('change',filter);
  get('results').onclick = () => document.querySelector('[data-act="open-scorecard"]')?.click();
  document.addEventListener('click', event => {
    const card = event.target.closest('[data-act="view-details"],[data-act="open-mobile-breakdown"]');
    if (!card) return;
    const row = state.slate.props.find(p => String(p.id) === card.dataset.id);
    if (row) { viewed.add(row.player); progress(); }
  },true);
  async function update() {
    if (disposed() || document.hidden || loading || state.mobileDrawerOpen) return;
    if (state.subPage === 'scorecard') {
      window.dispatchEvent(new Event('ck:live-refresh'));
      return;
    }
    loading = true;
    try {
      const slate = await load();
      if (disposed() || state.mobileDrawerOpen || state.subPage !== 'board') return;
      if (!slate?.public || !Array.isArray(slate.props)) throw Error();
      state.slate = slate;
      state.loading = false;
      state.error = '';
      players = new Set(slate.props.map(p => p.player));
      progress();
      const market = get('market'), previous = market.value;
      const stats = new Map(slate.props.map(p => [p.market,p.marketLabel || p.market]));
      market.replaceChildren(new Option('All stats','all'));
      for (const [key,label] of stats) market.add(new Option(label,key));
      market.value = stats.has(previous) ? previous : 'all';
      filter();
    } catch {
      state.loading = false;
      state.error = 'Preview unavailable. Retrying shortly.';
      render();
    } finally { loading = false; }
  }
  void update();
  document.addEventListener('visibilitychange',update);
  setInterval(update,60000);
}
