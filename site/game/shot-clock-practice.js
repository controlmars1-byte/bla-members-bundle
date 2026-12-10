import { PRACTICE_HOOP_Z, PRACTICE_STEP, makeShotClockPractice } from "./shared/shot-clock-practice.js";
import { PURPLE_PAD_Z } from "./shared/purple-bank.js";

const q = id => document.getElementById(id);
const court = q("court"), ctx = court.getContext("2d");
const drill = makeShotClockPractice();
const tips = {
  bank:"Bank off the backboard and guide the kart through the rim.",
  swish:"Go straight into the rim on the descent. No backboard.",
  crossover:"Steer right through the green gate, then steer back to the centre.",
};
const keys = new Set(), pointers = new Map();
let launch = false, time = 0, lastFrame = null;
q("start").addEventListener("click", () => {
  drill.start();
  launch = false;
  keys.clear();
  pointers.clear();
  time = 0;
  display(drill.read());
  court.focus({ preventScroll: true });
});
q("style").addEventListener("change",e=>{
  const chosen=drill.selectStyle(e.target.value);
  if (!chosen) e.target.value=drill.read().style;
  display(drill.read());
});
q("shoot").addEventListener("click", () => { launch = true; });
for (const [id, direction] of [["left",-1],["right",1]]) {
  const el = q(id);
  el.addEventListener("pointerdown", e => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, direction);
  });
  for (const stop of ["pointerup","pointercancel","lostpointercapture"]) {
    el.addEventListener(stop, e => pointers.delete(e.pointerId));
  }
}
window.addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey || !["ArrowLeft","ArrowRight","Space"].includes(e.code)) return;
  if (e.target?.matches?.("input,select") || (e.code === "Space" && e.target?.matches?.("button,a"))) return; // preserve default activation
  const phase = drill.read().phase;
  if (phase !== "active" && !(phase === "buzzer" && e.code !== "Space")) return;
  e.preventDefault();
  if (e.code === "Space" && !e.repeat) launch = true;
  if (e.code !== "Space") keys.add(e.code);
});
window.addEventListener("keyup", e => keys.delete(e.code));
const releaseControls = () => { keys.clear(); pointers.clear(); launch = false; };
window.addEventListener("blur", releaseControls);
document.addEventListener("visibilitychange", () => { releaseControls(); lastFrame = null; time = 0; });

function steer() {
  const held = [...pointers.values()];
  return +(keys.has("ArrowRight") || held.includes(1)) -
    +(keys.has("ArrowLeft") || held.includes(-1));
}

function draw(p,style,last) {
  if (!ctx) return;
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = court.clientWidth, h = court.clientHeight;
  if (!w || !h) return;
  const pw = Math.round(w * scale), ph = Math.round(h * scale);
  if (court.width !== pw || court.height !== ph) { court.width = pw; court.height = ph; }
  ctx.setTransform(pw/w,0,0,ph/h,0,0);
  ctx.clearRect(0,0,w,h);
  const zSpan = PRACTICE_HOOP_Z - PURPLE_PAD_Z;
  const plot = (x,y,z) => [w * (.5 + x*.073), h * (.78 - .48*(z-PURPLE_PAD_Z)/zSpan - y*.045)];
  const [cx,py] = plot(0,0,PURPLE_PAD_Z);
  const [,hy] = plot(0,2.15,PRACTICE_HOOP_Z);
  const [,by] = plot(0,3.18,PRACTICE_HOOP_Z+.74);
  const arc = (x,y,rx,ry,color,fill=true,start=0,end=Math.PI*2) => {
    ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,start,end);
    if (fill) { ctx.fillStyle=color; ctx.fill(); } else { ctx.strokeStyle=color; ctx.stroke(); }
  };
  ctx.fillStyle="#85513b"; ctx.fillRect(w*.135,h*.13,w*.73,h*.78);
  ctx.strokeStyle="#fce3c1"; ctx.lineWidth=2; ctx.strokeRect(w*.135,h*.13,w*.73,h*.78);
  arc(cx,h*.16,w*.289,h*.48,"#fce3c1",false,0,Math.PI);
  arc(cx,h*.31,w*.117,h*.15,"#fce3c1",false,0,Math.PI);
  ctx.fillStyle="#f0e4cf"; ctx.fillRect(cx-25,by-12,50,19);
  ctx.strokeStyle="#a64013"; ctx.strokeRect(cx-13,by-7,26,11);
  arc(cx,hy,13,5,"#ff852d",false);
  arc(cx,py,17,9,"#a157ff"); arc(cx,py,11,5,"#e7c1ff");
  if (style === "crossover") {
    const z=PURPLE_PAD_Z+(PRACTICE_HOOP_Z-PURPLE_PAD_Z)*(16/56);
    const [gx,gy]=plot(.72,1.8,z);
    if (!["gate-clear","gate-miss"].includes(last)) {
      ctx.strokeStyle="#73ffd2";ctx.lineWidth=3;ctx.strokeRect(gx-10,gy-12,20,24);
    }
  }
  const [shadowX,shadowY] = plot(p.x,0,p.z);
  arc(shadowX,shadowY,12,5,"#281835a0");
  const [x,y] = plot(p.x,p.y,p.z);
  ctx.fillStyle="#131021"; ctx.fillRect(x-12,y-7,24,12);
  ctx.fillStyle="#55e2ca"; ctx.fillRect(x-9,y-9,18,11); arc(x,y-11,5,5,"#ffce70");
}

function display(snapshot) {
  const { phase, made, goal, remainingTicks, airborne, last, canLaunch, style, rank } = snapshot;
  const rankText = `Styles ${rank.styles} / 3 · Difficulty ${rank.difficulty} · Practice score ${rank.total.toLocaleString("en-AU")}${phase==="passed"?" · Time bonus "+rank.timeBonus:""}`;
  if (q("practice-score").textContent!==rankText) q("practice-score").textContent=rankText;
  q("style").disabled=airborne;
  if (q("style-help").textContent!==tips[style]) q("style-help").textContent=tips[style];
  q("time").textContent = (Math.ceil(remainingTicks * PRACTICE_STEP * 10)/10).toFixed(1);
  q("score").textContent = made + " / " + goal;
  q("start").textContent = phase === "ready" ? "Start drill" : "Restart";
  q("shoot").disabled = !canLaunch;
  let feedback;
  if (phase === "ready") feedback = "Start when you’re ready.";
  else if (phase === "passed") feedback = "Challenge passed!";
  else if (phase === "expired") feedback = "Shot clock expired. Try again?";
  else if (phase === "buzzer") feedback = "Buzzer! Shot still in the air.";
  else if (airborne) feedback = style==="bank" ?
    (last === "purple-bank" ? "Backboard hit. Aim through the rim!" : "Aim at the centre of the backboard.") :
    style==="swish" ? "Guide the kart straight to the rim." :
    last==="gate-clear" ? "Gate cleared. Steer back to the centre!" :
    last==="gate-miss" ? "Gate missed. Try another shot." : "Steer right through the green gate!";
  else if (!canLaunch) feedback = last === "purple-score" ? "Basket! Next shot coming up." : "Missed. Next shot coming up.";
  else feedback = "Ready on the purple pad. Launch when set.";
  if (q("feedback").textContent !== feedback) q("feedback").textContent = feedback;
  draw(snapshot.position,style,last);
}

function frame(now) {
  if (lastFrame !== null) time += Math.max(0, Math.min(.1, (now - lastFrame) / 1000));
  lastFrame = now;
  while (time >= PRACTICE_STEP) {
    drill.step({ steer: steer(), launch });
    launch = false;
    time -= PRACTICE_STEP;
  }
  display(drill.read());
  requestAnimationFrame(frame);
}
display(drill.read());
requestAnimationFrame(frame);
