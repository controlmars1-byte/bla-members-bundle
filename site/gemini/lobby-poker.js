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
  // A card has two real sides, so it can be dealt face down and turned over. `up` false shows its back.
  function card(c, small, up = true) {
    const f = c && face(c), front = el('span', 'pk-side' + (f?.red ? ' is-red' : ''), ...(f ? [el('b', '', f.rank), el('em', '', f.suit)] : [])), n = el('span', 'pk-card' + (small ? ' is-small' : '') + (c && up ? '' : ' is-down'), el('span', 'pk-in', front, el('span', 'pk-side is-back')));
    if (f && up) { n.setAttribute('role', 'img'); n.setAttribute('aria-label', f.say); } else n.setAttribute('aria-hidden', 'true');
    return n;
  }
  // Card movement. The table is drawn again on every message, so each move is remembered by name with its start time and picked up where it was.
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches, moves = new Map(), DEAL = 380, TURN = 420;
  let turned = 0, turnAt = 0, dealt = 0;
  const once = (key, wait) => { if (!moves.has(key)) moves.set(key, performance.now() + wait); return moves.get(key); };
  function play(n, frames, ms, at) { const past = performance.now() - at; if (past >= ms || still()) return; const a = n.animate(frames, { duration: ms, delay: Math.max(0, -past), easing: 'cubic-bezier(.2,.75,.3,1)', fill: 'backwards' }); if (past > 0) a.currentTime = past; }
  function fly(n, key, wait, turn) {
    const at = once(key, wait), deck = body.querySelector('.pk-deck')?.getBoundingClientRect(), r = n.getBoundingClientRect(); if (!deck || !r.width) return;
    const x = deck.left + deck.width / 2 - r.left - r.width / 2, y = deck.top + deck.height / 2 - r.top - r.height / 2, spin = x < 0 ? -200 : 200;
    play(n, [{ transform: `translate3d(${x}px,${y}px,0) rotateX(55deg) rotateZ(${spin}deg) scale(${deck.width / r.width})`, opacity: 0 }, { opacity: 1, offset: .12 }, { transform: `translate3d(${x * .3}px,${y * .3 - 14}px,40px) rotateX(24deg) rotateZ(${spin * .2}deg) scale(1.04)`, offset: .62 }, { transform: 'none' }], DEAL, at);
    if (turn) flip(n, key + ':turn', at + DEAL - performance.now());
  }
  function flip(n, key, wait) { play(n.firstChild, [{ transform: 'rotateY(180deg)' }, { transform: 'translateZ(26px) rotateY(80deg) scale(1.1)', offset: .5 }, { transform: 'rotateY(0deg)' }], TURN, once(key, wait)); }
  function animate(t) {
    if (dealt !== t.hand) { dealt = t.hand; moves.clear(); turned = 0; turnAt = 0; if (t.stage !== 'waiting') stage?.deal(); }
    if (t.stage === 'waiting') return;
    const n = t.seats.length, order = (i) => (i - t.button - 1 + n) % n;
    body.querySelectorAll('.pk-hand').forEach((h) => { const i = Number(h.dataset.seat); [...h.children].forEach((c, k) => { if (t.seats[i].cards.length) flip(c, `show${i}:${k}`, k * 120); else fly(c, `s${i}:${k}`, (order(i) + k * n) * 45); }); });
    body.querySelectorAll('.pk-board .pk-card').forEach((c, i) => fly(c, `b${i}`, i < 3 ? i * 130 : 0, true));
    body.querySelectorAll('.pk-mine .pk-card').forEach((c, k) => { fly(c, `me${k}`, (order(t.me) + k * n) * 45); if (turned === t.hand) flip(c, `mine${k}`, k * 90); });
    if (!turnAt) turnAt = Date.now() + 4500;
  }
  // The 3D table and dealer arrive after the first draw. One stage per table, and none at all if the phone can't draw it.
  let stage = null, stageFor = null, stageUp = false;
  let celebration;
  function updatePresentation() {
    const theme = stageUp && stageFor === table?.id && stage?.theme;
    if (theme) box.dataset.roomTheme = theme;
    else delete box.dataset.roomTheme;
    if (!celebration) return;
    if (!open || !table?.roomKey) { celebration.leave(); return; }
    celebration.enter(table.roomKey);
    celebration.observe(table.roomKey, table);
  }
  function putStage(t) {
    const felt = body.querySelector('.pk-felt'); if (!felt) return;
    if (stage && stageFor === t.id) { felt.classList.toggle('has-stage', stageUp); felt.prepend(stage.canvas); stage.wake(); return; }
    if (stageFor === t.id) return; dropStage(); stageFor = t.id;
    import('/gemini/poker-stage.js').then((m) => m.makeStage(t.id)).then((made) => { if (!open || stageFor !== t.id || table?.id !== t.id) return made.free(); stage = made; stageUp = false;
      // The flat table stays until the 3D one has really been drawn, and comes back if the phone drops it.
      made.first(() => { stageUp = true; body.querySelector('.pk-felt')?.classList.add('has-stage'); updatePresentation(); }); made.canvas.addEventListener('webglcontextlost', () => { if (stage === made) { stageUp = false; body.querySelector('.pk-felt')?.classList.remove('has-stage'); updatePresentation(); } });
      putStage(table); }).catch(() => {});
  }
  function dropStage() { stage?.free(); stage?.canvas.remove(); stage = null; stageFor = null; stageUp = false; }
  function turnOver() { if (table && turned !== table.hand && table.seats[table.me]?.cards.length) { turned = table.hand; paintTable(); } }
  // Swipe your cards up to turn them over. A tap or the keyboard does the same, and they turn by themselves after a few seconds.
  function mine(me, t) {
    const up = turned === t.hand || still(), cards = me.cards.map((x) => card(x, false, up)); if (up) return el('div', 'pk-mine', ...cards);
    const b = el('button', 'pk-peek', el('span', 'pk-pair', ...cards), el('small', '', 'Swipe up to turn over')); b.type = 'button'; b.setAttribute('aria-label', `Turn over your cards: ${me.cards.map((x) => face(x).say).join(' and ')}`);
    let y = null; const pull = (v) => cards.forEach((c, k) => { c.style.transform = v ? `translateY(${-v * .5}px) rotateX(${Math.min(62, v)}deg) rotateZ(${(k ? 1 : -1) * v * .05}deg)` : ''; });
    b.addEventListener('pointerdown', (e) => { y = e.clientY; try { b.setPointerCapture(e.pointerId); } catch { /* the tap still works */ } });
    b.addEventListener('pointermove', (e) => { if (y === null) return; const v = Math.max(0, y - e.clientY); pull(Math.min(80, v)); if (v > 46) { y = null; turnOver(); } });
    for (const k of ['pointerup', 'pointercancel']) b.addEventListener(k, () => { y = null; pull(0); });
    b.addEventListener('click', turnOver); return el('div', 'pk-mine', b);
  }
  function build() {
    purse = el('span', 'pk-purse'); note = el('p', 'pk-note'); note.setAttribute('role', 'alert'); live = el('p', 'pk-live'); live.setAttribute('role', 'status');
    body = el('div', 'pk-body'); foot = el('div', 'pk-foot'); const h = el('h2', '', 'Poker'); h.id = 'pk-title';
    box = el('dialog', 'pk', el('header', 'pk-top', h, purse, (() => { const b = button('\u2715', 'pk-x', () => box.close()); b.setAttribute('aria-label', 'Close poker'); return b; })()), body, note, foot, live);
    box.setAttribute('aria-labelledby', 'pk-title'); document.body.append(box);
    // Load once with the dialog. Older servers or missing effects leave all table controls usable.
    import('/gemini/poker-celebration.mjs').then(({ attachCelebration }) => {
      celebration = attachCelebration(box);
      updatePresentation();
    }).catch(() => {});
    import('/gemini/poker-stage.js').then((m) => m.warmupPokerStage?.(1)).catch(() => {});
    box.addEventListener('close', () => { open = false; dropStage(); updatePresentation(); clearTimeout(wait); send({ t: 'leave' }); const s = sock; sock = null; setTimeout(() => s?.close(), 150); table = lobby = null; opener?.focus?.(); });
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
    updatePresentation();
    if (!stage) stageFor = null; // a table that couldn't load its 3D gets another go next time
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
    if (!mine && s.held && !s.folded) { const h = el('span', 'pk-hand', ...(s.cards.length ? s.cards.map((c) => card(c, true)) : [card(null, true), card(null, true)])); h.dataset.seat = i; n.append(h); }
    n.append(el('b', '', mine ? 'You' : s.name), el('span', 'pk-chips', num(s.chips)));
    const word = table.stage === 'done' && s.won ? `+${num(s.won)}` : s.folded ? 'Fold' : s.bet ? `Bet ${num(s.bet)}` : table.stage !== 'waiting' && !s.in ? 'Next hand' : s.last === 'Check' ? 'Check' : ''; if (word) n.append(el('small', '', word));
    if (table.button === i && table.stage !== 'waiting') { const d = el('i', 'pk-dealer', 'D'); d.title = 'Dealer'; n.append(d); }
    return n;
  }
  function paintTable() {
    const t = table, me = t.seats[t.me], c = choices(t), keep = document.activeElement?.dataset?.pk;
    const middle = t.result ? t.result.winners.map((w) => `${me && w.name === me.name && me.won ? 'You win' : `${w.name} wins`} ${num(w.won)}${w.hand ? ` \u00b7 ${w.hand}` : ''}`).join(', ') : t.stage === 'waiting' ? (t.seats.filter(Boolean).length < 2 ? 'Waiting for another player' : 'Next hand soon') : `Pot ${num(t.pot)}`;
    body.className = 'pk-body'; body.replaceChildren(el('div', 'pk-felt', el('i', 'pk-top3d'), el('i', 'pk-deck'), el('div', 'pk-middle', el('div', 'pk-board', ...Array.from({ length: 5 }, (_, i) => (t.board[i] ? card(t.board[i]) : el('i', 'pk-slot')))), el('p', '', middle)), ...t.seats.map(seat)), me?.cards.length ? mine(me, t) : el('div', 'pk-mine', el('p', '', me && t.stage !== 'waiting' && !me.in ? 'You are in from the next hand.' : 'Your cards show here.')));
    putStage(t); animate(t);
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
    updatePresentation();
  }
  function clock() { if (!table) return; const n = body.querySelector('.is-turn'); if (n) { const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000)); n.style.setProperty('--left', left / 20); n.dataset.left = left; } }
  setInterval(() => { if (open) { clock(); if (turnAt && Date.now() > turnAt) turnOver(); } }, 500);
  let opener = null;
  root.CKPoker.open = (from) => { if (!box) build(); if (open) return; opener = from || null; open = true; tries = 0; purse.textContent = ''; say(''); body.replaceChildren(el('p', 'pk-lead', 'Opening the tables\u2026')); foot.replaceChildren(); box.showModal(); connect(); };
  document.addEventListener('click', (e) => { const b = e.target.closest?.('#lobby-poker'); if (b && !b.disabled) { e.preventDefault(); root.CKPoker.open(b); } });
  const ready = () => { const b = document.getElementById('lobby-poker'); if (b) { b.hidden = false; b.disabled = false; } }; ready(); document.addEventListener('DOMContentLoaded', ready);
})(typeof window !== 'undefined' ? window : globalThis);
