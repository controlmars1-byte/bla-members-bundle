// One-Way Middling presentation. A rung represents a confirmed challenge leg,
// never a basketball shot or a browser-created result. Settlement stays on server.
export function mountMiddlingLadder(container) {
  container.innerHTML = `<section class="ml" aria-labelledby="ml-title">
    <a class="ml-back" href="#challenges">← All challenges</a>
    <header class="ml-heading"><div><p class="ml-kicker">ONE-WAY MIDDLING</p><h1 id="ml-title">One leg at a time.</h1><p>Complete a leg. Climb a rung. Follow your challenge all the way up.</p></div><span class="ml-status">Awaiting an approved round</span></header>
    <div class="ml-layout"><section class="ml-scene" aria-label="Ladder awaiting verified completed legs">
      <div class="ml-scene-top"><span>CLIMB THE LADDER</span><span>YOUR PROGRESS</span></div>
      <div class="ml-ladder-art" aria-hidden="true"><div class="ml-ladder"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="ml-character"><span class="ml-chef-hat"></span><span class="ml-head"><i></i><i></i></span><span class="ml-shirt"></span><span class="ml-arm ml-arm-left"></span><span class="ml-arm ml-arm-right"></span><span class="ml-leg ml-leg-left"></span><span class="ml-leg ml-leg-right"></span></div><span class="ml-floor"></span><span class="ml-light"></span></div>
      <div class="ml-character-label"><strong>Chef Curry</strong><span>Original parody concept · Artwork placeholder</span></div>
      <p class="ml-scene-note">Your character moves only when a challenge leg is confirmed complete.</p>
    </section><div class="ml-details"><section class="ml-card"><p class="ml-kicker">YOUR ROUND</p><h2>Ready for the first rung.</h2><p>Your accepted entry, current leg, selection and result will appear here when an approved One-Way round is available.</p><dl><div><dt>Completed legs</dt><dd>—</dd></div><div><dt>Current leg</dt><dd>Awaiting round</dd></div><div><dt>Entry condition</dt><dd>Not available</dd></div></dl><button type="button" disabled>Join round when available</button></section><section class="ml-card ml-how"><p class="ml-kicker">HOW THE CLIMB LOOKS</p><h2>A clear step forward.</h2><ol><li><span>01</span><div><strong>Your entry is accepted</strong><p>The round shows the exact leg and condition you joined.</p></div></li><li><span>02</span><div><strong>The leg is confirmed</strong><p>Verified results decide whether that leg has completed.</p></div></li><li><span>03</span><div><strong>Your character climbs</strong><p>The completed rung lights up and the next leg becomes the focus.</p></div></li></ol></section></div></div>
    <p class="ml-footnote">One-Way entry and settlement rules are still being finalised. This screen does not accept entries or award Coins.</p>
  </section>`;
  return () => { container.innerHTML = ''; };
}
