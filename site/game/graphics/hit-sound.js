// Original non-musical slide / spring / tap. No recordings or sample downloads.
export function playHitSound(audioContext, destination, volume=.12) {
  if (!audioContext || audioContext.state!=='running' || !destination) return;
  const t=audioContext.currentTime, level=Math.max(0,Math.min(1,Number(volume)||0));
  if (!level) return;
  function chirp(type,offset,length,points,weight) {
    const o=audioContext.createOscillator(), g=audioContext.createGain(), s=t+offset;
    o.type=type;
    o.frequency.setValueAtTime(points[0][1],s);
    for (const [dt,hz] of points.slice(1)) o.frequency.exponentialRampToValueAtTime(hz,s+dt);
    g.gain.setValueAtTime(.00001,s);
    g.gain.exponentialRampToValueAtTime(Math.max(.00002,level*weight),s+.008);
    g.gain.exponentialRampToValueAtTime(.00001,s+length);
    o.connect(g);g.connect(destination);
    o.onended=()=>{o.disconnect();g.disconnect();};o.start(s);o.stop(s+length);
  }
  chirp('sine',0,.24,[[0,1150],[.13,680],[.23,250]],.62);
  chirp('triangle',.17,.33,[[0,156],[.07,330],[.15,148],[.20,195],[.32,102]],.68);
  chirp('sine',.49,.09,[[0,132],[.085,47]],1);
}
