const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const overlay = document.querySelector("#canvas-overlay");
const startButton = document.querySelector("#start-btn");
const timerNode = document.querySelector("#timer");
const statusNode = document.querySelector("#race-status");
const modeLabel = document.querySelector("#mode-label");
const resultsPanel = document.querySelector("#results-panel");
const resultsList = document.querySelector("#results-list");
const resultTime = document.querySelector("#result-time");
const resultTitle = document.querySelector("#results-title");
const charactersNode = document.querySelector("#characters");
const networkNote = document.querySelector("#network-note");

const characters = [
  { id:"bloop", name:"Bloop", colour:"#f6b84b", face:"B" },
  { id:"rimble", name:"Rimble", colour:"#73d5c8", face:"R" },
  { id:"pogo", name:"Pogo", colour:"#a78bfa", face:"P" },
  { id:"zippa", name:"Zippa", colour:"#f58c9e", face:"Z" },
  { id:"munch", name:"Munch", colour:"#8fc46b", face:"M" },
  { id:"bonk", name:"Bonk", colour:"#83b8ef", face:"!" }
];
const courseLength = 1000;
const hazards = [
  { at:145, type:"ball", lane:-.48, width:.22 },
  { at:290, type:"hoop", lane:.48, width:.28 },
  { at:440, type:"tiles", lane:-.05, width:.48 },
  { at:590, type:"spring", lane:.48, width:.25 },
  { at:755, type:"net", lane:-.42, width:.32 },
  { at:885, type:"ball", lane:.18, width:.24 }
];
let selected = characters[0];
let mode = "solo";
let running = false;
let finished = false;
let startAt = 0;
let elapsed = 0;
let lastFrame = 0;
let player = makePlayer("You", selected, true);
let remotes = [];
let socket = null;
let multiplayerId = null;
let networkResults = null;
let input = { x:0, forward:0, jump:false, dive:false };
let jumpPressed = false;
let divePressed = false;
let width = 800;
let height = 500;
let dpr = 1;
let joystickPointer = null;

function makePlayer(name, character, local) {
  return { name, character, x:0, progress:0, speed:0, jump:0, vy:0, dive:0, local:!!local, finished:false, finishTime:null, flash:0 };
}
function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
window.addEventListener("resize", resize);
resize();

characters.forEach((character, index) => {
  const button = document.createElement("button");
  button.className = "character" + (index === 0 ? " selected" : "");
  button.innerHTML = '<span class="avatar" style="background:' + character.colour + '">' + character.face + '</span><b>' + character.name + '</b>';
  button.addEventListener("click", () => {
    if (running) return;
    selected = character;
    player.character = character;
    document.querySelectorAll(".character").forEach(node => node.classList.remove("selected"));
    button.classList.add("selected");
    draw();
  });
  charactersNode.append(button);
});

function setMode(next) {
  if (running) return;
  mode = next;
  document.querySelector("#solo-mode").classList.toggle("selected", mode === "solo");
  document.querySelector("#multi-mode").classList.toggle("selected", mode === "multi");
  modeLabel.textContent = mode === "solo" ? "SOLO PRACTICE" : "MULTIPLAYER LOBBY";
  if (mode === "solo") {
    startButton.textContent = "START SOLO RUN →";
    networkNote.textContent = "Race the clock in a solo practice run.";
    overlayCopy("Choose your head, then start your run.");
  } else {
    startButton.textContent = "JOIN MULTIPLAYER →";
    networkNote.textContent = "Connects to ws://localhost:8787. Run the separate game server first.";
    overlayCopy("Join a lobby with up to 7 other real players. The server controls the race.");
  }
}
function overlayCopy(text) { document.querySelector("#overlay-copy").textContent = text; }
document.querySelector("#solo-mode").addEventListener("click", () => setMode("solo"));
document.querySelector("#multi-mode").addEventListener("click", () => setMode("multi"));

function resetRun() {
  player = makePlayer("You", selected, true);
  remotes = [];
  finished = false;
  elapsed = 0;
  networkResults = null;
  timerNode.textContent = "00:00.00";
  statusNode.textContent = "READY";
  resultsPanel.hidden = true;
}
function showOverlay(kicker, title, copy, buttonText) {
  document.querySelector("#overlay-kicker").textContent = kicker;
  document.querySelector("#overlay-title").textContent = title;
  overlayCopy(copy);
  startButton.textContent = buttonText;
  overlay.classList.remove("hidden");
}
function hideOverlay() { overlay.classList.add("hidden"); }
function startSolo() {
  resetRun();
  running = true;
  startAt = performance.now();
  statusNode.textContent = "RUNNING";
  hideOverlay();
}
function connectMultiplayer() {
  resetRun();
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  const host = location.hostname || "localhost";
  socket = new WebSocket(scheme + "//" + host + ":8787");
  statusNode.textContent = "CONNECTING";
  showOverlay("MULTIPLAYER", "Connecting…", "Opening a connection to the local game server.", "CONNECTING…");
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({ type:"join", name:"Player", character:selected.id }));
    statusNode.textContent = "LOBBY";
    document.querySelector("#overlay-title").textContent = "You're in the lobby";
    overlayCopy("Waiting for the server countdown. Invite other players to join.");
    startButton.textContent = "WAITING FOR COUNTDOWN";
    startButton.disabled = true;
  });
  socket.addEventListener("message", event => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === "joined") {
      multiplayerId = message.id;
      networkNote.textContent = "Connected · " + message.players + "/8 players in the lobby.";
    }
    if (message.type === "lobby") {
      networkNote.textContent = message.players.length + "/8 players · " + (message.countdown ? "Starting in " + message.countdown + "…" : "Waiting for players");
      remotes = message.players.filter(p => p.id !== multiplayerId).map(p => makePlayer(p.name, characterById(p.character), false));
    }
    if (message.type === "countdown") {
      document.querySelector("#overlay-kicker").textContent = "MULTIPLAYER";
      document.querySelector("#overlay-title").textContent = String(message.seconds);
      overlayCopy("Get ready. The race is about to begin.");
    }
    if (message.type === "start") {
      running = true;
      startAt = performance.now();
      hideOverlay();
      statusNode.textContent = "RACING";
      startButton.disabled = false;
    }
    if (message.type === "state") {
      const own = message.players.find(p => p.id === multiplayerId);
      if (own) {
        player.progress = own.progress;
        player.x = own.x;
        player.jump = own.jumping ? 1 : 0;
        player.finished = own.finished;
        player.finishTime = own.finishTime;
      }
      remotes = message.players.filter(p => p.id !== multiplayerId).map(p => {
        const remote = makePlayer(p.name, characterById(p.character), false);
        remote.progress = p.progress; remote.x = p.x; remote.finished = p.finished; remote.finishTime = p.finishTime; remote.jump = p.jumping ? 1 : 0;
        return remote;
      });
      elapsed = message.elapsed || 0;
      timerNode.textContent = formatTime(elapsed);
    }
    if (message.type === "results") {
      running = false;
      finished = true;
      networkResults = message.results;
      renderResults(message.results, true);
      statusNode.textContent = "FINISHED";
      showOverlay("RACE COMPLETE", "Finish line!", "The server has verified the finishing order.", "PLAY AGAIN");
      startButton.disabled = false;
    }
    if (message.type === "error") {
      running = false;
      statusNode.textContent = "SERVER ERROR";
      showOverlay("MULTIPLAYER UNAVAILABLE", "Couldn't join", message.message || "The game server rejected the connection.", "TRY AGAIN");
      startButton.disabled = false;
    }
  });
  socket.addEventListener("error", () => {
    running = false;
    statusNode.textContent = "OFFLINE";
    showOverlay("SERVER OFFLINE", "Can't reach the lobby", "Start game-server locally, then try again.", "RETRY");
    startButton.disabled = false;
  });
  socket.addEventListener("close", () => {
    if (running && mode === "multi") {
      running = false;
      statusNode.textContent = "DISCONNECTED";
      showOverlay("CONNECTION LOST", "Race disconnected", "The multiplayer connection closed. Your result may not have been saved.", "RECONNECT");
      startButton.disabled = false;
    }
  });
}
function characterById(id) { return characters.find(c => c.id === id) || characters[0]; }
startButton.addEventListener("click", () => {
  if (startButton.disabled) return;
  if (mode === "solo") startSolo();
  else connectMultiplayer();
});
document.querySelector("#again-btn").addEventListener("click", () => {
  if (socket && socket.readyState !== WebSocket.CLOSED) socket.close();
  socket = null; running = false; setMode(mode); resetRun();
  showOverlay("YOUR COURT AWAITS", "Ready to roll?", "Choose your head, then start your run.", mode === "solo" ? "START SOLO RUN →" : "JOIN MULTIPLAYER →");
  draw();
});

function formatTime(ms) {
  const safe = Math.max(0, ms);
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor(safe / 1000) % 60;
  const centis = Math.floor((safe % 1000) / 10);
  return String(mins).padStart(2,"0") + ":" + String(secs).padStart(2,"0") + "." + String(centis).padStart(2,"0");
}
function finishSolo() {
  if (finished) return;
  finished = true; running = false; player.finished = true;
  elapsed = performance.now() - startAt;
  player.finishTime = elapsed;
  statusNode.textContent = "FINISHED";
  renderResults([{ name:"You", time:elapsed, position:1 }], false);
  showOverlay("RUN COMPLETE", "You made it!", "Streetball City conquered. Try to beat your time.", "RUN IT BACK →");
}
function renderResults(results, multiplayer) {
  resultsPanel.hidden = false;
  resultsList.innerHTML = "";
  const sorted = results.slice().sort((a,b) => (a.position || 99) - (b.position || 99));
  sorted.forEach((entry, index) => {
    const li = document.createElement("li");
    const name = document.createTextNode((entry.name || "Player") + (entry.name === "You" ? " (YOU)" : ""));
    const time = document.createElement("span");
    time.textContent = entry.time == null ? "DNF" : formatTime(entry.time);
    li.append(name, time);
    resultsList.append(li);
  });
  const mine = sorted.find(row => row.name === "You");
  resultTime.textContent = mine && mine.time != null ? formatTime(mine.time) : (multiplayer ? "RACE OVER" : "—");
  resultTitle.textContent = multiplayer ? "Server-verified results" : "Practice result";
  document.querySelector("#download-btn").onclick = () => {
    const payload = { game:"LOLNBA Streetball City", mode:multiplayer ? "multiplayer" : "solo-practice", createdAt:new Date().toISOString(), results:sorted };
    const blob = new Blob([JSON.stringify(payload,null,2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "lolnba-result.json"; anchor.click(); URL.revokeObjectURL(url);
  };
}

function setInput(key, value) { input[key] = value; }
window.addEventListener("keydown", event => {
  if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(event.key)) event.preventDefault();
  if (event.repeat) return;
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") input.x = -1;
  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") input.x = 1;
  if (event.key === "ArrowUp" || event.key.toLowerCase() === "w") input.forward = 1;
  if (event.key === "ArrowDown" || event.key.toLowerCase() === "s") input.forward = -0.4;
  if (event.code === "Space") { input.jump = true; jumpPressed = true; }
  if (event.key === "Shift") { input.dive = true; divePressed = true; }
});
window.addEventListener("keyup", event => {
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a" || event.key === "ArrowRight" || event.key.toLowerCase() === "d") input.x = 0;
  if (event.key === "ArrowUp" || event.key.toLowerCase() === "w" || event.key === "ArrowDown" || event.key.toLowerCase() === "s") input.forward = 0;
  if (event.code === "Space") input.jump = false;
  if (event.key === "Shift") input.dive = false;
});

const joystick = document.querySelector("#joystick");
const stick = document.querySelector("#stick");
function moveStick(event) {
  const rect = joystick.getBoundingClientRect();
  const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
  const dx = event.clientX-cx, dy = event.clientY-cy;
  const limit = rect.width*.31;
  const length = Math.min(limit, Math.hypot(dx,dy));
  const angle = Math.atan2(dy,dx);
  const x = Math.cos(angle)*length, y = Math.sin(angle)*length;
  stick.style.transform = "translate(" + x + "px," + y + "px)";
  input.x = x/limit;
  input.forward = -y/limit;
}
function releaseStick() { joystickPointer = null; stick.style.transform = ""; input.x = 0; input.forward = 0; }
joystick.addEventListener("pointerdown", event => { joystickPointer = event.pointerId; joystick.setPointerCapture(event.pointerId); moveStick(event); });
joystick.addEventListener("pointermove", event => { if (event.pointerId === joystickPointer) moveStick(event); });
joystick.addEventListener("pointerup", releaseStick);
joystick.addEventListener("pointercancel", releaseStick);
function bindAction(id, key) {
  const button = document.querySelector(id);
  button.addEventListener("pointerdown", event => { event.preventDefault(); input[key] = true; if (key === "jump") jumpPressed = true; if (key === "dive") divePressed = true; });
  ["pointerup","pointercancel","pointerleave"].forEach(type => button.addEventListener(type, () => { input[key] = false; }));
}
bindAction("#jump-btn","jump");
bindAction("#dive-btn","dive");

function updateSolo(dt) {
  if (!running || mode !== "solo") return;
  const seconds = Math.min(dt/1000, .04);
  const forward = Math.max(0, input.forward);
  player.speed = 100 + forward*180;
  player.x += input.x * seconds * 1.7;
  player.x = Math.max(-.82, Math.min(.82, player.x));
  player.progress += player.speed * seconds * .42;
  if ((jumpPressed || input.jump) && player.jump <= 0) { player.vy = 5.8; player.jump = .65; }
  if (player.jump > 0) { player.jump -= seconds; player.vy -= 12*seconds; if (player.jump <= 0) { player.jump=0; player.vy=0; } }
  if ((divePressed || input.dive) && player.dive <= 0) { player.dive=.55; player.progress += 13; }
  if (player.dive > 0) player.dive -= seconds;
  jumpPressed = false; divePressed = false;
  hazards.forEach(hazard => {
    if (Math.abs(player.progress-hazard.at) < 9 && Math.abs(player.x-hazard.lane) < hazard.width && player.jump <= 0 && player.dive <= 0) {
      player.progress = Math.max(0, player.progress - 2.3);
      player.flash = .12;
    }
  });
  if (player.flash > 0) player.flash -= seconds;
  elapsed = performance.now()-startAt;
  timerNode.textContent = formatTime(elapsed);
  if (player.progress >= courseLength) { player.progress=courseLength; finishSolo(); }
}
function drawHead(x,y,character,scale,airborne,flash) {
  ctx.save(); ctx.translate(x,y);
  if (airborne) { ctx.shadowColor="#0008";ctx.shadowBlur=8;ctx.shadowOffsetY=12; }
  ctx.fillStyle = character.colour;
  ctx.beginPath();ctx.ellipse(0,0,22*scale,20*scale,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#633d27";ctx.lineWidth=2*scale;ctx.stroke();
  ctx.shadowColor="transparent";ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  ctx.fillStyle="#202b3c";
  ctx.beginPath();ctx.ellipse(-7*scale,-2*scale,3.2*scale,4.5*scale,0,0,Math.PI*2);ctx.ellipse(7*scale,-2*scale,3.2*scale,4.5*scale,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#202b3c";ctx.lineWidth=2*scale;ctx.beginPath();ctx.arc(0,5*scale,6*scale,.15,Math.PI-.15);ctx.stroke();
  ctx.strokeStyle="#704321";ctx.lineWidth=1.3*scale;ctx.beginPath();ctx.arc(0,0,16*scale,-.8,.8);ctx.stroke();
  if (flash) {ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,25*scale,0,Math.PI*2);ctx.stroke();}
  ctx.restore();
}
function drawObstacle(hazard, y, centre, trackWidth, time) {
  const x = centre + hazard.lane*trackWidth*.43;
  const s = Math.max(.65, Math.min(1.2, trackWidth/390));
  ctx.save();ctx.translate(x,y);
  if (hazard.type === "ball") {
    ctx.fillStyle="#e76b32";ctx.beginPath();ctx.arc(0,0,23*s,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#5b2e22";ctx.lineWidth=2*s;ctx.stroke();
    ctx.beginPath();ctx.moveTo(-21*s,0);ctx.quadraticCurveTo(0,-8*s,21*s,0);ctx.moveTo(0,-22*s);ctx.quadraticCurveTo(-8*s,0,0,22*s);ctx.stroke();
    ctx.fillStyle="#fff";ctx.font="bold 8px sans-serif";ctx.textAlign="center";ctx.fillText("ROLL!",0,39*s);
  } else if (hazard.type === "hoop") {
    ctx.strokeStyle="#f6c94d";ctx.lineWidth=7*s;ctx.beginPath();ctx.ellipse(0,0,34*s,13*s,Math.sin(time/400)*.3,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle="#f5f0dc";ctx.lineWidth=1.5*s;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*10*s,-2*s);ctx.lineTo(i*13*s,22*s);ctx.stroke();}
  } else if (hazard.type === "tiles") {
    ctx.fillStyle="#c06bdb";ctx.fillRect(-43*s,-15*s,86*s,30*s);ctx.fillStyle="#613d87";ctx.fillRect(-39*s,-11*s,78*s,22*s);
    ctx.fillStyle="#fff";ctx.font="bold 8px sans-serif";ctx.textAlign="center";ctx.fillText("GONE!",0,4*s);
  } else if (hazard.type === "spring") {
    ctx.fillStyle="#5bd7ba";ctx.beginPath();ctx.roundRect(-28*s,-12*s,56*s,24*s,7*s);ctx.fill();ctx.strokeStyle="#1c665d";ctx.lineWidth=2*s;ctx.stroke();
    ctx.strokeStyle="#164c47";ctx.beginPath();ctx.moveTo(-15*s,0);ctx.lineTo(-7*s,-8*s);ctx.lineTo(1*s,8*s);ctx.lineTo(9*s,-8*s);ctx.lineTo(16*s,0);ctx.stroke();
  } else {
    ctx.strokeStyle="#d6e2ef";ctx.lineWidth=3*s;ctx.beginPath();ctx.moveTo(-34*s,-17*s);ctx.quadraticCurveTo(Math.sin(time/180)*30*s,20*s,34*s,-17*s);ctx.stroke();
    ctx.strokeStyle="#91a0b9";ctx.lineWidth=1*s;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*12*s,-14*s);ctx.lineTo(i*9*s,15*s);ctx.stroke();}
    ctx.fillStyle="#fff";ctx.font="bold 8px sans-serif";ctx.textAlign="center";ctx.fillText("NET SWING",0,33*s);
  }
  ctx.restore();
}
function draw() {
  ctx.clearRect(0,0,width,height);
  const sky = ctx.createLinearGradient(0,0,0,height);sky.addColorStop(0,"#274b61");sky.addColorStop(.55,"#1b3548");sky.addColorStop(1,"#101d2e");ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
  const centre=width/2, trackWidth=Math.min(width*.72,470), left=centre-trackWidth/2;
  ctx.fillStyle="#b7a27b";ctx.fillRect(0,height*.12,width,height*.88);
  ctx.fillStyle="#29394a";ctx.fillRect(left,height*.1,trackWidth,height*.9);
  ctx.fillStyle="#334a5b";ctx.fillRect(left+8,height*.1,trackWidth-16,height*.9);
  ctx.strokeStyle="#e9dba4";ctx.lineWidth=4;ctx.setLineDash([18,13]);ctx.beginPath();ctx.moveTo(centre,height*.1);ctx.lineTo(centre,height);ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle="#e9dba4";ctx.lineWidth=5;ctx.strokeRect(left,height*.1,trackWidth,height*.9);
  for(let i=0;i<8;i++){ctx.fillStyle=i%2?"#f7f3e9":"#1d2837";ctx.fillRect(left+i*trackWidth/8,height*.13,trackWidth/8+1,8);}
  ctx.fillStyle="#f6d36e";ctx.font="900 11px sans-serif";ctx.textAlign="center";ctx.fillText("STREETBALL CITY",centre,height*.075);
  const progress = player.progress || 0;
  const time=performance.now();
  hazards.forEach(hazard=>{
    const y=height*.72-(hazard.at-progress)*.42;
    if(y>-50&&y<height+50)drawObstacle(hazard,y,centre,trackWidth,time);
  });
  const finishY=height*.72-(courseLength-progress)*.42;
  if(finishY>-30&&finishY<height+30){ctx.fillStyle="#f7c948";ctx.fillRect(left,finishY-5,trackWidth,10);ctx.fillStyle="#fff";ctx.font="bold 10px sans-serif";ctx.fillText("FINISH",centre,finishY-12);}
  remotes.forEach((remote,index)=>{
    const rx=centre+remote.x*trackWidth*.43, ry=height*.72-(remote.progress-progress)*.42-10;
    drawHead(rx,ry,remote.character, .76,remote.jump>0,false);
    ctx.fillStyle="#fff";ctx.font="9px sans-serif";ctx.fillText(remote.name,rx,ry-25);
  });
  const px=centre+player.x*trackWidth*.43, py=height*.72-(player.jump>0?22:0);
  drawHead(px,py,selected,1.1,player.jump>0,player.flash>0);
  ctx.fillStyle="#fff";ctx.font="bold 10px sans-serif";ctx.fillText("YOU",px,py-30);
  const percent=Math.min(100,Math.round(progress/courseLength*100));
  ctx.fillStyle="#111a2a";ctx.fillRect(14,14,116,27);ctx.fillStyle="#fff";ctx.font="bold 10px sans-serif";ctx.textAlign="left";ctx.fillText("COURSE  "+percent+"%",24,31);
  ctx.fillStyle="#f7c948";ctx.fillRect(14,44,116*percent/100,3);
}
function loop(now) {
  const dt=now-(lastFrame||now);lastFrame=now;
  updateSolo(dt);
  if (running && mode === "multi" && socket && socket.readyState === WebSocket.OPEN) {
    if (!loop.lastSend || now-loop.lastSend>45) {
      socket.send(JSON.stringify({type:"input",x:input.x,forward:input.forward,jump:jumpPressed||input.jump,dive:divePressed||input.dive}));
      loop.lastSend=now;jumpPressed=false;divePressed=false;
    }
  }
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
showOverlay("YOUR COURT AWAITS","Ready to roll?","Choose your head, then start your run.","START SOLO RUN →");
