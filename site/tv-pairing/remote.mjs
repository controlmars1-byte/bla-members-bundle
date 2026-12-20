const VIEWS = [
  {n:1,label:'Slip'},{n:2,label:'Ladder'},{n:3,label:'Grid'},
  {n:4,label:'Focus'},{n:5,label:'Split'},{n:6,label:'Multi'},
];
const SIZES = [{id:'s',label:'Small'},{id:'m',label:'Medium'},{id:'l',label:'Large'}];
const STYLES = [{id:'f',label:'Arena'},{id:'c',label:'Pro'},{id:'d',label:'Glass'}];
const SLEEPS = [0,15,30,60];
const STREAMS = {
  lp:{name:'NBA League Pass',url:'https://www.nba.com/watch/league-pass-stream'},
  prime:{name:'NBA on Prime Video',url:'https://www.primevideo.com/search/ref=atv_nb_sug?phrase=NBA'},
  kayo:{name:'Kayo Sports',url:'https://kayosports.com.au/'},
};
export const WATCH_SERVICES = [
  {id:'prime',label:'Prime Video',url:STREAMS.prime.url},
  {id:'kayo',label:'Kayo',url:STREAMS.kayo.url},
  {id:'lp',label:'League Pass',url:STREAMS.lp.url},
];
export function normalizeRemoteStyle(style) {
  return style === 'c' || style === 'd' || style === 'f' ? style : 'f';
}
export function applyRemoteTheme(style) {
  const next = normalizeRemoteStyle(style);
  document.body?.setAttribute('data-remote-style', next);
  document.documentElement.setAttribute('data-remote-style', next);
  return next;
}

const node = (tag, label) => { const e = document.createElement(tag); if (label) e.textContent = label; return e; };
function press(sel) { const el = document.querySelector(sel); if (el) { el.click(); return true; } return false; }
function setLayout(n) {
  try { localStorage.setItem('npb.tv.layout', String(n)); } catch {}
  try {
    const url = new URL(location.href);
    url.searchParams.set('layout', String(n));
    history.replaceState(null, '', url.pathname + url.search + (url.hash || '#/live?tv=1'));
  } catch {}
  window.dispatchEvent(new Event('tvlayout'));
  const btn = [...document.querySelectorAll('.tv-pick-btn')].find(b => b.textContent.trim().startsWith(String(n)));
  btn?.click();
}
function setSize(size) {
  try { localStorage.setItem('npb.tv.size', size); } catch {}
  document.documentElement.setAttribute('data-tv-size', size);
  const btn = [...document.querySelectorAll('.tv-size-btn')].find(b => b.textContent.trim().toLowerCase() === size);
  btn?.click();
}
function setStyle(style) {
  try { localStorage.setItem('npb.tv.style', style); } catch {}
  document.documentElement.setAttribute('data-tv-style', style);
  window.dispatchEvent(new Event('tvstyle'));
  document.querySelector('.tv-style-' + style)?.click();
}

async function loadLadder() {
  const res = await fetch('/api/ladder/official', { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) throw new Error('Ladder unavailable');
  return res.json();
}

function ladderMarkup(data, highlight) {
  const days = Array.isArray(data?.days) ? data.days : [];
  const pending = data?.pendingSlot || days.find(d => d.outcome === 'PENDING' || d.result === 'PENDING') || null;
  const wrap = node('section');
  wrap.className = 'ck-tv-ladder-panel' + (highlight ? ' is-hot' : '');
  wrap.setAttribute('data-testid', 'ck-tv-ladder-panel');
  wrap.append(node('h2', 'Rocket Ladder Challenge'));
  wrap.append(node('p', 'Level ' + (data?.level || '—') + ' · ' + (data?.done || 0) + '/' + (data?.total || 10) + ' · tracking only. This site never places bets.'));
  const list = node('ol');
  for (const day of days) {
    const item = node('li');
    const hit = day.outcome === 'HIT' || day.result === 'WON' || day.statResult === 'HIT';
    item.dataset.day = String(day.day);
    item.dataset.outcome = hit ? 'HIT' : (day.outcome || day.result || 'PENDING');
    if (pending && day.day === pending.day) item.classList.add('is-current');
    item.append(node('strong', 'Day ' + day.day + ' · ' + (hit ? 'HIT' : (day.result || 'PENDING'))));
    item.append(node('span', (day.labels || day.legs || []).join(' + ') || 'Pick not published'));
    list.append(item);
  }
  wrap.append(list);
  if (pending) {
    const slip = node('div');
    slip.className = 'ck-tv-quick-slip';
    slip.dataset.testid = 'ck-tv-quick-slip';
    slip.append(node('b', 'Current leg · Day ' + pending.day));
    slip.append(node('p', (pending.labels || pending.legs || []).join(' + ') || 'No current pick published.'));
    wrap.append(slip);
  }
  return wrap;
}

export async function fillLadderPanel(highlight = false) {
  const host = document.querySelector('[data-ck-ladder-panel]');
  if (!host) return null;
  try {
    const data = await loadLadder();
    host.replaceChildren(ladderMarkup(data, highlight));
    return data;
  } catch {
    host.replaceChildren(node('p', 'Rocket Ladder is unavailable right now.'));
    return null;
  }
}

function ensureChrome() {
  let bar = document.querySelector('.ck-tv-remote-status');
  if (bar) return bar;
  bar = node('div');
  bar.className = 'ck-tv-remote-status';
  bar.setAttribute('data-testid', 'ck-tv-remote-status');
  document.body.append(bar);
  return bar;
}

function ensureOverlay() {
  let dim = document.querySelector('.ck-tv-sleep-overlay');
  if (dim) return dim;
  dim = node('div');
  dim.className = 'ck-tv-sleep-overlay';
  dim.hidden = true;
  dim.setAttribute('data-testid', 'ck-tv-sleep-overlay');
  dim.append(node('p', 'TV dimmed. Tap the remote or press any key to wake.'));
  document.body.append(dim);
  return dim;
}

function playChime() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  try {
    const ctx = playChime.ctx || (playChime.ctx = new Ctx());
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.36);
    return true;
  } catch { return false; }
}

function hitKeys() {
  const keys = new Set();
  for (const el of document.querySelectorAll('[data-tone="hit"], .ck-tv-neon-props [data-tone="hit"], .ck-tv-count-circle')) {
    const host = el.closest('[data-tone]') || el;
    if (host.getAttribute('data-tone') === 'hit' || el.closest('[data-tone="hit"]')) {
      keys.add((host.getAttribute('aria-label') || host.textContent || '').trim());
    }
  }
  for (const el of document.querySelectorAll('[data-outcome="HIT"], .rk-slip')) {
    const text = (el.textContent || '').trim();
    if (/\bHIT\b/.test(text)) keys.add(text.slice(0, 80));
  }
  return keys;
}

export function mountTvRemote() {
  let last = null, seenHits = hitKeys(), audioReady = false, idleTimer = 0, sleepMin = 0, soundOn = false;
  const overlay = ensureOverlay();
  const status = ensureChrome();
  const unlock = () => {
    audioReady = true;
    playChime.ctx?.resume?.().catch(() => {});
    status.dataset.soundReady = soundOn ? 'ready' : 'off';
  };
  const wake = () => {
    overlay.hidden = true;
    document.documentElement.classList.remove('ck-tv-asleep');
    armSleep();
  };
  const armSleep = () => {
    clearTimeout(idleTimer);
    if (!sleepMin) return;
    idleTimer = setTimeout(() => {
      overlay.hidden = false;
      document.documentElement.classList.add('ck-tv-asleep');
    }, sleepMin * 60_000);
  };
  const onActivity = () => { if (!overlay.hidden) wake(); else armSleep(); };
  window.addEventListener('pointerdown', () => { unlock(); onActivity(); }, true);
  window.addEventListener('keydown', () => { unlock(); onActivity(); }, true);
  overlay.addEventListener('click', wake);

  const watchHits = () => {
    const next = hitKeys();
    if (soundOn && audioReady) {
      for (const key of next) if (key && !seenHits.has(key)) playChime();
    }
    seenHits = next;
  };
  const hitTimer = setInterval(watchHits, 1500);

  async function apply(remote) {
    if (!remote || typeof remote !== 'object') return;
    last = remote;
    sleepMin = Number(remote.sleep) || 0;
    soundOn = !!remote.sound;
    status.replaceChildren(
      node('span', 'Remote · View ' + (remote.view || document.documentElement.getAttribute('data-tv-layout') || '—')),
      node('span', 'Sleep ' + (sleepMin ? sleepMin + 'm' : 'Off')),
      node('span', soundOn ? (audioReady ? 'Sound ready' : 'Sound on · tap TV once') : 'Sound off'),
    );
    status.dataset.soundReady = soundOn ? (audioReady ? 'ready' : 'waiting') : 'off';
    if (remote.view) setLayout(remote.view);
    if (remote.size) setSize(remote.size);
    if (remote.style) setStyle(remote.style);
    if (remote.refresh && remote.refresh !== apply.refresh) {
      apply.refresh = remote.refresh;
      press('[aria-label="Refresh now"]');
    }
    if (remote.quickSlip && remote.quickSlip !== apply.quickSlip) {
      apply.quickSlip = remote.quickSlip;
      setLayout(2);
      await fillLadderPanel(true);
    }
    if (remote.stream && remote.stream !== apply.stream) {
      apply.stream = remote.stream;
      const svc = STREAMS[remote.stream];
      if (svc) {
        setLayout(remote.view || 1);
        try { window.open(svc.url, 'ck-tv-stream', 'popup=yes,noopener=yes,width=960,height=640'); } catch {}
        status.append(node('span', svc.name + ' opened beside the box score. Streams stay in their own window.'));
      }
    }
    if (typeof remote.fullscreen === 'boolean' && remote.fullscreen !== apply.fullscreen) {
      apply.fullscreen = remote.fullscreen;
      const root = document.documentElement;
      if (remote.fullscreen) {
        const req = root.requestFullscreen || root.webkitRequestFullscreen;
        Promise.resolve(req ? req.call(root) : null).catch(() => {});
        document.documentElement.classList.add('ck-tv-fs-fallback');
      } else {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        Promise.resolve(exit ? exit.call(document) : null).catch(() => {});
        document.documentElement.classList.remove('ck-tv-fs-fallback');
      }
    }
    if (remote.exit && remote.exit !== apply.exit) {
      apply.exit = remote.exit;
      press('[title="Leave TV mode"]');
    }
    if (Number(document.documentElement.getAttribute('data-tv-layout')) === 2 || remote.view === 2) await fillLadderPanel(!!remote.quickSlip);
    armSleep();
  }

  const layoutWatch = setInterval(() => {
    if (document.documentElement.getAttribute('data-tv-layout') === '2') fillLadderPanel(false);
  }, 4000);

  return {
    apply,
    stop() {
      clearInterval(hitTimer);
      clearInterval(layoutWatch);
      clearTimeout(idleTimer);
    },
  };
}

function pod(label, row) {
  const wrap = node('div');
  wrap.className = 'ck-remote-pod';
  wrap.append(node('span', label), row);
  wrap.firstChild.className = 'ck-pod-label';
  return wrap;
}

export function mountWatchBox(root, { getPhone, call, onStatus }) {
  const box = node('section');
  box.className = 'ck-watch-box';
  box.setAttribute('data-testid', 'ck-watch-box');
  const kicker = node('span', 'Watch');
  kicker.className = 'ck-watch-kicker';
  const row = node('div');
  row.className = 'ck-watch-row';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Watch');
  for (const svc of WATCH_SERVICES) {
    const a = node('a', svc.label);
    a.className = 'ck-watch-btn';
    a.href = svc.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.dataset.service = svc.id;
    a.addEventListener('click', () => {
      const phone = getPhone?.();
      if (!phone || !call) return;
      call('remote', { phone, cmd: 'stream', value: svc.id }).catch(err => onStatus?.(err.message));
    });
    row.append(a);
  }
  box.append(kicker, row);
  root.append(box);
  return box;
}

export function mountPhoneRemote(root, { getPhone, call }) {
  const box = node('section');
  box.className = 'ck-phone-remote';
  box.hidden = true;
  box.setAttribute('data-testid', 'ck-phone-remote');
  const head = node('div');
  head.className = 'ck-remote-head';
  const led = node('span');
  led.className = 'ck-remote-led';
  led.setAttribute('aria-hidden', 'true');
  const title = node('h2', 'Remote');
  head.append(led, title);
  const views = node('div'); views.className = 'ck-remote-row ck-view-grid'; views.setAttribute('role', 'group'); views.setAttribute('aria-label', 'Views 1-6');
  const sizes = node('div'); sizes.className = 'ck-remote-row'; sizes.setAttribute('aria-label', 'Text size');
  const styles = node('div'); styles.className = 'ck-remote-row'; styles.setAttribute('aria-label', 'Colour style');
  const sleeps = node('div'); sleeps.className = 'ck-remote-row'; sleeps.setAttribute('aria-label', 'Sleep timer');
  const actions = node('div'); actions.className = 'ck-remote-row ck-remote-hero';
  const slip = node('div'); slip.className = 'ck-phone-quick-slip'; slip.hidden = true; slip.dataset.testid = 'ck-phone-quick-slip';
  const status = node('p'); status.className = 'ck-remote-status'; status.setAttribute('role', 'status');
  let latestRevision = -1;
  const send = async (cmd, value) => {
    const phone = getPhone();
    if (!phone) return;
    try {
      const r = await call('remote', { phone, cmd, value });
      if (getPhone() !== phone) return;
      paint(r.remote);
      status.textContent = '';
    } catch (e) { if (getPhone() === phone) status.textContent = e.message; }
  };
  for (const view of VIEWS) {
    const b = node('button');
    b.type = 'button';
    b.className = 'ck-view-key';
    b.dataset.view = String(view.n);
    b.title = 'View ' + view.n + ' ' + view.label;
    b.setAttribute('aria-label', 'View ' + view.n + ' ' + view.label);
    b.append(node('b', String(view.n)), node('span', view.label));
    b.onclick = () => send('view', view.n);
    views.append(b);
  }
  for (const size of SIZES) {
    const b = node('button', size.label); b.type = 'button'; b.className = 'ck-size-key'; b.dataset.size = size.id; b.onclick = () => send('size', size.id); sizes.append(b);
  }
  for (const style of STYLES) {
    const b = node('button', style.label); b.type = 'button'; b.className = 'ck-style-key'; b.dataset.style = style.id; b.onclick = () => send('style', style.id); styles.append(b);
  }
  for (const mins of SLEEPS) {
    const b = node('button', mins ? mins + 'm' : 'Off'); b.type = 'button'; b.className = 'ck-sleep-key'; b.dataset.sleep = String(mins); b.onclick = () => send('sleep', mins); sleeps.append(b);
  }
  const mk = (label, fn, cls) => { const b = node('button', label); b.type = 'button'; if (cls) b.className = cls; b.onclick = fn; actions.append(b); return b; };
  mk('Refresh', () => send('refresh', true));
  mk('Fullscreen', () => send('fullscreen', true));
  mk('Exit full screen', () => send('fullscreen', false));
  mk('Exit TV Mode', () => send('exit', true), 'ck-hero-exit');
  mk('NBA League Pass', () => send('stream', 'lp'));
  mk('NBA on Prime Video', () => send('stream', 'prime'));
  mk('Kayo Sports', () => send('stream', 'kayo'));
  const soundBtn = mk('HIT Sound', () => send('sound', soundBtn.dataset.on !== '1'), 'ck-sound-key');
  mk('Quick-slip', async () => {
    await send('quickSlip', true);
    try {
      const data = await loadLadder();
      const pending = data.pendingSlot || (data.days || []).find(d => d.result === 'PENDING' || d.outcome === 'PENDING');
      slip.hidden = false;
      slip.replaceChildren(
        node('h3', 'Quick-slip'),
        node('p', pending ? ('Day ' + pending.day + ' · ' + ((pending.labels || pending.legs || []).join(' + ') || 'Pending')) : 'No current leg'),
      );
    } catch { slip.hidden = false; slip.textContent = 'Ladder unavailable'; }
  }, 'ck-hero-slip');
  box.append(
    head,
    pod('Views 1–6', views),
    pod('Size', sizes),
    pod('Style', styles),
    pod('Sleep', sleeps),
    pod('TV', actions),
    slip,
    status,
  );
  root.append(box);
  function paint(remote) {
    if (!remote) return;
    if (Number.isSafeInteger(remote.revision)) {
      if (remote.revision < latestRevision) return;
      latestRevision = remote.revision;
    }
    applyRemoteTheme(remote.style);
    led.classList.toggle('is-on', true);
    soundBtn.dataset.on = remote.sound ? '1' : '0';
    soundBtn.textContent = remote.sound ? 'HIT Sound On' : 'HIT Sound';
    soundBtn.setAttribute('aria-pressed', String(!!remote.sound));
    for (const b of views.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.view) === remote.view));
    for (const b of sizes.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.size === remote.size));
    for (const b of styles.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.style === normalizeRemoteStyle(remote.style)));
    for (const b of sleeps.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.sleep) === Number(remote.sleep || 0)));
  }
  return {
    show(remote) { box.hidden = false; paint(remote); },
    hide() { latestRevision = -1; box.hidden = true; slip.hidden = true; led.classList.remove('is-on'); },
    paint,
  };
}
