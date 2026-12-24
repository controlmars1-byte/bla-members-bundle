import { HISTORY_MAX, latest, memberLadder, memberPro, tally, tiffanyLadder } from './bot-records.mjs';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const LABEL = { hit: '✓ Hit', miss: '✕ Miss', pending: '◷ Pending', void: '– Void', unavailable: '? No result' };
const state = { follow: 'own', tiffany: null, member: null, byHand: [], signedIn: false, memberError: '', nextLevel: null, reference: null };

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
function cards(slips, mark) {
  const { rows, finished, hidden } = latest(slips), out = rows.map(s => card(s, mark && follows(s)));
  if (hidden) out.push(el('p', 'small', `Showing the latest ${HISTORY_MAX} of ${finished} results. The hit rate counts all of them.`));
  return out;
}
// A pick the site published before the game that the official ladder has not recorded. Shown with its box score,
// kept out of every total above it.
function referenceCard(r) {
  const a = el('article', 'slip is-reference'), head = el('div', 'slip-head');
  head.dataset.reference = 'day-7';
  head.append(el('span', 'step', `Level ${r.day}, published reference`), el('span', 'badge', 'Target missed'));
  const legs = el('ul');
  for (const l of r.legs) { const li = el('li', '', `${l.player} ${l.line} ${l.market}`); li.append(el('span', l.reached ? 'leg hit' : 'leg miss', `${l.reached ? '✓ Hit' : '✕ Miss'}: scored ${l.scored}, needed ${l.need}`)); legs.append(li); }
  a.append(head, legs, el('p', 'meta', [niceDay(r.date), r.game, `Single prices ${r.legs.map(l => l.odds.toFixed(2)).join(' and ')}, no combined odds`].join(' · ')), el('p', 'why', r.summary), el('p', 'meta', r.status));
  const d = el('details'), links = el('p');
  r.sources.forEach((s, i) => { const link = el('a', '', s.label); link.href = s.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; if (i) links.append(' · '); links.append(link); });
  d.append(el('summary', '', 'Result notes'), el('p', '', `${r.final}. ${r.note}`), links); a.append(d);
  return a;
}
function group(kind, slips, emptyText, mark) {
  const g = el('section', 'group'), h = el('h3'), img = el('img');
  img.src = `/art/bot/${kind === 'ladder' ? 'ladder' : 'pro-bettor'}.webp`; img.alt = kind === 'ladder' ? 'Ladder' : 'Pro Bettor';
  h.append(img); g.append(h);
  if (!slips.length) g.append(el('p', 'empty', emptyText)); else g.append(...cards(slips, mark));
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

function paint() {
  if (state.tiffany) {
    score($('score-tiffany'), state.tiffany);
    if (state.reference) $('score-tiffany').append(el('p', 'small', 'Day 7 is not counted here: its published reference missed by one point, and the official ladder has not recorded it yet.'));
    const ladder = group('ladder', state.tiffany.filter(s => s.kind === 'ladder'), 'No Ladder picks yet.', true);
    if (state.reference) ladder.querySelector('h3').after(referenceCard(state.reference));
    else if (state.nextLevel) ladder.querySelector('h3').after(el('p', 'next', `Level ${state.nextLevel}: next pick not published yet.`));
    $('list-tiffany').replaceChildren(ladder, group('pro', [], 'Tiffany has no published Pro Bettor results yet.', true));
  }
  if (state.signedIn && state.member) {
    score($('score-member'), state.member);
    const ladder = group('ladder', state.member.filter(s => s.kind === 'ladder'), 'No Ladder pick yet.');
    ladder.append(el('p', 'small', 'The site keeps your latest Ladder pick only, so this is not your full Ladder history.'));
    const pro = group('pro', state.member.filter(s => s.kind === 'pro'), 'No accepted Pro Bettor slips yet.');
    if (state.byHand.length) {
      const d = el('details', 'hand'); d.append(el('summary', '', `Tracked by hand (${state.byHand.length}), not counted`), ...cards(state.byHand)); pro.append(d);
    }
    $('list-member').replaceChildren(ladder, pro);
  }
}
function select(which, focus) {
  $('bot-panels').dataset.panel = which;
  for (const w of ['tiffany', 'member']) { const t = $(`tab-${w}`), on = w === which; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); }
}
for (const w of ['tiffany', 'member']) {
  $(`tab-${w}`).addEventListener('click', () => select(w));
  $(`tab-${w}`).addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { e.preventDefault(); select(e.key === 'Home' ? 'tiffany' : e.key === 'End' ? 'member' : w === 'tiffany' ? 'member' : 'tiffany', true); } });
}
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
    const seven = window.CKDaySeven; state.reference = seven?.awaiting(d) ? seven.daySeven : null;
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
async function refresh() { await Promise.all([loadTiffany(), loadMember()]); paint(); $('bot-panels').dataset.ready = '1'; }
await refresh();
window.CKLiveRefresh?.register(() => refresh());
