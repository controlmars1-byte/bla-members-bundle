// Presentation/input only. This helper cannot choose a target or change
// inventory; the same-origin pilot decides whether any shot can fire.
export function fireGestures({jump, fire, delay=220, schedule=setTimeout, unschedule=clearTimeout}) {
  let pending=null;
  const clear=()=>{
    if(!pending)return;
    unschedule(pending.timer);
    pending=null;
  };
  function tap({at, steer=null, immediate=false, canJump=true}) {
    if(immediate || steer===null) {
      clear();
      if(canJump) jump();
      return "jump";
    }
    if(pending?.steer===steer&&at>=pending.at&&at-pending.at<=delay) {
      clear();fire();return "fire";
    }
    clear();
    const prior={at,steer,timer:null};
    prior.timer=schedule(()=>{
      if(pending!==prior)return;
      pending=null;
      if(canJump)jump();
    },delay);
    pending=prior;
    return "pending";
  }
  return {tap,clear};
}
