/* The poker table in the games lobby (owner, 29 Dec 2026). The site deals and decides; this only draws what it is sent and passes on taps.
   Opens from any button with id "lobby-poker". Played with the game's own tokens, which have no value. */
(function (root) {
  const SUIT = { s: ['\u2660', 'spades'], h: ['\u2665', 'hearts'], d: ['\u2666', 'diamonds'], c: ['\u2663', 'clubs'] }, FACE = { T: ['10', '10'], J: ['J', 'Jack'], Q: ['Q', 'Queen'], K: ['K', 'King'], A: ['A', 'Ace'] };
  const face = (c) => ({ rank: (FACE[c[0]] || [c[0]])[0], suit: SUIT[c[1]][0], red: 'hd'.includes(c[1]), say: `${(FACE[c[0]] || [c[0], c[0]])[1]} of ${SUIT[c[1]][1]}` });
  // What a member can do now, from the table they were sent.
  function choices(t) {
    const me = t.seats[t.me]; if (!me || t.turn !== t.me) return null;
    const owed = Math.max(0, t.bet - me.bet), most = me.bet + me.chips, least = Math.min(most, t.minRaise);
    return { owed: Math.min(owed, me.chips), check: owed === 0, raise: most > t.bet, least, most, pot: Math.min(most, Math.max(least, t.bet + t.pot + owed)), half: Math.min(most, Math.max(least, t.bet + Math.ceil((t.pot + owed) / 2))) };
  }
  root.CKPoker = { face, choices };
  if (typeof document === 'undefined') return;
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
  const button = (label, cls, act) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', act); return b; };
  const num = (n) => Number(n || 0).toLocaleString('en-US');
  let box, body, foot, purse, note, live, sock = null, open = false, tries = 0, wait = 0, table = null, lobby = null, tokens = null, amount = 0, ends = 0, nextAt = 0, spoke = '';
  const send = (m) => { if (sock?.readyState === 1) sock.send(JSON.stringify(m)); };
  const say = (words) => { note.textContent = words || ''; };
  function card(c, small) { if (!c) { const b = el('i', 'pk-card is-back' + (small ? ' is-small' : '')); b.setAttribute('aria-hidden', 'true'); return b; } const f = face(c), n = el('span', 'pk-card' + (f.red ? ' is-red' : '') + (small ? ' is-small' : ''), el('b', '', f.rank), el('em', '', f.suit)); n.setAttribute('role', 'img'); n.setAttribute('aria-label', f.say); return n; }
  function build() {
    purse = el('span', 'pk-purse'); note = el('p', 'pk-note'); note.setAttribute('role', 'alert'); live = el('p', 'pk-live'); live.setAttribute('role', 'status');
    body = el('div', 'pk-body'); foot = el('div', 'pk-foot'); const h = el('h2', '', 'Poker'); h.id = 'pk-title';
    box = el('dialog', 'pk', el('header', 'pk-top', h, purse, (() => { const b = button('\u2715', 'pk-x', () => box.close()); b.setAttribute('aria-label', 'Close poker'); return b; })()), body, note, foot, live);
    box.setAttribute('aria-labelledby', 'pk-title'); document.body.append(box);
    box.addEventListener('close', () => { open = false; clearTimeout(wait); send({ t: 'leave' }); const s = sock; sock = null; setTimeout(() => s?.close(), 150); table = lobby = null; opener?.focus?.(); });
  }
  function connect() {
    clearTimeout(wait); if (!open) return; const s = sock = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/lobby-poker/socket');
    s.onopen = () => { tries = 0; say(''); };
    s.onmessage = (e) => {
      if (s !== sock) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'tokens') { tokens = m.tokens; purse.textContent = `${num(tokens)} tokens`; if (lobby) paintLobby(); }
      else if (m.t === 'no') say(m.error);
      else if (m.t === 'race') { box.close(); }
      else if (m.t === 'lobby') { table = null; lobby = m; paintLobby(); }
      else if (m.t === 'table') { const was = table; lobby = null; table = m; ends = Date.now() + m.left; nextAt = m.next ? Date.now() + m.next : 0; if (!was || was.turn !== m.turn || was.hand !== m.hand || was.stage !== m.stage) { say(''); amount = 0; } paintTable(); }
    };
    s.onclose = (e) => { if (s !== sock || !open) return; if (e.code === 4001 || ++tries > 6) { say('Sign in again to play.'); foot.replaceChildren(); return; } say('Reconnecting\u2026'); wait = setTimeout(connect, Math.min(15000, 800 * 2 ** tries)); };
  }
  function paintLobby() {
    const poor = tokens !== null && tokens < lobby.buyIn;
    const rows = lobby.tables.map((t) => { const b = button(t.players >= t.seats ? 'Full' : 'Sit', 'pk-go', () => send({ t: 'sit', table: t.id })); b.disabled = poor || t.players >= t.seats; b.setAttribute('aria-label', `Sit at table ${t.id}`); return el('li', '', el('strong', '', `Table ${t.id}`), el('span', '', `${t.players} of ${t.seats} players`), b); });
    body.className = 'pk-body is-lobby'; body.replaceChildren(el('p', 'pk-lead', `Texas Hold'em. ${lobby.buyIn} tokens to sit down. Stand up and your chips go back to your tokens.`), rows.length ? el('ul', 'pk-tables', ...rows) : el('p', 'pk-empty', 'No tables open yet. Start the first one.'));
    const go = button(rows.length ? 'Find me a seat' : 'Start a table', 'pk-main', () => send({ t: 'sit' })), fresh = button('New table', 'pk-quiet', () => send({ t: 'sit', table: 'new' })); go.disabled = fresh.disabled = poor; fresh.hidden = !rows.length || !lobby.canOpen;
    foot.replaceChildren(poor ? el('p', 'pk-lead', `You need ${lobby.buyIn} tokens. Win more by shooting hoops or spinning your profile ball.`) : el('div', 'pk-acts', go, fresh));
  }
  function seat(s, i) {
    const spot = (i - Math.max(0, table.me) + 8) % 8, n = el('div', 'pk-seat'); n.dataset.spot = spot;
    if (!s) { n.classList.add('is-empty'); n.append(el('span', '', 'Empty')); return n; }
    const mine = i === table.me; if (mine) n.classList.add('is-me'); if (s.folded || (table.stage !== 'waiting' && !s.in)) n.classList.add('is-out'); if (table.turn === i) n.classList.add('is-turn'); if (table.stage === 'done' && s.won) n.classList.add('is-won');
    if (!mine && s.held && !s.folded) n.append(el('span', 'pk-hand', ...(s.cards.length ? s.cards.map((c) => card(c, true)) : [card(null, true), card(null, true)])));
    n.append(el('b', '', mine ? 'You' : s.name), el('span', 'pk-chips', num(s.chips)));
    const word = table.stage === 'done' && s.won ? `+${num(s.won)}` : s.folded ? 'Fold' : s.bet ? `Bet ${num(s.bet)}` : table.stage !== 'waiting' && !s.in ? 'Next hand' : s.last === 'Check' ? 'Check' : ''; if (word) n.append(el('small', '', word));
    if (table.button === i && table.stage !== 'waiting') { const d = el('i', 'pk-dealer', 'D'); d.title = 'Dealer'; n.append(d); }
    return n;
  }
  function paintTable() {
    const t = table, me = t.seats[t.me], c = choices(t), keep = document.activeElement?.dataset?.pk;
    const middle = t.result ? t.result.winners.map((w) => `${me && w.name === me.name && me.won ? 'You win' : `${w.name} wins`} ${num(w.won)}${w.hand ? ` \u00b7 ${w.hand}` : ''}`).join(', ') : t.stage === 'waiting' ? (t.seats.filter(Boolean).length < 2 ? 'Waiting for another player' : 'Next hand soon') : `Pot ${num(t.pot)}`;
    body.className = 'pk-body'; body.replaceChildren(el('div', 'pk-felt', el('div', 'pk-middle', el('div', 'pk-board', ...Array.from({ length: 5 }, (_, i) => (t.board[i] ? card(t.board[i]) : el('i', 'pk-slot')))), el('p', '', middle)), ...t.seats.map(seat)), el('div', 'pk-mine', ...(me?.cards.length ? me.cards.map((x) => card(x)) : [el('p', '', me && t.stage !== 'waiting' && !me.in ? 'You are in from the next hand.' : 'Your cards show here.')])));
    const acts = el('div', 'pk-acts'), act = (move, more) => () => { send({ t: 'act', hand: t.hand, move, ...more?.() }); };
    const tag = (b, name) => { b.dataset.pk = name; return b; };
    if (c) {
      if (!amount) amount = c.least; amount = Math.max(c.least, Math.min(c.most, amount));
      acts.append(tag(button('Fold', 'pk-quiet', act('fold')), 'fold'), tag(button(c.check ? 'Check' : `Call ${num(c.owed)}`, 'pk-main', act(c.check ? 'check' : 'call')), 'call'));
      if (c.raise) {
        const go = tag(button('', 'pk-raise', act('raise', () => ({ amount }))), 'raise'), slide = tag(el('input'), 'slide'), label = () => { go.textContent = amount >= c.most ? `All in ${num(amount)}` : `${t.bet ? 'Raise to' : 'Bet'} ${num(amount)}`; slide.value = amount; };
        slide.type = 'range'; slide.min = c.least; slide.max = c.most; slide.step = 1; slide.setAttribute('aria-label', 'Bet amount'); slide.disabled = c.least === c.most; slide.addEventListener('input', () => { amount = Number(slide.value); label(); }); acts.append(go);
        const set = (words, n) => button(words, 'pk-chip', () => { amount = n; label(); }); foot.replaceChildren(el('div', 'pk-size', set('Min', c.least), set('Half pot', c.half), set('Pot', c.pot), set('All in', c.most), slide), acts); label();
      } else foot.replaceChildren(acts);
    } else { acts.append(tag(button('Change table', 'pk-quiet', () => send({ t: 'leave' })), 'leave')); foot.replaceChildren(acts); }
    if (keep) foot.querySelector(`[data-pk="${keep}"]`)?.focus({ preventScroll: true });
    const line = c ? `Your turn. ${c.check ? 'Nothing to call.' : `${c.owed} to call.`}` : t.result ? middle : ''; if (line !== spoke) { spoke = line; live.textContent = line; } clock();
  }
  function clock() { if (!table) return; const n = body.querySelector('.is-turn'); if (n) { const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000)); n.style.setProperty('--left', left / 20); n.dataset.left = left; } }
  setInterval(() => { if (open) clock(); }, 500);
  let opener = null;
  root.CKPoker.open = (from) => { if (!box) build(); if (open) return; opener = from || null; open = true; tries = 0; purse.textContent = ''; say(''); body.replaceChildren(el('p', 'pk-lead', 'Opening the tables\u2026')); foot.replaceChildren(); box.showModal(); connect(); };
  document.addEventListener('click', (e) => { const b = e.target.closest?.('#lobby-poker'); if (b && !b.disabled) { e.preventDefault(); root.CKPoker.open(b); } });
  const ready = () => { const b = document.getElementById('lobby-poker'); if (b) { b.hidden = false; b.disabled = false; } }; ready(); document.addEventListener('DOMContentLoaded', ready);
})(typeof window !== 'undefined' ? window : globalThis);
