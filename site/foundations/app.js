import { AVATAR_SLOTS, reviewedImageUrl } from './assets.js';
import { mountTrophyRoom } from './trophy-room.js';
import { mountSettings } from './settings.js';
import { restoreAppearance } from './appearance.js';

restoreAppearance(document.documentElement);

const main = document.querySelector('#main-content');
const sidebar = document.querySelector('.ck-sidebar');
const menu = document.querySelector('.ck-menu-toggle');
const toast = document.querySelector('.ck-toast');
const labels = { home: 'Home', challenges: 'Challenges', 'three-point-made': 'Three-Point Made', 'one-way-middling': 'One-Way Middling', 'trophy-room': 'Trophy Room', 'creator-studio': 'Creator Studio', 'avatar-garage': 'Avatar Garage', settings: 'Settings' };
const DRAFT_KEY = 'ck.foundation.creator-draft.v1';
let cleanView = () => {};
let routeGeneration = 0;
let toastTimer;
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function notify(message) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 7000);
}

function closeMenu() {
  sidebar.classList.remove('is-open');
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-label', 'Open navigation');
}
menu.addEventListener('click', () => {
  const open = !sidebar.classList.contains('is-open');
  sidebar.classList.toggle('is-open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
});
sidebar.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && sidebar.classList.contains('is-open')) { closeMenu(); menu.focus(); } });
document.querySelector('.ck-skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });

function mountHome() {
  main.innerHTML = `<section class="ck-home-hero"><div class="ck-home-copy"><p class="ck-eyebrow">WELCOME TO YOUR CLUBHOUSE</p><h1>More than a game.<br><em>A place to belong.</em></h1><p>Take on a challenge. Make something original. Build a collection that tells your story.</p><div class="ck-actions"><a class="ck-button ck-button-gold" href="#challenges">Explore the challenges <span aria-hidden="true">↗</span></a><a class="ck-button" href="#trophy-room">Enter the Trophy Room</a></div><div class="ck-hero-footnote"><span class="ck-dot" aria-hidden="true"></span>Website foundations · Ready for your artwork</div></div><div class="ck-court-art" aria-hidden="true"><span class="ck-court-word">KINGZ<br>COURT</span><span class="ck-court-outline"><i class="ck-court-half"></i><i class="ck-court-circle"></i><i class="ck-court-key"></i><i class="ck-court-arc"></i></span><span class="ck-court-coordinate">THE NEXT CHAPTER / EST. 2026</span></div></section>
    <section class="ck-home-section"><div class="ck-section-title"><div><p class="ck-eyebrow">MAKE YOUR NEXT MOVE</p><h2>One clubhouse. Your own way in.</h2></div><p>Explore the first layouts.</p></div><div class="ck-feature-grid"><a href="#challenges" class="ck-feature-card"><span class="ck-feature-index">01 / THE ARENA</span><span class="ck-feature-symbol" aria-hidden="true">◎</span><h3>Challenges</h3><p>Three-Point Made and the challenge collection, with the rules and entry foundations in one place.</p><span class="ck-feature-link">View challenges <b aria-hidden="true">↗</b></span></a><a href="#trophy-room" class="ck-feature-card"><span class="ck-feature-index">02 / THE MUSEUM</span><span class="ck-feature-symbol" aria-hidden="true">◇</span><h3>Trophy Room</h3><p>A quiet gallery for your cards and achievements, with a future Legendary Vault.</p><span class="ck-feature-link">Explore the gallery <b aria-hidden="true">↗</b></span></a><a href="#creator-studio" class="ck-feature-card"><span class="ck-feature-index">03 / THE COMMUNITY</span><span class="ck-feature-symbol" aria-hidden="true">✳</span><h3>Creator Studio</h3><p>Put an idea on the canvas. Prepare a card, character, vehicle or hat design for future review.</p><span class="ck-feature-link">Start a local draft <b aria-hidden="true">↗</b></span></a></div></section>
    <section class="ck-art-callout"><div><p class="ck-eyebrow">ROOM FOR YOUR ORIGINALS</p><h2>The structure is here.<br>The personality comes from you.</h2><p>Avatar heads, card art and your final graphics can replace the placeholders without rebuilding the layout.</p></div><a class="ck-button" href="#avatar-garage">Open the Avatar Garage <span aria-hidden="true">↗</span></a></section>
    <section class="ck-game-callout"><span class="ck-game-marker" aria-hidden="true">PLAY</span><div><h2>Back to LOLNBA.</h2><p>The game and the clubhouse belong together.</p></div><a class="ck-button" href="../game/index.html">Open the game <span aria-hidden="true">↗</span></a></section>`;
  return () => {};
}

function mountGarage() {
  main.innerHTML = `<header class="ck-view-heading"><p class="ck-eyebrow">YOUR LOOK. YOUR CHARACTER.</p><h1>Avatar Garage</h1><p>Ten places for the Top 10 character collection. Your final artwork and models come next.</p><span class="ck-chip">Design placeholders · No purchases or unlocks</span></header><section class="ck-garage-grid" aria-label="Planned avatar collection">${AVATAR_SLOTS.map((slot, i) => `<article class="ck-avatar-card ${i === 0 ? 'ck-avatar-featured' : ''}" data-avatar-id="${escape(slot.id)}"><div class="ck-avatar-art"><span class="ck-avatar-number">${String(i + 1).padStart(2, '0')}</span><span class="ck-head-placeholder" aria-hidden="true"><i></i></span><img hidden alt="${escape(slot.imageAlt)}" data-avatar-image><span class="ck-avatar-art-label">ARTWORK TO COME</span></div><div class="ck-avatar-description"><p class="ck-eyebrow">${escape(slot.nameStatus)}</p><h2>${escape(slot.displayName)}</h2><p>2D artwork pending<br>3D model pending</p></div></article>`).join('')}</section><section class="ck-two-column ck-garage-notes"><div class="ck-panel"><p class="ck-eyebrow">THE ART DIRECTION</p><h2>Start with the personality.</h2><p>Add your original head designs and card artwork when they are ready. The garage keeps the same layout as the collection takes shape.</p><a class="ck-inline-link" href="#creator-studio">Prepare an artwork draft <span aria-hidden="true">↗</span></a></div><div class="ck-panel"><p class="ck-eyebrow">THE NEXT STEP</p><h2>From artwork to the court.</h2><p>Image previews and 3D game models are separate assets. This garage is a display foundation; model loading stays with the existing game.</p><p class="ck-small">Character names, rank prices and unlock requirements have not been finalised here.</p></div></section>`;
  for (const slot of AVATAR_SLOTS) {
    const src = reviewedImageUrl(slot.image);
    if (!src) continue;
    const card = main.querySelector(`[data-avatar-id="${slot.id}"]`);
    const img = card.querySelector('img');
    img.addEventListener('load', () => { img.hidden = false; card.querySelector('.ck-head-placeholder').hidden = true; card.querySelector('.ck-avatar-art-label').textContent = 'CONCEPT ARTWORK'; }, { once: true });
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    img.src = src;
  }
  return () => {};
}

function readDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (!saved || typeof saved !== 'object') return null;
    return { title: typeof saved.title === 'string' ? saved.title.slice(0, 80) : '', artist: typeof saved.artist === 'string' ? saved.artist.slice(0, 80) : '', category: ['card', 'avatar', 'vehicle', 'hat'].includes(saved.category) ? saved.category : '', description: typeof saved.description === 'string' ? saved.description.slice(0, 1000) : '', rights: saved.rights === true };
  } catch { return null; }
}

function mountCreators() {
  main.innerHTML = `<header class="ck-view-heading"><p class="ck-eyebrow">MADE BY THE COMMUNITY</p><h1>Creator Studio</h1><p>Your ideas can become part of COURT KINGZ. Start with an original design and a story behind it.</p><span class="ck-chip">Local draft only · Submissions are not connected</span></header><div class="ck-creator-layout"><section class="ck-panel ck-draft-panel" aria-labelledby="creator-draft-title"><div class="ck-section-title"><div><p class="ck-eyebrow">STEP INTO THE STUDIO</p><h2 id="creator-draft-title">Prepare your artwork</h2></div><span class="ck-draft-status" data-draft-status>Unsaved draft</span></div><p class="ck-small ck-muted">Saving keeps text on this device. It does not upload your artwork, submit an entry or award rewards.</p><form class="ck-creator-form"><div class="ck-form-row"><label for="art-title">Design title <span>Required</span><input id="art-title" name="title" required maxlength="80" placeholder="Give your design a name" autocomplete="off"></label><label for="artist-name">Artist credit <span>Required</span><input id="artist-name" name="artist" required maxlength="80" placeholder="The name to credit" autocomplete="nickname"></label></div><label for="art-category">Design type <span>Required</span><select id="art-category" name="category" required><option value="">Choose a design type</option><option value="card">Player card</option><option value="avatar">Avatar head</option><option value="vehicle">Vehicle</option><option value="hat">Hat or accessory</option></select></label><label for="art-description">The story behind it <span>Required</span><textarea id="art-description" name="description" required maxlength="1000" rows="5" placeholder="Tell us about your character, the idea and the details you want people to notice."></textarea><small>Up to 1,000 characters.</small></label><label for="art-file">Preview an image <span>Optional</span><input id="art-file" name="image" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="art-file-help art-file-error"><small id="art-file-help">PNG, JPEG or WebP, up to 5 MiB. The image stays in this browser and is not saved with the text draft.</small><small id="art-file-error" class="ck-field-error" role="alert"></small></label><label class="ck-checkbox"><input type="checkbox" name="rights" required><span>This is my original work, or I have permission to use it.</span></label><div class="ck-actions"><button class="ck-button ck-button-gold" type="submit">Save draft on this device</button><button class="ck-button ck-button-quiet" type="button" data-clear-draft>Clear draft</button></div><p class="ck-form-feedback" role="status" aria-live="polite" data-draft-feedback></p></form></section><aside class="ck-creator-aside"><section class="ck-art-preview-panel" aria-labelledby="art-preview-title"><p class="ck-eyebrow">YOUR CANVAS</p><h2 id="art-preview-title">Artwork preview</h2><div class="ck-art-preview"><div class="ck-preview-empty"><span aria-hidden="true">✳</span><p>Your design goes here.</p><small>Choose a local image to preview it.</small></div><img hidden alt="Preview of your selected artwork" data-art-preview></div></section><section class="ck-panel ck-submission-flow"><p class="ck-eyebrow">THE PLANNED JOURNEY</p><ol><li><strong>Create</strong><span>Make something original.</span></li><li><strong>Review</strong><span>Approved submissions will enter the gallery.</span></li><li><strong>Celebrate</strong><span>Artist credit stays with the design.</span></li></ol><p class="ck-small ck-muted">Community voting, creator payments and Pinterest sharing will be connected in later releases.</p></section></aside></div>`;
  const form = main.querySelector('form');
  const status = main.querySelector('[data-draft-status]');
  const feedback = main.querySelector('[data-draft-feedback]');
  const fileInput = form.elements.image;
  const image = main.querySelector('[data-art-preview]');
  const imageEmpty = main.querySelector('.ck-preview-empty');
  const fileError = main.querySelector('#art-file-error');
  let imageUrl = null;
  let closed = false;
  let imageVersion = 0;
  const clearImage = () => { if (imageUrl) URL.revokeObjectURL(imageUrl); imageUrl = null; image.hidden = true; image.removeAttribute('src'); imageEmpty.hidden = false; };
  const draft = readDraft();
  if (draft) {
    for (const field of ['title', 'artist', 'category', 'description']) form.elements[field].value = draft[field];
    form.elements.rights.checked = draft.rights;
    status.textContent = 'Draft restored';
    feedback.textContent = 'Saved text restored from this device. Choose an image again if you want a preview.';
  }
  const onInput = () => { status.textContent = 'Unsaved changes'; feedback.textContent = ''; };
  const onFile = async () => {
    const version = ++imageVersion;
    clearImage();
    fileError.textContent = '';
    fileInput.setCustomValidity('');
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      fileError.textContent = 'Choose a PNG, JPEG or WebP image no larger than 5 MiB.';
      fileInput.setCustomValidity(fileError.textContent);
      return;
    }
    imageUrl = URL.createObjectURL(file);
    image.src = imageUrl;
    try {
      await image.decode();
      if (closed || version !== imageVersion) return;
      image.hidden = false;
      imageEmpty.hidden = true;
    } catch {
      if (closed || version !== imageVersion) return;
      clearImage();
      fileError.textContent = 'This image could not be opened. Choose another PNG, JPEG or WebP file.';
      fileInput.setCustomValidity(fileError.textContent);
    }
  };
  const onSubmit = event => {
    event.preventDefault();
    for (const field of ['title', 'artist', 'description']) {
      form.elements[field].value = form.elements[field].value.trim();
      if (!form.elements[field].value) { form.elements[field].setCustomValidity('Please enter a value.'); form.elements[field].reportValidity(); form.elements[field].setCustomValidity(''); return; }
    }
    if (!form.reportValidity()) return;
    const value = { version: 1, title: form.elements.title.value, artist: form.elements.artist.value, category: form.elements.category.value, description: form.elements.description.value, rights: form.elements.rights.checked };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(value));
      status.textContent = 'Saved on this device';
      feedback.textContent = 'Text draft saved on this device. Nothing has been submitted or uploaded.';
      notify('Creator text draft saved on this device.');
    } catch { feedback.textContent = 'This browser could not save the draft. Your text remains in the form; copy it before leaving.'; }
  };
  const clearButton = main.querySelector('[data-clear-draft]');
  const onClear = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch { feedback.textContent = 'The saved draft could not be removed in this browser.'; return; }
    imageVersion += 1; clearImage(); form.reset(); fileInput.setCustomValidity(''); fileError.textContent = ''; status.textContent = 'Unsaved draft'; feedback.textContent = 'Local draft cleared.'; form.elements.title.focus();
  };
  form.addEventListener('input', onInput);
  form.addEventListener('submit', onSubmit);
  fileInput.addEventListener('change', onFile);
  clearButton.addEventListener('click', onClear);
  return () => { closed = true; imageVersion += 1; clearImage(); form.removeEventListener('input', onInput); form.removeEventListener('submit', onSubmit); fileInput.removeEventListener('change', onFile); clearButton.removeEventListener('click', onClear); };
}

async function route({ focus = false } = {}) {
  const generation = ++routeGeneration;
  const candidate = location.hash.slice(1);
  const page = Object.hasOwn(labels, candidate) ? candidate : 'challenges';
  cleanView();
  cleanView = () => {};
  closeMenu();
  main.innerHTML = '';
  document.querySelector('[data-page-title]').textContent = labels[page];
  document.title = `COURT KINGZ · ${labels[page]}`;
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === page || (['three-point-made', 'one-way-middling'].includes(page) && link.dataset.route === 'challenges')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (page === 'home') cleanView = mountHome();
  else if (page === 'trophy-room') cleanView = mountTrophyRoom(main, { notify });
  else if (page === 'creator-studio') cleanView = mountCreators();
  else if (page === 'avatar-garage') cleanView = mountGarage();
  else if (page === 'settings') cleanView = mountSettings(main, { notify });
  else {
    main.innerHTML = '<div class="ck-loading" role="status">Opening the challenges…</div>';
    try {
      const module = await import(page === 'three-point-made' ? './live-hoop.js' : page === 'one-way-middling' ? './middling-ladder.js' : './challenges.js');
      if (generation !== routeGeneration) return;
      const mount = page === 'three-point-made' ? module.mountLiveHoop : page === 'one-way-middling' ? module.mountMiddlingLadder : module.mountChallenges;
      cleanView = mount(main, { notify }) || (() => {});
    } catch {
      if (generation !== routeGeneration) return;
      main.innerHTML = '<section class="ck-panel ck-module-error"><p class="ck-eyebrow">CHALLENGES</p><h1>The challenge module could not load.</h1><p>Reload the page to try again. Your account has not been changed.</p><a class="ck-button" href="#home">Back to the clubhouse</a></section>';
    }
  }
  if (focus) { main.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'auto' }); }
}
window.addEventListener('hashchange', () => route({ focus: true }));
window.addEventListener('pagehide', () => { cleanView(); window.clearTimeout(toastTimer); });
window.addEventListener('pageshow', event => { if (event.persisted) route(); });
route();
