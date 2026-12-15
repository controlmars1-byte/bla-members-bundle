import { renderThreePmRules } from "./challenges.js";
import { buildThreePmViewState } from "./three-pm-view-state.js";
import {
  createLiveThreePointState,
  readNbaThreePointSnapshot,
  applyLiveThreePointSnapshot,
  markLiveThreePointUnavailable,
  getLiveThreePointStatus,
  evaluateEntryProgress,
  parseEntryThreshold,
} from './live-three-point-state.js';

const GAME_ID = /^\d{10}$/;
const PLAYER_ID = /^\d{1,12}$/;
const cleanText = value => typeof value === 'string' ? value.slice(0, 120) : '';
const gameIdOf = game => GAME_ID.test(String(game?.gameId)) ? String(game.gameId) : null;
const playerIdOf = player => PLAYER_ID.test(String(player?.personId)) ? String(player.personId) : null;
const teamName = team => cleanText(team?.teamTricode) || [cleanText(team?.teamCity), cleanText(team?.teamName)].filter(Boolean).join(' ') || 'Team';
const playerName = player => cleanText(player?.name) || [cleanText(player?.firstName), cleanText(player?.familyName)].filter(Boolean).join(' ') || 'Player';

/**
 * Read-only live view. verifiedEntry must come from an authenticated, accepted
 * server entry adapter, never query parameters/localStorage. There is currently
 * no challenge-entry API wired here; the default is pending entry and goal.
 * Aggregate box-score increments animate observations, not individual shot events.
 */
export function mountLiveHoop(container, { notify, verifiedEntry = null, memberId = null } = {}) {
  if (!container || typeof container.querySelector !== 'function') throw new TypeError('A live hoop container is required.');
  const entry = verifiedEntry && verifiedEntry.source === 'server' && verifiedEntry.verified === true && verifiedEntry.accepted === true ? { ...verifiedEntry } : null;
  const configuredGoal = entry && Number.isInteger(entry.goal) && entry.goal > 0 && entry.goal <= 200 ? entry.goal : null;
  let selectedGame = entry && GAME_ID.test(String(entry.gameId)) ? String(entry.gameId) : '';
  let selectedPlayer = entry && PLAYER_ID.test(String(entry.playerId)) ? String(entry.playerId) : '';
  let players = [];
  let games = [];
  let state = null;
  let disposed = false;
  let busy = false;
  let authenticated = false;
  let authBlocked = false;
  let feedProblem = null;
  let generation = 0;
  let requestController;
  let pollTimer;
  let requestTimer;
  let lastScoreboardAt = 0;
  let playerOptionsKey = '';
  let animationTimer;
  let animationQueue = [];
  let animating = false;
  let swishTotal = 0;
  let soundEnabled = false;
  let soundRequest = 0;
  let audioContext = null;
  const playingSounds = new Set();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  container.innerHTML = `<section class="ckhoop ckhoop-status-first" aria-labelledby="ckhoop-title">
    <header class="ckhoop-heading"><div><p class="ckhoop-eyebrow">THREE-POINT MADE</p><h1 id="ckhoop-title">3PM Challenge</h1><p>Read-only tracking · no challenge entry is placed</p></div><a class="ckhoop-back" href="#challenges">All challenges <span aria-hidden="true">↗</span></a></header>
    <section class="ck3pm-stage" aria-label="Round and data status">
      <div class="ck3pm-status-title"><p class="ckhoop-eyebrow">CURRENT ROUND</p><span class="ck3pm-status-chip" data-round-status="pending">Pending</span></div>
      <h2 data-round-title>No open round confirmed</h2><p data-round-copy>Approved selections and entry details will appear when a round is ready.</p>
      <div class="ck3pm-data"><span>DATA STATUS</span><strong data-hoop-badge>Waiting for verified round data</strong><small data-last-confirmed hidden></small></div>
    </section>
    <section class="ckhoop-court" aria-label="Live basketball hoop display">
      <div class="ckhoop-court-top"><span class="ckhoop-player-name" data-hoop-player-name>Select a player</span></div>
      <div class="ckhoop-hoop-scene" aria-hidden="true"><div class="ckhoop-backboard"><span></span></div><div class="ckhoop-rim"></div><div class="ckhoop-net"></div><div class="ckhoop-ball"></div><div class="ckhoop-splash"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="ckhoop-floor"></div><span class="ckhoop-make-label" data-hoop-make-label></span></div>
      <div class="ckhoop-counter"><div class="ckhoop-count-circle" data-hoop-counter role="group" aria-label="Made-three counter"><strong data-hoop-count>—</strong><span>CONFIRMED MADE THREES</span></div><small data-hoop-count-label>No verified made-three count yet</small></div>
    </section>
    <div class="ck3pm-tiles">
      <section class="ck3pm-tile" data-round-goal-tile aria-labelledby="ck3pm-goal"><h2 id="ck3pm-goal">OVERALL GOAL</h2><strong data-hoop-goal>—</strong><p data-hoop-goal-note>Round-wide target not connected</p></section>
      <section class="ck3pm-tile" data-personal-state="pending" aria-labelledby="ck3pm-personal"><h2 id="ck3pm-personal">MY PROGRESS</h2><strong data-hoop-entry>No accepted entry</strong><span data-hoop-threshold hidden></span><div class="ckhoop-entry-state" data-hoop-entry-state role="status" aria-live="polite"><span data-personal-icon aria-hidden="true">○</span><span data-personal-label>Waiting for your accepted entry</span></div></section>
    </div>
    <button type="button" class="ckhoop-refresh" data-hoop-refresh>Check for updates <span aria-hidden="true">↻</span></button>
    <div class="ck3pm-detail-grid">
      <div class="ck3pm-rules-list">${renderThreePmRules()}</div>
      <aside class="ckhoop-controls">
        <section class="ckhoop-panel"><p class="ckhoop-eyebrow">FOLLOW THE GAME</p><h2>Choose your view.</h2><label for="ckhoop-game">Game<select id="ckhoop-game" disabled><option value="">Loading available games…</option></select></label><label for="ckhoop-player">Player<select id="ckhoop-player" disabled><option value="">Choose a game first</option></select></label><p class="ckhoop-selection-note">Changing the view does not create or change a challenge entry.</p><p class="ckhoop-small">Each member’s entry line is separate.</p><div class="ckhoop-feed-status" data-hoop-feed-status role="status" aria-live="polite">Checking the authenticated NBA feed…</div><a class="ckhoop-signin" href="../index.html" data-hoop-signin hidden>Return to members sign-in <span aria-hidden="true">↗</span></a><p class="ckhoop-updated" data-hoop-updated>Not checked yet</p></section>
        <div class="ckhoop-sound-bar"><button type="button" class="ckhoop-sound-toggle" data-hoop-sound aria-pressed="false">Swish sound: off</button><p data-hoop-sound-note>Optional sound, only for new counts that qualify for your accepted entry.</p></div>
        <p class="ckhoop-small">The circle turns green only with a verified entry and a fresh qualifying count. This screen does not settle entries or award Coins.</p>
        <p class="ckhoop-provenance">NBA box-score observations. The counter follows every confirmed total. Swishes and green splashes mark fresh qualifying increases for your accepted entry; this feed does not provide individual shot events. Initial loads and reconnections sync silently.</p>
      </aside>
    </div>
    <p class="ckhoop-sr" data-hoop-announcement role="status" aria-live="polite"></p>
  </section>`;

  const el = selector => container.querySelector(selector);
  const gameSelect = el('#ckhoop-game');
  const playerSelect = el('#ckhoop-player');
  const refreshButton = el('[data-hoop-refresh]');
  const feedStatus = el('[data-hoop-feed-status]');
  const signIn = el('[data-hoop-signin]');
  const badge = el('[data-hoop-badge]');
  const scene = el('.ckhoop-hoop-scene');
  const announcement = el('[data-hoop-announcement]');
  const countCircle = el('[data-hoop-counter]');
  const soundButton = el('[data-hoop-sound]');
  const soundNote = el('[data-hoop-sound-note]');
  gameSelect.setAttribute('data-hoop-game', '');
  playerSelect.setAttribute('data-hoop-player', '');
  scene.setAttribute('data-hoop-swish-total', '0');
  const setFeedStatus = message => { if (feedStatus.textContent !== message) feedStatus.textContent = message; };

  function currentEntryProgress() {
    const activeEntry = authenticated && entry && String(entry.gameId) === selectedGame && String(entry.playerId) === selectedPlayer ? entry : null;
    return state ? evaluateEntryProgress(state, activeEntry, { memberId, goal: activeEntry ? configuredGoal : null }) : null;
  }
  function stopSounds() {
    for (const sound of playingSounds) {
      sound.source.onended = null;
      try { sound.source.stop(); } catch { /* Already ended. */ }
      sound.source.disconnect(); sound.filter.disconnect(); sound.gain.disconnect();
    }
    playingSounds.clear();
  }
  function updateSoundControl() {
    soundButton.setAttribute('aria-pressed', String(soundEnabled));
    soundButton.textContent = soundEnabled ? 'Swish sound: on' : 'Swish sound: off';
  }
  function playSwishSound() {
    if (!soundEnabled || !audioContext || audioContext.state !== 'running' || disposed || document.hidden) return;
    // A short original noise envelope, filtered to suggest a ball through a net.
    // No audio files, recording, microphone or remote service are used.
    try {
      const duration = 0.28;
      const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * duration), audioContext.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
      const source = audioContext.createBufferSource(); source.buffer = buffer;
      const filter = audioContext.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.7;
      const gain = audioContext.createGain();
      const start = audioContext.currentTime + (reducedMotion.matches ? 0 : 0.3);
      filter.frequency.setValueAtTime(4000, start);
      filter.frequency.exponentialRampToValueAtTime(1000, start + duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter); filter.connect(gain); gain.connect(audioContext.destination);
      const sound = { source, filter, gain };
      playingSounds.add(sound);
      source.onended = () => { playingSounds.delete(sound); source.disconnect(); filter.disconnect(); gain.disconnect(); };
      source.start(start); source.stop(start + duration);
    } catch {
      soundEnabled = false; stopSounds(); updateSoundControl();
      soundNote.textContent = 'Sound could not play. Live count tracking continues.';
    }
  }
  const onSound = async () => {
    const request = ++soundRequest;
    if (soundEnabled) { soundEnabled = false; stopSounds(); updateSoundControl(); return; }
    const AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) { soundNote.textContent = 'Swish sound is unavailable in this browser.'; soundButton.disabled = true; return; }
    soundButton.disabled = true;
    try {
      audioContext ??= new AudioContextType({ latencyHint: 'interactive' });
      await audioContext.resume();
      if (disposed || request !== soundRequest || document.hidden) return;
      soundEnabled = audioContext.state === 'running';
      soundNote.textContent = soundEnabled ? 'Sound enabled. Only fresh qualifying count increases will play a swish.' : 'Tap again to enable sound when your browser is ready.';
      updateSoundControl();
    } catch { if (!disposed) { soundEnabled = false; soundNote.textContent = 'Sound could not be enabled. Live count tracking continues.'; updateSoundControl(); } }
    finally { if (!disposed) soundButton.disabled = false; }
  };

  function stopAnimations() {
    window.clearTimeout(animationTimer);
    animationQueue = [];
    animating = false;
    scene.classList.remove('is-swish');
    stopSounds();
  }
  function playNext() {
    if (disposed || document.hidden || animating || !animationQueue.length) return;
    const step = animationQueue.shift();
    const progress = currentEntryProgress();
    if (!progress?.entryReady || progress.hit !== true || step.to < progress.threshold) { animationQueue = []; return; }
    animating = true;
    playSwishSound();
    if (!reducedMotion.matches) {
      scene.dataset.hoopSwishTotal = String(++swishTotal);
      scene.classList.remove('is-swish');
      el('[data-hoop-make-label]').textContent = `${step.to} MADE`;
      // A frame boundary restarts consecutive qualifying count celebrations.
      void scene.offsetWidth;
      scene.classList.add('is-swish');
    }
    animationTimer = window.setTimeout(() => {
      animating = false;
      scene.classList.remove('is-swish');
      playNext();
    }, reducedMotion.matches ? 350 : 1050);
  }
  function announceIncrease(steps) {
    if (!steps.length) return;
    announcement.textContent = `${players.find(player => player.id === selectedPlayer)?.name || 'Selected player'}: ${state.count} made threes. ${steps.length} newly observed ${steps.length === 1 ? 'count' : 'counts'}.`;
    const progress = currentEntryProgress();
    if (!progress?.entryReady || progress.hit !== true) return;
    animationQueue.push(...steps.filter(step => step.to >= progress.threshold));
    playNext();
  }

  function renderProgress() {
    if (disposed) return;
    const feed = state ? getLiveThreePointStatus(state) : { status: 'pending', stale: false };
    const activeEntry = authenticated && entry && String(entry.gameId) === selectedGame && String(entry.playerId) === selectedPlayer ? entry : null;
    const progress = state ? evaluateEntryProgress(state, activeEntry, { memberId, goal: activeEntry ? configuredGoal : null }) : null;
    const ready = Boolean(progress?.entryReady);
    const parsedLine = ready ? parseEntryThreshold(activeEntry) : null;
    const view = buildThreePmViewState({
      // Only a 401/403 from the feed means signed out; a feed outage does not.
      authenticated: authenticated || !authBlocked,
      round: { confirmed: ready, goal: ready ? configuredGoal : null },
      feed: {
        ...feed, count: state?.count, verified: state?.lastReceivedAt != null,
        unavailable: Boolean(feedProblem), signIn: authBlocked, paused: document.hidden,
      },
      entryProgress: progress,
      lastConfirmedAt: state?.lastReceivedAt,
    });
    const count = view.count, threshold = ready ? progress.threshold : null;
    const currentPlayer = players.find(player => player.id === selectedPlayer);
    const chip = el('[data-round-status]');
    chip.dataset.roundStatus = view.roundStatus;
    chip.textContent = view.roundStatusLabel;
    el('[data-round-title]').textContent = view.roundTitle;
    el('[data-round-copy]').textContent = view.roundCopy;
    badge.textContent = view.dataStatus;
    badge.dataset.status = feed.stale || feedProblem ? 'stale' : feed.status;
    const last = el('[data-last-confirmed]');
    last.hidden = view.lastConfirmedAt === null;
    if (!last.hidden) {
      const time = new Intl.DateTimeFormat('en-AU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(view.lastConfirmedAt);
      last.textContent = `Last verified ${time}`;
      el('[data-hoop-updated]').textContent = `Last checked ${time}`;
    }
    el('[data-hoop-player-name]').textContent = currentPlayer?.name || (selectedPlayer ? 'Selected player' : 'Select a player');
    el('[data-hoop-count]').textContent = count === null ? '—' : String(count);
    countCircle.classList.toggle('is-entry-success', view.success);
    countCircle.classList.toggle('is-stale', view.stale);
    el('[data-hoop-count-label]').textContent = view.countNote;
    el('[data-hoop-goal]').textContent = view.goal === null ? '—' : String(view.goal);
    el('[data-hoop-goal-note]').textContent = view.goalNote;
    el('[data-hoop-entry]').textContent = ready ? `${parsedLine.operator === 'at-least' ? 'At least' : 'Over'} ${parsedLine.line}` : 'No accepted entry';
    const thresholdText = el('[data-hoop-threshold]');
    thresholdText.textContent = ready ? `Your first qualifying count is ${threshold} made threes.` : '';
    thresholdText.hidden = !ready;
    el('[data-personal-state]').dataset.personalState = view.personalState;
    const entryState = el('[data-hoop-entry-state]');
    entryState.classList.toggle('is-threshold-reached', view.success);
    const label = view.personalState === 'signed-out' ? 'Sign in to see your accepted entry' :
      view.personalState === 'pending' ? 'Waiting for your accepted entry' :
      view.personalState === 'unavailable' ? 'Entry ready · waiting for a fresh verified count' :
      view.success ? `Your entry threshold is reached at ${count} made threes` :
      `${Math.max(0, threshold - count)} more made ${threshold - count === 1 ? 'three' : 'threes'} to your accepted line`;
    const personalLabel = el('[data-personal-label]');
    const personalIcon = el('[data-personal-icon]');
    if (personalLabel.textContent !== label) personalLabel.textContent = label;
    if (personalIcon.textContent !== (view.success ? '✓' : '○')) personalIcon.textContent = view.success ? '✓' : '○';
  }

  function updateGameOptions() {
    const option = (value, text) => { const item = document.createElement('option'); item.value = value; item.textContent = text; return item; };
    const options = [option('', games.length ? 'Choose a game' : 'No games available in this scoreboard')];
    for (const game of games) options.push(option(game.id, `${game.away} at ${game.home} · ${game.status === 2 ? 'Live' : game.status === 3 ? 'Final' : game.statusText || 'Upcoming'}`));
    if (selectedGame && !games.some(game => game.id === selectedGame)) options.push(option(selectedGame, `${entry && selectedGame === String(entry.gameId) ? 'Accepted entry game' : 'Previously selected game'} · ${selectedGame}`));
    gameSelect.replaceChildren(...options);
    gameSelect.disabled = options.length <= 1;
    gameSelect.value = selectedGame;
  }
  function updatePlayerOptions() {
    const key = JSON.stringify(players.map(player => [player.id, player.name, player.team]));
    if (key !== playerOptionsKey || !playerSelect.options.length) {
      const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = players.length ? 'Choose a player' : 'Player list not available yet';
      const options = [placeholder];
      for (const player of players) { const option = document.createElement('option'); option.value = player.id; option.textContent = `${player.name} · ${player.team}`; options.push(option); }
      if (selectedPlayer && !players.some(player => player.id === selectedPlayer)) { const option = document.createElement('option'); option.value = selectedPlayer; option.textContent = 'Selected player · unavailable in the current feed'; options.push(option); }
      playerSelect.replaceChildren(...options);
      playerOptionsKey = key;
    }
    playerSelect.disabled = !players.length;
    playerSelect.value = selectedPlayer;
  }

  async function readFeed(path, signal) {
    const response = await fetch(path, { method: 'GET', credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal });
    if (!response.ok) {
      const error = new Error(response.status === 401 || response.status === 403 ? 'Sign in with an eligible members account to view the NBA feed.' : response.status === 502 ? 'The NBA feed is temporarily unavailable.' : `The NBA feed is unavailable (HTTP ${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }
  function schedule() {
    window.clearTimeout(pollTimer);
    if (!disposed && !document.hidden && !authBlocked) pollTimer = window.setTimeout(poll, 3000);
  }
  async function poll() {
    if (disposed || busy || document.hidden) return;
    busy = true;
    const current = ++generation;
    const controller = new AbortController();
    requestController = controller;
    refreshButton.disabled = true;
    let timedOut = false;
    requestTimer = window.setTimeout(() => { timedOut = true; controller.abort(); }, 9000);
    try {
      if (!lastScoreboardAt || Date.now() - lastScoreboardAt >= 30000) {
        const raw = await readFeed('/api/nba?feed=scoreboard', controller.signal);
        if (disposed || current !== generation) return;
        if (!Array.isArray(raw?.scoreboard?.games)) throw new Error('The scoreboard response is not available.');
        authenticated = true;
        authBlocked = false; signIn.hidden = true; feedProblem = null;
        const seen = new Set();
        games = raw.scoreboard.games.filter(game => { const id = gameIdOf(game); if (!id || seen.has(id)) return false; seen.add(id); return true; }).map(game => ({ id: String(game.gameId), home: teamName(game.homeTeam), away: teamName(game.awayTeam), status: Number(game.gameStatus), statusText: cleanText(game.gameStatusText) }));
        lastScoreboardAt = Date.now();
        if (!selectedGame) selectedGame = games.find(game => game.status === 2)?.id || '';
        updateGameOptions();
      }
      if (!selectedGame) {
        setFeedStatus(games.length ? 'Choose a game and player to follow the actual made-three count.' : 'No games are available in the current scoreboard. We will check again.');
        renderProgress();
        return;
      }
      const gameId = selectedGame;
      const boxStartedAt = Date.now();
      const raw = await readFeed(`/api/nba?feed=boxscore&gameId=${encodeURIComponent(gameId)}`, controller.signal);
      if (disposed || current !== generation || gameId !== selectedGame) return;
      if (!raw?.game || gameIdOf(raw.game) !== gameId) throw new Error('The box score does not match the selected game.');
      authenticated = true;
      authBlocked = false; signIn.hidden = true; feedProblem = null;
      const list = [raw.game.homeTeam, raw.game.awayTeam].flatMap(team => (Array.isArray(team?.players) ? team.players : []).map(player => ({ id: playerIdOf(player), name: playerName(player), team: teamName(team) }))).filter(player => player.id);
      const counts = new Map();
      for (const player of list) counts.set(player.id, (counts.get(player.id) || 0) + 1);
      players = list.filter(player => counts.get(player.id) === 1);
      updatePlayerOptions();
      if (!selectedPlayer) {
        setFeedStatus(players.length ? 'Game feed connected. Choose a player to follow their made threes.' : 'The player list is not available for this game yet.');
        el('[data-hoop-updated]').textContent = `Feed checked ${new Intl.DateTimeFormat('en-AU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(Date.now())}`;
        renderProgress();
        return;
      }
      if (!state || state.gameId !== gameId || state.playerId !== selectedPlayer) state = createLiveThreePointState({ gameId, playerId: selectedPlayer });
      const snapshot = readNbaThreePointSnapshot(raw, { gameId, playerId: selectedPlayer, requestStartedAt: boxStartedAt, receivedAt: Date.now() });
      const result = applyLiveThreePointSnapshot(state, snapshot);
      state = result.state;
      if (['correction', 'resync', 'pending'].includes(result.kind)) stopAnimations();
      renderProgress();
      setFeedStatus(!snapshot.verified ? snapshot.reason : result.kind === 'baseline' ? 'Current count synced. Earlier makes are not replayed.' : result.kind === 'correction' || result.kind === 'resync' ? result.message : state.gameStatus === 3 ? 'Final box-score total. This display does not settle your challenge entry.' : state.gameStatus === 1 ? 'Game is upcoming. Waiting for live box-score counts.' : 'Connected. The count is checked every three seconds while this view is visible.');
      announceIncrease(result.steps);
      authBlocked = false;
      signIn.hidden = true;
    } catch (error) {
      if (disposed || current !== generation || document.hidden) return;
      const message = timedOut ? 'The feed check timed out. The last known count is retained.' : error.message || 'The NBA feed could not be checked.';
      feedProblem = message;
      if (error.status === 401 || error.status === 403) { authenticated = false; authBlocked = true; signIn.hidden = false; gameSelect.disabled = true; playerSelect.disabled = true; }
      if (!lastScoreboardAt) { const item = document.createElement('option'); item.value = ''; item.textContent = authBlocked ? 'Sign in to load games' : 'Games unavailable · retrying'; gameSelect.replaceChildren(item); gameSelect.disabled = true; }
      if (state) state = markLiveThreePointUnavailable(state, { reason: message });
      stopAnimations();
      setFeedStatus(message);
      renderProgress();
    } finally {
      if (current === generation) {
        window.clearTimeout(requestTimer);
        requestController = null;
        busy = false;
        refreshButton.disabled = false;
        schedule();
      }
    }
  }
  function restart({ refreshGames = false } = {}) {
    generation += 1;
    requestController?.abort();
    window.clearTimeout(requestTimer);
    window.clearTimeout(pollTimer);
    requestController = null;
    busy = false;
    authBlocked = false;
    if (refreshGames) lastScoreboardAt = 0;
    poll();
  }
  const onGame = () => {
    selectedGame = GAME_ID.test(gameSelect.value) ? gameSelect.value : '';
    selectedPlayer = entry && String(entry.gameId) === selectedGame ? String(entry.playerId) : '';
    players = []; playerOptionsKey = ''; state = null; swishTotal = 0; scene.dataset.hoopSwishTotal = '0'; stopAnimations(); updatePlayerOptions(); renderProgress(); restart();
  };
  const onPlayer = () => {
    selectedPlayer = players.some(player => player.id === playerSelect.value) ? playerSelect.value : '';
    state = selectedGame && selectedPlayer ? createLiveThreePointState({ gameId: selectedGame, playerId: selectedPlayer }) : null;
    swishTotal = 0; scene.dataset.hoopSwishTotal = '0'; stopAnimations(); renderProgress(); restart();
  };
  const onRefresh = () => { setFeedStatus('Checking for a fresh update…'); restart({ refreshGames: true }); };
  const onVisibility = () => {
    if (document.hidden) {
      generation += 1; requestController?.abort(); requestController = null; busy = false;
      window.clearTimeout(requestTimer); window.clearTimeout(pollTimer); stopAnimations();
      soundRequest += 1; soundEnabled = false; updateSoundControl();
      if (audioContext?.state === 'running') audioContext.suspend().catch(() => {});
      if (state) state = markLiveThreePointUnavailable(state, { reason: 'Updates paused while this view is hidden.' });
      renderProgress();
    } else { setFeedStatus('Reconnecting and syncing the current count…'); restart({ refreshGames: true }); }
  };
  const onMotionChange = () => { if (reducedMotion.matches) stopAnimations(); };
  gameSelect.addEventListener('change', onGame);
  playerSelect.addEventListener('change', onPlayer);
  refreshButton.addEventListener('click', onRefresh);
  soundButton.addEventListener('click', onSound);
  document.addEventListener('visibilitychange', onVisibility);
  reducedMotion.addEventListener('change', onMotionChange);
  const staleTimer = window.setInterval(() => { if (!disposed && !document.hidden) renderProgress(); }, 5000);
  renderProgress();
  poll();
  return () => {
    disposed = true; generation += 1; requestController?.abort();
    soundRequest += 1; soundEnabled = false;
    window.clearTimeout(requestTimer); window.clearTimeout(pollTimer); window.clearInterval(staleTimer); stopAnimations();
    gameSelect.removeEventListener('change', onGame); playerSelect.removeEventListener('change', onPlayer); refreshButton.removeEventListener('click', onRefresh);
    soundButton.removeEventListener('click', onSound);
    if (audioContext && audioContext.state !== 'closed') audioContext.close().catch(() => {});
    document.removeEventListener('visibilitychange', onVisibility); reducedMotion.removeEventListener('change', onMotionChange);
  };
}
