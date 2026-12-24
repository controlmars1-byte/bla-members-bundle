import { applyFilters, memberLadder, memberPro, slateDays, tally, tiffanyLadder } from './bot-records.mjs';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const LABEL = { hit: '✓ Hit', miss: '✕ Miss', pending: '◷ Pending', void: '– Void', unavailable: '? No result' };
const state = { filters: { range: 'all', slate: 'all', kind: 'all' }, follow: 'own', tiffany: null, member: null, byHand: [], signedIn: false, memberError: '', nextLevel: null };

// Read-only by design: these panels have no way to send anything to the server.
async function read(path) {
  const res = await fetch(path, { method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' } });
  if (!res.ok) throw Object.assign(new Error('unavailable'), { status: res.status });
  return res.json();
}
const niceDay = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : 'Date not recorded');
const follows = s => state.follow === 'both' || state.follow === s.kind;

function card(s, marked) {
  const a = el('article', `slip is-${s.status}`), head = el('div', 'slip-head');
  head.append(el('span', 'step', s.step), el('span', 'badge', LABEL[s.status]));
  const legs = el('ul'); for (const l of s.legs) legs.append(el('li', '', l));
  a.append(head, legs, el('p', 'meta', [niceDay(s.date), s.odds ? `Odds ${s.odds.toFixed(2)}` : 'Odds not recorded', s.coins != null ? `${s.coins.toLocaleString('en-AU')} play Coins` : ''].filter(Boolean).join(' · ')));
  if (marked) a.append(el('p', 'marked', 'Following'));
  if (s.note) { const d = el('details'); d.append(el('summary', '', 'Result notes'), el('p', '', s.note)); a.append(d); }
  return a;
}
function group(kind, slips, emptyText, mark) {
  const g = el('section', 'group'), h = el('h3'), img = el('img');
  img.src = `/art/bot/${kind === 'ladder' ? 'ladder' : 'pro-bettor'}.webp`; img.alt = kind === 'ladder' ? 'Ladder' : 'Pro Bettor';
  h.append(img); g.append(h);
  if (!slips.length) g.append(el('p', 'empty', emptyText)); else for (const s of slips) g.append(card(s, mark && follows(s)));
  return g;
}
function score(node, slips) {
  const t = tally(slips), pct = t.rate === null ? null : t.rate * 100, big = el('p', 'rate');
  big.append(el('strong', '', pct === null ? '—' : `${pct.toFixed(1)}%`), el('span', '', pct === null ? 'No settled picks to work out a hit rate' : `hit rate: ${t.hit} of ${t.settled} settled`));
  const bar = el('div', 'bar'); bar.setAttribute('aria-hidden', 'true'); const fill = el('i'); fill.style.width = `${pct ?? 0}%`; bar.append(fill);
  const dl = el('dl');
  for (const [k, name] of [['hit', 'Hits'], ['miss', 'Misses'], ['pending', 'Pending'], ['void', 'Void']]) { const d = el('div', `n-${k}`); d.append(el('dt', '', name), el('dd', '', String(t[k]))); dl.append(d); }
  node.replaceChildren(big, bar, dl, el('p', 'small', `${t.settled && t.settled < 20 ? `Based on only ${t.settled} result${t.settled === 1 ? '' : 's'}, so it can change a lot. ` : ''}Hit rate is hits ÷ (hits + misses). Pending and void picks are left out.${t.unavailable ? ` ${t.unavailable} with no recorded result.` : ''} Coins profit or loss: not available yet.`));
}
function signIn(text) { const box = el('div', 'guest'), a = el('a', 'cta', 'Sign in'); a.href = '/sign-in'; box.append(el('p', '', text), a); return box; }
const shown = kind => state.filters.kind === 'all' || state.filters.kind === kind;

function paint() {
  if (state.tiffany) {
    const slips = applyFilters(state.tiffany, state.filters); score($('score-tiffany'), slips);
    const out = [];
    if (shown('ladder')) out.push(group('ladder', slips.filter(s => s.kind === 'ladder'), 'No Ladder picks for these filters.', true));
    if (shown('pro')) out.push(group('pro', [], 'Tiffany has no published Pro Bettor results yet.', true));
    if (state.nextLevel && shown('ladder')) out[0].querySelector('h3').after(el('p', 'next', `Level ${state.nextLevel}: next pick not published yet.`));
    $('list-tiffany').replaceChildren(...out);
  }
  if (state.signedIn && state.member) {
    const slips = applyFilters(state.member, state.filters); score($('score-member'), slips);
    const out = [];
    if (shown('ladder')) { const g = group('ladder', slips.filter(s => s.kind === 'ladder'), 'No Ladder pick for these filters.'); g.append(el('p', 'small', 'The site keeps your latest Ladder pick only, so this is not your full Ladder history.')); out.push(g); }
    if (shown('pro')) {
      const g = group('pro', slips.filter(s => s.kind === 'pro'), 'No accepted Pro Bettor slips for these filters.'), hand = applyFilters(state.byHand, state.filters);
      if (hand.length) { const d = el('details', 'hand'); d.append(el('summary', '', `Tracked by hand (${hand.length}), not counted`), ...hand.map(s => card(s))); g.append(d); }
      out.push(g);
    }
    $('list-member').replaceChildren(...out);
  }
}
function slates() {
  const sel = $('f-slate'), days = slateDays(state.tiffany || [], state.member || []);
  sel.replaceChildren(new Option('All slates', 'all'), ...days.map(d => new Option(niceDay(d), d)));
  sel.value = days.includes(state.filters.slate) ? state.filters.slate : (state.filters.slate = 'all');
}
function select(which, focus) {
  $('bot-panels').dataset.panel = which;
  for (const w of ['tiffany', 'member']) { const t = $(`tab-${w}`), on = w === which; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); }
}
for (const w of ['tiffany', 'member']) {
  $(`tab-${w}`).addEventListener('click', () => select(w));
  $(`tab-${w}`).addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { e.preventDefault(); select(e.key === 'Home' ? 'tiffany' : e.key === 'End' ? 'member' : w === 'tiffany' ? 'member' : 'tiffany', true); } });
}
document.querySelector('.filters').addEventListener('submit', e => e.preventDefault());
$('f-range').addEventListener('change', e => { state.filters.range = e.target.value; paint(); });
$('f-slate').addEventListener('change', e => { state.filters.slate = e.target.value; paint(); });
for (const r of document.querySelectorAll('[name=kind]')) r.addEventListener('change', () => { state.filters.kind = r.value; paint(); });
const KEY = 'ck.bot.mark';
for (const r of document.querySelectorAll('[name=follow]')) r.addEventListener('change', () => { state.follow = r.value; try { localStorage.setItem(KEY, r.value); } catch {} paint(); });
try { const saved = document.querySelector(`[name=follow][value="${localStorage.getItem(KEY)}"]`); if (saved) { saved.checked = true; state.follow = saved.value; } } catch {}

select('tiffany');
async function loadTiffany() {
  try {
    const d = await read('/api/ladder/official');
    if (d.locked === true) { state.tiffany = null; $('list-tiffany').replaceChildren(signIn("Tiffany's picks and results are for signed-in members.")); return; }
    state.tiffany = tiffanyLadder(d);
    const next = (d.pendingPicks || []).find(p => p.placeholder || !p.legs?.length); state.nextLevel = next ? next.day : null;
  } catch { $('list-tiffany').replaceChildren(el('p', 'empty', "Tiffany's picks can't be loaded right now. Refresh to try again.")); }
}
async function loadMember() {
  let me;
  try { me = await read('/api/session'); } catch (e) {
    $('sub-member').textContent = e.status === 401 ? 'Not signed in' : 'Unavailable';
    $('list-member').replaceChildren(e.status === 401 ? signIn('Sign in to see your own picks beside Tiffany’s. Only you can see them here.') : el('p', 'empty', "Your picks can't be loaded right now. Refresh to try again.")); return;
  }
  state.signedIn = true; $('sub-member').textContent = me.name || 'Member';
  try {
    const [ladder, pro] = await Promise.all([read('/api/ladder/personal?mode=member-game'), read('/api/props/picks')]);
    const p = memberPro(pro); state.member = [...memberLadder(ladder), ...p.counted]; state.byHand = p.byHand;
  } catch { $('list-member').replaceChildren(el('p', 'empty', "Your picks can't be loaded right now. Refresh to try again.")); }
}
async function refresh() { await Promise.all([loadTiffany(), loadMember()]); slates(); paint(); $('bot-panels').dataset.ready = '1'; }
await refresh();
window.CKLiveRefresh?.register(() => refresh());
