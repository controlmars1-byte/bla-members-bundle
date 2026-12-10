// Presentation-only Trophy Room. Ownership and awards must come from a verified server.
let museumSequence = 0;
const CONSENT_KEY = 'ck.foundation.trophy.announcement-consent';
const TOUR = [
  ['Your collection', 'Welcome to the Trophy Room. This is your basketball museum: a place for the cards, achievements and stories you collect.'],
  ['The Legendary Vault', 'Ten places are reserved for the community’s Legendary Signature Series. Each planned original is one of one. Locked displays do not mean a card has been released or awarded.'],
  ['Your place in the history', 'When verified awards arrive, their artist, original recipient and release history will appear here. You choose whether a legendary moment is announced.'],
];

export function mountTrophyRoom(container, { notify } = {}) {
  if (!(container instanceof HTMLElement)) throw new TypeError('A Trophy Room container is required.');
  const id = `tr-${++museumSequence}`;
  let savedConsent = false;
  try { savedConsent = localStorage.getItem(CONSENT_KEY) === 'true'; } catch { /* Storage is optional. */ }
  let speaking = false;
  let destroyed = false;
  let utterance;
  let lastFocused;
  const slots = Array.from({ length: 10 }, (_, index) => String(index + 1).padStart(2, '0'));
  container.innerHTML = `
    <div class="tr-museum">
      <header class="tr-intro">
        <div><p class="tr-eyebrow">THE MEMBER MUSEUM · FOUNDATION PREVIEW</p><h2 class="tr-title">Your game.<br><em>Your legacy.</em></h2><p class="tr-lead">A place for the cards you collect, the moments you earn, and the stories that stay.</p></div>
        <div class="tr-museum-mark" aria-hidden="true"><span class="tr-hoop"></span><span class="tr-ball"></span><span class="tr-plinth"></span><span class="tr-mark-caption">COURT KINGZ / TROPHY ROOM</span></div>
      </header>

      <div class="tr-tour-bar"><div><span class="tr-status-dot" aria-hidden="true"></span><strong>Explore at your own pace</strong><span class="tr-muted"> · Audio is off</span></div><button type="button" class="tr-button" data-tr-action="tour" aria-expanded="false" aria-controls="${id}-tour">Ask Tiffany to tour this room <span aria-hidden="true">↗</span></button></div>
      <section class="tr-tour" id="${id}-tour" hidden aria-labelledby="${id}-tour-heading">
        <div class="tr-section-heading"><div><p class="tr-eyebrow">OPTIONAL TOUR</p><h3 id="${id}-tour-heading">A welcome from Tiffany</h3></div><button type="button" class="tr-text-button" data-tr-action="close-tour">Close tour</button></div>
        <ol class="tr-tour-stops">${TOUR.map(([title, text]) => `<li><h4>${title}</h4><p>${text}</p></li>`).join('')}</ol>
        <div class="tr-tour-actions"><button type="button" class="tr-button" data-tr-action="speak">Read tour aloud</button><button type="button" class="tr-text-button" data-tr-action="stop" hidden>Stop voice</button><span class="tr-muted tr-small">Optional device voice. The captions remain available.</span></div>
      </section>

      <nav class="tr-wing-nav" aria-label="Trophy Room wings"><a href="#${id}-collection">01 <span>Your collection</span></a><a href="#${id}-vault">02 <span>Legendary Vault</span></a><a href="#${id}-history">03 <span>Hall of Fame</span></a></nav>

      <section class="tr-collection" id="${id}-collection" aria-labelledby="${id}-collection-heading">
        <div class="tr-section-heading"><div><p class="tr-eyebrow">WING 01 / THE COLLECTION</p><h3 id="${id}-collection-heading">Room for your first great moment.</h3></div><span class="tr-tag">Collection connection pending</span></div>
        <div class="tr-collection-grid"><article class="tr-empty"><span class="tr-empty-symbol" aria-hidden="true">▱</span><h4>Collector cards</h4><p>Your regular cards and special signature editions will be displayed here when your collection is connected.</p></article><article class="tr-empty"><span class="tr-empty-symbol" aria-hidden="true">✧</span><h4>Achievements</h4><p>A home for verified race milestones, weekly top-three finishes, and tournament trophies.</p></article><article class="tr-empty"><span class="tr-empty-symbol" aria-hidden="true">◇</span><h4>Champion privileges</h4><p>Eligible Legendary winners will see their membership, merchandise and trophy entitlements here.</p></article></div>
      </section>

      <section class="tr-vault" id="${id}-vault" aria-labelledby="${id}-vault-heading">
        <div class="tr-section-heading"><div><p class="tr-eyebrow">WING 02 / LEGENDARY SIGNATURE SERIES</p><h3 id="${id}-vault-heading">Ten originals. A history still unwritten.</h3></div><span class="tr-tag tr-tag-gold">10 planned displays</span></div>
        <p class="tr-section-copy">Community artwork. Fictional signatures. Released over the life of COURT KINGZ. Select a display to explore its place in the collection.</p>
        <div class="tr-vault-grid">${slots.map(number => `<button type="button" class="tr-display" data-tr-slot="${number}" aria-label="View locked Legendary display ${number}; placeholder artwork"><span class="tr-card-face" aria-hidden="true"><span class="tr-card-index">LK / ${number}</span><span class="tr-card-halo"></span><span class="tr-card-head"></span><span class="tr-card-shoulders"></span><span class="tr-card-signature">Signature reserved</span><span class="tr-card-seal">1 / 1</span></span><span class="tr-display-base" aria-hidden="true"></span><span class="tr-display-name">Legendary ${number}</span><span class="tr-display-state">Locked · Artwork to come</span></button>`).join('')}</div>
        <p class="tr-vault-note">These are reserved display slots. No card release, winner, odds or award is represented in this preview.</p>
      </section>

      <section class="tr-history" id="${id}-history" aria-labelledby="${id}-history-heading"><div class="tr-section-heading"><div><p class="tr-eyebrow">WING 03 / HALL OF FAME</p><h3 id="${id}-history-heading">Every original has a story.</h3></div></div><div class="tr-history-placeholder"><span class="tr-history-line" aria-hidden="true"></span><div><h4>The record begins with a verified award.</h4><p>Card identity, creator credit, original recipient, release date and approved charity association will appear in the card’s history. Public celebrations are always your choice.</p></div></div></section>

      <section class="tr-preferences" aria-labelledby="${id}-preferences-heading"><div><p class="tr-eyebrow">YOUR EXPERIENCE</p><h3 id="${id}-preferences-heading">Make the moment yours.</h3><p>Save your preference for a one-time Tiffany celebration after a verified Legendary award.</p></div><div class="tr-preference-controls"><label class="tr-consent"><input type="checkbox" data-tr-consent ${savedConsent ? 'checked' : ''}><span>Allow my one-time Legendary ceremony</span></label><button class="tr-button" type="button" disabled aria-describedby="${id}-award-status">Play award ceremony</button><p class="tr-small tr-muted" id="${id}-award-status">A verified award is required. No ceremony or award is active in this preview.</p></div></section>
      <p class="tr-sr-only" role="status" aria-live="polite" data-tr-status></p>
      <dialog class="tr-dialog" aria-labelledby="${id}-detail-title" data-tr-dialog><div class="tr-dialog-inner"><div class="tr-section-heading"><span class="tr-eyebrow">LEGENDARY VAULT / DISPLAY RECORD</span><button type="button" class="tr-icon-button" data-tr-action="close-dialog" aria-label="Close card details">×</button></div><h3 id="${id}-detail-title" data-tr-detail-title></h3><p class="tr-detail-lead">A reserved place for a future one-of-one original.</p><dl class="tr-record"><div><dt>Display identifier</dt><dd data-tr-detail-id></dd></div><div><dt>Artwork &amp; artist</dt><dd>Awaiting approved community art</dd></div><div><dt>Signature</dt><dd>Fictional character · to be added</dd></div><div><dt>Edition</dt><dd>One original planned</dd></div><div><dt>Release &amp; recipient</dt><dd>Not released · no recipient</dd></div><div><dt>Charity association</dt><dd>Not nominated</dd></div></dl><div class="tr-detail-note"><strong>A collectible, with a story.</strong><p>Future charity participation is voluntary. This preview does not issue cards, transfer ownership or provide NFT trading.</p></div><button type="button" class="tr-button tr-dialog-done" data-tr-action="close-dialog">Back to the museum</button></div></dialog>
    </div>`;

  const dialog = container.querySelector('[data-tr-dialog]');
  const tour = container.querySelector('.tr-tour');
  const tourToggle = container.querySelector('[data-tr-action="tour"]');
  const speakButton = container.querySelector('[data-tr-action="speak"]');
  const stopButton = container.querySelector('[data-tr-action="stop"]');
  const status = container.querySelector('[data-tr-status]');
  const emit = message => {
    if (destroyed) return;
    status.textContent = message;
    if (typeof notify === 'function') notify(message);
  };
  const stopVoice = () => {
    if (utterance) { utterance.onend = null; utterance.onerror = null; }
    if (speaking && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    speaking = false;
    utterance = undefined;
    speakButton.disabled = !('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window);
    stopButton.hidden = true;
  };
  const toggleTour = open => {
    tour.hidden = !open;
    tourToggle.setAttribute('aria-expanded', String(open));
    if (!open) stopVoice();
  };
  if (!('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window)) {
    speakButton.disabled = true;
    speakButton.textContent = 'Device voice unavailable';
  }
  const onClick = event => {
    const target = event.target.closest('button, .tr-wing-nav a');
    if (!target || !container.contains(target)) return;
    if (target.matches('.tr-wing-nav a')) {
      // Do not change the application hash used by the parent page router.
      event.preventDefault();
      const section = container.querySelector(target.getAttribute('href'));
      section?.scrollIntoView({ behavior: 'auto', block: 'start' });
      section?.querySelector('h3')?.setAttribute('tabindex', '-1');
      section?.querySelector('h3')?.focus({ preventScroll: true });
      return;
    }
    const slot = target.dataset.trSlot;
    if (slot && slots.includes(slot)) {
      lastFocused = target;
      container.querySelector('[data-tr-detail-title]').textContent = `Legendary ${slot}`;
      container.querySelector('[data-tr-detail-id]').textContent = `CK-LEGEND-${slot} · reserved display`;
      if (!dialog.open) dialog.showModal();
      return;
    }
    switch (target.dataset.trAction) {
      case 'tour': toggleTour(tour.hidden); break;
      case 'close-tour': toggleTour(false); tourToggle.focus(); break;
      case 'close-dialog': dialog.close(); break;
      case 'stop': stopVoice(); emit('Tour voice stopped.'); break;
      case 'speak': {
        if (speaking || !('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window)) return;
        utterance = new SpeechSynthesisUtterance(TOUR.map(([, text]) => text).join(' '));
        utterance.lang = 'en-AU';
        utterance.rate = 0.94;
        utterance.onend = () => { if (!destroyed) stopVoice(); };
        utterance.onerror = () => { if (!destroyed) { stopVoice(); emit('Device voice could not play. You can read the tour captions.'); } };
        speaking = true;
        speakButton.disabled = true;
        stopButton.hidden = false;
        try {
          window.speechSynthesis.speak(utterance);
          emit('Playing the optional tour using your device voice.');
        } catch {
          stopVoice();
          emit('Device voice could not play. You can read the tour captions.');
        }
        break;
      }
    }
  };
  const onChange = event => {
    if (!event.target.matches('[data-tr-consent]')) return;
    const consent = event.target.checked;
    try {
      localStorage.setItem(CONSENT_KEY, String(consent));
      emit(consent ? 'Ceremony preference saved on this device. A verified award is still required.' : 'Ceremony preference saved. Automatic celebrations are off.');
    } catch { emit('This browser could not save your preference. It will apply only while this page remains open.'); }
  };
  const onClose = () => { if (!destroyed && lastFocused?.isConnected) lastFocused.focus(); };
  const onVisibility = () => { if (document.hidden) stopVoice(); };
  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  dialog.addEventListener('close', onClose);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    destroyed = true;
    stopVoice();
    if (dialog.open) dialog.close();
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
    dialog.removeEventListener('close', onClose);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
