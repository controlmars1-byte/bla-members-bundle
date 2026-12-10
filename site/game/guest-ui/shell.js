// Guest presentation only: moves the existing DOM controls, then displays
// authoritative snapshots. No calls to the race API or input simulation here.
import { SIM } from "../shared/constants.js";

const el = id => document.getElementById(id);
const main = document.querySelector("body[data-guest-race] > main");
if (main) {
  const match=el("match"), floor=match.querySelector(".race-floor"), oldTitle=main.querySelector("h1");
  const oldIntro=[...main.children].filter(node=>node.tagName==="P"&&!node.id);
  const wrap=document.createElement("div");
  wrap.innerHTML=`
    <header class="guest-hud">
      <div class="guest-hud-top">
        <div class="brand"><span class="brand-ball" aria-hidden="true"></span><div><strong>LOLNBA</strong><small>COURT KINGZ · FREE CASUAL</small></div></div>
        <div class="guest-progress" aria-hidden="true"><div id="guest-progress-fill"></div></div>
        <div class="guest-hud-right">
          <time id="guest-timer">00:00.00</time>
          <button id="guest-menu-open" type="button" aria-label="Open race menu" hidden>⏸</button>
          <a class="guest-exit" href="/game/index.html" aria-label="Exit guest race to solo play">EXIT</a>
        </div>
      </div>
      <div class="guest-hud-bottom">
        <div id="guest-notices">
          <p id="guest-connection" role="status" aria-live="polite" hidden></p>
          <p id="guest-fallback" hidden>3D unavailable. Continuing in 2D.</p>
        </div>
        <details id="guest-controls">
          <summary>Controls</summary>
          <div id="guest-instructions">
            <p class="guest-key-help">Arrows or A/D to steer, Space to jump, Shift to dive.
              <span class="guest-3d-help">Hold ↓ and double-click the court to fire.</span>
              <span class="guest-2d-help">Q fires a laser or turtle; E fires a rocket.</span>
            </p>
            <p class="guest-touch-help">Hold a steer button, tap Jump or Dive.
              <span class="guest-3d-help">You can also drag the court to steer. Hold steering and double-tap the court to fire.</span>
              <span class="guest-2d-help">Use the Fire button when you hold a pickup.</span>
            </p>
          </div>
        </details>
      </div>
    </header>
    <dialog id="guest-race-menu" aria-labelledby="guest-race-menu-title">
      <h2 id="guest-race-menu-title">Race menu</h2>
      <p>The online race keeps running.</p>
      <div class="guest-menu-actions">
        <button id="guest-menu-resume" type="button" autofocus>RESUME</button>
        <a class="guest-exit" href="/game/index.html">EXIT</a>
      </div>
    </dialog>
    <div id="guest-countdown" role="status" aria-live="polite" aria-atomic="true" hidden></div>
    <div id="guest-sheet">
      <section class="guest-card" aria-labelledby="guest-title">
        <p class="guest-eyebrow">STREETBALL CITY · LEVEL 1 · 3.84 KM</p>
        <h1 id="guest-title">Free Casual Race</h1>
        <p id="guest-ready-copy">Pick your avatar in the lobby and race guests, AI Racers and Minions. No sign-in or official rankings.</p>
        <div id="guest-entry"></div>
        <div id="guest-lobby" hidden>
          <p id="guest-lobby-clock" role="status">Waiting for the race lobby…</p>
          <p id="guest-avatar-note">Pick your avatar. The race starts automatically.</p>
          <div id="guest-avatar-tiles" aria-label="Choose your avatar" role="group" hidden></div>
          <p id="guest-avatar-selected" aria-live="polite" hidden></p>
          <p id="guest-field-note">Guests fill open AI Racer places before the start. Minion places stay reserved.</p>
        </div>
        <div id="guest-results" hidden>
          <div id="guest-results-summary"></div>
          <div id="guest-result-actions" class="guest-menu-actions"><a class="guest-exit" href="/game/index.html">EXIT</a></div>
        </div>
        <nav class="guest-menu" aria-label="Game modes"><a href="/game/index.html">SOLO PLAY</a><a href="/game/online">MEMBER RACE</a></nav>
      </section>
    </div>`;
  main.append(...wrap.children);
  main.classList.add("guest-shell");
  oldTitle?.remove();oldIntro.forEach(node=>node.remove());
  main.prepend(floor);
  el("guest-notices").append(el("status"),el("error"),el("three-status"));
  el("guest-instructions").append(el("ai-legend"));
  el("guest-entry").append(el("join"));
  el("guest-avatar-note").after(el("avatars"));
  el("guest-lobby").append(el("population-summary"));
  const guestCountLabel=el("population-member-count").parentElement.querySelector("dt");
  guestCountLabel.textContent="Guests";
  el("population-room-note").hidden=true;
  const resultHeader=match.querySelector(":scope > h3");
  if(resultHeader)el("guest-results").append(resultHeader);
  el("guest-results-summary").append(el("results"));
  const retry=el("again");
  retry.textContent="RACE AGAIN";
  el("guest-result-actions").prepend(retry);
  const start=el("join").querySelector("button");
  start.setAttribute("aria-label","Join free casual race");
  start.textContent="START RUN →";
  el("touch").querySelector('[data-control="left"]').classList.add("guest-left");
  el("touch").querySelector('[data-control="right"]').classList.add("guest-right");
  el("touch").querySelector('[data-control="jump"]').classList.add("guest-jump");
  el("touch").querySelector('[data-control="dive"]').classList.add("guest-dive");

  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  const title=el("guest-title"), ready=el("guest-ready-copy"), sheet=el("guest-sheet");
  const connection=el("guest-connection"), fallback=el("guest-fallback"), menu=el("guest-race-menu");
  const menuOpen=el("guest-menu-open"), select=el("avatar"), tiles=el("guest-avatar-tiles");
  const selection=el("guest-avatar-selected"), cards=new Map();
  let submitted=false;
  function showConnection(value) {
    text(connection,value);
    connection.hidden=!value;
  }
  el("join").addEventListener("submit",()=>{
    submitted=true;
    showConnection("Connecting…");
  },true);
  menuOpen.addEventListener("click",()=>{
    if(previousMode!=="race"||menu.open)return;
    // Releases existing held controls; the same room continues to tick and poll.
    window.dispatchEvent(new Event("blur"));
    menu.showModal();
  });
  function focusCourt() {
    const surface=el("court3d").hidden?el("court"):el("court3d");
    surface.tabIndex=-1;
    surface.focus({preventScroll:true});
  }
  function resumeRaceView() {
    menu.close();
    if(previousMode==="race")focusCourt();
  }
  el("guest-menu-resume").addEventListener("click",resumeRaceView);
  menu.addEventListener("cancel",event=>{event.preventDefault();resumeRaceView();});
  window.addEventListener("keydown",event=>{
    if(!menu.open||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","a","A","d","D","q","Q","e","E","Shift"," "].includes(event.key))return;
    // Don't let menu navigation reach the pilot keyboard handlers. Keep
    // native Space activation of the focused menu button.
    event.stopImmediatePropagation();
    if(event.key!==" "||!event.target.matches?.("button"))event.preventDefault();
  },true);
  function drawAvatars(view,room) {
    for(const avatar of view.avatars) {
      if(cards.has(avatar.id))continue;
      const button=document.createElement("button");
      button.type="button";button.className="guest-avatar-tile";
      button.setAttribute("aria-pressed","false");
      const mark=document.createElement("span");
      mark.className="guest-avatar-mark";mark.setAttribute("aria-hidden","true");
      if(/^#[0-9a-f]{6}$/i.test(avatar.colour))mark.style.setProperty("--avatar-paint",avatar.colour);
      mark.textContent=avatar.name.slice(0,1).toUpperCase();
      button.append(mark,document.createTextNode(avatar.name));
      button.addEventListener("click",()=>{
        if(previousMode!=="lobby")return;
        select.value=avatar.id;
        select.dispatchEvent(new Event("change",{bubbles:true}));
      });
      cards.set(avatar.id,button);
      tiles.append(button);
    }
    const active=room.roster.find(r=>r.id===view.self.id)?.avatar;
    for(const [id,button] of cards)button.setAttribute("aria-pressed",String(id===active));
    text(selection,"Selected: "+(view.avatars.find(a=>a.id===active)?.name??"Choose a head"));
    tiles.hidden=selection.hidden=!cards.size;
    el("avatars").classList.toggle("guest-native-picker",!!cards.size);
  }
  const entry=el("guest-entry"), lobby=el("guest-lobby"), results=el("guest-results");
  const timer=el("guest-timer"), countdown=el("guest-countdown"), progress=el("guest-progress-fill");
  let previousMode="", seenLobby=null, startCueRoom=null;
  function mode(next) {
    if(previousMode===next)return;
    const focusedInSheet=sheet.contains(document.activeElement);
    previousMode=next;main.dataset.guestPhase=next;
    sheet.hidden=next==="race";
    entry.hidden=next!=="ready";
    ready.hidden=next!=="ready";
    lobby.hidden=next!=="lobby"&&next!=="queued";
    results.hidden=next!=="complete"&&next!=="between";
    menuOpen.hidden=next!=="race";
    if(next!=="race"&&menu.open)menu.close();
    if(next==="ready"){
      // On expiry there is no valid join to describe as Joined.
      if(!submitted)showConnection("");
    }
    el("guest-controls").hidden=next!=="race";
    if(next!=="race")el("guest-controls").open=false;
    text(title,next==="ready"?"Free Casual Race":next==="lobby"?"Pick your head":next==="queued"?"Waiting for a race":next==="between"?"Next round soon":next==="race"?"Racing":"Race complete");
    if(next==="race"&&focusedInSheet)focusCourt();
    el("guest-avatar-note").hidden=next!=="lobby";
    el("guest-field-note").hidden=next!=="lobby";
    if(next==="queued")text(el("guest-lobby-clock"),"Stay here to join the next casual lobby.");
    if(next!=="race") {
      text(timer,"00:00.00");
      if(next==="ready"||next==="queued")progress.style.width="0%";
    }
  }
  function formatTime(seconds){
    const n=Math.max(0,Math.floor(seconds*100));
    return [Math.floor(n/6000),Math.floor(n/100)%60,n%100]
      .map(v=>String(v).padStart(2,"0")).join(":").replace(/:(\d\d)$/,".$1");
  }
  function sync(view) {
    const room=view?.room;
    if(!room)return;
    submitted=false;
    const phase=view.self.queued&&room.phase==="complete"?"queued":room.phase;
    const roundKey=room.id+":"+room.round?.number;
    if(phase==="lobby"){seenLobby=room.id;startCueRoom=null;}
    else if(phase==="race"&&previousMode==="lobby"&&seenLobby===room.id)startCueRoom=roundKey;
    else if(phase!=="race"){seenLobby=null;startCueRoom=null;}
    mode(phase);
    showConnection(phase==="lobby"?"Joined":"");
    const racer=room.racers.find(r=>r.id===view.self.id);
    let cue="";
    if(room.phase==="lobby"){
      drawAvatars(view,room);
      const seconds=Math.max(0,Math.ceil((room.lockAt-view.serverNow)/1000));
      text(el("guest-lobby-clock"),"Race starts in "+seconds+" s");
      if(seconds<=3&&seconds>0)cue=String(seconds);
    } else if(room.phase==="race"){
      const seconds=room.tick*SIM.dt;
      text(timer,formatTime(seconds));
      const fraction=racer&&view.rules.finishZ ? Math.max(0,Math.min(1,racer.z/view.rules.finishZ)) : 0;
      progress.style.width=(fraction*100).toFixed(1)+"%";
      if(startCueRoom===roundKey&&seconds<.9)cue="GO!";
      if(seconds>=.9)startCueRoom=null;
    }
    text(countdown,cue); countdown.hidden=!cue;
    countdown.classList.toggle("guest-go",cue==="GO!");
  }
  document.addEventListener("lolnba-pilot-state",event=>sync(event.detail));
  document.addEventListener("lolnba-pilot-3d-ready",event=>{
    main.dataset.guestRenderer=event.detail?"3d":"2d";
    fallback.hidden=event.detail;
  });
  const observeError=new MutationObserver(()=>{
    if(submitted&&el("error").textContent.trim()){
      submitted=false;
      showConnection("");
    }
  });
  observeError.observe(el("error"),{childList:true,characterData:true,subtree:true});
  const watch=new MutationObserver(()=>{
    if(match.hidden) {
      const queued=el("join").hidden;
      if(!queued&&previousMode!=="ready"){
        submitted=false;
        showConnection("");
        seenLobby=null;startCueRoom=null;
      }
      mode(queued?"queued":"ready");
      if(!countdown.hidden)countdown.hidden=true;
    }
  });
  for(const target of [match,el("join")])watch.observe(target,{attributes:true,attributeFilter:["hidden"]});
  mode("ready");
}
