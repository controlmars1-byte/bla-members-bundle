export function countdownCue(phase, time) {
  if(phase==="countdown") return String(Math.max(1,Math.min(3,Math.ceil(-time))));
  if(phase==="running" && time>=0 && time<.66)return "GO!";
  return "";
}

export function createCountdownPresenter(surface, onGo) {
  let prior="", armed=false;
  return {
    reset(){prior="";armed=true;surface.hidden=true;surface.textContent="";},
    update(phase,time){
      const cue=countdownCue(phase,time);
      if(cue!==prior){
        surface.textContent=cue;surface.hidden=!cue;surface.classList.toggle("race-go",cue==="GO!");
        if(cue==="GO!"&&armed){armed=false;onGo();}
        prior=cue;
      }
    }
  };
}
