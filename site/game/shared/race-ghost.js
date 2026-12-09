// Local playback foundation. Nothing here authorizes a race result or reward.
const FORMAT=1, SAMPLE_TICKS=6, MAX_TICK=36_000, MAX_FRAMES=8192, MAX_BYTES=360_000;
const ID_PATTERN=/^[A-Za-z0-9._:-]{1,64}$/;
const uint32=n=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff;
const validTick=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_TICK;
const validCoord=n=>Number.isFinite(n)&&Math.abs(n)<=10_000;

function validKey(k) {
  return k&&typeof k.course==="string"&&ID_PATTERN.test(k.course)&&
    typeof k.physics==="string"&&ID_PATTERN.test(k.physics)&&uint32(k.seed);
}
function sameKey(a,b) {
  return validKey(a)&&validKey(b)&&a.course===b.course&&a.physics===b.physics&&a.seed===b.seed;
}

// Use an explicit race label, e.g. "daily:2026-12-10". Date, timezone and
// onboarding stay at the caller; physics does not read clocks or random state.
export function seedForRace(course, label) {
  if (typeof course!=="string"||!ID_PATTERN.test(course)||typeof label!=="string"||!ID_PATTERN.test(label)) {
    throw new TypeError("Expected explicit course and race labels");
  }
  const key=course+"|"+label;
  let value=0x811c9dc5;
  for (let i=0;i<key.length;i++) value=Math.imul(value^key.charCodeAt(i),0x01000193);
  return value>>>0;
}

const cm=v=>Math.round(v*100)/100;
function makeFrame(p,tick,snap) {
  if (!p||!validCoord(p.x)||!validCoord(p.y)||!validCoord(p.z)) return null;
  return [tick,cm(p.x),cm(p.y),cm(p.z),snap?1:0];
}

export function makeGhostRecorder(key) {
  if (!validKey(key)) throw new TypeError("Versioned race key required");
  const identity={course:key.course,physics:key.physics,seed:key.seed};
  const frames=[];
  let lastTick=-1, ended=false;
  function sample(tick, state, snap=false, force=false) {
    if (ended||!validTick(tick)||tick<lastTick||(!force&&tick===lastTick)) return false;
    if (!frames.length&&tick!==0) return false;
    const frame=makeFrame(state,tick,snap);
    if (!frame) return false;
    lastTick=tick;
    if (!force&&!snap&&tick%SAMPLE_TICKS!==0) return false;
    if (frames.at(-1)?.[0]===tick) frame[4]|=frames.pop()[4];
    if (frames.length>=MAX_FRAMES) return false;
    frames.push(frame);
    return true;
  }
  return Object.freeze({
    sample:(tick,state,snap=false)=>sample(tick,state,snap),
    finish(tick,state) {
      if (tick<=0||state?.finished!==true||state?.falling||!sample(tick,state,false,true)) return null;
      ended=true;
      return {format:FORMAT,key:{...identity},finishTick:tick,frames:frames.map(f=>[...f])};
    },
  });
}

function validTrace(v,key) {
  if (!v||v.format!==FORMAT||!sameKey(v.key,key)||!validTick(v.finishTick)||v.finishTick<=0||
      !Array.isArray(v.frames)||v.frames.length<2||v.frames.length>MAX_FRAMES||
      v.frames[0]?.[0]!==0||v.frames.at(-1)?.[0]!==v.finishTick) return false;
  let last=-1;
  for (const f of v.frames) {
    if (!Array.isArray(f)||f.length!==5||!validTick(f[0])||f[0]<=last||
        !validCoord(f[1])||!validCoord(f[2])||!validCoord(f[3])||(f[4]!==0&&f[4]!==1)) return false;
    last=f[0];
  }
  return true;
}

export function decodeGhost(serialized,key) {
  if (typeof serialized!=="string"||serialized.length>MAX_BYTES) return null;
  try {
    const trace=JSON.parse(serialized);
    return validTrace(trace,key) ? trace : null;
  } catch { return null; }
}

// Store under a game-only key. Use only after a verified local solo finish;
// storage should never be a dependency of the race itself.
export function bestGhost(current,candidate,key) {
  const previous=validTrace(current,key)?current:null;
  return validTrace(candidate,key)&&(!previous||candidate.finishTick<previous.finishTick)?candidate:previous;
}

// Use a validated trace from the recorder or decoder. Snap across a respawn
// instead of drawing a straight line through a gap or across the course.
export function ghostPose(trace,tick) {
  if (!trace||!Number.isFinite(tick)||tick<0||tick>trace.finishTick) return null;
  const frames=trace.frames;
  let lo=0, hi=frames.length-1;
  while (lo<hi) {
    const m=Math.ceil((lo+hi)/2);
    if (frames[m][0]<=tick) lo=m;
    else hi=m-1;
  }
  const a=frames[lo],b=frames[lo+1];
  const q=b&&!b[4]?(tick-a[0])/(b[0]-a[0]):0;
  const at=i=>q===0?a[i]:a[i]+(b[i]-a[i])*q;
  return {x:at(1),y:at(2),z:at(3)};
}
