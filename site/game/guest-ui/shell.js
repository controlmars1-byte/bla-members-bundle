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
        <div class="guest-hud-right"><time id="guest-timer">00:00.00</time><a class="guest-exit" href="/game/index.html" aria-label="Exit guest race to solo play">EXIT</a></div>
      </div>
      <div class="guest-progress" aria-hidden="true"><div id="guest-progress-fill"></div></div>
      <div class="guest-hud-bottom">
        <div id="guest-notices"></div>
        <details id="guest-controls">
          <summary>Controls</summary>
          <div id="guest-instructions"></div>
        </details>
      </div>
    </header>
    <div id="guest-countdown" role="status" aria-live="polite" aria-atomic="true" hidden></div>
    <div id="guest-sheet">
      <section class="guest-card" aria-labelledby="guest-title">
        <p class="guest-eyebrow">STREETBALL CITY · LEVEL 1 · 3.84 KM</p>
        <h1 id="guest-title">Free Casual Race</h1>
        <p id="guest-ready-copy">Pick your avatar in the lobby and race guests, AI Racers and Minions. No sign-in or official rankings.</p>
        <div id="guest-entry"></div>
        <div id="guest-lobby" hidden>
          <p id="guest-lobby-clock" role="status">Waiting for the race lobby…</p>
          <p id="guest-avatar-note">Pick your avatar now. The race starts automatically when the timer reaches zero.</p>
          <p id="guest-field-note">Guests fill open AI Racer places before the start. Minion places stay reserved.</p>
        </div>
        <div id="guest-results" hidden></div>
        <nav class="guest-menu" aria-label="Game modes"><a href="/game/index.html">SOLO PLAY</a><a href="/game/online">MEMBER RACE</a></nav>
      </section>
    </div>`;
  main.append(...wrap.children);
  main.classList.add("guest-shell");
  oldTitle?.remove();oldIntro.forEach(node=>node.remove());
  main.prepend(floor);
  el("guest-notices").append(el("status"),el("error"),el("three-status"));
  el("guest-instructions").append(el("three-instructions"),el("alternate-instructions"),el("ai-legend"));
  el("guest-entry").append(el("join"));
  el("guest-avatar-note").after(el("avatars"));
  el("guest-lobby").append(el("population-summary"));
  const guestCountLabel=el("population-member-count").parentElement.querySelector("dt");
  guestCountLabel.textContent="Guests";
  el("population-room-note").hidden=true;
  const resultHeader=match.querySelector(":scope > h3");
  if(resultHeader)el("guest-results").append(resultHeader);
  el("guest-results").append(el("results"),el("again"));
  const start=el("join").querySelector("button");
  start.setAttribute("aria-label","Join free casual race");
  start.textContent="START RUN →";
  el("touch").querySelector('[data-control="left"]').classList.add("guest-left");
  el("touch").querySelector('[data-control="right"]').classList.add("guest-right");
  el("touch").querySelector('[data-control="jump"]').classList.add("guest-jump");
  el("touch").querySelector('[data-control="dive"]').classList.add("guest-dive");

  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  const title=el("guest-title"), ready=el("guest-ready-copy"), sheet=el("guest-sheet");
  const entry=el("guest-entry"), lobby=el("guest-lobby"), results=el("guest-results");
  const timer=el("guest-timer"), countdown=el("guest-countdown"), progress=el("guest-progress-fill");
  let previousMode="";
  function mode(next) {
    if(previousMode===next)return;
    const focusedInSheet=sheet.contains(document.activeElement);
    previousMode=next;main.dataset.guestPhase=next;
    sheet.hidden=next==="race";
    entry.hidden=next!=="ready";
    ready.hidden=next!=="ready";
    lobby.hidden=next!=="lobby"&&next!=="queued";
    results.hidden=next!=="complete"&&next!=="between";
    el("guest-controls").hidden=next!=="race";
    if(next!=="race")el("guest-controls").open=false;
    text(title,next==="ready"?"Free Casual Race":next==="lobby"?"Pick your head":next==="queued"?"Waiting for a race":next==="between"?"Next round soon":next==="race"?"Racing":"Race complete");
    if(next==="race"&&focusedInSheet){
      const surface=el("court3d").hidden?el("court"):el("court3d");
      surface.tabIndex=-1;surface.focus({preventScroll:true});
    }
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
    mode(room.phase);
    const racer=room.racers.find(r=>r.id===view.self.id);
    let cue="";
    if(room.phase==="lobby"){
      const seconds=Math.max(0,Math.ceil((room.lockAt-view.serverNow)/1000));
      text(el("guest-lobby-clock"),"Race starts in "+seconds+" s");
      if(seconds<=3&&seconds>0)cue=String(seconds);
    } else if(room.phase==="race"){
      const seconds=room.tick*SIM.dt;
      text(timer,formatTime(seconds));
      const fraction=racer&&view.rules.finishZ ? Math.max(0,Math.min(1,racer.z/view.rules.finishZ)) : 0;
      progress.style.width=(fraction*100).toFixed(1)+"%";
      if(seconds<.9)cue="GO!";
    }
    text(countdown,cue); countdown.hidden=!cue;
    countdown.classList.toggle("guest-go",cue==="GO!");
  }
  document.addEventListener("lolnba-pilot-state",event=>sync(event.detail));
  document.addEventListener("lolnba-pilot-3d-ready",event=>{main.dataset.guestRenderer=event.detail?"3d":"2d";});
  const watch=new MutationObserver(()=>{
    if(match.hidden) {
      mode(el("join").hidden?"queued":"ready");
      if(!countdown.hidden)countdown.hidden=true;
    }
  });
  for(const target of [match,el("join")])watch.observe(target,{attributes:true,attributeFilter:["hidden"]});
  mode("ready");
}
