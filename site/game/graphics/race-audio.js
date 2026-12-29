// Original game cues. Create one audio context from a Start gesture and reuse it.
import {playHitSound} from './hit-sound.js';
import {playCoinSound} from './coin-sound.js';
export const RACE_AUDIO_CUES = Object.freeze({
  go: { wave:"triangle", from:620, to:990, volume:.11, time:.27 },
  bench: { wave:"triangle", from:265, to:83, volume:.13, time:.36 },
  bump: { wave:"sine", from:175, to:77, volume:.11, time:.10 },
  kick: { wave:"sine", from:240, to:480, volume:.09, time:.11 },
  rocket: { wave:"sawtooth", from:79, to:320, lowpass:630, volume:.07, time:.48 },
});

export function pickRaceCue(events) {
  if(events.includes("fall"))return "bench";
  if(events.some(e=>e.startsWith("hit:")||e==="kart-bump"))return "bump";
  if(events.some(e=>e==="rocket"||e==="spring-shortcut"||e==="purple-score"))return "rocket";
  return null;
}

export function makeRaceAudio() {
  let context;
  return {
    unlock(){
      try {
        const Audio = window.AudioContext ?? window.webkitAudioContext;
        if(!Audio)return;
        context ??= new Audio();
        if(context.state!=="running")void context.resume().catch(()=>{});
      }catch{/* audio unavailable; the race still starts */}
    },
    play(name){
      if(name==='kart-hit'){try{playHitSound(context,context?.destination,.12);}catch{} return;}
      if(name==='coin'){try{playCoinSound(context,context?.destination,.1);}catch{} return;}
      const cue=RACE_AUDIO_CUES[name];
      if(!cue)return;
      try{
        if(context?.state!=="running")return;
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
