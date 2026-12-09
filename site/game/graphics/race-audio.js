// Original game cues. Create one audio context from a Start gesture and reuse it.
export const RACE_AUDIO_CUES = Object.freeze({
  go: { wave:"triangle", from:620, to:990, volume:.11, time:.27 },
  bench: { wave:"triangle", from:265, to:83, volume:.13, time:.36 },
  bump: { wave:"sine", from:175, to:77, volume:.11, time:.10 },
  rocket: { wave:"sawtooth", from:79, to:320, lowpass:630, volume:.07, time:.48 },
});

export function pickRaceCue(events) {
  if(events.includes("fall"))return "bench";
  if(events.some(e=>e.startsWith("hit:")))return "bump";
  if(events.some(e=>e==="rocket"||e==="spring-shortcut"||e==="purple-score"))return "rocket";
  return null;
}

export function makeRaceAudio({ rocketUrl } = {}) {
  let context, rocketBuffer, loadingRocket;
  function loadRocket() {
    if (!rocketUrl || loadingRocket || rocketBuffer || !context) return;
    loadingRocket = true;
    void fetch(rocketUrl).then((r) => {
      if (!r.ok) throw new Error("Sound unavailable");
      return r.arrayBuffer();
    }).then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => { rocketBuffer = buffer; }).catch(() => {})
      .finally(() => { loadingRocket = false; });
  }
  return {
    unlock(){
      try {
        const Audio = window.AudioContext ?? window.webkitAudioContext;
        if(!Audio)return;
        context ??= new Audio();
        loadRocket();
        if(context.state!=="running")void context.resume().catch(()=>{});
      }catch{/* audio unavailable; the race still starts */}
    },
    play(name){
      const cue=RACE_AUDIO_CUES[name];
      if(!cue)return;
      try{
        if(context?.state!=="running")return;
        if (name === "rocket" && rocketBuffer) {
          const signal = context.createBufferSource(), gain = context.createGain();
          signal.buffer = rocketBuffer;
          gain.gain.value = .72;
          signal.connect(gain); gain.connect(context.destination);
          signal.addEventListener("ended", () => { signal.disconnect(); gain.disconnect(); }, { once: true });
          signal.start();
          return;
        }
        const start=context.currentTime,gain=context.createGain(),signal=context.createOscillator();
        gain.gain.setValueAtTime(.0001,start);
        gain.gain.exponentialRampToValueAtTime(cue.volume,start+.016);
        gain.gain.exponentialRampToValueAtTime(.0001,start+cue.time-.01);
        signal.type=cue.wave;
        signal.frequency.setValueAtTime(cue.from,start);
        signal.frequency.exponentialRampToValueAtTime(cue.to,start+cue.time*.7);
        let filter;
        if(cue.lowpass){
          filter=context.createBiquadFilter();filter.type="lowpass";
          filter.frequency.setValueAtTime(cue.lowpass,start);
          signal.connect(filter);filter.connect(gain);
        }else signal.connect(gain);
        gain.connect(context.destination);
        signal.start(start);signal.stop(start+cue.time);
        signal.addEventListener("ended",()=>{signal.disconnect();filter?.disconnect();gain.disconnect();},{once:true});
      }catch{/* audio never blocks the race */}
    }
  };
}
