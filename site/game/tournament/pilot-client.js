let use3d=false, canvasSteer=0, canvasJump=false, rackChoice=null;
// Visualization and inputs only: the dev server runs every step.
const el = id => document.getElementById(id);
const isMemberRace = document.body.hasAttribute("data-member-race");
const isGuestRace = document.body.hasAttribute("data-guest-race");
const hasPopulationSettings = isMemberRace && document.body.hasAttribute("data-population-settings");
const tokenKey = isGuestRace ? "lolnba-guest-race-token" : isMemberRace ? "lolnba-member-race-token" : "lolnba-local-pilot-token";
const apiPrefix = isGuestRace ? "/game/guest/api/" : isMemberRace ? "/game/online/api/" : "/api/";
const keys = new Set();
const pointers = new Map();
const recognised = new Map([
  ["arrowleft", "left"], ["a", "left"], ["arrowright", "right"], ["d", "right"],
  [" ", "jump"], ["shift", "dive"],
]);
const labels = {
  MEMBERSHIP_REQUIRED: "Sign in through the member site to join an online race.",
  BAD_ALIAS: "Use 1–18 letters, numbers, spaces, underscores or dashes.",
  ROSTER_LOCKED: "Avatar selection is closed.",
  ALREADY_VOTED: "Your vote for this round was already counted.",
  VOTE_CLOSED: "The spectator vote has closed.",
  QUEUE_FULL: "The queue is full.",
  BAD_POPULATION: "Choose 30–100 total racers, at least 40% Minions, and at least one member place within the remaining field.",
};
let token = sessionStorage.getItem(tokenKey);
let state;
let seq = 0;
let inputRound;
let lastVote;
let stopped = false;
let reconnecting = false;
const canvas = el("court");
const ctx = canvas.getContext("2d");
const colourFor = (view, member) => view.avatars.find(a => a.id === member.avatar)?.colour || "#ccc";

async function request(path, payload, timeoutMs) {
  // A stalled mobile connection must not freeze the only state loop forever.
  const abort = timeoutMs ? new AbortController() : null;
  const timer = abort ? setTimeout(() => abort.abort(), timeoutMs) : null;
  try {
    const response = await fetch(apiPrefix + path, {
      method: payload ? "POST" : "GET",
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      ...(abort ? { signal: abort.signal } : {}),
    });
    const out = await response.json();
    if (!response.ok) throw new Error(out.error || "NETWORK_ERROR");
    return out;
  } catch (e) {
    if (abort?.signal.aborted) throw new Error("NETWORK_ERROR");
    throw e;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
function option(value, text) {
  const node = document.createElement("option");
  node.value = value;
  node.textContent = text;
  return node;
}
function line(parent, text) {
  const node = document.createElement("li");
  node.textContent = text;
  parent.append(node);
}
// Snapshot polling is independent of DOM churn. Preserve list nodes, focus
// and screen reader stability unless the data that the list presents changes.
const renderedLists = new WeakMap();
function changedList(node, rows, make) {
  const signature = JSON.stringify(rows);
  if (renderedLists.get(node) === signature) return;
  renderedLists.set(node, signature);
  node.replaceChildren();
  for (const row of rows) make(node, row);
}
function report(e) { el("error").textContent = labels[e.message] || "Pilot request refused: " + e.message; }

const populationSettings = el("population-settings");
const percentLabel = value => new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 }).format(value);
function populationChoice() {
  const fieldSize = el("population-field").valueAsNumber;
  const minions = el("population-minions").valueAsNumber;
  const memberLimit = el("population-members").valueAsNumber;
  if (![fieldSize, minions, memberLimit].every(Number.isSafeInteger)
    || fieldSize < 30 || fieldSize > 100
    || minions < Math.ceil(fieldSize * .4) || minions >= fieldSize
    || memberLimit < 1 || memberLimit > fieldSize - minions) throw new Error("BAD_POPULATION");
  return { fieldSize, minions, memberLimit };
}
function previewPopulation(changed) {
  const field = el("population-field"), minion = el("population-minions"), member = el("population-members");
  const fieldSize = field.valueAsNumber;
  const previousLimit = Number(member.max);
  if (Number.isSafeInteger(fieldSize) && fieldSize >= 30 && fieldSize <= 100) {
    minion.min = String(Math.ceil(fieldSize * .4));
    minion.max = String(fieldSize - 1);
    if (changed === "field" && Number.isSafeInteger(minion.valueAsNumber))
      minion.value = String(Math.min(fieldSize - 1, Math.max(Number(minion.min), minion.valueAsNumber)));
    const minions = minion.valueAsNumber;
    if (Number.isSafeInteger(minions) && minions >= Number(minion.min) && minions < fieldSize) {
      member.max = String(fieldSize - minions);
      if (changed && (member.valueAsNumber === previousLimit || member.valueAsNumber > Number(member.max)))
        member.value = member.max;
    }
  }
  try {
    const { fieldSize, minions, memberLimit } = populationChoice();
    el("population-preview").textContent = `${fieldSize} racers · ${minions} Minions (${percentLabel(minions / fieldSize * 100)}%) · up to ${memberLimit} members`;
  } catch {
    el("population-preview").textContent = labels.BAD_POPULATION;
  }
}
if (populationSettings) {
  populationSettings.hidden = !hasPopulationSettings;
  // Hidden private-pilot preferences never participate in form validation.
  populationSettings.disabled = !hasPopulationSettings;
  if (hasPopulationSettings) {
    for (const [id, changed] of [["population-field", "field"], ["population-minions", "minions"], ["population-members", "members"]])
      el(id).addEventListener("input", () => previewPopulation(changed));
    previewPopulation();
  }
}
function renderPopulation(view, room) {
  const summary = el("population-summary"), population = room?.population;
  if (!summary) return;
  summary.hidden = !population;
  if (!population) return;
  const put = (id, value) => { const node = el(id); if (node.textContent !== value) node.textContent = value; };
  put("population-total-count", String(population.fieldSize));
  put("population-member-count", `${population.members} / ${population.memberLimit} places`);
  put("population-ai-count", String(population.aiRacers));
  put("population-minion-count", String(population.minions));
  put("population-ratio", `${population.minions} of ${population.fieldSize} racers are Minions (${percentLabel(population.minionPercent)}%).`);
  put("population-room-note", room.phase === "lobby"
    ? "This lobby's field settings are fixed. Members replace ordinary AI places until the roster locks; Minion places stay reserved."
    : "Roster locked. This field follows the host's lobby settings.");
  const host = room.roster.find(member => member.id === room.hostId);
  el("population-host").hidden = !host;
  if (host) put("population-host", room.hostId === view.self.id ? "You are the lobby host" : `${host.alias} · Lobby host`);
}

function draw(view, room) {
  const w = canvas.width, h = canvas.height;
  const px = x => w / 2 - x * (w - 48) / 24;
  const me=room.racers.find(r=>r.id===view.self.id);
  const extent=Math.min(145,view.rules.finishZ);
  const lo=Math.max(0,Math.min(view.rules.finishZ-extent,(me?.z??0)-25)),hi=lo+extent;
  const pz = z => h - 22 - (z-lo)*(h-44)/extent;
  const visible = z => z >= lo-5 && z <= hi+5;
  el("course-progress").textContent=view.rules.fullLength && me
    ? `District ${Math.min(10,1+Math.floor(me.z/384))}/10 · ${Math.floor(me.z)} / ${view.rules.finishZ} m` : "";
  ctx.fillStyle = "#bf8754";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#eee5d8";
  ctx.lineWidth = 2;
  ctx.strokeRect(px(12), pz(hi), px(-12) - px(12), pz(lo) - pz(hi));
  if (hi===view.rules.finishZ) ctx.strokeRect(px(12), pz(view.rules.finishZ), px(-12) - px(12), 3);
  if (room.purplePad && visible(room.purplePad.z)) {
    const x=px(room.purplePad.x),z=pz(room.purplePad.z);
    ctx.fillStyle="#642193";ctx.beginPath();ctx.arc(x,z,8,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="#f2c2ff";ctx.stroke();
  }
  for (const p of room.hazards) {
    if(!visible(p.z))continue;
    ctx.fillStyle = p.type === "rolling-balls" ? "#a83c1f" : "#fbfbff";
    ctx.beginPath();
    ctx.ellipse(px(p.x), pz(p.z), p.radius * 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const box of room.crates ?? []) {
    if(!visible(box.z))continue;
    const x=px(box.x),z=pz(box.z);
    ctx.fillStyle="#241d49";ctx.fillRect(x-7,z-7,14,14);
    ctx.fillStyle="#ffd966";ctx.font="bold 12px system-ui";ctx.fillText("?",x-3,z+4);
  }
  for (const rocket of room.rockets ?? []) {
    if(!visible(rocket.z))continue;
    const x=px(rocket.x),z=pz(rocket.z);
    ctx.strokeStyle="#ff9326";ctx.lineWidth=3;ctx.beginPath();
    ctx.moveTo(x,z);ctx.lineTo(x+(px(rocket.from.x)-x)*.18,z+(pz(rocket.from.z)-z)*.18);ctx.stroke();
    ctx.fillStyle="#fff2ca";ctx.beginPath();ctx.arc(x,z,4,0,2*Math.PI);ctx.fill();
  }
  for (const pad of room.itemPads ?? []) {
    if(!visible(pad.z))continue;
    const x=px(pad.x),z=pz(pad.z);
    ctx.fillStyle=pad.kind==="laser"?"#075b7d":"#1d6532";
    ctx.fillRect(x-6,z-6,12,12);
    ctx.fillStyle="#fff";ctx.font="bold 10px system-ui";ctx.fillText(pad.kind==="laser"?"L":"T",x-3,z+3);
  }
  for (const turtle of room.turtles ?? []) {
    if(!visible(turtle.z))continue;
    ctx.fillStyle="#21823b";ctx.strokeStyle="#ffe9a5";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(px(turtle.x),pz(turtle.z),5,0,2*Math.PI);ctx.fill();ctx.stroke();
  }
  for (const beam of room.itemBeams ?? []) {
    ctx.strokeStyle="#61efff";ctx.lineWidth=3;ctx.beginPath();
    ctx.moveTo(px(beam.x),pz(beam.z));ctx.lineTo(px(beam.toX),pz(beam.toZ));ctx.stroke();
  }
  for (const racer of room.racers) {
    if(!visible(racer.z))continue;
    const m = room.roster.find(x => x.id === racer.id);
    if ((!m && !racer.minion && !racer.aiRacer) || racer.dnf) continue;
    if (racer.perfectBoost) {
      ctx.fillStyle="#50ff73";ctx.beginPath();ctx.ellipse(px(racer.x),pz(racer.z)+8,5,13,0,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle = racer.minion ? "#76dbce" : racer.aiRacer ? "#ffc267" : colourFor(view, m);
    ctx.strokeStyle = racer.id === view.self.id ? "#fff" : "#111";
    ctx.beginPath();
    ctx.arc(px(racer.x), pz(racer.z) - racer.y * 3, racer.minion ? 4 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#0d1628";
    ctx.font = "bold 13px system-ui";
    if (m) ctx.fillText(m.alias, px(racer.x) + 11, pz(racer.z) - 4);
  }
}
function render(view) {
  if (state && view.serverNow < state.serverNow) return;
  state = view;
  seq = Math.max(seq, view.self.lastInputSeq);
  el("join").hidden = true;
  const room = view.room;
  el("match").hidden = !room;
  renderPopulation(view, room);
  if(document.body.hasAttribute("data-3d"))el("match").dataset.phase=room?.phase??"";
  if (!room) {
    el("status").textContent = view.self.queued ? "Waiting for the next race…" : "Session is not queued.";
    if (!view.self.queued) el("join").hidden = false;
    return;
  }
  const me = room.roster.find(m => m.id === view.self.id);
  el("status").textContent = view.self.queued ? "Queued for the next lobby" : "Connected as " + me.alias;
  el("room-title").textContent = room.phase === "lobby" ? "Avatar lobby" : room.phase === "race"
    ? "Round " + room.round.number + (room.round.final ? " · final" : "") : room.phase === "between" ? "Next round soon" : "Match complete";
  const remaining = Math.max(0, Math.ceil(((room.phase === "lobby" ? room.lockAt : room.round?.endsAt ?? view.serverNow) - view.serverNow) / 1000));
  el("clock").textContent = room.phase === "lobby" ? "Avatar lock in " + remaining + " s" : room.phase === "race" ? remaining + " s left" : "";
  el("avatars").hidden = room.phase !== "lobby";
  if (!el("avatar").options.length) for (const a of view.avatars) el("avatar").append(option(a.id, a.name));
  if (document.activeElement !== el("avatar")) el("avatar").value = me.avatar;
  const ais = room.racers.filter(r => r.aiRacer);
  const legend = el("ai-legend");
  if (legend) {
    legend.hidden = room.phase !== "race" || !ais.length;
    const label = ais.length + (ais.length === 1 ? " gold AI racer" : " gold AI racers") + " · Small teal karts are Minions";
    if (legend.textContent !== label) legend.textContent = label;
  }
  const names = ais.map(r=>r.alias);
  if (room.phase === "lobby" && room.aiSeats > 0) names.push("AI racers will fill empty seats when the race starts.");
  for (const m of room.roster) {
    const avatar = view.avatars.find(a => a.id === m.avatar)?.name;
    names.push(`${m.alias} · ${avatar} · ${m.role}${m.id === room.hostId ? " · Host" : ""}${m.connected ? "" : " · disconnected"}`);
  }
  changedList(el("roster"), names, line);
  const standings=el("race-standings");
  standings.hidden=room.phase!=="race"||!room.standings?.length;
  if (!standings.hidden) changedList(standings,room.standings.map(row=>[row.place,row.alias,row.band]),(parent,[place,alias,band])=>{
    const item=document.createElement("li");
    item.dataset.band=band;
    item.textContent=(place ? ["1st ","2nd ","3rd "][place-1] : "")+alias;
    const group={top:"Top ten",bottom:"Bottom ten",out:"Out"}[band];
    item.setAttribute("aria-label",item.textContent+(group?", "+group:""));
    parent.append(item);
  });
  const fire=el("fire-rocket");
  fire.hidden=use3d || room.phase!=="race" || me.role!=="racer";
  fire.disabled=!room.hasRocket;
  const fireItem=el("fire-item");
  fireItem.hidden=use3d || room.phase!=="race" || me.role!=="racer";
  fireItem.disabled=!room.heldItem || itemRequest;
  fireItem.textContent=room.heldItem ? `Fire ${room.heldItem} (Q)` : "No kart item held";
  el("purple-release").textContent=room.purpleRelease?"RELEASE NOW · JUMP":room.purpleFlight?"Watch the board…":"";
  const warning=(room.rockets??[]).some(r=>r.target===view.self.id)?"Leader rocket locked on!":"";
  if(el("rocket-warning").textContent!==warning) el("rocket-warning").textContent=warning;
  const voted = lastVote === room.id + ":" + room.round?.number;
  el("vote").hidden = isGuestRace || !(me.role === "spectator" && room.phase === "race" && view.serverNow < room.round.voteClosesAt);
  el("vote-button").disabled = voted;
  if (!el("hazard").options.length) for (const h of room.votes) el("hazard").append(option(h, h.replaceAll("-", " ")));
  el("again").hidden = !(["spectator", "podium"].includes(me.role) && !view.self.queued);
  const results=(room.result?.placements??[]).map(result=>{
    const alias=room.roster.find(m=>m.id===result.id)?.alias??"Racer";
    return `${result.rank}. ${alias} · ${(result.tick/60).toFixed(2)} s`;
  });
  for(const id of room.result?.dnf??[]) results.push(`${room.roster.find(m=>m.id===id)?.alias??"Racer"} · DNF`);
  changedList(el("results"),results,line);
  if (!use3d) draw(view, room);
  else {
    const choices=[...(room.heldItem?[room.heldItem]:[]),...(room.hasRocket?["rocket"]:[])];
    if(!choices.includes(rackChoice))rackChoice=choices[0]??null;
    el("rack").hidden=room.phase!=="race"||me.role!=="racer";
    const label=rackChoice ? "Ready: "+rackChoice+(choices.length===2?" · "+choices.join(" + "):"") : "No race item held";
    if(el("rack-summary").textContent!==label) el("rack-summary").textContent=label;
    el("rack-next").hidden=choices.length<2;
  }
  document.dispatchEvent(new CustomEvent("lolnba-pilot-state",{detail:view}));
  const currentRound = room.round ? room.id + ":" + room.round.number : null;
  if (currentRound !== inputRound) {
    inputRound = currentRound;
    if (room.round) sendInput(); // On reload, release stale controls using the latest server sequence.
  }
}

// Static development serves this same client at /pilot.js; keep it
// dependency-free so both private and hosted routes run it unchanged.
const remainingPollDelay = elapsed => Math.max(16, 75 - Math.max(0, Number.isFinite(elapsed) ? elapsed : 0));
// BL-26 (Grok 4.7): on a slow link one serialized poll only lands every
// RTT+16ms (~145ms at 110ms latency), so playback has to cover long, uneven
// gaps. When the measured round trip is longer than the 75ms cadence, stagger
// one extra state request so replies land about every 75ms. Starts are never
// closer than 75ms (the existing low-latency ceiling), never more than two are
// in flight, replies older than one already rendered are dropped, and failures
// back off instead of retrying in a tight loop.
const POLL_INTERVAL = 75, POLL_TIMEOUT = 4000, POLL_MAX_IN_FLIGHT = 2;
const pollFailureDelay = failures => Math.min(2000, 75 * 2 ** Math.max(0, Math.min(5, failures - 1)));
const shouldOverlapPoll = (rtt, inFlight, failures) =>
  failures === 0 && Number.isFinite(rtt) && rtt > POLL_INTERVAL + 10 && inFlight < POLL_MAX_IN_FLIGHT;
let pollTimer = null, pollsInFlight = 0, lastPollStart = 0, pollRtt = NaN, pollFailures = 0, pollIssued = 0, pollRendered = 0;
function schedulePoll(delay) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, delay);
}
async function poll() {
  clearTimeout(pollTimer);
  pollTimer = null;
  if (!token || stopped) return;
  const started = performance.now(), id = ++pollIssued;
  pollsInFlight++;
  lastPollStart = started;
  if (shouldOverlapPoll(pollRtt, pollsInFlight, pollFailures)) schedulePoll(POLL_INTERVAL);
  let failed = false;
  try {
    const view = await request("state", undefined, POLL_TIMEOUT);
    const rtt = performance.now() - started;
    pollRtt = Number.isFinite(pollRtt) ? pollRtt + (rtt - pollRtt) * .25 : rtt;
    pollFailures = 0;
    if (reconnecting) { reconnecting = false; el("error").textContent = ""; }
    if (token && id > pollRendered) { pollRendered = id; render(view); }
  } catch (e) {
    failed = true;
    pollFailures++;
    pollRtt = NaN;
    if (["SESSION_REQUIRED", "MEMBERSHIP_REQUIRED"].includes(e.message)) {
      sessionStorage.removeItem(tokenKey);
      token = null;
      state = null;
      el("join").hidden = false;
      el("match").hidden = true;
      el("status").textContent = "Race session expired. Join again.";
      if (e.message === "MEMBERSHIP_REQUIRED") report(e);
    } else {
      reconnecting = true;
      el("error").textContent = "Connection interrupted. Trying to return to the same race…";
    }
  } finally {
    pollsInFlight--;
  }
  if (!token || stopped || pollTimer !== null) return;
  schedulePoll(failed ? pollFailureDelay(pollFailures) : remainingPollDelay(performance.now() - lastPollStart));
}

el("join").addEventListener("submit", async e => {
  e.preventDefault();
  const submit = e.submitter;
  if (isGuestRace && submit?.disabled) return;
  if (isGuestRace && submit) submit.disabled=true;
  try {
    if (token) render(await request("queue", {}));
    else {
      const joined = await request("join", { alias: el("alias").value,
        ...(hasPopulationSettings && populationSettings ? { population: populationChoice() } : {}) });
      token = joined.token;
      sessionStorage.setItem(tokenKey, token);
      render(joined.state);
      const banner = el("new-pickups");
      if (isMemberRace && banner) {
        try {
          const key = "lolnba-pickup-launch-seen";
          if (!localStorage.getItem(key)) {
            localStorage.setItem(key, "1");
            banner.hidden = false;
            setTimeout(() => { banner.hidden = true; }, 3000);
          }
        } catch { /* A disabled store must not affect joining the game. */ }
      }
      poll();
    }
  } catch (err) { report(err); }
  finally { if (isGuestRace && submit) submit.disabled=false; }
});
el("avatar").addEventListener("change", async e => {
  try { render(await request("avatar", { avatar: e.target.value })); } catch (err) { report(err); }
});
el("vote-button").addEventListener("click", async () => {
  try {
    const r = await request("vote", { round: state.room.round.number, hazard: el("hazard").value });
    lastVote = r.room.id + ":" + r.room.round.number;
    render(r);
  } catch (err) { report(err); }
});
el("again").addEventListener("click", async () => {
  try { render(await request("queue", {})); } catch (err) { report(err); }
});

let rocketRequest=false;
async function shootLeader() {
  if (!state?.room?.round || !state.room.hasRocket || rocketRequest) return;
  try {
    rocketRequest=true;
    const r=await request("fire-rocket",{round:state.room.round.number});
    if (!r.fired) el("error").textContent="No leader target available. Your rocket is still held.";
  } catch(err){report(err);}
  finally {rocketRequest=false;}
}
el("fire-rocket").addEventListener("click",shootLeader);
let itemRequest=false;
async function shootItem() {
  if (!state?.room?.round || !state.room.heldItem || itemRequest) return;
  try {
    itemRequest=true;
    const r=await request("fire-item",{round:state.room.round.number,kind:state.room.heldItem});
    if (!r.fired) el("error").textContent="No kart in range. Your item is still held.";
  } catch(err){report(err);}
  finally {itemRequest=false;}
}
el("fire-item").addEventListener("click",shootItem);
function sendInput() {
  const room = state?.room;
  const me = room?.roster.find(m => m.id === state.self.id);
  if (!room?.round || me?.role !== "racer" || room.racers.find(p => p.id === me.id)?.finished) return;
  const held = new Set([...keys, ...pointers.values()]);
  // Chase view/course sketch both put world -X on the player's right.
  const x = canvasSteer || Number(held.has("left")) - Number(held.has("right"));
  request("input", { round: room.round.number, seq: ++seq, x, jump: held.has("jump") || canvasJump, dive: held.has("dive") })
    .catch(e => { if (!["STALE_INPUT", "NOT_RACING"].includes(e.message)) report(e); });
}
for (const kind of ["keydown", "keyup"]) addEventListener(kind, e => {
  if (e.target.matches?.("input,select,button,textarea")) return;
  if (!use3d && kind==="keydown" && !e.repeat && e.key.toLowerCase()==="e") { e.preventDefault(); void shootLeader(); return; }
  if (!use3d && kind==="keydown" && !e.repeat && e.key.toLowerCase()==="q") { e.preventDefault(); void shootItem(); return; }
  const key = recognised.get(e.key.toLowerCase());
  if (!key) return;
  e.preventDefault();
  const was = keys.has(key);
  if (kind === "keydown") keys.add(key); else keys.delete(key);
  if (was !== keys.has(key)) sendInput();
});
for (const button of el("touch").querySelectorAll("button")) {
  button.addEventListener("pointerdown", e => {
    button.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, button.dataset.control);
    sendInput();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(event, e => {
    if (pointers.delete(e.pointerId)) sendInput();
  });
}
addEventListener("blur", () => {
  if (keys.size || pointers.size || canvasSteer || canvasJump) {
    keys.clear(); pointers.clear();canvasSteer=0;canvasJump=false;sendInput();
  }
});
addEventListener("pagehide", () => { stopped = true; });
if (token) poll();

if (document.body.hasAttribute("data-3d")) {
  let sentAt=-Infinity, pulse;
  el("rack-next").addEventListener("click",()=>{
    if(state?.room?.heldItem&&state.room.hasRocket) {
      rackChoice=rackChoice==="rocket"?state.room.heldItem:"rocket";
      render(state);
    }
  });
  document.addEventListener("lolnba-pilot-3d-ready",e=>{
    use3d=!!e.detail;
    if(!use3d){canvasSteer=0;canvasJump=false;clearTimeout(pulse);sendInput();el("rack").hidden=true;}
    if(state?.room)render(state);
  });
  document.addEventListener("lolnba-pilot-3d-control",e=>{
    if(!use3d||state?.room?.phase!=="race")return;
    const msg=e.detail;
    if(msg.kind==="aim") {
      const next=Math.round(Math.max(-1,Math.min(1,msg.x))*8)/8;
      if(next===canvasSteer||next&&performance.now()-sentAt<43)return;
      canvasSteer=next;sentAt=performance.now();sendInput();
    } else if(msg.kind==="jump") {
      clearTimeout(pulse);canvasJump=true;sendInput();
      pulse=setTimeout(()=>{canvasJump=false;sendInput();},90);
    } else if(msg.kind==="fire") {
      if(rackChoice==="rocket")void shootLeader();
      else if(rackChoice)void shootItem();
    }
  });
}
