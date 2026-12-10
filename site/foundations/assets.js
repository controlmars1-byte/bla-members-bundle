// Null means artwork is pending. This manifest does not award, price or unlock assets.
// Image paths are relative to this file. Keep reviewed images in ./art/.
// Future GLB integration must explicitly map to the game's existing head slots.
export const AVATAR_SLOTS = Object.freeze(Array.from({ length: 10 }, (_, index) => Object.freeze({
  id: `avatar-${String(index + 1).padStart(2, '0')}`,
  displayName: index === 0 ? 'Alien 51' : `Character ${String(index + 1).padStart(2, '0')}`,
  nameStatus: index === 0 ? 'Proposed character' : 'Name to be decided',
  image: null,
  imageAlt: index === 0 ? 'Alien 51 concept artwork' : `Character ${index + 1} concept artwork`,
  glb: null,
  gameHeadSlot: null,
  scale: 1,
})));

export const LEGENDARY_ART_SLOTS = Object.freeze(Array.from({ length: 10 }, (_, index) => Object.freeze({
  id: `legendary-${String(index + 1).padStart(2, '0')}`,
  image: null,
  artistCredit: null,
  fictionalSignature: null,
})));

export const SITE_ART = Object.freeze({ homeHero: null, creatorBanner: null, trophyBackdrop: null });

export function reviewedImageUrl(path) {
  if (typeof path !== 'string' || !/^\.\/art\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp)$/i.test(path)) return null;
  if (path.split('/').includes('..')) return null;
  const url = new URL(path, import.meta.url);
  return url.origin === new URL(import.meta.url).origin ? url.href : null;
}
